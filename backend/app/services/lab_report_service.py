"""Lab report image analyzer and conversational SHAP voice assistant.

Combines uploaded/camera lab report images (metadata + optional OCR if pytesseract is installed
+ pasted/editable text) with the real trained TCGA-BRCA SHAP values and biomarker rankings.
"""
from __future__ import annotations

import io
import re

from PIL import Image, ImageStat

from app.core.errors import BadRequestError, NotReadyError
from app.services import biomarker_service, shap_service, state

# Well-known clinical IHC / breast cancer panel terms mapped to readable explanations
CLINICAL_MARKERS: dict[str, str] = {
    "ESR1": "Estrogen receptor alpha (ER); typically elevated in Luminal A and Luminal B breast cancers.",
    "ER": "Estrogen receptor status; positive ER expression is strongly associated with Luminal subtypes (LumA/LumB).",
    "PGR": "Progesterone receptor (PR); higher PR expression often points toward Luminal A biology.",
    "PR": "Progesterone receptor status; co-expressed with ER in hormone-receptor-positive luminal tumours.",
    "ERBB2": "HER2 receptor tyrosine kinase gene; amplification or overexpression characterizes the HER2-enriched subtype.",
    "HER2": "Human epidermal growth factor receptor 2; positivity defines HER2-enriched classification.",
    "MKI67": "Ki-67 proliferation marker; higher values help distinguish more proliferative LumB/Basal tumours from LumA.",
    "KI67": "Ki-67 proliferation index; elevated levels suggest faster cell division.",
    "KI-67": "Ki-67 proliferation index; elevated levels suggest faster cell division.",
    "BRCA1": "Tumour suppressor gene involved in DNA repair; mutations are often enriched in Basal-like/triple-negative cancers.",
    "BRCA2": "DNA repair tumour suppressor gene associated with hereditary breast cancer risk.",
    "TRIPLE NEGATIVE": "ER-negative, PR-negative, and HER2-negative profile; closely overlaps with the Basal-like molecular subtype.",
    "TNBC": "Triple-negative breast cancer; frequently overlaps with Basal-like expression signatures.",
    "FOXA1": "Pioneer transcription factor closely correlated with ER-positive Luminal subtypes.",
    "GATA3": "Luminal differentiation transcription factor frequently high in LumA/LumB tumours.",
    "KRT5": "Basal cytokeratin marker often enriched in Basal-like breast cancer.",
    "KRT6B": "Basal epithelial keratin; one of the top SHAP-ranked predictive genes in your trained model.",
    "CRYAB": "Alpha-B crystallin stress chaperone; a top SHAP driver distinguishing Basal/Normal-like profiles.",
    "EZH2": "Polycomb histone methyltransferase linked to proliferation and aggressive subtypes.",
    "PTX3": "Pentraxin innate immunity protein contributing strongly to SHAP subtype separation.",
    "PPP1R14C": "Phosphatase regulatory subunit strongly ranked by SHAP across LumB and Basal tumours.",
    "BBOX1": "Gamma-butyrobetaine hydroxylase; strongly ranked SHAP feature across PAM50 classes.",
    "GINS1": "DNA replication complex subunit linked to proliferative tumour activity.",
    "KLK6": "Kallikrein-related peptidase 6; top SHAP marker in the trained model.",
    "CA12": "Carbonic anhydrase XII; typically higher in ER-positive LumA tumours.",
    "GREB1": "Estrogen-responsive gene strongly associated with Luminal A subtype.",
    "PTPRT": "Protein tyrosine phosphatase receptor T; higher in LumA profiles.",
}

SUBTYPE_NOTES: dict[str, str] = {
    "LumA": "Luminal A is typically hormone-receptor positive (ER/PR+), HER2-negative, with lower proliferation markers.",
    "LumB": "Luminal B is typically hormone-receptor positive with higher proliferation (Ki-67/EZH2) than Luminal A.",
    "Basal": "Basal-like often overlaps with triple-negative breast cancer (ER-, PR-, HER2-) and shows high basal cytokeratin expression.",
    "HER2": "HER2-enriched shows elevated HER2/ERBB2 pathway signaling and distinct transcriptional activity.",
    "Normal": "Normal-like shares expression patterns with normal breast tissue; note this class has a small cohort size (n=23).",
}


def _try_ocr(img: Image.Image) -> tuple[str, bool]:
    """Run pytesseract OCR only if installed and Tesseract binary is available."""
    try:
        import pytesseract  # type: ignore

        text = pytesseract.image_to_string(img)
        return (text or "").strip(), True
    except Exception:
        return "", False


def _image_stats(img: Image.Image) -> dict:
    rgb = img.convert("RGB")
    gray = rgb.convert("L")
    stat = ImageStat.Stat(gray)
    mean_b = float(stat.mean[0])
    std_c = float(stat.stddev[0])
    quality = "good" if (mean_b > 95 and std_c > 30 and img.width >= 300) else "moderate"
    return {
        "width": img.width,
        "height": img.height,
        "mode": img.mode,
        "mean_brightness": round(mean_b, 1),
        "contrast": round(std_c, 1),
        "quality": quality,
    }


