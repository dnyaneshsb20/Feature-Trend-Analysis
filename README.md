# Feature Trend Analysis & Competitor Benchmarking Platform

A self-contained, standalone intelligence platform for automotive feature trends, generation-by-generation adoption trajectories, and head-to-head competitor comparisons.

## 📁 Directory Architecture

```
D:\Feature Work\Feature Trend Analysis\
├── Database\
│   └── car_scrapping_export.db     # Dedicated SQLite database containing all OEM models, variants & features
├── backend\
│   ├── main.py                     # Clean, standalone FastAPI API router & endpoints
│   ├── model_wise.py               # Model-wise progression & competitor head-to-head benchmarking
│   ├── segment_wise.py             # Macro segment-wise adoption & democratization analytics
│   ├── common.py                   # Canonical taxonomy, feature alias mappings, DB connection
│   ├── requirements.txt            # Python dependencies (fastapi, uvicorn, pydantic)
│   └── start_backend.bat           # One-click backend startup script (http://127.0.0.1:8000)
├── frontend\
│   ├── src\
│   │   ├── components\
│   │   │   ├── FeatureTrendAnalysis.tsx   # Primary view toggle (Model-Wise vs Segment-Wise)
│   │   │   ├── ModelWiseProgression.tsx   # Executive scorecard, multi-brand chart, competitor matrix
│   │   │   ├── SegmentWiseProgression.tsx # Industry diffusion, price ladders, segment analytics
│   │   │   ├── BrandIntelligence.ts      # API base URL & in-memory caching layer
│   │   │   └── Spinner.tsx                # Loading spinner
│   │   ├── App.tsx                        # Tata Motors branding header, ICE/EV vehicle toggle
│   │   ├── main.tsx                       # React root entry
│   │   └── index.css                      # Tailwind styling & animations
│   ├── package.json
│   ├── vite.config.ts
│   └── start_frontend.bat          # One-click frontend startup script (http://localhost:5173)
└── README.md
```

## 🚀 How to Run

### Step 1: Start Backend
Double-click `backend\start_backend.bat` or run:
```bash
cd backend
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```
API Documentation will be available at: http://127.0.0.1:8000/docs

### Step 2: Start Frontend
Double-click `frontend\start_frontend.bat` or run:
```bash
cd frontend
npm run dev
```
Open your browser at: http://localhost:5173
