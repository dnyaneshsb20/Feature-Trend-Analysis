# backend/price_segment_wise.py
"""
SEGMENT-WISE PRICE TREND & POSITIONING ENGINE
Computes macro-level segment price bands, brand positioning spectra,
historical segment price evolution, value density rankings, and upcoming disruption radar.
"""

import sqlite3
import re
from typing import Dict, List, Any, Optional
try:
    from common import get_historical_db_connection
except (ImportError, ValueError):
    from ..common import get_historical_db_connection


def _parse_variant_attrs(variant_name: str, is_ev: bool = False) -> Dict[str, str]:
    """Helper to parse fuel & transmission."""
    v_upper = variant_name.upper()
    # Standalone EV check (avoid matching substring in 'Revotron' or 'Revotorq')
    is_ev_variant = (
        is_ev or
        bool(re.search(r'\bEV\b|\.EV\b', v_upper)) or
        "ELECTRIC" in v_upper
    )

    if is_ev_variant:
        fuel = "EV"
    elif "CNG" in v_upper:
        fuel = "CNG"
    elif any(k in v_upper for k in ["DIESEL", "CRDI", "DTECH", "DURA", "REVOTORQ"]):
        fuel = "Diesel"
    else:
        fuel = "Petrol"

    if is_ev_variant:
        trans = "Automatic"
    elif "AMT" in v_upper:
        trans = "AMT"
    elif "DCA" in v_upper or "DCT" in v_upper:
        trans = "DCT/DCA"
    elif "CVT" in v_upper:
        trans = "CVT"
    elif bool(re.search(r'\bAT\b', v_upper)) or v_upper.endswith("AT") or "AUTOMATIC" in v_upper:
        trans = "AT"
    elif bool(re.search(r'\b(XM|XT|XZ)A(\s|\+|$)', v_upper)):
        trans = "AMT"
    else:
        trans = "Manual"

    return {"fuel": fuel, "transmission": trans}


def get_available_price_segments(vehicle_type: str = "ICE") -> List[Dict[str, Any]]:
    """Returns available segments with model count and price ranges."""
    conn = get_historical_db_connection()
    cursor = conn.cursor()

    is_ev = (vehicle_type.upper() == "EV")
    vt_id = 2 if is_ev else 1

    query = """
        SELECT s.segment_id, s.segment_name,
               COUNT(DISTINCT cm.model_id) as model_count,
               COUNT(v.variant_id) as variant_count,
               MIN(v.price_lakhs) as min_price,
               MAX(v.price_lakhs) as max_price
        FROM segments s
        JOIN car_models cm ON s.segment_id = cm.segment_id
        JOIN variants v ON cm.model_id = v.model_id
        WHERE cm.vehicle_type_id = ?
          AND v.price_lakhs > 0
        GROUP BY s.segment_id, s.segment_name
        HAVING variant_count > 0
        ORDER BY min_price ASC
    """
    cursor.execute(query, [vt_id])
    rows = cursor.fetchall()

    result = []
    for r in rows:
        result.append({
            "segment_id": r["segment_id"],
            "segment_name": r["segment_name"],
            "model_count": r["model_count"],
            "variant_count": r["variant_count"],
            "min_price": round(r["min_price"], 2) if r["min_price"] else 0.0,
            "max_price": round(r["max_price"], 2) if r["max_price"] else 0.0
        })

    conn.close()
    return result


