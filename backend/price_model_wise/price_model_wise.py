# backend/price_model_wise/price_model_wise.py
"""
MODEL-WISE PRICE PROGRESSION MAIN ORCHESTRATOR
Entry point for Model-Wise Price Trend Analysis.
"""

from typing import Dict, List, Any, Optional

try:
    from .model_price_progression import (
        get_available_price_models,
        compute_model_price_progression,
        _parse_variant_attributes,
        TATA_RIVALS_MAP
    )
except (ImportError, ValueError):
    from model_price_progression import (
        get_available_price_models,
        compute_model_price_progression,
        _parse_variant_attributes,
        TATA_RIVALS_MAP
    )
