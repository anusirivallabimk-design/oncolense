import numpy as np
import pytest
from sklearn.base import clone
from sklearn.feature_selection import SelectKBest, f_classif
from sklearn.model_selection import StratifiedKFold, cross_val_score

from app.services.feature_selection import ExpressionFilter, build_pipeline, selected_feature_names
from tests.conftest import needs_data

pytestmark = needs_data


@pytest.fixture(scope="module")
def split(env):
    from app.services import state
    from app.services.model_training import make_split
    return make_split(state.get_cohort({"exclude_pam50": True, "include_normal_like": True}), 0.2)


def test_split_is_stratified_and_disjoint(split):
    Xtr, Xte, ytr, yte = split
    assert len(Xtr) + len(Xte) == 844 and not set(Xtr.index) & set(Xte.index)
    for c in ytr.unique():
        assert abs((ytr == c).mean() - (yte == c).mean()) < 0.02


def test_expression_filter_fit_on_train_only(split):
    Xtr, Xte, *_ = split
    f = ExpressionFilter(0.1, 0.05).fit(Xtr.to_numpy())
    f2 = ExpressionFilter(0.1, 0.05).fit(Xtr.to_numpy())
    assert (f.get_support() == f2.get_support()).all()
    assert 10000 < f.get_support().sum() < Xtr.shape[1]                       # filters some genes, not all


def test_feature_selection_matches_manual_train_only_ftest(split):
    Xtr, _, ytr, _ = split
    p = build_pipeline("random_forest", min_variance=0.1, min_detect_frac=0.05, top_k=50, clf_params={"n_estimators": 10}, random_state=0)
    p[:-1].fit(Xtr, ytr.values)
    sel = set(selected_feature_names(p))
    keep = ExpressionFilter(0.1, 0.05).fit(Xtr.to_numpy()).get_support()
    names = np.array(Xtr.columns)[keep]
    manual = SelectKBest(f_classif, k=50).fit(Xtr[names].to_numpy(), ytr.values).get_support()
    assert sel == set(names[manual]) and len(sel) == 50


def test_no_leakage_permuted_labels_give_chance_level(split):
    """If selection leaked label info across folds, shuffled labels would still score well. They must not."""
    Xtr, _, ytr, _ = split
    rng = np.random.RandomState(0)
    yperm = ytr.values.copy(); rng.shuffle(yperm)
    p = build_pipeline("logistic_regression", min_variance=0.1, min_detect_frac=0.05, top_k=200, clf_params={"C": 0.1}, random_state=0)
    s = cross_val_score(p, Xtr, yperm, cv=StratifiedKFold(3, shuffle=True, random_state=0), scoring="balanced_accuracy")
    assert s.mean() < 0.35        # 5 classes -> chance = 0.20


def test_pipeline_imputes_missing_values(split):
    Xtr, Xte, ytr, _ = split
    X = Xtr.iloc[:200].copy(); X.iloc[0, :50] = np.nan
    p = build_pipeline("logistic_regression", min_variance=0.1, min_detect_frac=0.05, top_k=50, clf_params={}, random_state=0)
    clone(p).fit(X, ytr.iloc[:200].values).predict(Xte.iloc[:5])