def _load_shap_lookup(model_key: str | None) -> tuple[str, dict[str, dict], list[dict]]:
    try:
        key = shap_service.resolve_model(model_key)
        glob = shap_service.global_importance(key, top=100)
        lookup = {f["gene"].upper(): f for f in glob["features"]}
        bio_rows = biomarker_service.ranking(key, top=50)
        bio_map = {r["gene"].upper(): r for r in bio_rows}
        for g, f in lookup.items():
            if g in bio_map:
                lookup[g] = {**f, "subtype": bio_map[g]["subtype"], "direction": bio_map[g]["direction"]}
        return glob["model"], lookup, glob["features"][:8]
    except NotReadyError:
        return "Model not trained yet", {}, []


def analyze_lab_report(image_bytes: bytes | None, filename: str | None, text: str = "", model: str | None = None) -> dict:
    img_info = None
    ocr_text = ""
    ocr_used = False

    if image_bytes:
        if len(image_bytes) > 15 * 1024 * 1024:
            raise BadRequestError("Image file exceeds the 15 MB limit.")
        try:
            img = Image.open(io.BytesIO(image_bytes))
            img_info = _image_stats(img)
            ocr_text, ocr_used = _try_ocr(img)
        except Exception:
            raise BadRequestError("Uploaded file could not be read as a valid image (use PNG, JPG, or WEBP).")

    combined = "\n".join(x for x in [ocr_text, text.strip()] if x).strip()
    upper = combined.upper()
    model_name, shap_lookup, top_global = _load_shap_lookup(model)

    findings: list[dict] = []
    seen: set[str] = set()

    # Check clinical marker terms
    for term, desc in CLINICAL_MARKERS.items():
        pat = r"(?<![A-Z0-9])" + re.escape(term) + r"(?![A-Z0-9])"
        if re.search(pat, upper) and term not in seen:
            seen.add(term)
            sh = shap_lookup.get(term)
            # Extract nearby +/- or percentage clue
            snippet_m = re.search(pat + r"[\s:=]{0,6}([+\-]|positive|negative|pos|neg|high|low|\d{1,3}\s*%?)", upper)
            detected_val = snippet_m.group(1).strip() if snippet_m else None
            findings.append({
                "marker": term,
                "detected_value": detected_val,
                "shap_importance": round(float(sh["importance"]), 4) if sh else None,
                "subtype_hint": sh.get("subtype") if sh else None,
                "explanation": desc,
            })

    # Check any additional gene symbols from the top-100 SHAP list
    for gene_up, sh in list(shap_lookup.items())[:100]:
        if gene_up in seen or len(gene_up) < 3:
            continue
        pat = r"(?<![A-Z0-9])" + re.escape(gene_up) + r"(?![A-Z0-9])"
        if re.search(pat, upper):
            seen.add(gene_up)
            findings.append({
                "marker": sh["gene"],
                "detected_value": None,
                "shap_importance": round(float(sh["importance"]), 4),
                "subtype_hint": sh.get("subtype"),
                "explanation": sh.get("direction") or f"Top SHAP-ranked predictive gene in {model_name}.",
            })

    # Subtype hints mentioned in report text
    subtypes_mentioned = [s for s in SUBTYPE_NOTES if re.search(r"\b" + s.upper() + r"\b", upper)]

    if findings:
        top_names = ", ".join(f["marker"] for f in findings[:5])
        summary_lines = [
            f"I reviewed your lab report ({filename or 'snapshot'}) using {model_name} and matched {len(findings)} relevant marker(s): {top_names}.",
        ]
        for f in findings[:4]:
            extra = f" (value noted: {f['detected_value']})" if f["detected_value"] else ""
            imp = f" SHAP importance in your model is {f['shap_importance']:.3f}." if f["shap_importance"] is not None else ""
            summary_lines.append(f"{f['marker']}{extra}: {f['explanation']}{imp}")
        if subtypes_mentioned:
            summary_lines.append("Subtype term(s) referenced in the report: " + ", ".join(subtypes_mentioned) + ".")
    elif img_info and not combined:
        top_list = ", ".join(f["gene"] for f in top_global[:5])
        summary_lines = [
            f"I captured your lab report image ({img_info['width']}×{img_info['height']} px, quality: {img_info['quality']}).",
            "Automatic OCR text extraction is not installed on this server yet, so please paste or type the key gene or marker lines (for example: ER positive, HER2 negative, Ki-67 25%, EZH2 high) into the text box beside the image and click Analyze again.",
            f"For reference, your trained {model_name} currently relies most on these SHAP genes: {top_list}.",
        ]
    else:
        top_list = ", ".join(f["gene"] for f in top_global[:5])
        summary_lines = [
            f"I scanned your input against {model_name}, but did not detect standard breast cancer panel markers (such as ER, PR, HER2, Ki-67, ESR1, ERBB2, or top SHAP genes like {top_list}).",
            "Try including exact marker names or values from your lab sheet for a tailored SHAP explanation.",
        ]

    summary_lines.append("Note: This is an academic AI research explanation, not a medical diagnosis.")
    spoken = " ".join(summary_lines)

    return {
        "filename": filename or "camera_capture.jpg",
        "image_info": img_info,
        "ocr_used": ocr_used,
        "ocr_available": ocr_used,
        "extracted_text": combined,
        "model": model_name,
        "findings": findings,
        "subtypes_mentioned": subtypes_mentioned,
        "summary": "\n\n".join(summary_lines),
        "spoken_summary": spoken,
        "top_model_genes": [f["gene"] for f in top_global[:6]],
    }


