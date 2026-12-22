"""PDF research report built exclusively from stored, real results.

Uses reportlab when installed; otherwise generates a styled multi-page PDF using
matplotlib's built-in PdfPages backend so reports ALWAYS work out of the box.
"""
from __future__ import annotations

import io
import re
from datetime import datetime, timezone

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.backends.backend_pdf import PdfPages  # noqa: E402
import numpy as np  # noqa: E402

from app.core.errors import DataNotFoundError, NotReadyError  # noqa: E402
from app.services import auth_service, biomarker_service, shap_service, state  # noqa: E402
from app.utils.serialization import read_json, write_json  # noqa: E402

ID_RE = re.compile(r"^report_\d{8}_\d{6}$")


def _cm_png(cm_, labels, title) -> io.BytesIO:
    arr = np.array(cm_)
    fig, ax = plt.subplots(figsize=(4.2, 3.6))
    try:
        import seaborn as sns  # type: ignore

        sns.heatmap(arr, annot=True, fmt="d", cmap="Purples", xticklabels=labels, yticklabels=labels, cbar=False, ax=ax)
    except ImportError:
        ax.imshow(arr, cmap="Purples")
        ax.set_xticks(range(len(labels)))
        ax.set_yticks(range(len(labels)))
        ax.set_xticklabels(labels)
        ax.set_yticklabels(labels)
        thresh = arr.max() / 2.0 if arr.size else 0
        for i in range(arr.shape[0]):
            for j in range(arr.shape[1]):
                ax.text(j, i, str(int(arr[i, j])), ha="center", va="center",
                        color="white" if arr[i, j] > thresh else "#1E1B4B", fontsize=8)
    ax.set_xlabel("Predicted")
    ax.set_ylabel("Actual")
    ax.set_title(title, fontsize=9)
    buf = io.BytesIO()
    fig.tight_layout()
    fig.savefig(buf, format="png", dpi=150)
    plt.close(fig)
    buf.seek(0)
    return buf


