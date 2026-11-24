# backend/price_segment_wise.py
"""
SEGMENT-WISE PRICE TREND & POSITIONING ENGINE
Computes macro-level segment price bands, brand positioning spectra,
historical segment price evolution, value density rankings, and upcoming disruption radar.
"""

import sqlite3
import re
from typing import Dict, List, Any, Optional
from collections import Counter
try:
    from common import get_historical_db_connection
except (ImportError, ValueError):
    from ..common import get_historical_db_connection

# TATA OEM Blue signature shades (Reserved strictly for Tata models)
TATA_COLORS = [
    "#2563eb",  # Signature Royal Blue
    "#1d4ed8",  # Deep Cobalt Blue
    "#3b82f6",  # Bright Blue
    "#1e40af",  # Midnight Navy Blue
]

# Distinct OEM brand signature colors for competitor brands (Strictly non-blue palette)
BRAND_COLORS = {
    "MARUTI": "#f97316",          # Bright Orange
    "MARUTI SUZUKI": "#f97316",
    "HYUNDAI": "#059669",         # Emerald Green
    "KIA": "#9333ea",             # Violet / Purple
    "MAHINDRA": "#dc2626",        # Crimson Red
    "TOYOTA": "#881337",          # Deep Burgundy / Maroon
    "HONDA": "#0891b2",           # Teal Cyan (distinct from Royal Blue)
    "VOLKSWAGEN": "#4f46e5",      # Indigo Navy
    "SKODA": "#0d9488",           # Teal Green
    "MG": "#db2777",              # Magenta / Rose Pink
    "MG MOTOR": "#db2777",
    "RENAULT": "#eab308",         # Bright Sun Yellow
    "NISSAN": "#d97706",          # Amber / Warm Gold
    "CITROEN": "#64748b",         # Slate Steel
    "JEEP": "#15803d",            # Forest Green
    "BYD": "#14b8a6",             # Mint Teal
}

# Fallback palette for competitor models (NEVER contains blue, blue is Tata only)
COMPETITOR_PALETTE = [
    "#f97316",  # Orange (Maruti)
    "#059669",  # Green (Hyundai)
    "#9333ea",  # Purple (Kia)
    "#dc2626",  # Red (Mahindra)
    "#881337",  # Maroon (Toyota)
    "#eab308",  # Yellow (Renault)
    "#0d9488",  # Teal (Skoda)
    "#4f46e5",  # Indigo (VW)
    "#db2777",  # Magenta (MG)
    "#0891b2",  # Teal Cyan (Honda)
    "#d97706",  # Amber (Nissan)
    "#64748b",  # Slate (Citroen)
    "#15803d",  # Forest Green (Jeep)
    "#c026d3",  # Fuchsia
    "#7c3aed",  # Purple Violet
    "#ca8a04",  # Ochre Yellow
    "#0d9488",  # Deep Teal
    "#b45309",  # Rust Brown
]

def get_brand_color(company_name: str, used_colors: Optional[set] = None, is_tata: bool = False) -> str:
    """Helper to return consistent, non-repeating OEM brand color.
    Tata is STRICTLY reserved for Royal Blue shades (#2563eb, #1d4ed8, etc.)
    Competitors are strictly assigned non-blue distinctive colors.
    """
    up = company_name.upper().strip()
    if is_tata or "TATA" in up:
        if used_colors is None:
            return "#2563eb"
        for tc in TATA_COLORS:
            if tc not in used_colors:
                used_colors.add(tc)
                return tc
        return "#2563eb"

    # For Competitors:
    preferred = None
    for k, v in BRAND_COLORS.items():
        if k in up:
            preferred = v
            break

    if used_colors is None:
        return preferred or "#64748b"

    if preferred and preferred not in used_colors:
        used_colors.add(preferred)
        return preferred

    for c in COMPETITOR_PALETTE:
        if c not in used_colors:
            used_colors.add(c)
            return c

    return preferred or "#64748b"


