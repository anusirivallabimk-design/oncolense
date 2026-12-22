"""Structural and scientific validation of the loaded dataset. Reports problems; never fabricates fixes."""
from __future__ import annotations

import numpy as np
import pandas as pd

from app.services.data_loader import TCGA_BARCODE


def _check(name: str, status: str, detail: str) -> dict:
    return {"name": name, "status": status, "detail": detail}  # status: pass | warn | fail


def describe_scale(values: np.ndarray) -> dict:
    vmin, vmax = float(np.nanmin(values)), float(np.nanmax(values))
    med = float(np.nanmedian(values))
    if vmin >= 0 and vmax <= 30:
        verdict = "log2-transformed (values within 0-30, no negatives); no further log transform applied"
        log_like = True
    elif vmax > 1000:
        verdict = "looks like raw/linear counts; a log2(x+1) transform would be required"
        log_like = False
    else:
        verdict = "scale ambiguous; inspect manually"
        log_like = False
    return {"min": vmin, "max": vmax, "median": med, "zero_fraction": float(np.mean(values == 0)),
            "negative_values": int(np.sum(values < 0)), "log_transformed": log_like, "verdict": verdict}


def validate_dataset(expr: pd.DataFrame, clin: pd.DataFrame, label_col: str) -> dict:
    checks: list[dict] = []
    errors: list[str] = []

    # ---- expression
    n_nan = int(expr.isna().sum().sum())
    dup_samples = int(expr.index.duplicated().sum())
    dup_genes = int(expr.columns.duplicated().sum())
    unmapped = int(sum(c.startswith("?") for c in expr.columns))
    scale = describe_scale(expr.to_numpy())
    barcodes_ok = float(np.mean([bool(TCGA_BARCODE.match(s)) for s in expr.index]))
    checks.append(_check("Expression orientation", "pass", f"{expr.shape[0]} samples x {expr.shape[1]} genes (rows=samples after transposing)"))
    checks.append(_check("TCGA sample barcodes", "pass" if barcodes_ok == 1 else "warn", f"{barcodes_ok:.0%} of sample IDs match TCGA barcode format"))
    checks.append(_check("Missing expression values", "pass" if n_nan == 0 else "warn", f"{n_nan} NaN values (imputed with training-set medians inside the model pipeline if any)"))
    checks.append(_check("Duplicate sample IDs", "pass" if dup_samples == 0 else "fail", f"{dup_samples} duplicated"))
    checks.append(_check("Duplicate gene IDs", "pass" if dup_genes == 0 else "fail", f"{dup_genes} duplicated"))
    checks.append(_check("Unmapped gene identifiers", "pass" if unmapped == 0 else "warn", f"{unmapped} genes named '?|<entrez>' (no symbol); excluded from modelling"))
    checks.append(_check("Expression scale", "pass" if scale["log_transformed"] else "warn", scale["verdict"]))
    if dup_samples:
        errors.append("Expression matrix contains duplicate sample IDs.")
    if dup_genes:
        errors.append("Expression matrix contains duplicate gene IDs.")

    # ---- clinical
    clin_dups = int(clin.index.duplicated().sum())
    checks.append(_check("Clinical duplicate sample IDs", "pass" if clin_dups == 0 else "fail", f"{clin_dups} duplicated"))
    if clin_dups:
        errors.append("Clinical matrix contains duplicate sample IDs.")

    # ---- label
    label_info: dict = {"column": label_col, "present": label_col in clin.columns}
    if label_col not in clin.columns:
        errors.append(
            f"Required label column '{label_col}' is missing from the clinical matrix. "
            "Use the clinical matrix 'BRCA_clinicalMatrix' from the UCSC Xena TCGA hub (path TCGA.BRCA.sampleMap/BRCA_clinicalMatrix), "
            "which carries PAM50Call_RNAseq. Labels will not be invented."
        )
        checks.append(_check("PAM50 label column", "fail", f"'{label_col}' not found"))
        label_info["distribution_all"] = {}
    else:
        lab = clin[label_col]
        label_info["non_null"] = int(lab.notna().sum())
        label_info["distribution_all"] = lab.value_counts(dropna=True).to_dict()
        checks.append(_check("PAM50 label column", "pass", f"'{label_col}' present with {int(lab.notna().sum())} non-null values"))

    # ---- matching
    common = expr.index.intersection(clin.index)
    matching = {
        "expression_samples": int(expr.shape[0]), "clinical_samples": int(clin.shape[0]), "matched": int(len(common)),
        "expression_only": int(expr.shape[0] - len(common)), "clinical_only": int(clin.shape[0] - len(common)),
    }
    if len(common) == 0:
        errors.append("No sample IDs are shared between expression and clinical files.")
        checks.append(_check("Sample ID matching", "fail", "0 matched"))
    else:
        checks.append(_check("Sample ID matching", "pass" if matching["expression_only"] == 0 else "warn",
                             f"{len(common)} matched; {matching['expression_only']} expression-only; {matching['clinical_only']} clinical-only"))
    if "sample_type" in clin.columns:
        matching["sample_types_matched"] = clin.loc[common, "sample_type"].value_counts().to_dict()

    return {
        "ok": not errors, "errors": errors,
        "warnings": [c["detail"] for c in checks if c["status"] == "warn"],
        "checks": checks,
        "expression": {"samples": int(expr.shape[0]), "genes": int(expr.shape[1]), "missing_values": n_nan,
                       "duplicate_samples": dup_samples, "duplicate_genes": dup_genes, "unmapped_genes": unmapped, "scale": scale},
        "clinical": {"samples": int(clin.shape[0]), "columns": int(clin.shape[1])},
        "label": label_info, "matching": matching,
    }
