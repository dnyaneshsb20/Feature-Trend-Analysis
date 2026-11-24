# D:\Feature Work\Feature Trend Analysis\backend\main.py
# Reload trigger
"""
FEATURE TREND ANALYSIS API SERVER
Clean, standalone FastAPI service for Automotive Feature Trend & Competitor Benchmarking Intelligence.
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, Dict, Any, List

# Import modular calculation functions
from feature_model_wise import (
    get_available_models,
    get_categories_for_model,
    compute_model_progression
)
from feature_segment_wise import (
    get_available_segments,
    get_feature_categories,
    compute_segment_trends
)
from price_model_wise import (
    get_available_price_models,
    compute_model_price_progression
)
from price_segment_wise import (
    get_available_price_segments,
    compute_segment_price_trends
)
from common import get_historical_db_connection

app = FastAPI(
    title="Feature Trend Analysis API",
    description="Automotive Feature Trend & Competitor Benchmarking Intelligence Platform",
    version="1.0.0"
)

# Enable CORS for frontend applications
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Request Schemas ---

class ModelsRequest(BaseModel):
    company: Optional[str] = "TATA"
    vehicle_type: Optional[str] = "ICE"


class CategoriesRequest(BaseModel):
    model_name: Optional[str] = None
    segment: Optional[str] = None
    company: Optional[str] = "TATA"
    vehicle_type: Optional[str] = "ICE"


class ModelDataRequest(BaseModel):
    model_name: str
    company: Optional[str] = "TATA"
    vehicle_type: Optional[str] = "ICE"
    category: Optional[str] = None
    variant_filter: Optional[Dict[str, Any]] = None


class SegmentsRequest(BaseModel):
    vehicle_type: Optional[str] = "ICE"


class SegmentDataRequest(BaseModel):
    segment: Optional[str] = None
    segment_name: Optional[str] = None
    segment_id: Optional[int] = None
    vehicle_type: Optional[str] = "ICE"
    category: Optional[str] = None
    variant_filter: Optional[Dict[str, Any]] = None


class PriceModelsRequest(BaseModel):
    company: Optional[str] = "TATA"
    vehicle_type: Optional[str] = "ICE"


class PriceModelDataRequest(BaseModel):
    model_name: str
    company: Optional[str] = "TATA"
    vehicle_type: Optional[str] = "ICE"
    fuel: Optional[str] = None
    transmission: Optional[str] = None


class PriceSegmentsRequest(BaseModel):
    vehicle_type: Optional[str] = "ICE"


class PriceSegmentDataRequest(BaseModel):
    segment: Optional[str] = None
    segment_name: Optional[str] = None
    vehicle_type: Optional[str] = "ICE"
    fuel_type: Optional[str] = "All"
    transmission: Optional[str] = "All"


# --- API Routes ---

@app.get("/")
def health_check():
    """Health check endpoint."""
    return {
        "status": "online",
        "service": "Feature Trend Analysis API",
        "version": "1.0.0"
    }


@app.post("/feature-trends/models")
def api_get_models(req: Optional[ModelsRequest] = None):
    """
    Returns available OEM vehicle models with generation counts,
    total variant counts, and active segments.
    """
    try:
        company = req.company if req and req.company else "TATA"
        vehicle_type = req.vehicle_type if req and req.vehicle_type else "ICE"
        models = get_available_models(company=company, vehicle_type=vehicle_type)
        return {
            "status": "success",
            "company": company,
            "vehicle_type": vehicle_type,
            "models": models
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/feature-trends/categories")
def api_get_categories(req: Optional[CategoriesRequest] = None):
    """
    Returns feature categories applicable to the selected model or segment.
    """
    try:
        vehicle_type = req.vehicle_type if req and req.vehicle_type else "ICE"
        model_name = req.model_name if req else None
        segment = req.segment if req else None

        if model_name:
            company = req.company if req and req.company else "TATA"
            categories = get_categories_for_model(
                model_name=model_name,
                company=company,
                vehicle_type=vehicle_type
            )
            return {
                "status": "success",
                "model_name": model_name,
                "categories": categories
            }
        else:
            categories = get_feature_categories(vehicle_type=vehicle_type, segment=segment)
            return {
                "status": "success",
                "segment": segment,
                "vehicle_type": vehicle_type,
                "categories": categories
            }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/feature-trends/model-data")
def api_get_model_data(req: ModelDataRequest):
    """
    Core Model-Wise Progression & Competitor Benchmarking Endpoint:
    Returns generation-by-generation adoption rates, head-to-head competitor matrices,
    peer averages, advantage deltas, and multi-brand timeline series.
    """
    try:
        result = compute_model_progression(
            model_name=req.model_name,
            company=req.company,
            vehicle_type=req.vehicle_type,
            category_filter=req.category,
            variant_name_filter=req.variant_filter
        )
        if "error" in result:
            return {"status": "error", "message": result["error"], "data": result}
        return {
            "status": "success",
            "data": result
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/feature-trends/segments")
def api_get_segments(req: Optional[SegmentsRequest] = None):
    """
    Returns available market segments for segment-level analysis.
    """
    try:
        v_type = req.vehicle_type if req and req.vehicle_type else "ICE"
        segments = get_available_segments(vehicle_type=v_type)
        return {
            "status": "success",
            "segments": segments
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/feature-trends/data")
def api_get_segment_data(req: SegmentDataRequest):
    """
    Returns macro segment-level feature trend progression.
    """
    try:
        seg_name = req.segment or req.segment_name
        if not seg_name:
            raise HTTPException(status_code=400, detail="segment or segment_name is required")
        result = compute_segment_trends(
            segment_name=seg_name,
            vehicle_type=req.vehicle_type or "ICE",
            category_filter=req.category
        )
        if "error" in result:
            return {"status": "error", "message": result["error"], "data": result}
        return {
            "status": "success",
            "data": result
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# PRICE TREND ANALYSIS ENDPOINTS
# ============================================================================

@app.post("/price-trends/models")
def api_get_price_models(req: Optional[PriceModelsRequest] = None):
    """
    Returns available models with price range metrics and generation counts.
    """
    try:
        company = req.company if req and req.company else "TATA"
        vehicle_type = req.vehicle_type if req and req.vehicle_type else "ICE"
        models = get_available_price_models(company=company, vehicle_type=vehicle_type)
        return {
            "status": "success",
            "company": company,
            "vehicle_type": vehicle_type,
            "models": models
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/price-trends/model-data")
def api_get_price_model_data(req: PriceModelDataRequest):
    """
    Returns generational price trajectories, current showroom variant ladder,
    competitor head-to-head benchmarking, and inflation context.
    """
    try:
        result = compute_model_price_progression(
            model_name=req.model_name,
            company=req.company or "TATA",
            vehicle_type=req.vehicle_type or "ICE",
            fuel_filter=req.fuel,
            transmission_filter=req.transmission
        )
        if "error" in result:
            return {"status": "error", "message": result["error"], "data": result}
        return {
            "status": "success",
            "data": result
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/price-trends/segments")
def api_get_price_segments(req: Optional[PriceSegmentsRequest] = None):
    """
    Returns available vehicle segments with overall price bounds.
    """
    try:
        v_type = req.vehicle_type if req and req.vehicle_type else "ICE"
        segments = get_available_price_segments(vehicle_type=v_type)
        return {
            "status": "success",
            "segments": segments
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/price-trends/segment-data")
def api_get_price_segment_data(req: PriceSegmentDataRequest):
    """
    Returns macro segment price bands, brand positioning spectrum,
    historical price band evolution, value density index, and upcoming disruption radar.
    """
    try:
        seg_name = req.segment or req.segment_name
        if not seg_name:
            raise HTTPException(status_code=400, detail="segment or segment_name is required")
        result = compute_segment_price_trends(
            segment_name=seg_name,
            vehicle_type=req.vehicle_type or "ICE",
            fuel_type=req.fuel_type or "All",
            transmission=req.transmission or "All"
        )
        if "error" in result:
            return {"status": "error", "message": result["error"], "data": result}
        return {
            "status": "success",
            "data": result
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# Updated transmission filtering support
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