def ask_shap(
    question: str,
    sample_id: str | None = None,
    model: str | None = None,
    lab_report_context: str | None = None,
    local_shap_context: dict | None = None,
) -> dict:
    """Answer a natural-language (voice or text) question using real SHAP & model data."""
    q = question.strip()
    ql = q.lower()
    model_name, shap_lookup, top_global = _load_shap_lookup(model)
    comp = state.store().json("comparison.json")

    facts: list[str] = []

    # 1. Check if asking about a specific subtype
    for st, note in SUBTYPE_NOTES.items():
        if st.lower() in ql:
            facts.append(f"{st}: {note}")

    # 2. Check if asking about a specific gene
    matched_genes = []
    for g_up, info in list(shap_lookup.items())[:100]:
        if len(g_up) >= 3 and re.search(r"\b" + re.escape(g_up.lower()) + r"\b", ql):
            matched_genes.append(info)
    for m_g in matched_genes[:4]:
        sub_txt = f" Its highest average expression is in {m_g.get('subtype')}." if m_g.get("subtype") else ""
        dir_txt = f" Direction: {m_g.get('direction')}." if m_g.get("direction") else ""
        facts.append(f"{m_g['gene']} has a global SHAP importance of {m_g['importance']:.3f} in {model_name}.{sub_txt}{dir_txt}")

    # Check clinical marker terms in question
    for term, desc in CLINICAL_MARKERS.items():
        if len(term) >= 3 and re.search(r"\b" + re.escape(term.lower()) + r"\b", ql) and not any(g["gene"].upper() == term for g in matched_genes):
            facts.append(f"{term}: {desc}")

    # 3. Check if asking about accuracy / best model / comparison
    if comp and any(w in ql for w in ("accuracy", "best model", "which model", "compare", "performance", "f1", "score", "auc")):
        bm = next((m for m in comp["models"] if m["key"] == comp["best_key"]), comp["models"][0])
        facts.append(
            f"Your best model is {bm['model']} with a cross-validated macro-F1 of {bm['cv_f1_macro']:.1%}, "
            f"held-out test accuracy of {bm['accuracy']:.1%}, test macro-F1 of {bm['f1']:.1%}, and ROC-AUC of {bm['roc_auc_ovr_macro']:.1%}."
        )

    # 4. Check if asking about current sample / local SHAP explanation
    if local_shap_context and local_shap_context.get("contributions"):
        contribs = local_shap_context["contributions"]
        pos = [c for c in contribs if c.get("value", 0) > 0][:3]
        neg = [c for c in contribs if c.get("value", 0) < 0][:3]
        pred_cls = local_shap_context.get("class") or local_shap_context.get("predicted") or "the predicted subtype"
        if any(w in ql for w in ("sample", "why", "explain", "predict", "this", "push", "positive", "negative", "report", "result")):
            pos_s = ", ".join(f"{c['gene']} (+{c['value']:.3f})" for c in pos)
            neg_s = ", ".join(f"{c['gene']} ({c['value']:.3f})" for c in neg)
            msg = f"For this sample classified as {pred_cls}"
            if pos_s:
                msg += f", the strongest genes pushing toward it are {pos_s}"
            if neg_s:
                msg += f", while {neg_s} push against it"
            facts.append(msg + ".")

    # 5. Check if asking about lab report context
    if lab_report_context and any(w in ql for w in ("lab", "report", "image", "photo", "upload", "scan", "summary", "explain")):
        facts.append("From your uploaded lab report: " + lab_report_context.strip()[:380])

    # 6. Check if asking about SHAP itself or top genes
    if any(w in ql for w in ("what is shap", "how does shap", "meaning of shap")):
        facts.append(
            "SHAP stands for SHapley Additive exPlanations. It measures how much each individual gene pushes a model's prediction higher or lower compared to the average baseline sample."
        )
    if (not facts) or any(w in ql for w in ("top gene", "most important", "biomarker", "key gene", "main gene", "driver")):
        if top_global:
            top_s = ", ".join(f"{g['gene']} ({g['importance']:.3f})" for g in top_global[:5])
            facts.append(f"The top 5 most important genes in {model_name} by global SHAP value are: {top_s}.")

    answer = " ".join(facts[:4])
    if "research" not in answer.lower():
        answer += " Remember, OncoLens is an academic research assistant and not a medical diagnosis."

    return {
        "question": q,
        "answer": answer,
        "model": model_name,
        "facts": facts[:4],
    }