def compute_segment_price_trends(
    segment_name: str,
    vehicle_type: str = "ICE"
) -> Dict[str, Any]:
    """
    Comprehensive macro segment price progression analysis:
    1. Brand Price Positioning (min, max, spread for each rival model)
    2. Segment Historical Price Band Evolution (how bounds grew over years)
    3. Value Density Index (Features per Lakh rankings)
    4. Upcoming Segment Disruptions (from upcoming_cars)
    5. Macro KPIs
    """
    conn = get_historical_db_connection()
    cursor = conn.cursor()

    is_ev = (vehicle_type.upper() == "EV")
    vt_id = 2 if is_ev else 1
    clean_seg = segment_name.strip()

    # 1. Fetch Segment Metadata
    cursor.execute("""
        SELECT segment_id, segment_name
        FROM segments
        WHERE UPPER(segment_name) = UPPER(?)
    """, [clean_seg])
    seg_row = cursor.fetchone()

    if not seg_row:
        conn.close()
        return {"error": f"Segment '{segment_name}' not found."}

    seg_id = seg_row["segment_id"]

    # 2. Live Brand Price Positioning
    cursor.execute("""
        SELECT cm.model_id, cm.model_name, co.company_name,
               MIN(v.price_lakhs) as base_p,
               MAX(v.price_lakhs) as top_p,
               AVG(v.price_lakhs) as avg_p,
               COUNT(v.variant_id) as v_cnt
        FROM car_models cm
        JOIN companies co ON cm.company_id = co.company_id
        JOIN variants v ON cm.model_id = v.model_id
        WHERE cm.segment_id = ? AND cm.vehicle_type_id = ? AND v.price_lakhs > 0
        GROUP BY cm.model_id, cm.model_name, co.company_name
        ORDER BY base_p ASC
    """, [seg_id, vt_id])
    model_rows = cursor.fetchall()

    brand_positioning = []
    all_segment_variants = []

    for mr in model_rows:
        mid = mr["model_id"]
        m_name = mr["model_name"]
        co_name = mr["company_name"]
        is_tata = ("TATA" in co_name.upper())

        # Fetch variants for this model
        cursor.execute("""
            SELECT v.variant_id, v.variant_name, v.price_lakhs, v.variant_tag,
                   COUNT(vf.feature_id) as f_cnt
            FROM variants v
            LEFT JOIN variant_features vf ON v.variant_id = vf.variant_id
            WHERE v.model_id = ? AND v.price_lakhs > 0
            GROUP BY v.variant_id
            ORDER BY v.price_lakhs ASC
        """, [mid])
        v_list = cursor.fetchall()

        variant_distribution = []
        for v in v_list:
            attrs = _parse_variant_attrs(v["variant_name"], is_ev=is_ev)
            p_val = round(v["price_lakhs"], 2)
            f_count = v["f_cnt"] or 0
            val_score = round(f_count / p_val, 1) if p_val > 0 else 0.0

            v_item = {
                "variant_id": v["variant_id"],
                "variant_name": v["variant_name"],
                "price_lakhs": p_val,
                "fuel": attrs["fuel"],
                "transmission": attrs["transmission"],
                "feature_count": f_count,
                "value_score": val_score,
                "variant_tag": v["variant_tag"] or "Standard"
            }
            variant_distribution.append(v_item)
            all_segment_variants.append({
                **v_item,
                "model_name": m_name,
                "company_name": co_name,
                "is_tata": is_tata
            })

        avg_features = round(sum(v["feature_count"] for v in variant_distribution) / len(variant_distribution), 1) if variant_distribution else 0.0
        avg_price = round(mr["avg_p"], 2)
        model_value_score = round(avg_features / avg_price, 1) if avg_price > 0 else 0.0

        brand_positioning.append({
            "model_id": mid,
            "model_name": m_name,
            "company_name": co_name,
            "is_tata": is_tata,
            "base_price": round(mr["base_p"], 2),
            "top_price": round(mr["top_p"], 2),
            "avg_price": avg_price,
            "price_spread": round(mr["top_p"] - mr["base_p"], 2),
            "variant_count": mr["v_cnt"],
            "base_variant": variant_distribution[0]["variant_name"] if variant_distribution else None,
            "top_variant": variant_distribution[-1]["variant_name"] if variant_distribution else None,
            "avg_features": avg_features,
            "value_density_score": model_value_score,
            "variants": variant_distribution
        })

    # 3. Value Density Index Rankings
    value_rankings = sorted(brand_positioning, key=lambda x: x["value_density_score"], reverse=True)
    for rank_idx, item in enumerate(value_rankings):
        item["value_rank"] = rank_idx + 1

    # 4. Historical Segment Price Band Evolution
    cursor.execute("""
        SELECT hm.model_year_range,
               MIN(hv.price_lakhs) as min_p,
               MAX(hv.price_lakhs) as max_p,
               AVG(hv.price_lakhs) as avg_p,
               COUNT(DISTINCT hm.model_id) as models_count,
               COUNT(hv.variant_id) as variants_count
        FROM historical_car_models hm
        JOIN historical_variants hv ON hm.model_id = hv.model_id
        WHERE hm.segment_id = ? AND hv.price_lakhs > 0
        GROUP BY hm.model_year_range
        HAVING variants_count >= 5
        ORDER BY hm.model_year_range ASC
    """, [seg_id])
    h_bands = cursor.fetchall()

    historical_price_bands = []
    for hb in h_bands:
        historical_price_bands.append({
            "period": hb["model_year_range"],
            "min_price": round(hb["min_p"], 2),
            "max_price": round(hb["max_p"], 2),
            "avg_price": round(hb["avg_p"], 2),
            "spread": round(hb["max_p"] - hb["min_p"], 2),
            "models_count": hb["models_count"],
            "variants_count": hb["variants_count"],
            "is_current": False
        })

    # Add current period to historical bands
    if brand_positioning:
        all_seg_prices = [v["price_lakhs"] for v in all_segment_variants]
        historical_price_bands.append({
            "period": "Current (2024-2026)",
            "min_price": round(min(all_seg_prices), 2),
            "max_price": round(max(all_seg_prices), 2),
            "avg_price": round(sum(all_seg_prices) / len(all_seg_prices), 2),
            "spread": round(max(all_seg_prices) - min(all_seg_prices), 2),
            "models_count": len(brand_positioning),
            "variants_count": len(all_segment_variants),
            "is_current": True
        })

    # 5. Upcoming Cars in this Segment (Disruption Radar)
    cursor.execute("""
        SELECT uc.model_name, co.company_name, uc.expected_price_min, uc.expected_price_max,
               uc.expected_price_raw, uc.expected_launch_raw, uc.status, uc.tata_rival
        FROM upcoming_cars uc
        JOIN companies co ON uc.company_id = co.company_id
        WHERE uc.segment_id = ?
        ORDER BY uc.expected_price_min ASC
    """, [seg_id])
    up_rows = cursor.fetchall()

    upcoming_disruptions = []
    for u in up_rows:
        upcoming_disruptions.append({
            "model_name": u["model_name"],
            "company_name": u["company_name"],
            "expected_min": round(u["expected_price_min"], 2) if u["expected_price_min"] else None,
            "expected_max": round(u["expected_price_max"], 2) if u["expected_price_max"] else None,
            "expected_price_raw": u["expected_price_raw"],
            "expected_launch": u["expected_launch_raw"],
            "status": u["status"],
            "tata_rival": u["tata_rival"]
        })

    # 6. Macro Segment KPIs
    seg_min = min(b["base_price"] for b in brand_positioning) if brand_positioning else 0.0
    seg_max = max(b["top_price"] for b in brand_positioning) if brand_positioning else 0.0
    tata_models_in_seg = [b for b in brand_positioning if b["is_tata"]]
    tata_variants_count = sum(b["variant_count"] for b in tata_models_in_seg)
    total_variants_count = len(all_segment_variants)
    tata_share_pct = round((tata_variants_count / total_variants_count) * 100, 1) if total_variants_count > 0 else 0.0

    cheapest_model = min(brand_positioning, key=lambda x: x["base_price"]) if brand_positioning else None
    flagship_model = max(brand_positioning, key=lambda x: x["top_price"]) if brand_positioning else None

    kpis = {
        "segment_min_price": seg_min,
        "segment_max_price": seg_max,
        "segment_spread": round(seg_max - seg_min, 2),
        "total_competing_models": len(brand_positioning),
        "total_variants": total_variants_count,
        "tata_models_count": len(tata_models_in_seg),
        "tata_variant_share_pct": tata_share_pct,
        "entry_floor_leader": f"{cheapest_model['company_name']} {cheapest_model['model_name']} (₹{cheapest_model['base_price']}L)" if cheapest_model else None,
        "premium_ceiling_leader": f"{flagship_model['company_name']} {flagship_model['model_name']} (₹{flagship_model['top_price']}L)" if flagship_model else None,
        "upcoming_models_count": len(upcoming_disruptions)
    }

    conn.close()

    return {
        "segment_name": clean_seg,
        "vehicle_type": vehicle_type,
        "brand_positioning": brand_positioning,
        "historical_price_bands": historical_price_bands,
        "upcoming_disruptions": upcoming_disruptions,
        "kpis": kpis
    }
