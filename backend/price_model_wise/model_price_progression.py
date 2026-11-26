# backend/price_model_wise.py
"""
MODEL-WISE PRICE TREND & BENCHMARKING ENGINE
Computes generational price evolution, showroom variant ladders,
head-to-head competitor price benchmarking, and value indices.
"""

import sqlite3
import re
from typing import Dict, List, Any, Optional
try:
    from common import (
        get_historical_db_connection,
        _compute_inflation_context
    )
except (ImportError, ValueError):
    from ..common import (
        get_historical_db_connection,
        _compute_inflation_context
    )

try:
    from feature_model_wise import _detect_model_year_range_from_variants
except (ImportError, ValueError):
    from ..feature_model_wise import _detect_model_year_range_from_variants

TATA_RIVALS_MAP = {
    'PUNCH': ['Exter', 'Fronx', 'Kiger', 'Magnite'],
    'PUNCH.EV': ['ë-C3', 'Comet EV'],
    'NEXON': ['Brezza', 'Venue', 'Sonet', '3XO'],
    'NEXON.EV': ['XUV400 EV', 'ZS EV', 'Windsor EV'],
    'HARRIER': ['XUV700', 'Hector', 'Scorpio-N', 'Alcazar'],
    'HARRIER.EV': ['XUV 7XO', 'ZS EV'],
    'SAFARI': ['XUV700', 'Hector Plus', 'Scorpio-N', 'Alcazar'],
    'SAFARI STORME': ['Scorpio', 'Duster', 'XUV500'],
    'CURVV': ['Creta', 'Seltos', 'Grand Vitara', 'Kushaq'],
    'CURVV.EV': ['ZS EV', 'Atto 3', 'Creta Electric'],
    'SIERRA': ['Creta', 'Seltos', 'Kushaq', 'Taigun'],
    'SIERRA.EV': ['ZS EV', 'Atto 3'],
    'ALTROZ': ['Baleno', 'i20', 'Glanza'],
    'TIAGO': ['Swift', 'Wagon R', 'Grand i10 Nios', 'Celerio'],
    'TIAGO.EV': ['Comet EV', 'ë-C3'],
    'TIGOR': ['Dzire', 'Aura', 'Amaze'],
    'TIGOR.EV': ['ë-C3'],
    'AERIS': ['Dzire', 'Aura', 'Amaze']
}

RIVAL_COLORS = {
    # Maruti Suzuki (Signature Amber / Orange)
    "BREZZA": "#ea580c",
    "SWIFT": "#ea580c",
    "DZIRE": "#ea580c",
    "FRONX": "#ea580c",
    "GRAND VITARA": "#ea580c",
    "BALENO": "#ea580c",
    "VICTORIS": "#ea580c",
    "S-CROSS": "#ea580c",
    "VITARA BREZZA": "#ea580c",
    "WAGON R": "#0891b2",   # Distinct Cyan for entry hatch
    "CELERIO": "#d97706",   # Warm Amber
    "E VITARA": "#0284c7",

    # Hyundai (Emerald / Mint Green)
    "I20": "#059669",
    "I20 N LINE": "#059669",
    "VENUE": "#059669",
    "CRETA": "#059669",
    "CRETA ELECTRIC": "#059669",
    "ALCAZAR": "#059669",
    "EXTER": "#059669",
    "AURA": "#059669",
    "GRAND I10 NIOS": "#059669",
    "GRAND I10": "#059669",
    "XCENT": "#059669",

    # Toyota (Crimson / Racing Red)
    "GLANZA": "#dc2626",
    "URBAN CRUISER HYRYDER": "#dc2626",
    "URBAN CRUISER TAISOR": "#dc2626",
    "URBAN CRUISER EBELLA": "#dc2626",

    # Mahindra (Sport Red / Burgundy / Amber)
    "3XO": "#dc2626",
    "XUV700": "#dc2626",
    "XUV500": "#dc2626",
    "XUV 7XO": "#dc2626",
    "XUV 3XO EV": "#dc2626",
    "XUV400 EV": "#dc2626",
    "BE 6": "#dc2626",
    "XEV 9E": "#dc2626",
    "SCORPIO-N": "#d97706",
    "SCORPIO": "#d97706",

    # Kia (Violet / Purple)
    "SONET": "#9333ea",
    "SELTOS": "#9333ea",

    # Honda (Purple / Indigo)
    "AMAZE": "#9333ea",
    "ELEVATE": "#9333ea",
    "WR-V": "#9333ea",

    # MG Motor (Cyan / Purple / Amber)
    "HECTOR": "#0891b2",
    "HECTOR PLUS": "#0891b2",
    "ZS EV": "#0891b2",
    "ASTOR": "#0891b2",
    "WINDSOR EV": "#9333ea",
    "COMET EV": "#d97706",

    # Renault & Nissan (Cyan / Amber)
    "DUSTER": "#0891b2",
    "KIGER": "#0891b2",
    "MAGNITE": "#d97706",

    # Volkswagen & Skoda (Indigo / Cyan)
    "TAIGUN": "#4f46e5",
    "KUSHAQ": "#0891b2",

    # Citroen (Teal / Emerald)
    "Ë-C3": "#059669",
    "E-C3": "#059669",
    "BASALT": "#059669",

    # BYD & Others
    "ATTO 3": "#4f46e5",
    "E6": "#4f46e5",
    "COMPASS": "#b45309",
    "VF6": "#0284c7",
    "VF7": "#0284c7"
}

