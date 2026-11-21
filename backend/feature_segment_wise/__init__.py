# backend/feature_segment_wise/__init__.py
"""
Feature Segment-wise Progression & Competitive Intelligence Package.
"""

from .feature_segment_wise import (
    get_available_segments,
    get_feature_categories,
    compute_segment_trends,
    compute_segment_specifications,
    _segment_ladder_status,
    _generate_synthetic_features,
    _build_segment_feature_record
)

__all__ = [
    "get_available_segments",
    "get_feature_categories",
    "compute_segment_trends",
    "compute_segment_specifications",
    "_segment_ladder_status",
    "_generate_synthetic_features",
    "_build_segment_feature_record"
]
