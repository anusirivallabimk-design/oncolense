# OncoLens — Explainable AI Genomics Workspace

A full-stack research application for **breast cancer PAM50 molecular subtype classification**, **SHAP explainability**, and **candidate biomarker discovery**, styled in a soft **white, light purple, baby pink, and light blue** pastel theme with custom 3D illustrations.

> **Research Notice:** OncoLens is an academic research tool. It is not a medical device and must not be used for clinical diagnosis or treatment decisions.

---

## Features

- **Modern Login & Authentication** (`/login`, `/signup`)
  - Sign In, Create Account, Remember Me, Show/Hide Password, Forgot & Reset Password
  - SQLite user store (`backend/data/oncolens_users.db`), salted PBKDF2-HMAC-SHA256 password hashing, and signed JWT access tokens
  - Pre-seeded Demo Researcher account:
    - **Email:** `researcher@oncolens.ai`
    - **Password:** `OncoLens@2026`
- **Overview Dashboard**: Sample/gene KPIs, subtype distribution chart, best model summary, session activity feed, and quick actions
- **Dataset Explorer**: Summary stats, dataset upload (`.tsv`, `.txt`, `.csv`, `.gz`), validation & re-validation, searchable sample browser, expression matrix preview, and PCA cohort scatter plot
- **Genomic Preprocessing**: Variance threshold, Top-K features, min detect fraction, test split size, PAM50 exclusion, Normal-like toggle, before/after stats, and full pipeline stages table
- **Model Training Lab**: Logistic Regression, SVM, and Random Forest with stratified CV, optional hyperparameter grid search, SHAP computation, progress bar, and live logs
- **Model Comparison**: Full metrics table (CV Macro-F1, Accuracy, Balanced Accuracy, Precision, Recall, Macro F1, ROC-AUC), grouped bar chart, confusion matrix heatmaps, and per-subtype breakdown
- **Cancer Subtype Prediction**: Sample picker and optional custom gene expression JSON input, predicted subtype, confidence, probability distribution, explanation text, and top contributing genes
- **SHAP Explainability Studio**: Global importance (total & per-class stacked bars), target-class selector, local positive/negative gene contributions, and server-rendered SHAP bar plot link
- **Biomarker Discovery**: Model selector, search/filter/sort, NCBI / GeneCards / PubMed links, and CSV export (client & server)
- **Research Reports**: Generate and download PDF research reports
- **About OncoLens**: Architecture, methodology, and disclaimer

---

## Quick Start

### 1. Start the Backend (FastAPI)

```powershell
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- API base URL: `http://localhost:8000`
- Interactive Swagger docs: `http://localhost:8000/docs`
- Optional: place TCGA-BRCA `HiSeqV2` and `clinicalMatrix` files in `backend/data/raw/` to run live preprocessing, training, SHAP, and predictions.

### 2. Start the Frontend (React + Vite)

```powershell
cd Frontend
npm install
npm run dev
```

- Open `http://localhost:5173`
- Click **Sign In** (or **Get Started**) and use the **Demo Researcher Account** button or create your own account.
- **Preview Mode** is enabled by default using the saved TCGA-BRCA run snapshot (`1,218` samples, `20,530` genes, `844` cohort samples, `5` subtypes). Toggle **Sample preview** off in the top bar once the backend has raw TCGA-BRCA files loaded.

---

## Running Tests

```powershell
python -m pytest backend/tests/test_auth.py -v
```
