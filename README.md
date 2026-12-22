OncoLens — Explainable AI Genomics Workspace

A full-stack research application for breast cancer PAM50 molecular subtype classification, SHAP explainability, and candidate biomarker discovery.

Research Notice: OncoLens is an academic research tool. It is not a medical device and must not be used for clinical diagnosis or treatment decisions.
Features
Modern Login & Authentication
Overview Dashboard
Dataset Explorer
Genomic Preprocessing
Model Training Lab
Model Comparison
Cancer Subtype Prediction
SHAP Explainability Studio
Biomarker Discovery
Research Reports
About OncoLens
Technology Stack
React 19
TypeScript
Vite
Tailwind CSS
Python
FastAPI
SQLite
SHAP
Project Structure
text
ONCOLENS/
├── Frontend/
│   ├── public/
│   ├── src/
│   ├── package.json
│   └── README.md
├── backend/
│   ├── app/
│   ├── data/
│   └── requirements.txt
└── README.md

Quick Start
1. Start the Backend
powershell
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000


API: http://localhost:8000

Swagger documentation: http://localhost:8000/docs

2. Start the Frontend
powershell
cd Frontend
npm install
npm run dev


Open http://localhost:5173

Configure the API URL in your .env file:

env
VITE_API_BASE_URL=http://localhost:8000

Running Tests
powershell
python -m pytest backend/tests/test_auth.py -v

Research Disclaimer

OncoLens is intended for academic research and educational purposes only. It must not be used for clinical diagnosis or treatment decisions.