def _build_pdf_matplotlib(path, v, pre, comp, best, gi, bio, shap_plot_path) -> None:
    """Styled 3-page A4 research report rendered via matplotlib PdfPages."""
    with PdfPages(str(path)) as pdf:
        # ---- Page 1: Title, Dataset & Preprocessing ----
        fig = plt.figure(figsize=(8.27, 11.69), facecolor="#FFFFFF")
        ax = fig.add_axes([0, 0, 1, 1])
        ax.axis("off")

        # Pastel header banner
        ax.add_patch(plt.Rectangle((0, 0.87), 1, 0.13, color="#EDE9FE", transform=ax.transAxes))
        ax.add_patch(plt.Rectangle((0, 0.865), 1, 0.006, color="#9B7CF6", transform=ax.transAxes))
        ax.text(0.06, 0.945, "OncoLens Research Report", fontsize=22, fontweight="bold", color="#2E274D")
        ax.text(0.06, 0.912, "Explainable AI for breast cancer PAM50 subtype classification and candidate gene discovery",
                fontsize=9.5, style="italic", color="#5B4F82")
        ax.text(0.06, 0.885, f"Generated {datetime.now(timezone.utc):%Y-%m-%d %H:%M UTC}  |  Research use only — not a medical device or clinical diagnosis.",
                fontsize=8, fontweight="bold", color="#9D174D")

        ax.text(0.06, 0.825, "1. Dataset Summary", fontsize=13, fontweight="bold", color="#2E274D")
        ds_text = (
            f"UCSC Xena TCGA-BRCA (HiSeqV2 RNA-seq, log2 RSEM+1) with clinical matrix.\n"
            f"Expression matrix: {v['expression']['samples']:,} samples x {v['expression']['genes']:,} genes  |  "
            f"Clinical records: {v['clinical']['samples']:,}  |  Matched IDs: {v['matching']['matched']:,}\n"
            f"Target label column: {v['label']['column']}  |  Cohort classes: "
            + ", ".join(f"{k} ({val})" for k, val in pre["class_counts"].items())
        )
        ax.text(0.06, 0.765, ds_text, fontsize=8.8, color="#334155", linespacing=1.55)

        ax.text(0.06, 0.715, "2. Preprocessing Pipeline Stages", fontsize=13, fontweight="bold", color="#2E274D")
        rows = [[s["name"][:34], str(s["samples"]), str(s["genes"]), s["detail"][:68]] for s in pre["stages"]]
        tbl = ax.table(
            cellText=rows,
            colLabels=["Stage", "Samples", "Genes", "Detail"],
            colWidths=[0.27, 0.09, 0.08, 0.44],
            cellLoc="left",
            loc="center",
            bbox=[0.06, 0.24, 0.88, 0.45],
        )
        tbl.auto_set_font_size(False)
        tbl.set_fontsize(7.2)
        for (r, c), cell in tbl.get_celld().items():
            cell.set_edgecolor("#DDD6FE")
            if r == 0:
                cell.set_facecolor("#9B7CF6")
                cell.set_text_props(color="white", fontweight="bold")
            else:
                cell.set_facecolor("#FAF8FF" if r % 2 == 0 else "#FFFFFF")
                cell.set_text_props(color="#2E274D")

        ax.text(0.06, 0.14, f"Selected Features: {pre['after']['genes']} genes  |  Train/Test Split: {pre['split']['train']} train / {pre['split']['test']} held-out test",
                fontsize=9, fontweight="bold", color="#6D28D9")
        ax.text(0.06, 0.05, "Page 1 of 3  •  OncoLens Academic Genomics Platform", fontsize=7.5, color="#94A3B8")
        pdf.savefig(fig)
        plt.close(fig)

        # ---- Page 2: Model Comparison & Confusion Matrix ----
        fig = plt.figure(figsize=(8.27, 11.69), facecolor="#FFFFFF")
        ax = fig.add_axes([0, 0, 1, 1])
        ax.axis("off")
        ax.add_patch(plt.Rectangle((0, 0.93), 1, 0.07, color="#FDF2F8", transform=ax.transAxes))
        ax.add_patch(plt.Rectangle((0, 0.925), 1, 0.005, color="#F472B6", transform=ax.transAxes))
        ax.text(0.06, 0.955, "3. Model Comparison (Held-out Test Set)", fontsize=15, fontweight="bold", color="#2E274D")

        comp_rows = [
            [
                m["model"] + (" ★" if m["key"] == comp["best_key"] else ""),
                f"{m['cv_f1_macro']:.3f}",
                f"{m['accuracy']:.3f}",
                f"{m['balanced_accuracy']:.3f}",
                f"{m['f1']:.3f}",
                f"{m['f1_weighted']:.3f}",
                "n/a" if m["roc_auc_ovr_macro"] is None else f"{m['roc_auc_ovr_macro']:.3f}",
            ]
            for m in comp["models"]
        ]
        mtbl = ax.table(
            cellText=comp_rows,
            colLabels=["Model", "CV Macro-F1", "Accuracy", "Bal. Acc", "Macro F1", "Weighted F1", "ROC-AUC"],
            cellLoc="center",
            loc="center",
            bbox=[0.06, 0.75, 0.88, 0.14],
        )
        mtbl.auto_set_font_size(False)
        mtbl.set_fontsize(8)
        for (r, c), cell in mtbl.get_celld().items():
            cell.set_edgecolor("#FBCFE8")
            if r == 0:
                cell.set_facecolor("#9B7CF6")
                cell.set_text_props(color="white", fontweight="bold")
            else:
                cell.set_facecolor("#F5F3FF" if comp["models"][r - 1]["key"] == comp["best_key"] else "#FFFFFF")
                cell.set_text_props(color="#2E274D")

        ax.text(0.06, 0.715, f"★ Selected best model: {comp['best_model']}  —  {comp['selection_basis'][:115]}",
                fontsize=7.8, color="#475569")

        # Confusion Matrix subplot
        cm_arr = np.array(best["confusion_matrix"])
        labels = best["labels"]
        ax_cm = fig.add_axes([0.14, 0.36, 0.42, 0.31])
        ax_cm.imshow(cm_arr, cmap="Purples")
        ax_cm.set_xticks(range(len(labels)))
        ax_cm.set_yticks(range(len(labels)))
        ax_cm.set_xticklabels(labels, fontsize=8)
        ax_cm.set_yticklabels(labels, fontsize=8)
        ax_cm.set_xlabel("Predicted", fontsize=9)
        ax_cm.set_ylabel("Actual", fontsize=9)
        ax_cm.set_title(f"{best['model']} — Test Confusion Matrix", fontsize=10, fontweight="bold", color="#2E274D")
        thresh = cm_arr.max() / 2.0 if cm_arr.size else 0
        for i in range(cm_arr.shape[0]):
            for j in range(cm_arr.shape[1]):
                ax_cm.text(j, i, str(int(cm_arr[i, j])), ha="center", va="center",
                           color="white" if cm_arr[i, j] > thresh else "#2E274D", fontsize=8.5, fontweight="bold")

        # Per-class table
        ax.text(0.06, 0.30, f"Per-Subtype Test Performance ({best['model']})", fontsize=11, fontweight="bold", color="#2E274D")
        pc_rows = [
            [cls, f"{d['precision']:.2f}", f"{d['recall']:.2f}", f"{d['f1']:.2f}", str(d["support"])]
            for cls, d in best["per_class"].items()
        ]
        ptbl = ax.table(
            cellText=pc_rows,
            colLabels=["Subtype", "Precision", "Recall", "F1", "Support"],
            cellLoc="center",
            loc="center",
            bbox=[0.06, 0.11, 0.88, 0.17],
        )
        ptbl.auto_set_font_size(False)
        ptbl.set_fontsize(8)
        for (r, c), cell in ptbl.get_celld().items():
            cell.set_edgecolor("#BAE6FD")
            if r == 0:
                cell.set_facecolor("#60BDF8")
                cell.set_text_props(color="white", fontweight="bold")
            else:
                cell.set_facecolor("#F0F9FF" if r % 2 == 0 else "#FFFFFF")
                cell.set_text_props(color="#2E274D")

        ax.text(0.06, 0.05, "Page 2 of 3  •  OncoLens Academic Genomics Platform", fontsize=7.5, color="#94A3B8")
        pdf.savefig(fig)
        plt.close(fig)

        # ---- Page 3: SHAP & Biomarkers ----
        fig = plt.figure(figsize=(8.27, 11.69), facecolor="#FFFFFF")
        ax = fig.add_axes([0, 0, 1, 1])
        ax.axis("off")
        ax.add_patch(plt.Rectangle((0, 0.93), 1, 0.07, color="#F0F9FF", transform=ax.transAxes))
        ax.add_patch(plt.Rectangle((0, 0.925), 1, 0.005, color="#60BDF8", transform=ax.transAxes))
        ax.text(0.06, 0.955, "4. SHAP Explainability & Candidate Biomarkers", fontsize=15, fontweight="bold", color="#2E274D")

        if gi:
            ax.text(0.06, 0.895,
                    f"Explainer: {gi['explainer']} ({'approximate' if gi['approximate'] else 'exact'})  |  "
                    f"Samples explained: {gi['n_samples_explained']}  |  Units: {gi['units']}",
                    fontsize=8.2, color="#475569")

        if shap_plot_path and shap_plot_path.is_file():
            img = plt.imread(str(shap_plot_path))
            ax_img = fig.add_axes([0.15, 0.50, 0.70, 0.37])
            ax_img.imshow(img)
            ax_img.axis("off")

        ax.text(0.06, 0.465, "5. Top Candidate Predictive Genes (SHAP Ranking)", fontsize=11.5, fontweight="bold", color="#2E274D")
        bio_rows = [
            [
                str(r["rank"]),
                r["gene"],
                r["subtype"],
                f"{r['importance']:.3f}",
                f"{r['f_statistic']:.1f}",
                f"{r['q_value']:.1e}",
                "n/a" if r["test_p_value"] is None else f"{r['test_p_value']:.1e}",
            ]
            for r in bio[:15]
        ]
        btbl = ax.table(
            cellText=bio_rows,
            colLabels=["#", "Gene", "Subtype", "SHAP Imp.", "F-stat", "q (train)", "p (test)"],
            cellLoc="center",
            loc="center",
            bbox=[0.06, 0.14, 0.88, 0.31],
        )
        btbl.auto_set_font_size(False)
        btbl.set_fontsize(7.5)
        for (r, c), cell in btbl.get_celld().items():
            cell.set_edgecolor("#DDD6FE")
            if r == 0:
                cell.set_facecolor("#F472B6")
                cell.set_text_props(color="white", fontweight="bold")
            else:
                cell.set_facecolor("#FDF2F8" if r % 2 == 0 else "#FFFFFF")
                cell.set_text_props(color="#2E274D")

        ax.text(0.06, 0.085,
                "6. Limitations: PAM50 labels are derived from gene expression (50 PAM50 genes excluded, correlated genes remain).\n"
                "The Normal-like class is small (n=23). SHAP reflects model behaviour, not causal biology. Research use only.",
                fontsize=7.3, color="#64748B", linespacing=1.4)
        ax.text(0.06, 0.05, "Page 3 of 3  •  OncoLens Academic Genomics Platform", fontsize=7.5, color="#94A3B8")
        pdf.savefig(fig)
        plt.close(fig)


