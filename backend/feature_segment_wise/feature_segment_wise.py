# backend/segment_wise/segment_wise.py
"""
SEGMENT-WISE MAIN MODULE ORCHESTRATOR
Entry point for Segment-Wise Feature Trend Analysis.
Orchestrates:
1. Consumer Feature Trends (consumer_feature_trends.py)
2. Technical Specifications (technical_specification.py)
"""

from typing import Dict, List, Any, Optional

try:
    from .consumer_feature_trends import (
        get_available_segments,
        get_feature_categories,
        compute_segment_trends,
        _segment_ladder_status,
        _generate_synthetic_features,
        _build_segment_feature_record
    )
    from .technical_specification import (
        compute_segment_specifications
    )
except (ImportError, ValueError):
    from consumer_feature_trends import (
        get_available_segments,
        get_feature_categories,
        compute_segment_trends,
        _segment_ladder_status,
        _generate_synthetic_features,
        _build_segment_feature_record
    )
    from technical_specification import (
        compute_segment_specifications
    )
