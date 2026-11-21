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
    for r in rows:
        m_name = r["model_name"]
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

    # 3. Competitor Benchmarking Matrix
    rival_names = TATA_RIVALS_MAP.get(clean_name.upper(), [])
    competitor_benchmarks = []

    # Include Tata model as baseline benchmark
    tata_base = active_current[0]["price_lakhs"] if active_current else 0.0
    tata_top = active_current[-1]["price_lakhs"] if active_current else 0.0
    tata_mid_idx = len(active_current) // 2
    tata_mid = active_current[tata_mid_idx]["price_lakhs"] if active_current else 0.0
    tata_avg = round(sum(v["price_lakhs"] for v in active_current) / len(active_current), 2) if active_current else 0.0

    for r_name in rival_names:
        cursor.execute("""
            SELECT cm.model_id, cm.model_name, co.company_name
            FROM car_models cm
            JOIN companies co ON cm.company_id = co.company_id
            WHERE UPPER(cm.model_name) = UPPER(?)
        """, [r_name])
        r_model = cursor.fetchone()

        if r_model:
            cursor.execute("""
                SELECT variant_name, price_lakhs, variant_tag
                FROM variants
                WHERE model_id = ? AND price_lakhs > 0
                ORDER BY price_lakhs ASC
            """, [r_model["model_id"]])
            r_variants_raw = cursor.fetchall()

            # Filter competitor variants by same transmission / fuel if available
            r_variants = r_variants_raw
            if transmission_filter and transmission_filter.lower() != "all":
                tf = transmission_filter.lower()
                if tf in ["automatic", "all_automatic", "all automatic", "auto"]:
                    matched = [rv for rv in r_variants if _parse_variant_attributes(rv["variant_name"])["transmission"].lower() != "manual"]
                else:
                    matched = [rv for rv in r_variants if _parse_variant_attributes(rv["variant_name"])["transmission"].lower() == tf]
                if matched:
                    r_variants = matched

            if fuel_filter and fuel_filter.lower() != "all":
                matched_f = [rv for rv in r_variants if _parse_variant_attributes(rv["variant_name"])["fuel"].lower() == fuel_filter.lower()]
                if matched_f:
                    r_variants = matched_f

            if r_variants:
                r_prices = [rv["price_lakhs"] for rv in r_variants]
                r_base_p = round(r_prices[0], 2)
                r_top_p = round(r_prices[-1], 2)
                r_mid_p = round(r_prices[len(r_prices) // 2], 2)
                r_avg_p = round(sum(r_prices) / len(r_prices), 2)

                # Delta vs Tata (Positive = Competitor is more expensive, Tata has price advantage)
                # (Negative = Competitor is cheaper, Tata has price premium)
                base_delta = round(r_base_p - tata_base, 2)
                top_delta = round(r_top_p - tata_top, 2)
                avg_delta = round(r_avg_p - tata_avg, 2)

                competitor_benchmarks.append({
                    "model_name": r_name,
                    "company_name": r_model["company_name"],
                    "variant_count": len(r_variants),
                    "base_variant": r_variants[0]["variant_name"],
                    "base_price": r_base_p,
                    "mid_variant": r_variants[len(r_variants) // 2]["variant_name"],
                    "mid_price": r_mid_p,
                    "top_variant": r_variants[-1]["variant_name"],
                    "top_price": r_top_p,
                    "avg_price": r_avg_p,
                    "price_spread": round(r_top_p - r_base_p, 2),
                    "delta_vs_tata_base": base_delta,
                    "delta_vs_tata_top": top_delta,
                    "delta_vs_tata_avg": avg_delta,
                    "tata_posture_base": "lead" if base_delta > 0.3 else ("gap" if base_delta < -0.3 else "parity")
                })

    # Peer Averages
    peer_avg_base = 0.0
    peer_avg_top = 0.0
    peer_avg_mean = 0.0
    if competitor_benchmarks:
        peer_avg_base = round(sum(c["base_price"] for c in competitor_benchmarks) / len(competitor_benchmarks), 2)
        peer_avg_top = round(sum(c["top_price"] for c in competitor_benchmarks) / len(competitor_benchmarks), 2)
        peer_avg_mean = round(sum(c["avg_price"] for c in competitor_benchmarks) / len(competitor_benchmarks), 2)

    # 4. Inflation Adjustment Context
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

    # 5. Executive KPIs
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

    conn.close()

    available_fuels = sorted(list(set(v["fuel"] for v in current_variants)))
    available_transmissions = sorted(list(set(v["transmission"] for v in current_variants)))

    return {
        "model_name": clean_name,
        "company": company,
        "vehicle_type": vehicle_type,
        "segment_name": l_model["segment_name"] if l_model else "Unknown",
        "available_fuels": available_fuels,
        "available_transmissions": available_transmissions,
        "generational_timeline": generational_timeline,
        "variant_ladder": filtered_ladder,
        "total_unfiltered_variants": len(current_variants),
        "competitor_benchmarks": competitor_benchmarks,
        "peer_averages": {
            "base_price": peer_avg_base,
            "top_price": peer_avg_top,
            "avg_price": peer_avg_mean
        },
        "inflation_analysis": inflation_data,
        "kpis": kpis
    }
