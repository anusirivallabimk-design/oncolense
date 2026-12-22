"""Dataset discovery and loading. Never trusts file extensions: compression is sniffed from magic bytes."""
from __future__ import annotations

import gzip
import re
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

from app.core.config import Settings
from app.core.errors import DataNotFoundError, DatasetInvalidError

GZIP_MAGIC = b"\x1f\x8b"
TCGA_BARCODE = re.compile(r"^TCGA-[A-Z0-9]{2}-[A-Z0-9]{4}-\d{2}")


def is_gzip(path: Path) -> bool:
    with open(path, "rb") as f:
        return f.read(2) == GZIP_MAGIC


def open_text(path: Path):
    return gzip.open(path, "rt", encoding="utf-8") if is_gzip(path) else open(path, "rt", encoding="utf-8")


def _read_tsv(path: Path, **kw) -> pd.DataFrame:
    return pd.read_csv(path, sep="\t", compression="gzip" if is_gzip(path) else None, **kw)


@dataclass
class DatasetFiles:
    expression: Path | None
    clinical: Path | None

    def fingerprint(self) -> str:
        parts = []
        for p in (self.expression, self.clinical):
            parts.append(f"{p.name}:{p.stat().st_size}:{int(p.stat().st_mtime)}" if p else "missing")
        return "|".join(parts)


def discover_files(settings: Settings) -> DatasetFiles:
    raw = settings.raw_dir

    def pick(override: str | None, needle: str) -> Path | None:
        if override:
            p = (raw / Path(override).name)  # strip any directory component
            return p if p.is_file() else None
        cands = sorted(f for f in raw.iterdir() if f.is_file() and needle in f.name.lower())
        return cands[0] if cands else None

    return DatasetFiles(
        expression=pick(settings.expression_file, "hiseqv2"),
        clinical=pick(settings.clinical_file, "clinicalmatrix"),
    )


def detect_orientation(columns, index) -> str:
    """'genes_by_samples' (Xena default) or 'samples_by_genes', judged from TCGA barcodes."""
    col_hits = sum(bool(TCGA_BARCODE.match(str(c))) for c in list(columns)[:50])
    idx_hits = sum(bool(TCGA_BARCODE.match(str(i))) for i in list(index)[:50])
    if col_hits > idx_hits:
        return "genes_by_samples"
    if idx_hits > col_hits:
        return "samples_by_genes"
    raise DatasetInvalidError("Could not tell whether rows or columns are TCGA samples (no TCGA barcodes found).")


def read_expression(path: Path) -> tuple[pd.DataFrame, dict]:
    """Return (samples x genes float32 DataFrame, info about the original file layout)."""
    df = _read_tsv(path, index_col=0)
    orient = detect_orientation(df.columns, df.index)
    raw_shape = df.shape
    if orient == "genes_by_samples":
        df = df.T
    df = df.apply(pd.to_numeric, errors="coerce").astype(np.float32)
    df.index = df.index.astype(str)
    df.columns = df.columns.astype(str)
    df.index.name = "sample"
    return df, {"orientation_in_file": orient, "file_shape": list(raw_shape), "compressed": is_gzip(path)}


def read_clinical(path: Path) -> tuple[pd.DataFrame, dict]:
    df = _read_tsv(path, low_memory=False)
    id_col = "sampleID" if "sampleID" in df.columns else df.columns[0]
    df[id_col] = df[id_col].astype(str)
    df = df.set_index(id_col)
    df.index.name = "sampleID"
    return df, {"id_column": id_col, "file_shape": [df.shape[0], df.shape[1] + 1], "compressed": is_gzip(path)}


def load_raw(files: DatasetFiles):
    if files.expression is None:
        raise DataNotFoundError("Expression file (HiSeqV2) not found in the data/raw folder.")
    if files.clinical is None:
        raise DataNotFoundError("Clinical matrix file not found in the data/raw folder.")
    expr, einfo = read_expression(files.expression)
    clin, cinfo = read_clinical(files.clinical)
    return expr, clin, {"expression": einfo, "clinical": cinfo}