RIVAL_FALLBACK_PALETTE = [
    "#ea580c",  # Orange
    "#059669",  # Emerald
    "#9333ea",  # Purple
    "#dc2626",  # Red
    "#0891b2",  # Cyan
    "#d97706",  # Amber
    "#4f46e5",  # Indigo
    "#0284c7",  # Sky
]


def _parse_variant_attributes(variant_name: str, is_ev: bool = False) -> Dict[str, str]:
    """Extract fuel type and transmission from variant name."""
    v_upper = variant_name.upper()

    # Standalone EV check (avoid matching substring in 'Revotron' or 'Revotorq')
    is_ev_variant = (
        is_ev or
        bool(re.search(r'\bEV\b|\.EV\b', v_upper)) or
        "ELECTRIC" in v_upper
    )

    # Fuel Type
    if is_ev_variant:
        fuel = "EV"
    elif "CNG" in v_upper:
        fuel = "CNG"
    elif any(k in v_upper for k in ["DIESEL", "CRDI", "DTECH", "DURA", "REVOTORQ"]):
        fuel = "Diesel"
    else:
        fuel = "Petrol"

    # Transmission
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


def get_available_price_models(company: str = "TATA", vehicle_type: str = "ICE") -> List[Dict[str, Any]]:
    """Returns available models with price range summary and generation counts."""
    conn = get_historical_db_connection()
    cursor = conn.cursor()

    is_ev = (vehicle_type.upper() == "EV")
    vt_id = 2 if is_ev else 1

    query = """
        SELECT cm.model_id, cm.model_name, s.segment_name,
               MIN(v.price_lakhs) as min_price,
               MAX(v.price_lakhs) as max_price,
               AVG(v.price_lakhs) as avg_price,
               COUNT(v.variant_id) as variant_count
        FROM car_models cm
        JOIN companies co ON cm.company_id = co.company_id
        LEFT JOIN segments s ON cm.segment_id = s.segment_id
        JOIN variants v ON cm.model_id = v.model_id
        WHERE UPPER(co.company_name) = UPPER(?)
          AND cm.vehicle_type_id = ?
          AND v.price_lakhs > 0
        GROUP BY cm.model_id, cm.model_name, s.segment_name
        ORDER BY cm.model_name ASC
    """
    cursor.execute(query, [company, vt_id])
    rows = cursor.fetchall()

    result = []
    DISCONTINUED_MODELS = {"SAFARI STORME"}
    for r in rows:
        m_name = r["model_name"]
        if m_name.strip().upper() in DISCONTINUED_MODELS:
            continue
        # Check historical generation count
        cursor.execute("""
            SELECT COUNT(DISTINCT model_id) as gen_cnt
            FROM historical_car_models
            WHERE UPPER(model_name) = UPPER(?)
        """, [m_name])
        gen_row = cursor.fetchone()
        h_gens = gen_row["gen_cnt"] if gen_row else 0
        total_gens = h_gens + 1  # historical + live

        result.append({
            "model_id": r["model_id"],
            "model_name": m_name,
            "segment_name": r["segment_name"] or "Unknown",
            "min_price": round(r["min_price"], 2) if r["min_price"] else 0.0,
            "max_price": round(r["max_price"], 2) if r["max_price"] else 0.0,
            "avg_price": round(r["avg_price"], 2) if r["avg_price"] else 0.0,
            "variant_count": r["variant_count"],
            "gen_count": total_gens
        })

    conn.close()
    return result


