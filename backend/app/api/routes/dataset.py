import shutil
import tempfile
from pathlib import Path

import numpy as np
from fastapi import APIRouter, File, Query, UploadFile

from app.core.config import get_settings
from app.core.errors import BadRequestError, DatasetInvalidError
from app.services import state
from app.services.data_loader import discover_files, is_gzip, open_text, read_clinical, read_expression
from app.services.data_validation import validate_dataset
from app.services.model_training import get_pre_params

router = APIRouter(prefix="/dataset", tags=["dataset"])
ALLOWED_EXT = {".gz", ".tsv", ".txt", ".csv"}


def _overview() -> dict:
    raw = state.get_raw()
    st = state.store()
    pre_saved = st.json("preprocessing.json")
    params = get_pre_params()
    cohort = state.get_cohort(params) if raw.validation["ok"] else None
    f = discover_files(get_settings())
    v = raw.validation
    prim_labelled = cohort.report["n_samples"] if cohort else None
    return {
        "dataset_name": "TCGA-BRCA (Breast Invasive Carcinoma)",
        "source": "UCSC Xena - TCGA Breast Cancer (BRCA): IlluminaHiSeq RNA-seq (HiSeqV2, log2(RSEM+1)) + clinical matrix",
        "files": {"expression": f.expression.name if f.expression else None, "clinical": f.clinical.name if f.clinical else None},
        "total_samples": v["expression"]["samples"], "total_genes": v["expression"]["genes"],
        "analysis_samples": prim_labelled, "analysis_genes": (pre_saved or {}).get("after", {}).get("genes") or (cohort.report["n_genes"] if cohort else None),
        "analysis_genes_after_cleanup": cohort.report["n_genes"] if cohort else None,
        "preprocessed": bool(pre_saved), "artifacts_stale": bool(pre_saved and pre_saved.get("dataset_fingerprint") != raw.fingerprint),
        "subtype_distribution": cohort.report["class_counts"] if cohort else {},
        "classes": cohort.classes if cohort else [],
        "missing_values": v["expression"]["missing_values"],
        "label_availability": {"column": v["label"]["column"], "labelled_all_samples": v["label"].get("non_null"),
                               "labelled_primary_tumours_in_expression": prim_labelled,
                               "distribution_all_samples": v["label"].get("distribution_all")},
        "sample_types": v["matching"].get("sample_types_matched", {}),
        "validation_ok": v["ok"], "scale": v["expression"]["scale"]["verdict"],
        "trained_models": st.trained_models(),
    }


@router.get("/summary")
@router.get("/overview")
def overview():
    return _overview()


@router.get("/validation")
def validation():
    return state.get_raw().validation


@router.post("/validate")
def validate():
    state.clear_caches()          # re-read the files from disk, then validate afresh
    return state.get_raw().validation


@router.get("/samples")
def samples(q: str = Query("", max_length=40), subtype: str = Query("All", max_length=20),
            sample_type: str = Query("All", max_length=30), limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0)):
    raw = state.get_raw()
    cohort = state.get_cohort(get_pre_params())
    df = raw.clin.reindex(raw.expr.index)
    out = {"id": df.index, "sample_type": df.get("sample_type"), "raw_label": df.get(get_settings().label_column)}
    import pandas as pd
    t = pd.DataFrame(out)
    t["subtype"] = cohort.y.reindex(t.index)
    t["in_cohort"] = t["subtype"].notna()
    manifest = state.store().root / "cohort_manifest.csv"
    if manifest.is_file():
        m = pd.read_csv(manifest, index_col=0)
        t["split"] = m["split"].reindex(t.index)
    if q:
        t = t[t["id"].str.contains(q, case=False, regex=False)]
    if subtype != "All":
        t = t[t["subtype"] == subtype]
    if sample_type != "All":
        t = t[t["sample_type"] == sample_type]
    total = len(t)
    page = t.iloc[offset:offset + limit]
    return {"total": total, "items": [{"id": r.id, "sample_type": r.sample_type, "subtype": None if r.subtype != r.subtype else r.subtype,
                                       "in_cohort": bool(r.in_cohort), "split": getattr(r, "split", None) if getattr(r, "split", None) == getattr(r, "split", None) else None}
                                      for r in page.itertuples()]}


