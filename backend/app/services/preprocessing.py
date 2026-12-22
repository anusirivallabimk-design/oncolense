"""Cohort construction: sample matching, primary-tumour selection, label cleaning, structural gene cleanup.

Only label-free, data-independent operations happen here. Everything data-dependent (imputation,
expression filtering, feature selection, scaling) lives inside the sklearn Pipeline and is fitted on
training folds only (see feature_selection.py), which is what prevents leakage.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from app.core.errors import DatasetInvalidError

CLASS_ORDER = ["LumA", "LumB", "Basal", "HER2", "Normal"]
LABEL_MAP = {"luma": "LumA", "lumb": "LumB", "basal": "Basal", "her2": "HER2", "normal": "Normal"}

# The 50 genes of the PAM50 classifier (Parker et al., J Clin Oncol 2009), HGNC symbols as used in UCSC Xena HiSeqV2.
PAM50_GENES = (
    "UBE2T BIRC5 NUF2 CDC6 CCNB1 TYMS MYBL2 CEP55 MELK NDC80 RRM2 UBE2C CENPF PTTG1 EXO1 ORC6L ANLN CCNE1 "
    "CDC20 MKI67 KIF2C ACTR3B MYC EGFR KRT5 PHGDH CDH3 MIA KRT17 FOXC1 SFRP1 KRT14 ESR1 SLC39A6 BAG1 MAPT "
    "PGR CXXC5 MLPH BCL2 MDM2 NAT1 FOXA1 BLVRA MMP11 GPR160 FGFR4 GRB7 TMEM45B ERBB2"
).split()
assert len(PAM50_GENES) == 50 and len(set(PAM50_GENES)) == 50


@dataclass
class Cohort:
    X: pd.DataFrame                    # samples x genes (float32)
    y: pd.Series                       # canonical subtype labels
    meta: pd.DataFrame                 # sample_type, patient, raw_label
    classes: list[str]
    stages: list[dict] = field(default_factory=list)
    report: dict = field(default_factory=dict)


def primary_tumour_mask(clin: pd.DataFrame) -> pd.Series:
    if "sample_type" in clin.columns:
        return clin["sample_type"].eq("Primary Tumor")
    code = clin.index.to_series().str.extract(r"^TCGA-\w+-\w+-(\d{2})")[0]
    return code.eq("01")


def build_cohort(expr: pd.DataFrame, clin: pd.DataFrame, *, label_col: str,
                 include_normal_like: bool = True, exclude_pam50: bool = True,
                 max_sample_nan_frac: float = 0.2) -> Cohort:
    if label_col not in clin.columns:
        raise DatasetInvalidError(f"Label column '{label_col}' missing from clinical matrix; refusing to invent labels.")
    stages: list[dict] = []

    def add(name: str, X: pd.DataFrame, detail: str) -> None:
        stages.append({"name": name, "samples": int(X.shape[0]), "genes": int(X.shape[1]), "detail": detail})

    X = expr
    add("Expression matrix loaded", X, f"{X.shape[0]} samples x {X.shape[1]} genes, log2-scale RSEM (no re-transform)")

    common = X.index.intersection(clin.index)
    X, c = X.loc[common], clin.loc[common]
    add("Matched with clinical matrix", X, f"{len(common)} sample IDs shared; {len(expr) - len(common)} expression-only dropped")

    prim = primary_tumour_mask(c)
    types = c["sample_type"].value_counts().to_dict() if "sample_type" in c.columns else {}
    removed_types = {k: v for k, v in types.items() if k != "Primary Tumor"}
    X, c = X.loc[prim[prim].index], c.loc[prim[prim].index]
    add("Primary tumours only", X, f"removed non-primary samples: {removed_types or 'none'} (e.g. solid normal tissue would corrupt 'Normal' labels)")

    raw_label = c[label_col]
    has = raw_label.notna()
    X, c, raw_label = X.loc[has[has].index], c.loc[has[has].index], raw_label[has]
    add("Valid PAM50 label present", X, f"{int((~has).sum())} primary tumours without {label_col} removed")

    canon = raw_label.astype(str).str.strip().str.lower().map(LABEL_MAP)
    unknown = raw_label[canon.isna()].value_counts().to_dict()
    if unknown:
        keep = canon.notna()
        X, c, raw_label, canon = X.loc[keep[keep].index], c.loc[keep[keep].index], raw_label[keep], canon[keep]
        add("Unrecognised labels removed", X, f"{unknown}")

    patient = c["_PATIENT"] if "_PATIENT" in c.columns else pd.Series(c.index.str[:12], index=c.index)
    dup = patient.duplicated(keep="first")
    if dup.any():
        X, c, raw_label, canon, patient = (v.loc[dup[~dup].index] for v in (X, c, raw_label, canon, patient))
    add("Duplicate patients removed", X, f"{int(dup.sum())} additional samples from already-included patients dropped (prevents patient-level leakage)")

    if not include_normal_like:
        keep = canon.ne("Normal")
        n_drop = int((~keep).sum())
        X, c, raw_label, canon, patient = (v.loc[keep[keep].index] for v in (X, c, raw_label, canon, patient))
        add("Normal-like class excluded (user option)", X, f"{n_drop} samples removed")

    # ---- gene-level, label-free structural cleanup
    genes = list(X.columns)
    unmapped = [g for g in genes if g.startswith("?")]
    keep_g = [g for g in genes if not g.startswith("?")]
    X = X[keep_g]
    add("Unmapped gene IDs removed", X, f"{len(unmapped)} identifiers without gene symbol")

    removed_pam50: list[str] = []
    if exclude_pam50:
        removed_pam50 = [g for g in PAM50_GENES if g in X.columns]
        X = X.drop(columns=removed_pam50)
        add("PAM50 classifier genes excluded", X, f"{len(removed_pam50)}/50 genes removed to avoid circular prediction of a PAM50-derived label")
    else:
        stages.append({"name": "PAM50 genes retained", "samples": int(X.shape[0]), "genes": int(X.shape[1]),
                       "detail": "WARNING: label is derived from these genes; performance will be optimistic (circular)."})

    allnan = X.columns[X.isna().all()]
    if len(allnan):
        X = X.drop(columns=allnan)
    sample_nan = X.isna().mean(axis=1)
    bad = sample_nan > max_sample_nan_frac
    if bad.any():
        X = X.loc[~bad]
    n_missing = int(X.isna().sum().sum())
    add("Missing-value handling", X, f"{len(allnan)} all-NaN genes and {int(bad.sum())} samples with >{max_sample_nan_frac:.0%} NaN dropped; "
                                     f"{n_missing} remaining NaN will be median-imputed inside the training pipeline")

    y = canon.loc[X.index].astype(str)
    meta = pd.DataFrame({"sample_type": c.loc[X.index, "sample_type"] if "sample_type" in c.columns else "Primary Tumor",
                         "patient": patient.loc[X.index], "raw_label": raw_label.loc[X.index]})
    classes = [k for k in CLASS_ORDER if k in set(y)]
    if len(classes) < 2:
        raise DatasetInvalidError("Fewer than two subtype classes remain after cleaning.")
    report = {
        "n_samples": int(X.shape[0]), "n_genes": int(X.shape[1]),
        "class_counts": {k: int((y == k).sum()) for k in classes},
        "pam50_removed": removed_pam50, "unmapped_removed": len(unmapped), "missing_values_remaining": n_missing,
        "label_column": label_col, "label_mapping": {"Her2": "HER2 (display name)", "Normal": "Normal (PAM50 'Normal-like')"},
    }
    return Cohort(X=X.astype(np.float32), y=y, meta=meta, classes=classes, stages=stages, report=report)