def compute_model_price_progression(
    model_name: str,
    company: str = "TATA",
    vehicle_type: str = "ICE",
    fuel_filter: Optional[str] = None,
    transmission_filter: Optional[str] = None
) -> Dict[str, Any]:
    """
    Comprehensive price progression analysis for a specific Tata model:
    1. Generational Price Evolution (Base, Avg, Top over time)
    2. Current Variant Price Ladder with fuel, transmission & feature counts
    3. Competitor Head-to-Head Benchmarking Matrix
    4. Price vs Feature Value Scatter Data
    5. Inflation-Adjusted Analysis
    6. Executive KPIs
    """
    conn = get_historical_db_connection()
    cursor = conn.cursor()

    is_ev = (vehicle_type.upper() == "EV")
    clean_name = model_name.strip()

    # 1. Fetch Live Showroom Model & Lifespan Bounds
    cursor.execute("""
        SELECT cm.model_id, cm.model_name, cm.segment_id, s.segment_name
        FROM car_models cm
        JOIN companies co ON cm.company_id = co.company_id
        LEFT JOIN segments s ON cm.segment_id = s.segment_id
        WHERE UPPER(cm.model_name) = UPPER(?) AND UPPER(co.company_name) = UPPER(?)
    """, [clean_name, company])
    l_model = cursor.fetchone()

    # Dynamically determine the live generation's starting year based on model facelift history
    m_upper = clean_name.upper().replace(".EV", "").replace(" EV", "").strip()
    if m_upper == "TIGOR":
        live_start_yr = 2020
    elif m_upper in ["HARRIER", "SAFARI"]:
        live_start_yr = 2023
    else:
        live_start_yr = 2024

    live_yr_range = f"{live_start_yr}-2026"
    live_gen_label = f"Current ({live_yr_range})"

    # 2. Fetch Historical Generations for Model
    cursor.execute("""
        SELECT hm.model_id, hm.model_name, hm.model_year_range, hm.full_display_name
        FROM historical_car_models hm
        JOIN companies co ON hm.company_id = co.company_id
        WHERE UPPER(hm.model_name) = UPPER(?) AND UPPER(co.company_name) = UPPER(?)
        ORDER BY hm.model_year_range ASC
    """, [clean_name, company])
    h_models = cursor.fetchall()

    generational_timeline = []
    all_gen_variants = []

    for idx, hm in enumerate(h_models):
        mid = hm["model_id"]
        raw_yr = hm["model_year_range"] or f"Gen {idx+1}"
        yr = _detect_model_year_range_from_variants(cursor, mid, raw_yr)

        # Ensure timeline chronological continuity:
        # If live showroom model exists, cap the preceding historical generation's end year to live_start_yr
        if l_model and idx == len(h_models) - 1 and "-" in yr:
            parts = yr.split("-")
            if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
                s_yr = int(parts[0])
                e_yr = int(parts[1])
                if s_yr < live_start_yr and e_yr >= live_start_yr:
                    yr = f"{s_yr}-{live_start_yr}"
                elif s_yr >= live_start_yr:
                    yr = f"{s_yr} (Launch)"

        cursor.execute("""
            SELECT variant_id, variant_name, price_lakhs, variant_tag
            FROM historical_variants
            WHERE model_id = ? AND price_lakhs > 0
            ORDER BY price_lakhs ASC
        """, [mid])
        v_rows = cursor.fetchall()

        if v_rows:
            h_filtered = []
            for v in v_rows:
                attrs = _parse_variant_attributes(v["variant_name"], is_ev=is_ev)
                if fuel_filter and fuel_filter.lower() != "all" and attrs["fuel"].lower() != fuel_filter.lower():
                    continue
                if transmission_filter and transmission_filter.lower() != "all":
                    tf = transmission_filter.lower()
                    if tf in ["automatic", "all_automatic", "all automatic", "auto"]:
                        if attrs["transmission"].lower() == "manual":
                            continue
                    elif attrs["transmission"].lower() != tf:
                        continue
                h_filtered.append(v)

            target_rows = h_filtered if h_filtered else v_rows
            prices = [v["price_lakhs"] for v in target_rows]
            min_p = round(min(prices), 2)
            max_p = round(max(prices), 2)
            avg_p = round(sum(prices) / len(prices), 2)
            med_p = round(sorted(prices)[len(prices) // 2], 2)

            generational_timeline.append({
                "generation": f"Gen {idx+1}",
                "gen_label": yr,
                "year_range": yr,
                "base_price": min_p,
                "top_price": max_p,
                "avg_price": avg_p,
                "median_price": med_p,
                "spread": round(max_p - min_p, 2),
                "variant_count": len(target_rows),
                "is_current": False
            })

    current_variants = []

    if l_model:
        live_mid = l_model["model_id"]
        cursor.execute("""
            SELECT v.variant_id, v.variant_name, v.price_lakhs, v.variant_tag,
                   COUNT(vf.feature_id) as feature_count
            FROM variants v
            LEFT JOIN variant_features vf ON v.variant_id = vf.variant_id
            WHERE v.model_id = ? AND v.price_lakhs > 0
            GROUP BY v.variant_id
            ORDER BY v.price_lakhs ASC
        """, [live_mid])
        l_variants = cursor.fetchall()

        for v in l_variants:
            v_name = v["variant_name"]
            attrs = _parse_variant_attributes(v_name, is_ev=is_ev)
            f_count = v["feature_count"] or 0
            p_val = round(v["price_lakhs"], 2)
            val_score = round(f_count / p_val, 1) if p_val > 0 else 0.0

            current_variants.append({
                "variant_id": v["variant_id"],
                "variant_name": v_name,
                "price_lakhs": p_val,
                "variant_tag": v["variant_tag"] or "Standard",
                "fuel": attrs["fuel"],
                "transmission": attrs["transmission"],
                "feature_count": f_count,
                "value_score": val_score
            })

    # Apply optional fuel and transmission filters for current variant ladder
    filtered_ladder = current_variants
    if fuel_filter and fuel_filter.lower() != "all":
        filtered_ladder = [v for v in filtered_ladder if v["fuel"].lower() == fuel_filter.lower()]
    if transmission_filter and transmission_filter.lower() != "all":
        tf = transmission_filter.lower()
        if tf in ["automatic", "all_automatic", "all automatic", "auto"]:
            filtered_ladder = [v for v in filtered_ladder if v["transmission"].lower() != "manual"]
        else:
            filtered_ladder = [v for v in filtered_ladder if v["transmission"].lower() == tf]

    # Active current variants for timeline, KPIs and competitor benchmarks
    active_current = filtered_ladder if filtered_ladder else current_variants

    if active_current:
        curr_prices = [cv["price_lakhs"] for cv in active_current]
        min_curr = round(min(curr_prices), 2)
        max_curr = round(max(curr_prices), 2)
        avg_curr = round(sum(curr_prices) / len(curr_prices), 2)
        med_curr = round(sorted(curr_prices)[len(curr_prices) // 2], 2)

        gen_idx = len(generational_timeline) + 1
        generational_timeline.append({
            "generation": f"Gen {gen_idx}" if len(generational_timeline) > 0 else "Gen 1",
            "gen_label": live_gen_label,
            "year_range": live_yr_range,
            "base_price": min_curr,
            "top_price": max_curr,
            "avg_price": avg_curr,
            "median_price": med_curr,
            "spread": round(max_curr - min_curr, 2),
            "variant_count": len(active_current),
            "is_current": True
        })

    # 3. Competitor Multi-Generation Benchmarking & Longitudinal Intelligence
    rival_names = TATA_RIVALS_MAP.get(clean_name.upper(), [])
    competitor_benchmarks = []
    competitor_timelines = []

    # Include Tata model as baseline benchmark
    tata_base = active_current[0]["price_lakhs"] if active_current else 0.0
    tata_top = active_current[-1]["price_lakhs"] if active_current else 0.0
    tata_mid_idx = len(active_current) // 2
    tata_mid = active_current[tata_mid_idx]["price_lakhs"] if active_current else 0.0
    tata_avg = round(sum(v["price_lakhs"] for v in active_current) / len(active_current), 2) if active_current else 0.0

    for idx, r_name in enumerate(rival_names):
        r_upper = r_name.strip().upper()
        r_color = RIVAL_COLORS.get(r_upper, RIVAL_FALLBACK_PALETTE[idx % len(RIVAL_FALLBACK_PALETTE)])

        # Query all historical models
        cursor.execute("""
            SELECT m.model_id, m.model_name, m.model_year_range, co.company_name
            FROM historical_car_models m
            JOIN companies co ON m.company_id = co.company_id
            WHERE UPPER(m.model_name) = ?
            ORDER BY m.model_year_range ASC
        """, [r_upper])
        hist_models = cursor.fetchall()

        # Query live showroom model
        cursor.execute("""
            SELECT cm.model_id, cm.model_name, co.company_name
            FROM car_models cm
            JOIN companies co ON cm.company_id = co.company_id
            WHERE UPPER(cm.model_name) = ?
        """, [r_upper])
        live_model = cursor.fetchone()

        co_name = hist_models[0]["company_name"] if hist_models else (live_model["company_name"] if live_model else "Competitor")

        timeline = []

        # Process historical generations
        for hm in hist_models:
            cursor.execute("""
                SELECT variant_name, price_lakhs
                FROM historical_variants
                WHERE model_id = ? AND price_lakhs > 0
                ORDER BY price_lakhs ASC
            """, [hm["model_id"]])
            v_rows = cursor.fetchall()
            if not v_rows:
                continue

            filtered_v = v_rows
            if transmission_filter and transmission_filter.lower() != "all":
                tf = transmission_filter.lower()
                if tf in ["automatic", "all_automatic", "all automatic", "auto"]:
                    filtered_v = [rv for rv in filtered_v if _parse_variant_attributes(rv["variant_name"], is_ev=is_ev)["transmission"].lower() != "manual"]
                else:
                    filtered_v = [rv for rv in filtered_v if _parse_variant_attributes(rv["variant_name"], is_ev=is_ev)["transmission"].lower() == tf]

            if fuel_filter and fuel_filter.lower() != "all":
                filtered_v = [rv for rv in filtered_v if _parse_variant_attributes(rv["variant_name"], is_ev=is_ev)["fuel"].lower() == fuel_filter.lower()]

            if filtered_v:
                prices = [v["price_lakhs"] for v in filtered_v]
                yr = hm["model_year_range"] or "Historical"
                sy = int(yr.split("-")[0]) if "-" in yr and yr.split("-")[0].isdigit() else 2020
                timeline.append({
                    "gen_label": yr,
                    "year_range": yr,
                    "start_year": sy,
                    "base_price": round(min(prices), 2),
                    "top_price": round(max(prices), 2),
                    "avg_price": round(sum(prices) / len(prices), 2),
                    "variant_count": len(prices),
                    "is_current": False
                })

        # Process live showroom generation (or fallback to latest historical if no live record exists)
        latest_r_variants = []
        if live_model:
            cursor.execute("""
                SELECT v.variant_id, v.variant_name, v.price_lakhs, v.variant_tag,
                       COUNT(vf.feature_id) as feature_count
                FROM variants v
                LEFT JOIN variant_features vf ON v.variant_id = vf.variant_id
                WHERE v.model_id = ? AND v.price_lakhs > 0
                GROUP BY v.variant_id
                ORDER BY v.price_lakhs ASC
            """, [live_model["model_id"]])
            latest_r_variants = cursor.fetchall()
        elif hist_models:
            latest_hm = hist_models[-1]
            cursor.execute("""
                SELECT v.variant_id, v.variant_name, v.price_lakhs, v.variant_tag,
                       COUNT(vf.feature_id) as feature_count
                FROM historical_variants v
                LEFT JOIN historical_variant_features vf ON v.variant_id = vf.variant_id
                WHERE v.model_id = ? AND v.price_lakhs > 0
                GROUP BY v.variant_id
                ORDER BY v.price_lakhs ASC
            """, [latest_hm["model_id"]])
            latest_r_variants = cursor.fetchall()

        if latest_r_variants:
            filtered_live_v = []
            for rv in latest_r_variants:
                v_attrs = _parse_variant_attributes(rv["variant_name"], is_ev=is_ev)
                if transmission_filter and transmission_filter.lower() != "all":
                    tf = transmission_filter.lower()
                    if tf in ["automatic", "all_automatic", "all automatic", "auto"]:
                        if v_attrs["transmission"].lower() == "manual":
                            continue
                    elif v_attrs["transmission"].lower() != tf:
                        continue

                if fuel_filter and fuel_filter.lower() != "all":
                    if v_attrs["fuel"].lower() != fuel_filter.lower():
                        continue

                f_cnt = rv["feature_count"] or 0
                p_val = round(rv["price_lakhs"], 2)
                v_score = round(f_cnt / p_val, 1) if p_val > 0 else 0.0

                filtered_live_v.append({
                    "variant_id": rv["variant_id"],
                    "variant_name": rv["variant_name"],
                    "price_lakhs": p_val,
                    "variant_tag": rv["variant_tag"] or "Standard",
                    "fuel": v_attrs["fuel"],
                    "transmission": v_attrs["transmission"],
                    "feature_count": f_cnt,
                    "value_score": v_score
                })

            if filtered_live_v:
                prices = [v["price_lakhs"] for v in filtered_live_v]
                cur_p = {
                    "gen_label": "Current (2024-2026)",
                    "year_range": "2024-2026",
                    "start_year": 2024,
                    "base_price": round(min(prices), 2),
                    "top_price": round(max(prices), 2),
                    "avg_price": round(sum(prices) / len(prices), 2),
                    "variant_count": len(prices),
                    "is_current": True
                }
                timeline.append(cur_p)

                r_base_p = cur_p["base_price"]
                r_top_p = cur_p["top_price"]
                r_mid_p = round(sorted(prices)[len(prices) // 2], 2)
                r_avg_p = cur_p["avg_price"]
                base_delta = round(r_base_p - tata_base, 2)
                top_delta = round(r_top_p - tata_top, 2)
                avg_delta = round(r_avg_p - tata_avg, 2)

                base_v = filtered_live_v[0]
                mid_v = filtered_live_v[len(filtered_live_v) // 2]
                top_v = filtered_live_v[-1]
                avg_v_score = round(sum(v["value_score"] for v in filtered_live_v) / len(filtered_live_v), 1)
                avg_f_cnt = round(sum(v["feature_count"] for v in filtered_live_v) / len(filtered_live_v), 1)

                competitor_benchmarks.append({
                    "model_name": r_name,
                    "company_name": co_name,
                    "color": r_color,
                    "variant_count": len(filtered_live_v),
                    "base_variant": base_v["variant_name"],
                    "base_price": r_base_p,
                    "base_feature_count": base_v["feature_count"],
                    "base_value_score": base_v["value_score"],
                    "mid_variant": mid_v["variant_name"],
                    "mid_price": r_mid_p,
                    "mid_feature_count": mid_v["feature_count"],
                    "mid_value_score": mid_v["value_score"],
                    "top_variant": top_v["variant_name"],
                    "top_price": r_top_p,
                    "top_feature_count": top_v["feature_count"],
                    "top_value_score": top_v["value_score"],
                    "avg_price": r_avg_p,
                    "avg_feature_count": avg_f_cnt,
                    "avg_value_score": avg_v_score,
                    "price_spread": round(r_top_p - r_base_p, 2),
                    "delta_vs_tata_base": base_delta,
                    "delta_vs_tata_top": top_delta,
                    "delta_vs_tata_avg": avg_delta,
                    "tata_posture_base": "lead" if base_delta > 0.3 else ("gap" if base_delta < -0.3 else "parity"),
                    "variants": filtered_live_v
                })

        if timeline:
            competitor_timelines.append({
                "model_name": r_name,
                "company_name": co_name,
                "color": r_color,
                "timeline": timeline
            })

    # Peer Averages
    peer_avg_base = 0.0
    peer_avg_top = 0.0
    peer_avg_mean = 0.0
    if competitor_benchmarks:
        peer_avg_base = round(sum(c["base_price"] for c in competitor_benchmarks) / len(competitor_benchmarks), 2)
        peer_avg_top = round(sum(c["top_price"] for c in competitor_benchmarks) / len(competitor_benchmarks), 2)
        peer_avg_mean = round(sum(c["avg_price"] for c in competitor_benchmarks) / len(competitor_benchmarks), 2)

    # 4. Showroom Price Spectrum (Current Lineup Span for Tata + All Competitors)
    price_spectrum = [
        {
            "model_name": f"Tata {clean_name.title()}",
            "company_name": "Tata Motors",
            "base_price": tata_base,
            "top_price": tata_top,
            "avg_price": tata_avg,
            "price_spread": round(tata_top - tata_base, 2),
            "variant_count": len(active_current),
            "is_tata": True,
            "color": "#2563eb",
            "delta_vs_tata_base": 0.0,
            "delta_vs_tata_top": 0.0
        }
    ]
    for cb in competitor_benchmarks:
        price_spectrum.append({
            "model_name": f"{cb['company_name']} {cb['model_name']}",
            "company_name": cb["company_name"],
            "base_price": cb["base_price"],
            "top_price": cb["top_price"],
            "avg_price": cb["avg_price"],
            "price_spread": cb["price_spread"],
            "variant_count": cb["variant_count"],
            "is_tata": False,
            "color": cb["color"],
            "delta_vs_tata_base": cb["delta_vs_tata_base"],
            "delta_vs_tata_top": cb["delta_vs_tata_top"]
        })

    # 5. Calendar Era Benchmarking (Chronological Alignment across Generations)
    def _extract_start_year(val: Any, fallback: int = 2020) -> int:
        m = re.search(r'\b(19\d\d|20\d\d)\b', str(val))
        return int(m.group(1)) if m else fallback

    raw_eras = [
        {"raw_id": "era_1", "era_type": "launch", "years": (1990, 2019)},
        {"raw_id": "era_2", "era_type": "update", "years": (2020, 2023)},
        {"raw_id": "era_3", "era_type": "current", "years": (2024, 2026)}
    ]

    candidate_eras = []
    for ed in raw_eras:
        y_min, y_max = ed["years"]
        era_models = []

        # Find Tata generation in this era
        t_gen_found = None
        t_sy = 2024
        if ed["raw_id"] == "era_3":
            for tg in reversed(generational_timeline):
                if tg.get("is_current"):
                    t_gen_found = tg
                    t_sy = _extract_start_year(tg.get("year_range", ""), 2024)
                    break
            if not t_gen_found and generational_timeline:
                t_gen_found = generational_timeline[-1]
                t_sy = _extract_start_year(t_gen_found.get("year_range", ""), 2024)
        else:
            for tg in generational_timeline:
                yr = tg.get("year_range", "")
                sy = _extract_start_year(yr, 2020)
                if not tg.get("is_current") and (y_min <= sy <= y_max):
                    t_gen_found = tg
                    t_sy = sy
                    break

        if t_gen_found:
            is_first_gen = (t_gen_found == generational_timeline[0])
            if ed["raw_id"] == "era_3":
                t_badge = "Current Lineup"
            elif is_first_gen:
                t_badge = f"Launched {t_sy}"
            else:
                t_badge = f"Gen 2 / Facelift • {t_sy}"

            era_models.append({
                "model_name": f"Tata {clean_name.title()}",
                "company_name": "Tata Motors",
                "is_tata": True,
                "color": "#2563eb",
                "gen_label": t_badge,
                "launch_year": t_sy,
                "base_price": t_gen_found["base_price"],
                "top_price": t_gen_found["top_price"],
                "avg_price": t_gen_found["avg_price"],
                "variant_count": t_gen_found["variant_count"]
            })

        # Find competitor generations in this era
        for ctl in competitor_timelines:
            r_gen_found = None
            if ed["raw_id"] == "era_3":
                for t in reversed(ctl["timeline"]):
                    if t.get("is_current"):
                        r_gen_found = t
                        break
                if not r_gen_found and ctl["timeline"]:
                    r_gen_found = ctl["timeline"][-1]
            else:
                for t in ctl["timeline"]:
                    if not t.get("is_current") and (y_min <= t.get("start_year", 2020) <= y_max):
                        r_gen_found = t
                        break

            if r_gen_found:
                r_start_yr = _extract_start_year(r_gen_found.get("start_year") or r_gen_found.get("year_range") or "2020")
                earlier_gens = [
                    pt for pt in ctl["timeline"]
                    if _extract_start_year(pt.get("start_year") or pt.get("year_range") or "2024") < r_start_yr
                    and not pt.get("is_current")
                ]
                if ed["raw_id"] == "era_3":
                    r_badge = "Current Lineup"
                elif earlier_gens:
                    r_badge = f"Gen 2 / Facelift • {r_start_yr}"
                else:
                    r_badge = f"Launched {r_start_yr}"

                era_models.append({
                    "model_name": ctl["model_name"],
                    "company_name": ctl["company_name"],
                    "is_tata": False,
                    "color": ctl["color"],
                    "gen_label": r_badge,
                    "launch_year": r_start_yr,
                    "base_price": r_gen_found["base_price"],
                    "top_price": r_gen_found["top_price"],
                    "avg_price": r_gen_found["avg_price"],
                    "variant_count": r_gen_found["variant_count"]
                })

        if era_models:
            candidate_eras.append({
                "era_type": ed["era_type"],
                "models": era_models
            })

    # Dynamically number and label the valid eras sequentially so it always starts at Phase 1
    calendar_era_benchmarks = []
    total_phases = len(candidate_eras)
    for p_idx, ce in enumerate(candidate_eras):
        phase_num = p_idx + 1
        etype = ce["era_type"]

        if etype == "current":
            label = f"Phase {phase_num}: Current Showroom Lineup"
        elif p_idx == 0:
            # First phase is ALWAYS Segment Launch
            label = f"Phase {phase_num}: Segment Launch (1st Gen Models)"
        elif p_idx == 1 and total_phases >= 3:
            label = f"Phase {phase_num}: Facelifts & Generation Updates"
        else:
            label = f"Phase {phase_num}: Facelifts & Generation Updates"

        calendar_era_benchmarks.append({
            "era_label": label,
            "models": ce["models"]
        })

    # 6. Multi-Brand Unified Chart Data Points
    all_milestone_years = set()
    for tg in generational_timeline:
        if tg.get("is_current"):
            all_milestone_years.add(2026)
        else:
            yr = tg.get("year_range", "")
            sy = int(yr.split("-")[0]) if "-" in yr and yr.split("-")[0].isdigit() else 2020
            all_milestone_years.add(sy)
    for ctl in competitor_timelines:
        for t in ctl["timeline"]:
            if t.get("is_current"):
                all_milestone_years.add(2026)
            else:
                all_milestone_years.add(t.get("start_year", 2020))

    sorted_years = sorted(list(all_milestone_years))
    multi_brand_chart_data = []

    for y in sorted_years:
        label = str(y)
        pt = {
            "year": y,
            "label": label,
            "tata_base": None,
            "tata_top": None,
            "tata_avg": None,
            "tata_label": None
        }
        for tg in generational_timeline:
            yr = tg.get("year_range", "")
            sy = 2026 if tg.get("is_current") else (int(yr.split("-")[0]) if "-" in yr and yr.split("-")[0].isdigit() else 2020)
            if sy == y or (y >= 2026 and tg.get("is_current")):
                pt["tata_base"] = tg["base_price"]
                pt["tata_top"] = tg["top_price"]
                pt["tata_avg"] = tg["avg_price"]
                pt["tata_label"] = tg.get("gen_label")

        for ctl in competitor_timelines:
            r_k = ctl["model_name"].replace(" ", "_").replace("-", "_").replace(".", "_")
            pt[f"{r_k}_base"] = None
            pt[f"{r_k}_top"] = None
            pt[f"{r_k}_avg"] = None
            pt[f"{r_k}_label"] = None
            for t in ctl["timeline"]:
                t_sy = 2026 if t.get("is_current") else t.get("start_year", 2020)
                if t_sy == y or (y >= 2026 and t.get("is_current")):
                    pt[f"{r_k}_base"] = t["base_price"]
                    pt[f"{r_k}_top"] = t["top_price"]
                    pt[f"{r_k}_avg"] = t["avg_price"]
                    pt[f"{r_k}_label"] = t["gen_label"]

        multi_brand_chart_data.append(pt)

    # 7. Inflation Adjustment Context
    inflation_data = None
    if len(generational_timeline) >= 2:
        first_gen = generational_timeline[0]
        curr_gen = generational_timeline[-1]
        y_first = re.search(r'\d{4}', first_gen["year_range"])
        y_curr = re.search(r'\d{4}', curr_gen["gen_label"]) or re.search(r'\d{4}', curr_gen["year_range"])
        s_first = int(y_first.group(0)) if y_first else 2017
        s_curr = int(y_curr.group(0)) if y_curr else 2026

        years_diff = max(1, s_curr - s_first)
        inf_ctx = _compute_inflation_context(
            base_floor=first_gen["base_price"],
            curr_floor=curr_gen["base_price"],
            base_gen_start_yr=s_first,
            curr_gen_start_yr=s_curr
        )
        inf_factor = inf_ctx.get("inflation_factor", 1.0)

        nom_base_change = round(((curr_gen["base_price"] - first_gen["base_price"]) / first_gen["base_price"]) * 100, 1)
        real_base_curr = round(curr_gen["base_price"] / inf_factor, 2)
        real_base_change = round(((real_base_curr - first_gen["base_price"]) / first_gen["base_price"]) * 100, 1)

        inflation_data = {
            "start_year": s_first,
            "current_year": s_curr,
            "years_elapsed": years_diff,
            "inflation_factor": inf_factor,
            "nominal_base_change_pct": nom_base_change,
            "real_base_change_pct": real_base_change,
            "real_base_price_lakhs": real_base_curr,
            "scenario_note": inf_ctx.get("inflation_scenario_note")
        }

    # 8. Executive KPIs
    best_v = max(active_current, key=lambda x: x["value_score"]) if active_current else None
    kpis = {
        "current_base_price": tata_base,
        "current_top_price": tata_top,
        "price_band_width": round(tata_top - tata_base, 2),
        "total_variants": len(active_current),
        "peer_avg_base": peer_avg_base,
        "peer_avg_top": peer_avg_top,
        "base_price_advantage": round(peer_avg_base - tata_base, 2) if peer_avg_base > 0 else 0.0,
        "generations_tracked": len(generational_timeline),
        "best_value_variant": best_v["variant_name"] if best_v else None,
        "best_value_score": best_v["value_score"] if best_v else 0.0
    }

    # 9. Value & Feature Density Intelligence (Tata + Competitors)
    tata_base_v = active_current[0] if active_current else None
    tata_mid_v = active_current[len(active_current) // 2] if active_current else None
    tata_top_v = active_current[-1] if active_current else None
    tata_avg_val = round(sum(v["value_score"] for v in active_current) / len(active_current), 1) if active_current else 0.0
    tata_avg_feat = round(sum(v["feature_count"] for v in active_current) / len(active_current), 1) if active_current else 0.0

    tata_benchmark_entry = {
        "model_name": clean_name,
        "company_name": "TATA MOTORS",
        "is_tata": True,
        "color": "#2563eb",
        "variant_count": len(active_current),
        "base_variant": tata_base_v["variant_name"] if tata_base_v else "",
        "base_price": tata_base_v["price_lakhs"] if tata_base_v else 0.0,
        "base_feature_count": tata_base_v["feature_count"] if tata_base_v else 0,
        "base_value_score": tata_base_v["value_score"] if tata_base_v else 0.0,
        "mid_variant": tata_mid_v["variant_name"] if tata_mid_v else "",
        "mid_price": tata_mid_v["price_lakhs"] if tata_mid_v else 0.0,
        "mid_feature_count": tata_mid_v["feature_count"] if tata_mid_v else 0,
        "mid_value_score": tata_mid_v["value_score"] if tata_mid_v else 0.0,
        "top_variant": tata_top_v["variant_name"] if tata_top_v else "",
        "top_price": tata_top_v["price_lakhs"] if tata_top_v else 0.0,
        "top_feature_count": tata_top_v["feature_count"] if tata_top_v else 0,
        "top_value_score": tata_top_v["value_score"] if tata_top_v else 0.0,
        "avg_price": tata_avg,
        "avg_feature_count": tata_avg_feat,
        "avg_value_score": tata_avg_val,
        "price_spread": round(tata_top - tata_base, 2) if active_current else 0.0,
        "delta_vs_tata_base": 0.0,
        "delta_vs_tata_top": 0.0,
        "delta_vs_tata_avg": 0.0,
        "tata_posture_base": "baseline",
        "variants": active_current
    }

    key_trim_comparison = [
        {
            "tier_key": "base",
            "tier_label": "Entry Floor (Base)",
            "description": "Base Showroom Entry Comparison",
            "items": [
                {
                    "brand": "TATA MOTORS",
                    "model": f"Tata {clean_name}",
                    "short_name": f"{clean_name} (Tata)",
                    "variant": tata_benchmark_entry["base_variant"],
                    "price_lakhs": tata_benchmark_entry["base_price"],
                    "feature_count": tata_benchmark_entry["base_feature_count"],
                    "value_score": tata_benchmark_entry["base_value_score"],
                    "is_tata": True,
                    "color": "#2563eb"
                }
            ] + [
                {
                    "brand": cb["company_name"],
                    "model": cb["model_name"],
                    "short_name": f"{cb['model_name']} ({cb['company_name'].split()[0]})",
                    "variant": cb["base_variant"],
                    "price_lakhs": cb["base_price"],
                    "feature_count": cb.get("base_feature_count", 0),
                    "value_score": cb.get("base_value_score", 0.0),
                    "is_tata": False,
                    "color": cb["color"]
                } for cb in competitor_benchmarks
            ]
        },
        {
            "tier_key": "mid",
            "tier_label": "Core Volume (Mid)",
            "description": "Mid-Level Lineup Trim Comparison",
            "items": [
                {
                    "brand": "TATA MOTORS",
                    "model": f"Tata {clean_name}",
                    "short_name": f"{clean_name} (Tata)",
                    "variant": tata_benchmark_entry["mid_variant"],
                    "price_lakhs": tata_benchmark_entry["mid_price"],
                    "feature_count": tata_benchmark_entry["mid_feature_count"],
                    "value_score": tata_benchmark_entry["mid_value_score"],
                    "is_tata": True,
                    "color": "#2563eb"
                }
            ] + [
                {
                    "brand": cb["company_name"],
                    "model": cb["model_name"],
                    "short_name": f"{cb['model_name']} ({cb['company_name'].split()[0]})",
                    "variant": cb["mid_variant"],
                    "price_lakhs": cb["mid_price"],
                    "feature_count": cb.get("mid_feature_count", 0),
                    "value_score": cb.get("mid_value_score", 0.0),
                    "is_tata": False,
                    "color": cb["color"]
                } for cb in competitor_benchmarks
            ]
        },
        {
            "tier_key": "top",
            "tier_label": "Flagship (Top-Spec)",
            "description": "Top-Spec Technology Flagship",
            "items": [
                {
                    "brand": "TATA MOTORS",
                    "model": f"Tata {clean_name}",
                    "short_name": f"{clean_name} (Tata)",
                    "variant": tata_benchmark_entry["top_variant"],
                    "price_lakhs": tata_benchmark_entry["top_price"],
                    "feature_count": tata_benchmark_entry["top_feature_count"],
                    "value_score": tata_benchmark_entry["top_value_score"],
                    "is_tata": True,
                    "color": "#2563eb"
                }
            ] + [
                {
                    "brand": cb["company_name"],
                    "model": cb["model_name"],
                    "short_name": f"{cb['model_name']} ({cb['company_name'].split()[0]})",
                    "variant": cb["top_variant"],
                    "price_lakhs": cb["top_price"],
                    "feature_count": cb.get("top_feature_count", 0),
                    "value_score": cb.get("top_value_score", 0.0),
                    "is_tata": False,
                    "color": cb["color"]
                } for cb in competitor_benchmarks
            ]
        }
    ]

    conn.close()

    available_fuels = sorted(list(set(v["fuel"] for v in current_variants)))
    available_transmissions = sorted(list(set(v["transmission"] for v in current_variants)))

    fuel_trans_map = {}
    trans_fuel_map = {}
    for v in current_variants:
        f = v["fuel"]
        t = v["transmission"]
        if f not in fuel_trans_map:
            fuel_trans_map[f] = []
        if t not in fuel_trans_map[f]:
            fuel_trans_map[f].append(t)
        if t not in trans_fuel_map:
            trans_fuel_map[t] = []
        if f not in trans_fuel_map[t]:
            trans_fuel_map[t].append(f)

    return {
        "model_name": clean_name,
        "company": company,
        "vehicle_type": vehicle_type,
        "segment_name": l_model["segment_name"] if l_model else "Unknown",
        "available_fuels": available_fuels,
        "available_transmissions": available_transmissions,
        "fuel_transmission_map": fuel_trans_map,
        "transmission_fuel_map": trans_fuel_map,
        "generational_timeline": generational_timeline,
        "variant_ladder": filtered_ladder,
        "full_variant_ladder": current_variants,
        "total_unfiltered_variants": len(current_variants),
        "competitor_benchmarks": competitor_benchmarks,
        "competitor_timelines": competitor_timelines,
        "price_spectrum": price_spectrum,
        "calendar_era_benchmarks": calendar_era_benchmarks,
        "multi_brand_chart_data": multi_brand_chart_data,
        "peer_averages": {
            "base_price": peer_avg_base,
            "top_price": peer_avg_top,
            "avg_price": peer_avg_mean
        },
        "inflation_analysis": inflation_data,
        "kpis": kpis,
        "value_benchmarks": [tata_benchmark_entry] + competitor_benchmarks,
        "key_trim_comparison": key_trim_comparison
    }
