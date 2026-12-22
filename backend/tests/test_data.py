import gzip

import numpy as np
import pandas as pd
import pytest

from app.core.errors import DatasetInvalidError
from app.services.data_loader import discover_files, is_gzip, read_clinical, read_expression
from app.services.data_validation import describe_scale, validate_dataset
from app.services.preprocessing import PAM50_GENES, build_cohort
from tests.conftest import needs_data


# ---------- error-path tests on tiny hand-made tables (not research data)
def _tiny(label=True, dup=False):
    ids = ["TCGA-AA-0001-01", "TCGA-AA-0002-01", "TCGA-AA-0003-01"]
    expr = pd.DataFrame(np.ones((3, 4), dtype=np.float32), index=ids, columns=list("ABCD"))
    cids = ids + (["TCGA-AA-0001-01"] if dup else [])
    clin = pd.DataFrame({"sample_type": ["Primary Tumor"] * len(cids)}, index=pd.Index(cids, name="sampleID"))
    if label:
        clin["PAM50Call_RNAseq"] = ["LumA", "Basal", None, "LumB"][: len(cids)]
    return expr, clin


def test_missing_label_column_is_reported_not_invented():
    expr, clin = _tiny(label=False)
    rep = validate_dataset(expr, clin, "PAM50Call_RNAseq")
    assert not rep["ok"] and any("PAM50Call_RNAseq" in e for e in rep["errors"])
    with pytest.raises(DatasetInvalidError):
        build_cohort(expr, clin, label_col="PAM50Call_RNAseq")


def test_duplicate_clinical_ids_flagged():
    expr, clin = _tiny(dup=True)
    assert not validate_dataset(expr, clin, "PAM50Call_RNAseq")["ok"]


def test_scale_detection():
    assert describe_scale(np.array([0, 3, 12.5]))["log_transformed"]
    assert not describe_scale(np.array([0, 5000, 200000.0]))["log_transformed"]


def test_gzip_is_sniffed_by_content_not_extension(tmp_path):
    plain = tmp_path / "fake.gz"                      # plain text with a .gz name (as in the user's clinical file)
    plain.write_text("sampleID\tPAM50Call_RNAseq\tx\nTCGA-AA-0001-01\tLumA\t1\n")
    real = tmp_path / "real.tsv"                      # gzip with a .tsv name
    real.write_bytes(gzip.compress(b"sampleID\tPAM50Call_RNAseq\tx\nTCGA-AA-0001-01\tLumA\t1\n"))
    assert not is_gzip(plain) and is_gzip(real)
    assert read_clinical(plain)[0].shape == (1, 2) and read_clinical(real)[0].shape == (1, 2)


# ---------- real data
@needs_data
def test_expression_loading_and_orientation(env):
    from app.core.config import get_settings
    f = discover_files(get_settings())
    expr, info = read_expression(f.expression)
    assert info["orientation_in_file"] == "genes_by_samples"
    assert expr.shape == (1218, 20530) and expr.index.is_unique and expr.columns.is_unique   # rows = samples after transpose
    assert expr.dtypes.eq(np.float32).all() and not expr.isna().any().any()
    assert expr.to_numpy().max() < 30                                                         # already log2 scale


@needs_data
def test_validation_of_real_dataset(env):
    from app.services import state
    v = state.get_raw().validation
    assert v["ok"] and v["label"]["present"]
    assert v["matching"]["matched"] == 1218 and v["matching"]["expression_only"] == 0
    assert v["expression"]["scale"]["log_transformed"]


@needs_data
def test_cohort_sample_matching_and_labels(env):
    from app.services import state
    c = state.get_cohort({"include_normal_like": True, "exclude_pam50": True})
    assert c.X.shape == (844, 20451) and c.X.index.equals(c.y.index) and c.X.index.is_unique
    assert c.meta["sample_type"].eq("Primary Tumor").all()                 # no solid-normal / metastatic samples
    assert c.report["class_counts"] == {"LumA": 421, "LumB": 192, "Basal": 141, "HER2": 67, "Normal": 23}
    assert not c.X.isna().any().any() and c.y.notna().all()
    assert all(not g.startswith("?") for g in c.X.columns)


@needs_data
def test_pam50_genes_excluded_and_optional(env):
    from app.services import state
    ex = state.get_cohort({"exclude_pam50": True, "include_normal_like": True})
    inc = state.get_cohort({"exclude_pam50": False, "include_normal_like": True})
    assert not set(PAM50_GENES) & set(ex.X.columns)
    assert set(PAM50_GENES) <= set(inc.X.columns)
    assert len(ex.report["pam50_removed"]) == 50


@needs_data
def test_normal_like_toggle(env):
    from app.services import state
    c = state.get_cohort({"exclude_pam50": True, "include_normal_like": False})
    assert "Normal" not in c.classes and c.X.shape[0] == 821
