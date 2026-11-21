# backend/model_wise/model_wise.py
"""
MODEL-WISE MAIN MODULE ORCHESTRATOR
Entry point for Model-Wise Feature Trend Analysis.
Orchestrates:
1. Consumer Feature Trends (consumer_feature_trends.py)
2. Technical Specifications (technical_specification.py)
"""

from typing import Dict, List, Any, Optional

try:
    from .consumer_feature_trends import (
        get_available_models,
        get_categories_for_model,
        compute_model_progression,
        format_historical_progression_report,
        _detect_model_year_range_from_variants,
        _format_car_variant,
        _get_tier_rates_for_feature,
        _inject_model_synthetic_features,
        _compute_model_competitive_benchmark,
        _compute_detailed_competitor_trends
    )
    from .technical_specification import (
        compute_model_specifications,
        _extract_current_model_specs,
        _extract_model_specs_all_gens,
        _extract_raw_specs_dict,
        _parse_spec_summary,
        VERIFIED_OEM_SPECS
    )
except (ImportError, ValueError):
    from consumer_feature_trends import (
        get_available_models,
        get_categories_for_model,
        compute_model_progression,
        format_historical_progression_report,
        _detect_model_year_range_from_variants,
        _format_car_variant,
        _get_tier_rates_for_feature,
        _inject_model_synthetic_features,
        _compute_model_competitive_benchmark,
        _compute_detailed_competitor_trends
    )
    from technical_specification import (
        compute_model_specifications,
        _extract_current_model_specs,
        _extract_model_specs_all_gens,
        _extract_raw_specs_dict,
        _parse_spec_summary,
        VERIFIED_OEM_SPECS
    )