def _parse_variant_attrs(variant_name: str, is_ev: bool = False) -> Dict[str, str]:
    """Helper to parse fuel & transmission with industry-standard normalization."""
    v_upper = variant_name.upper()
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

    # Normalized transmission: Manual vs Automatic
    if is_ev_variant:
        trans = "Automatic"
        trans_detail = "EV Direct Drive"
    elif "AMT" in v_upper or "AGS" in v_upper:
        trans = "Automatic"
        trans_detail = "AMT"
    elif "DCA" in v_upper or "DCT" in v_upper:
        trans = "Automatic"
        trans_detail = "DCT/DCA"
    elif "CVT" in v_upper:
        trans = "Automatic"
        trans_detail = "CVT"
    elif bool(re.search(r'\bAT\b', v_upper)) or v_upper.endswith("AT") or "AUTOMATIC" in v_upper:
        trans = "Automatic"
        trans_detail = "AT (Torque Converter)"
    elif bool(re.search(r'\b(XM|XT|XZ)A(\s|\+|$)', v_upper)):
        trans = "Automatic"
        trans_detail = "AMT"
    else:
        trans = "Manual"
        trans_detail = "Manual (MT)"

    return {
        "fuel": fuel,
        "transmission": trans,
        "trans_detail": trans_detail
    }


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
    vehicle_type: str = "ICE",
    fuel_type: str = "All",
    transmission: str = "All"
) -> Dict[str, Any]:
    """
    Comprehensive macro segment price progression analysis:
    1. Brand Price Positioning (min, max, spread, colors, deltas vs Tata)
    2. Segment Historical Price Band Evolution (Annualized timeline + CAGR)
    3. Value Density Index (Features per Lakh rankings)
    4. Upcoming Segment Disruptions (filtered strictly by vehicle_type)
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

    # Normalize filters
    fuel_filter = fuel_type.strip() if fuel_type else "All"
    trans_filter = transmission.strip() if transmission else "All"

    # 2. Live Brand Price Positioning
    cursor.execute("""
        SELECT cm.model_id, cm.model_name, co.company_name
        FROM car_models cm
        JOIN companies co ON cm.company_id = co.company_id
        WHERE cm.segment_id = ? AND cm.vehicle_type_id = ?
        ORDER BY co.company_name ASC, cm.model_name ASC
    """, [seg_id, vt_id])
    model_rows = cursor.fetchall()

    brand_positioning = []
    all_segment_variants = []
    used_colors = set()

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

            # Filter by Fuel
            if fuel_filter != "All" and fuel_filter.lower() != "all powertrains":
                if attrs["fuel"].lower() != fuel_filter.lower():
                    continue

            # Filter by Transmission
            if trans_filter != "All" and trans_filter.lower() != "all transmissions":
                if trans_filter.lower() in ["manual", "mt", "manual (mt)"]:
                    if attrs["transmission"] != "Manual":
                        continue
                elif trans_filter.lower() in ["automatic", "at", "amt", "auto"]:
                    if attrs["transmission"] != "Automatic":
                        continue

            v_item = {
                "variant_id": v["variant_id"],
                "variant_name": v["variant_name"],
                "price_lakhs": p_val,
                "fuel": attrs["fuel"],
                "transmission": attrs["transmission"],
                "trans_detail": attrs["trans_detail"],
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

        if not variant_distribution:
            continue

        prices = [v["price_lakhs"] for v in variant_distribution]
        base_p = round(min(prices), 2)
        top_p = round(max(prices), 2)
        avg_p = round(sum(prices) / len(prices), 2)
        spread = round(top_p - base_p, 2)
        avg_features = round(sum(v["feature_count"] for v in variant_distribution) / len(variant_distribution), 1)
        model_value_score = round(avg_features / avg_p, 1) if avg_p > 0 else 0.0

        fuel_counts = dict(Counter(v["fuel"] for v in variant_distribution))
        trans_counts = dict(Counter(v["transmission"] for v in variant_distribution))

        brand_positioning.append({
            "model_id": mid,
            "model_name": m_name,
            "company_name": co_name,
            "brand_color": get_brand_color(co_name, used_colors, is_tata=is_tata),
            "is_tata": is_tata,
            "base_price": base_p,
            "top_price": top_p,
            "avg_price": avg_p,
            "price_spread": spread,
            "variant_count": len(variant_distribution),
            "base_variant": variant_distribution[0]["variant_name"],
            "top_variant": variant_distribution[-1]["variant_name"],
            "fuel_breakdown": fuel_counts,
            "transmission_breakdown": trans_counts,
            "avg_features": avg_features,
            "value_density_score": model_value_score,
            "variants": variant_distribution
        })

    # Sort brand_positioning by base_price ASC initially
    brand_positioning.sort(key=lambda x: x["base_price"])

    # Assign distinct optical colors (zero duplicates, zero confusing shades, Tata Royal Blue)
    palette_colors = [
        "#2563eb",  # 0: Pure Royal Blue (Tata primary benchmark anchor)
        "#ea580c",  # 1: Flame Orange
        "#16a34a",  # 2: Vivid Emerald Green
        "#dc2626",  # 3: Bright Crimson Red
        "#9333ea",  # 4: Vibrant Violet Purple
        "#eab308",  # 5: Golden Sun Yellow
        "#db2777",  # 6: Vivid Magenta Pink
        "#0d9488",  # 7: Deep Sea Teal
        "#78350f",  # 8: Warm Chocolate Brown
        "#0f172a",  # 9: Jet Charcoal Slate
        "#65a30d",  # 10: Vivid Chartreuse Lime
        "#831843",  # 11: Deep Burgundy Berry
        "#581c87",  # 12: Deep Grape Plum
        "#475569",  # 13: Medium Steel Slate
        "#f43f5e",  # 14: Bright Rose Coral
        "#14532d"   # 15: Deep Forest Pine
    ]

    tata_in_seg = [b for b in brand_positioning if b["is_tata"]]
    comp_in_seg = [b for b in brand_positioning if not b["is_tata"]]

    color_idx = 0
    if tata_in_seg:
        tata_in_seg[0]["brand_color"] = palette_colors[0]
        color_idx = 1
        for i in range(1, len(tata_in_seg)):
            tata_in_seg[i]["brand_color"] = palette_colors[color_idx % len(palette_colors)]
            color_idx += 1

    for c_model in comp_in_seg:
        c_model["brand_color"] = palette_colors[color_idx % len(palette_colors)]
        color_idx += 1

    # Benchmarking deltas vs Tata Primary Model
    tata_model = next((b for b in brand_positioning if b["is_tata"]), None)
    tata_base = tata_model["base_price"] if tata_model else 0.0
    tata_top = tata_model["top_price"] if tata_model else 0.0

    for b in brand_positioning:
        b["delta_vs_tata_base"] = round(b["base_price"] - tata_base, 2) if tata_model else 0.0
        b["delta_vs_tata_top"] = round(b["top_price"] - tata_top, 2) if tata_model else 0.0

    # 3. Value Density Index Rankings
    value_rankings = sorted(brand_positioning, key=lambda x: x["value_density_score"], reverse=True)
    for rank_idx, item in enumerate(value_rankings):
        item["value_rank"] = rank_idx + 1

    # 4. Historical Segment Price Evolution (Annualized Timeline + Generation Eras)
    cursor.execute("""
        SELECT hm.model_id, hm.model_name, co.company_name, hm.model_year_range,
               hv.variant_name, hv.price_lakhs
        FROM historical_car_models hm
        JOIN companies co ON hm.company_id = co.company_id
        JOIN historical_variants hv ON hm.model_id = hv.model_id
        WHERE hm.segment_id = ? AND hm.vehicle_type_id = ? AND hv.price_lakhs > 0
        ORDER BY hm.model_year_range ASC
    """, [seg_id, vt_id])
    h_rows = cursor.fetchall()

    parsed_historical = []
    for hr in h_rows:
        parts = hr["model_year_range"].split("-")
        if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
            s_yr = int(parts[0])
            e_yr = int(parts[1])
            parsed_historical.append({
                "model_name": hr["model_name"],
                "company_name": hr["company_name"],
                "start_year": s_yr,
                "end_year": e_yr,
                "price": hr["price_lakhs"],
                "period": hr["model_year_range"]
            })

    historical_price_bands = []
    if parsed_historical:
        min_start = min(p["start_year"] for p in parsed_historical)
        # Focus on the last 8-10 years for clean macro trend
        chart_start_yr = max(2017, min_start)
        for yr in range(chart_start_yr, 2026):
            yr_prices = [p["price"] for p in parsed_historical if p["start_year"] <= yr <= p["end_year"]]
            yr_models = set(p["model_name"] for p in parsed_historical if p["start_year"] <= yr <= p["end_year"])
            if yr_prices:
                historical_price_bands.append({
                    "period": str(yr),
                    "min_price": round(min(yr_prices), 2),
                    "avg_price": round(sum(yr_prices) / len(yr_prices), 2),
                    "max_price": round(max(yr_prices), 2),
                    "spread": round(max(yr_prices) - min(yr_prices), 2),
                    "models_count": len(yr_models),
                    "variants_count": len(yr_prices),
                    "is_current": False
                })

    # Add current period to historical bands
    if brand_positioning:
        all_seg_prices = [v["price_lakhs"] for v in all_segment_variants]
        historical_price_bands.append({
            "period": "2026 (Live)",
            "min_price": round(min(all_seg_prices), 2),
            "avg_price": round(sum(all_seg_prices) / len(all_seg_prices), 2),
            "max_price": round(max(all_seg_prices), 2),
            "spread": round(max(all_seg_prices) - min(all_seg_prices), 2),
            "models_count": len(brand_positioning),
            "variants_count": len(all_segment_variants),
            "is_current": True
        })

    # Competitor Historical Trajectories & Generational Summary
    competitor_models_tracked = []
    for bp in brand_positioning:
        m_name = bp["model_name"]
        co_name = bp["company_name"]
        is_tata = bp["is_tata"]
        m_clean = m_name.lower().replace("vitara", "").strip()

        matched_h = [
            p for p in parsed_historical
            if m_clean in p["model_name"].lower() or p["model_name"].lower() in m_clean
        ]

        if matched_h:
            first_h = matched_h[0]
            first_year = first_h["start_year"]
            first_base = first_h["price"]
            first_top = first_h["price"]
            first_prices = [p["price"] for p in matched_h if p["start_year"] == first_year]
            if first_prices:
                first_base = round(min(first_prices), 2)
                first_top = round(max(first_prices), 2)
                first_avg = round(sum(first_prices) / len(first_prices), 2)
            else:
                first_avg = first_base
        else:
            first_year = 2024
            first_base = bp["base_price"]
            first_top = bp["top_price"]
            first_avg = bp["avg_price"]

        cur_base = bp["base_price"]
        cur_top = bp["top_price"]
        cur_avg = bp["avg_price"]
        base_growth = round(cur_base - first_base, 2)
        base_pct = round(((cur_base - first_base) / first_base) * 100, 1) if first_base > 0 else 0.0
        top_growth = round(cur_top - first_top, 2)
        top_pct = round(((cur_top - first_top) / first_top) * 100, 1) if first_top > 0 else 0.0

        if is_tata:
            strategy_tag = "Tata Anchor Benchmark"
        elif base_pct > 15:
            strategy_tag = f"Upmarket Shift (+{base_pct}%)"
        elif base_pct < 0:
            strategy_tag = f"Discount Repositioning ({base_pct}%)"
        else:
            strategy_tag = f"Disciplined (+{base_pct}%)"

        competitor_models_tracked.append({
            "model_id": bp["model_id"],
            "model_name": m_name,
            "company_name": co_name,
            "brand_color": bp.get("brand_color", palette_colors[0] if is_tata else palette_colors[1]),
            "is_tata": is_tata,
            "first_year": first_year,
            "first_base_price": first_base,
            "first_top_price": first_top,
            "first_avg_price": first_avg,
            "current_base_price": cur_base,
            "current_top_price": cur_top,
            "current_avg_price": cur_avg,
            "base_growth": base_growth,
            "base_growth_pct": base_pct,
            "top_growth": top_growth,
            "top_growth_pct": top_pct,
            "strategy_tag": strategy_tag
        })

    # Yearly timeline for competitor head-to-head line charts
    chart_start_yr = max(2017, min(p["start_year"] for p in parsed_historical)) if parsed_historical else 2020
    competitor_timeline = []
    for yr in range(chart_start_yr, 2026):
        period_str = str(yr)
        row = {"period": period_str}
        for cm in competitor_models_tracked:
            m_key = cm["model_name"]
            m_clean = m_key.lower().replace("vitara", "").strip()
            matches = [
                p["price"] for p in parsed_historical
                if (m_clean in p["model_name"].lower() or p["model_name"].lower() in m_clean)
                and p["start_year"] <= yr <= p["end_year"]
            ]
            if matches:
                row[f"{m_key}_base"] = round(min(matches), 2)
                row[f"{m_key}_avg"] = round(sum(matches) / len(matches), 2)
                row[f"{m_key}_top"] = round(max(matches), 2)
            else:
                row[f"{m_key}_base"] = None
                row[f"{m_key}_avg"] = None
                row[f"{m_key}_top"] = None
        competitor_timeline.append(row)

    # Add 2026 Live showroom entry
    live_comp_row = {"period": "2026 (Live)"}
    for cm in competitor_models_tracked:
        m_key = cm["model_name"]
        live_comp_row[f"{m_key}_base"] = cm["current_base_price"]
        live_comp_row[f"{m_key}_avg"] = cm["current_avg_price"]
        live_comp_row[f"{m_key}_top"] = cm["current_top_price"]
    competitor_timeline.append(live_comp_row)

    # Forward fill gaps for models that were already active
    for cm in competitor_models_tracked:
        m_key = cm["model_name"]
        last_b, last_a, last_t = None, None, None
        for row in competitor_timeline:
            if row.get(f"{m_key}_base") is not None:
                last_b = row[f"{m_key}_base"]
                last_a = row[f"{m_key}_avg"]
                last_t = row[f"{m_key}_top"]
            elif last_b is not None:
                row[f"{m_key}_base"] = last_b
                row[f"{m_key}_avg"] = last_a
                row[f"{m_key}_top"] = last_t

    # Calculate Inflation & Expansion CAGR
    cagr_metrics = {
        "floor_cagr": 0.0,
        "ceiling_cagr": 0.0,
        "avg_cagr": 0.0,
        "span_years": 0
    }
    if len(historical_price_bands) >= 2:
        first_b = historical_price_bands[0]
        last_b = historical_price_bands[-1]
        try:
            start_y = int(first_b["period"].split()[0])
            end_y = int(last_b["period"].split()[0])
            n_years = end_y - start_y
            if n_years > 0 and first_b["min_price"] > 0 and first_b["max_price"] > 0:
                f_cagr = round((((last_b["min_price"] / first_b["min_price"]) ** (1.0 / n_years)) - 1) * 100, 1)
                c_cagr = round((((last_b["max_price"] / first_b["max_price"]) ** (1.0 / n_years)) - 1) * 100, 1)
                a_cagr = round((((last_b["avg_price"] / first_b["avg_price"]) ** (1.0 / n_years)) - 1) * 100, 1)
                cagr_metrics = {
                    "floor_cagr": f_cagr,
                    "ceiling_cagr": c_cagr,
                    "avg_cagr": a_cagr,
                    "span_years": n_years
                }
        except Exception:
            pass

    # 5. Upcoming Cars in this Segment (Disruption Radar)
    cursor.execute("""
        SELECT uc.model_name, co.company_name, uc.expected_price_min, uc.expected_price_max,
               uc.expected_price_raw, uc.expected_launch_raw, uc.status, uc.tata_rival
        FROM upcoming_cars uc
        JOIN companies co ON uc.company_id = co.company_id
        WHERE uc.segment_id = ? AND uc.vehicle_type_id = ?
        ORDER BY COALESCE(uc.expected_price_min, 9999) ASC, uc.model_name ASC
    """, [seg_id, vt_id])
    up_rows = cursor.fetchall()

    upcoming_disruptions = []
    for u in up_rows:
        upcoming_disruptions.append({
            "model_name": u["model_name"],
            "company_name": u["company_name"],
            "brand_color": get_brand_color(u["company_name"], is_tata=("TATA" in u["company_name"].upper())),
            "expected_min": round(u["expected_price_min"], 2) if u["expected_price_min"] else None,
            "expected_max": round(u["expected_price_max"], 2) if u["expected_price_max"] else None,
            "expected_price_raw": u["expected_price_raw"] or "Price To Be Announced",
            "expected_launch": u["expected_launch_raw"] or "TBD",
            "status": u["status"] or "UPCOMING",
            "tata_rival": u["tata_rival"] or (tata_model["model_name"] if tata_model else "Tata Competitor")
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
        "upcoming_models_count": len(upcoming_disruptions),
        "floor_cagr": cagr_metrics["floor_cagr"],
        "ceiling_cagr": cagr_metrics["ceiling_cagr"],
        "avg_cagr": cagr_metrics["avg_cagr"],
        "cagr_span_years": cagr_metrics["span_years"],
        "fuel_filter_applied": fuel_filter,
        "transmission_filter_applied": trans_filter
    }

    conn.close()

    return {
        "segment_name": clean_seg,
        "vehicle_type": vehicle_type,
        "fuel_type": fuel_filter,
        "transmission": trans_filter,
        "brand_positioning": brand_positioning,
        "historical_price_bands": historical_price_bands,
        "competitor_timeline": competitor_timeline,
        "competitor_progression_summary": competitor_models_tracked,
        "upcoming_disruptions": upcoming_disruptions,
        "kpis": kpis
    }
