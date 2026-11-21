# backend/price_segment_wise/price_segment_wise.py
"""
SEGMENT-WISE PRICE PROGRESSION MAIN ORCHESTRATOR
Entry point for Segment-Wise Price Trend Analysis.
"""

from typing import Dict, List, Any, Optional

try:
    from .segment_price_progression import (
        get_available_price_segments,
        compute_segment_price_trends,
        _parse_variant_attrs
    )
except (ImportError, ValueError):
    from segment_price_progression import (
        get_available_price_segments,
        compute_segment_price_trends,
        _parse_variant_attrs
    )
