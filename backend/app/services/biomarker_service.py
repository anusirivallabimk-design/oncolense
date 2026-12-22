"""Candidate biomarker ranking from global SHAP importance.

`subtype`      = subtype with the highest mean expression of the gene (training split) - the intuitive marker association.
`shap_subtype` = subtype the model leans on this gene for (highest mean SHAP toward class c among held-out samples truly in c).

These are *predictive genes for a computational model*, not clinically validated biomarkers.
Statistics are descriptive: genes were chosen using the same training data, so p-values are optimistic;
`test_p_value` (held-out samples only) is provided as a sanity check.
"""
from __future__ import annotations

import csv
import io
from urllib.parse import quote

import numpy as np
from sklearn.feature_selection import f_classif

from app.core.config import get_settings
from app.services import shap_service, state
from app.services.model_training import get_pre_params, make_split

DISCLAIMER = ("Candidate predictive genes ranked by SHAP importance for a research model. Not clinically validated; "
              "associations require confirmation in independent cohorts and the literature.")


def _bh(p: np.ndarray) -> np.ndarray:
    n = len(p)
    order = np.argsort(p)
    q = np.empty(n)
    ranked = p[order] * n / (np.arange(n) + 1)
    q[order] = np.minimum.accumulate(ranked[::-1])[::-1]
    return np.clip(q, 0, 1)


def _annotations() -> dict[str, str]:
    f = get_settings().data_dir / "gene_annotations.csv"      # optional user-supplied file: gene,function
    if not f.is_file():
        return {}
    with open(f, newline="", encoding="utf-8") as fh:
        return {r["gene"]: r.get("function", "") for r in csv.DictReader(fh) if r.get("gene")}


def links(gene: str) -> dict:
    g = quote(gene)
    return {"ncbi": f"https://www.ncbi.nlm.nih.gov/gene/?term={g}",
            "genecards": f"https://www.genecards.org/cgi-bin/carddisp.pl?gene={g}",
            "pubmed": f"https://pubmed.ncbi.nlm.nih.gov/?term={g}+AND+%22breast+cancer%22+AND+subtype",
            "protein_atlas": f"https://www.proteinatlas.org/search/{g}"}


def ranking(key: str | None = None, top: int = 100) -> list[dict]:
    key = shap_service.resolve_model(key)
    g = shap_service.global_importance(key, top=top)
    m = state.store().json(f"metrics/{key}.json")
    cohort = state.get_cohort(get_pre_params())
    Xtr, Xte, ytr, yte = make_split(cohort, m["signature"]["test_size"])
    classes = g["classes"]

    # F-test across all genes that survive the (training-only) filter -> BH q-values
    pipe = state.get_model(key)
    pool = list(pipe[:2].get_feature_names_out(list(pipe.feature_names_in_)))
    Ftr, ptr = f_classif(Xtr[pool].to_numpy(), ytr.values)
    qtr = _bh(np.nan_to_num(ptr, nan=1.0))
    pos = {n: i for i, n in enumerate(pool)}
    genes = [f["gene"] for f in g["features"]]
    Fte, pte = f_classif(Xte[genes].to_numpy(), yte.values)
    ann = _annotations()
    # "Supports subtype c": mean SHAP toward c over held-out samples whose true label is c.
    z = np.load(state.store().shap / f"{key}.npz", allow_pickle=False)
    zn = {n: i for i, n in enumerate(z["names"])}
    zcls = [str(c) for c in z["classes"]]
    lab = cohort.y.loc[[str(i) for i in z["ids"]]].values
    rows = []
    for r, (f, j) in enumerate(zip(g["features"], range(len(genes))), start=1):
        gene = f["gene"]
        i = pos[gene]
        sv_g = z["sv"][:, zn[gene], :]
        support = {c: float(sv_g[lab == c, zcls.index(c)].mean()) if (lab == c).any() else float("nan") for c in zcls}
        shap_cls = max((c for c in support if np.isfinite(support[c])), key=support.get)
        mean_expr = {c: float(Xtr[gene].values[ytr.values == c].mean()) for c in classes}
        top_cls = max(mean_expr, key=mean_expr.get)             # subtype with the highest mean expression
        in_c = (ytr.values == shap_cls)
        diff = float(Xtr[gene].values[in_c].mean() - Xtr[gene].values[~in_c].mean())
        rows.append({
            "rank": r, "gene": gene, "subtype": top_cls, "importance": f["importance"], "importance_per_class": f["per_class"], "support_per_class": support,
            "f_statistic": float(Ftr[i]), "p_value": float(ptr[i]), "q_value": float(qtr[i]),
            "test_p_value": float(pte[j]) if np.isfinite(pte[j]) else None,
            "shap_subtype": shap_cls,
            "direction": f"{'higher' if diff > 0 else 'lower'} in {shap_cls} than other subtypes (mean log2 diff {diff:+.2f})",
            "mean_expression": mean_expr,
            "function": ann.get(gene), "links": links(gene), "model": g["model"], "shap_approximate": g["approximate"],
        })
    return rows


def to_csv(rows: list[dict]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["rank", "gene", "highest_expression_subtype", "shap_supported_subtype", "shap_importance", "f_statistic", "p_value", "q_value", "test_p_value", "direction", "function"])
    for r in rows:
        w.writerow([r["rank"], r["gene"], r["subtype"], r["shap_subtype"], f"{r['importance']:.6g}", f"{r['f_statistic']:.6g}", f"{r['p_value']:.3g}",
                    f"{r['q_value']:.3g}", "" if r["test_p_value"] is None else f"{r['test_p_value']:.3g}", r["direction"], r["function"] or ""])
    return buf.getvalue()
