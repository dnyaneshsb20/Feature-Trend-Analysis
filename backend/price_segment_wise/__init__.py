# backend/price_segment_wise/__init__.py
"""
Segment-wise Price Progression Package.
"""

from .price_segment_wise import (
    get_available_price_segments,
    compute_segment_price_trends,
    _parse_variant_attrs
)

__all__ = [
    "get_available_price_segments",
    "compute_segment_price_trends",
    "_parse_variant_attrs"
]