@router.get("/genes")
def genes(q: str = Query("", max_length=30), limit: int = Query(50, ge=1, le=500)):
    cols = [c for c in state.get_raw().expr.columns if q.lower() in c.lower()] if q else list(state.get_raw().expr.columns)
    return {"total": len(cols), "genes": cols[:limit]}


@router.get("/preview")
def preview(n_samples: int = Query(8, ge=1, le=50), n_genes: int = Query(10, ge=1, le=40), gene_query: str = Query("", max_length=30)):
    expr = state.get_raw().expr
    cols = [c for c in expr.columns if gene_query.lower() in c.lower() and not c.startswith("?")][:n_genes] if gene_query else \
        [c for c in expr.columns if not c.startswith("?")][:n_genes]
    sub = expr.iloc[:n_samples][cols]
    cohort = state.get_cohort(get_pre_params())
    return {"genes": cols, "samples": [{"id": i, "subtype": cohort.y.get(i)} for i in sub.index],
            "values": np.round(sub.to_numpy(dtype=float), 3).tolist(),
            "missing_values_total": int(expr.isna().sum().sum()), "shape": list(expr.shape),
            "units": "log2(normalized RSEM count + 1)"}


def _sniff_role(path: Path) -> str:
    with open_text(path) as fh:
        header = fh.readline().rstrip("\n").split("\t")
    if len(header) < 3:
        raise DatasetInvalidError("File is not tab-separated with a header row.")
    if header[0] == "sampleID" or any("PAM50" in h for h in header):
        return "clinical"
    if sum(h.startswith("TCGA-") for h in header[1:51]) >= 5:
        return "expression"
    raise DatasetInvalidError("Cannot recognise the file: expected a UCSC Xena HiSeqV2 matrix or a clinicalMatrix.")


@router.post("/upload")
async def upload(file: UploadFile = File(...)):
    s = get_settings()
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXT:
        raise BadRequestError(f"Unsupported file type. Allowed: {', '.join(sorted(ALLOWED_EXT))}")
    limit = s.max_upload_mb * 1024 * 1024
    tmpdir = s.data_dir / "uploads"
    tmpdir.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=tmpdir, delete=False, suffix=ext) as tmp:   # server-chosen name: no user path is used
        tmp_path, size = Path(tmp.name), 0
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > limit:
                tmp.close(); tmp_path.unlink(missing_ok=True)
                raise BadRequestError(f"File exceeds the {s.max_upload_mb} MB limit.")
            tmp.write(chunk)
    try:
        role = _sniff_role(tmp_path)
        new = read_expression(tmp_path)[0] if role == "expression" else read_clinical(tmp_path)[0]
        files = discover_files(s)
        other = files.clinical if role == "expression" else files.expression
        report = None
        if other is not None:
            o = read_clinical(other)[0] if role == "expression" else read_expression(other)[0]
            expr, clin = (new, o) if role == "expression" else (o, new)
            report = validate_dataset(expr, clin, s.label_column)
            if not report["ok"]:
                raise DatasetInvalidError("Upload rejected: " + " ".join(report["errors"]), details={"validation": report})
        old = files.expression if role == "expression" else files.clinical
        if old is not None:
            prev = s.raw_dir / "previous"
            prev.mkdir(exist_ok=True)
            shutil.move(str(old), str(prev / old.name))
        name = ("uploaded_HiSeqV2" if role == "expression" else "uploaded_clinicalMatrix") + (".gz" if is_gzip(tmp_path) and role == "expression" else ".tsv")
        shutil.move(str(tmp_path), str(s.raw_dir / name))
        state.clear_caches()
        return {"message": f"{role} file accepted" + ("" if report else " (upload the matching file to validate the pair)"),
                "role": role, "validation": report, "note": "Previously trained models/results are marked stale until preprocessing and training are re-run."}
    finally:
        tmp_path.unlink(missing_ok=True)
