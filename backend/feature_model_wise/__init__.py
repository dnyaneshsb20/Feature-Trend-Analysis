# backend/feature_model_wise/__init__.py
"""
Feature Model-wise Progression & Competitor Intelligence Package.
"""

from .feature_model_wise import (
    get_available_models,
    get_categories_for_model,
    compute_model_progression,
    compute_model_specifications,
    format_historical_progression_report,
    _detect_model_year_range_from_variants,
    _format_car_variant,
    _extract_current_model_specs,
    _extract_model_specs_all_gens,
    _extract_raw_specs_dict,
    _parse_spec_summary,
    _get_tier_rates_for_feature,
    _inject_model_synthetic_features,
    _compute_model_competitive_benchmark,
    _compute_detailed_competitor_trends,
    VERIFIED_OEM_SPECS
)

__all__ = [
    "get_available_models",
    "get_categories_for_model",
    "compute_model_progression",
    "compute_model_specifications",
    "format_historical_progression_report",
    "_detect_model_year_range_from_variants",
    "_format_car_variant",
    "_extract_current_model_specs",
    "_extract_model_specs_all_gens",
    "_extract_raw_specs_dict",
    "_parse_spec_summary",
    "_get_tier_rates_for_feature",
    "_inject_model_synthetic_features",
    "_compute_model_competitive_benchmark",
    "_compute_detailed_competitor_trends",
    "VERIFIED_OEM_SPECS"
]