def generate_report(user: dict | None = None) -> dict:
    st = state.store()
    comp, pre = st.json("comparison.json"), st.json("preprocessing.json")
    if not comp or not pre:
        raise NotReadyError("Run preprocessing and train at least one model before generating a report.")
    raw = state.get_raw()
    best = next(m for m in comp["models"] if m["key"] == comp["best_key"])
    bio = biomarker_service.ranking(comp["best_key"], top=20)
    rid = "report_" + datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    path = st.reports / f"{rid}.pdf"
    gi = None
    try:
        gi = shap_service.global_importance(comp["best_key"], 1)
    except NotReadyError:
        pass
    shap_p = shap_service.plot_path(comp["best_key"], "bar", "light")

    # Use reportlab if installed, otherwise use built-in matplotlib PdfPages engine
    try:
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib.units import cm
        from reportlab.platypus import Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        def _tbl(data, widths=None, header=True):
            t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
            t.setStyle(TableStyle([
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), .25, colors.HexColor("#CBD5E1")),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#8B5CF6")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]))
            return t

        S = getSampleStyleSheet()
        v = raw.validation
        el = [
            Paragraph("OncoLens Research Report", S["Title"]),
            Paragraph("Explainable AI for breast cancer PAM50 subtype classification and candidate gene discovery", S["Italic"]),
            Paragraph(f"Generated {datetime.now(timezone.utc):%Y-%m-%d %H:%M UTC}. <b>Research use only. Not a medical device; not clinically validated.</b>", S["Normal"]),
            Spacer(1, .4 * cm), Paragraph("1. Dataset", S["Heading2"]),
            Paragraph(f"UCSC Xena TCGA-BRCA: HiSeqV2 RNA-seq (log2 RSEM+1) with clinical matrix. {v['expression']['samples']} expression samples x "
                      f"{v['expression']['genes']} genes; {v['clinical']['samples']} clinical records; {v['matching']['matched']} IDs matched. "
                      f"Label: {v['label']['column']}.", S["Normal"]),
            Paragraph("2. Preprocessing", S["Heading2"]),
            _tbl([["Stage", "Samples", "Genes", "Detail"]] + [[Paragraph(x["name"], S["BodyText"]), x["samples"], x["genes"], Paragraph(x["detail"], S["BodyText"])] for x in pre["stages"]],
                 [4.2 * cm, 1.6 * cm, 1.6 * cm, 9 * cm]),
            Spacer(1, .3 * cm), Paragraph("3. Model comparison (held-out test set)", S["Heading2"]),
            _tbl([["Model", "CV macro-F1", "Acc", "Bal. acc", "Macro F1", "Weighted F1", "ROC-AUC"]] +
                 [[m["model"] + (" *" if m["key"] == comp["best_key"] else ""), f"{m['cv_f1_macro']:.3f}", f"{m['accuracy']:.3f}", f"{m['balanced_accuracy']:.3f}",
                   f"{m['f1']:.3f}", f"{m['f1_weighted']:.3f}", "n/a" if m["roc_auc_ovr_macro"] is None else f"{m['roc_auc_ovr_macro']:.3f}"] for m in comp["models"]]),
            Paragraph(f"* Selected model: <b>{comp['best_model']}</b>. {comp['selection_basis']}", S["Normal"]), Spacer(1, .3 * cm),
            Image(_cm_png(best["confusion_matrix"], best["labels"], f"{best['model']}: test confusion matrix"), width=9 * cm, height=7.7 * cm),
            Paragraph("Per-subtype test performance of the selected model", S["Heading3"]),
            _tbl([["Subtype", "Precision", "Recall", "F1", "Support"]] + [[c, f"{d['precision']:.2f}", f"{d['recall']:.2f}", f"{d['f1']:.2f}", d["support"]] for c, d in best["per_class"].items()]),
            PageBreak(), Paragraph("4. SHAP explainability", S["Heading2"]),
        ]
        if gi:
            el.append(Paragraph(f"Explainer: {gi['explainer']} ({'approximate' if gi['approximate'] else 'exact'}); {gi['n_samples_explained']} held-out samples; units: {gi['units']}.", S["Normal"]))
        if shap_p.is_file():
            el.append(Image(str(shap_p), width=12 * cm, height=10.6 * cm))
        el += [
            Paragraph("5. Top candidate biomarkers (potential predictive genes)", S["Heading2"]),
            Paragraph(biomarker_service.DISCLAIMER, S["Italic"]),
            _tbl([["#", "Gene", "Subtype", "SHAP imp.", "F", "q (train)", "p (test)"]] +
                 [[r["rank"], r["gene"], r["subtype"], f"{r['importance']:.3f}", f"{r['f_statistic']:.1f}", f"{r['q_value']:.1e}",
                   "n/a" if r["test_p_value"] is None else f"{r['test_p_value']:.1e}"] for r in bio]),
            Paragraph("6. Limitations", S["Heading2"]),
            Paragraph("PAM50 labels are derived from gene expression; the 50 PAM50 genes were excluded from features, but correlated genes remain. "
                      "The Normal-like class is small and its metrics are unstable. SHAP importances describe model behaviour, not causal biology.", S["Normal"]),
        ]
        SimpleDocTemplate(str(path), pagesize=A4, leftMargin=1.8 * cm, rightMargin=1.8 * cm, topMargin=1.5 * cm, bottomMargin=1.5 * cm).build(el)
    except ImportError:
        _build_pdf_matplotlib(path, raw.validation, pre, comp, best, gi, bio, shap_p)

    meta = {
        "id": rid,
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "generated_by": user.get("name") if user else "Researcher",
        "summary": (
            f"Dataset: {pre['after']['samples']} labelled primary-tumour samples ({', '.join(f'{k} {v}' for k, v in pre['class_counts'].items())}); "
            f"{pre['after']['genes']} genes selected from {pre['before']['genes']}.\n"
            + "\n".join(f"{m['model']}: test macro-F1 {m['f1']:.3f}, balanced accuracy {m['balanced_accuracy']:.3f}, accuracy {m['accuracy']:.3f}" for m in comp["models"])
            + f"\nSelected model (by CV macro-F1): {comp['best_model']}.\nTop candidate genes: " + ", ".join(r["gene"] for r in bio[:8]) + "."
        ),
        "url": f"/api/reports/download/{rid}",
        "review_status": "pending",
        "review_notes": "",
        "reviewer_name": None,
        "reviewed_at": None,
    }
    write_json(st.reports / f"{rid}.json", meta)
    auth_service.log_activity("Generated PDF report", "reports", f"id={rid}, best_model={comp['best_model']}", user=user)
    return meta


def _attach_review(meta: dict, reviews: dict[str, dict]) -> dict:
    rv = reviews.get(meta["id"])
    return {
        **meta,
        "review_status": rv["status"] if rv else "pending",
        "review_notes": rv["notes"] if rv else "",
        "reviewer_name": rv["reviewer_name"] if rv else None,
        "reviewed_at": rv["updated_at"] if rv else None,
    }


def list_reports() -> list[dict]:
    st = state.store()
    reviews = auth_service.get_report_reviews()
    files = sorted(st.reports.glob("report_*.json"), reverse=True)
    return [_attach_review(read_json(f), reviews) for f in files]


def latest() -> dict:
    items = list_reports()
    if not items:
        raise DataNotFoundError("No report generated yet.")
    return items[0]


def pdf_path(rid: str):
    if not ID_RE.match(rid):
        raise DataNotFoundError("Report not found.")
    p = state.store().reports / f"{rid}.pdf"
    if not p.is_file():
        raise DataNotFoundError("Report not found.")
    return p
