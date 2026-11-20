# backend/brand_intelligence_module/feature_trends/segment_wise_progression.py
"""
SEGMENT-WISE FEATURE PROGRESSION ENGINE
Macro S-Curves, category trends, fleet-level democratization, and competitive posture.
"""

import os
import re
import sqlite3
from typing import Dict, List, Any, Optional

try:
    from .common import (
        get_historical_db_connection,
        _build_variant_filter,
        _normalize_feature_name,
        _compute_spec_value,
        _compute_inflation_context,
        _compute_demo_score,
        _get_feature_coverage,
        _union_alias_rates,
        MANDATORY_BASELINE,
        GENUINE_LEGACY,
        STRATEGIC_FEATURES,
        EXCLUDED_ATTRIBUTES,
        TEST_TRACK_NOISE,
        DIMENSION_SPECS,
        ALIAS_GROUPS,
        CANONICAL_CATEGORY_MAP,
        TECH_SUCCESSION,
        ICE_FEATURE_CATEGORIES,
        EV_FEATURE_CATEGORIES,
        CONSUMER_CATEGORIES,
        SPEC_CATEGORIES_TO_EXCLUDE
    )
except (ImportError, ValueError):
    from common import (
        get_historical_db_connection,
        _build_variant_filter,
        _normalize_feature_name,
        _compute_spec_value,
        _compute_inflation_context,
        _compute_demo_score,
        _get_feature_coverage,
        _union_alias_rates,
        MANDATORY_BASELINE,
        GENUINE_LEGACY,
        STRATEGIC_FEATURES,
        EXCLUDED_ATTRIBUTES,
        TEST_TRACK_NOISE,
        DIMENSION_SPECS,
        ALIAS_GROUPS,
        CANONICAL_CATEGORY_MAP,
        TECH_SUCCESSION,
        ICE_FEATURE_CATEGORIES,
        EV_FEATURE_CATEGORIES,
        CONSUMER_CATEGORIES,
        SPEC_CATEGORIES_TO_EXCLUDE
    )

try:
    from .model_wise import _extract_current_model_specs, VERIFIED_OEM_SPECS, _format_car_variant
except (ImportError, ValueError):
    from model_wise import _extract_current_model_specs, VERIFIED_OEM_SPECS, _format_car_variant

def get_available_segments(vehicle_type: Optional[str] = "ICE") -> List[str]:
    conn = get_historical_db_connection()
    c = conn.cursor()
    vtype_clean = (vehicle_type or "ICE").strip().upper()
    c.execute("""
        SELECT s.segment_name, COUNT(DISTINCT v.variant_id) as var_count
        FROM historical_car_models m
        JOIN segments s ON m.segment_id = s.segment_id
        JOIN vehicle_types vt ON m.vehicle_type_id = vt.vehicle_type_id
        JOIN historical_variants v ON m.model_id = v.model_id
        WHERE UPPER(vt.type_name) = ?
        GROUP BY s.segment_name
        ORDER BY var_count DESC
    """, (vtype_clean,))
    rows = c.fetchall()
    conn.close()
    return [r["segment_name"] for r in rows if r["segment_name"]]


def get_feature_categories(vehicle_type: str = "ICE", segment: Optional[str] = None) -> List[str]:
    v_type = (vehicle_type or "ICE").strip().upper()
    cats = EV_FEATURE_CATEGORIES if v_type == "EV" else ICE_FEATURE_CATEGORIES
    consumer_cats = [c for c in cats if c.strip().lower() not in SPEC_CATEGORIES_TO_EXCLUDE]
    return sorted(list(set(consumer_cats)))



def _segment_ladder_status(features, ladder):
    """Explain the existing ladder selection; never invent prices or loosen it."""
    def valid(value):return isinstance(value,(int,float)) and value > 0 and value < float('inf')
    pairs=[f for f in features if valid(f.get('floor_base')) and valid(f.get('floor_curr'))]
    reductions=[f for f in pairs if f['floor_curr'] < f['floor_base']]
    reason='available' if ladder else 'no_features' if not features else 'missing_prices' if not pairs else 'no_price_reduction' if not reductions else 'no_qualifying_features'
    return {'state':'available' if ladder else 'empty','reason':reason,'comparable_pairs':len(pairs),
            'missing_pair_count':len(features)-len(pairs),'nominal_reductions':len(reductions)}




def _generate_synthetic_features(
    cursor: sqlite3.Cursor, 
    all_vids: List[int], 
    placeholders: str,
    live_vids: Optional[List[int]] = None,
    live_offset: int = 10000000
) -> List[Dict[str, Any]]:
    """Synthesizes high-value specification-derived features across both historical and live fleet (F05)."""
    synth = []
    airbag_vids = set()
    screen_vids = set()

    # 1. 6+ Airbags (Standard / Curtain) - Count >= 6
    if all_vids:
        cursor.execute(f"""
            SELECT vf.variant_id
            FROM historical_variant_features vf
            JOIN historical_features f ON vf.feature_id = f.feature_id
            WHERE vf.variant_id IN ({placeholders})
              AND f.feature_name = 'No. of Airbags'
              AND CAST(NULLIF(TRIM(vf.feature_value), '') AS INTEGER) >= 6
        """, all_vids)
        airbag_vids.update(r[0] for r in cursor.fetchall())

    if live_vids:
        live_ph = ",".join(["?"] * len(live_vids))
        cursor.execute(f"""
            SELECT vf.variant_id
            FROM variant_features vf
            JOIN features f ON vf.feature_id = f.feature_id
            WHERE vf.variant_id IN ({live_ph})
              AND f.feature_name = 'No. of Airbags'
              AND CAST(NULLIF(TRIM(vf.feature_value), '') AS INTEGER) >= 6
        """, live_vids)
        airbag_vids.update(live_offset + r[0] for r in cursor.fetchall())

    if airbag_vids:
        synth.append({
            "feature_id": 999901,
            "feature_name": "6+ Airbags (Standard / Curtain)",
            "category_name": "Safety",
            "vids": airbag_vids
        })

    # 2. Large Touchscreen (>=10-inch)
    if all_vids:
        cursor.execute(f"""
            SELECT vf.variant_id, vf.feature_value
            FROM historical_variant_features vf
            JOIN historical_features f ON vf.feature_id = f.feature_id
            WHERE vf.variant_id IN ({placeholders})
              AND f.feature_name = 'Touchscreen Size'
        """, all_vids)
        for vid, val in cursor.fetchall():
            m = re.search(r"(\d+(?:\.\d+)?)", str(val or ""))
            if m and float(m.group(1)) >= 10.0:
                screen_vids.add(vid)

    if live_vids:
        live_ph = ",".join(["?"] * len(live_vids))
        cursor.execute(f"""
            SELECT vf.variant_id, vf.feature_value
            FROM variant_features vf
            JOIN features f ON vf.feature_id = f.feature_id
            WHERE vf.variant_id IN ({live_ph})
              AND f.feature_name = 'Touchscreen Size'
        """, live_vids)
        for vid, val in cursor.fetchall():
            m = re.search(r"(\d+(?:\.\d+)?)", str(val or ""))
            if m and float(m.group(1)) >= 10.0:
                screen_vids.add(live_offset + vid)

    if screen_vids:
        synth.append({
            "feature_id": 999902,
            "feature_name": "Large Touchscreen (≥10-inch)",
            "category_name": "Entertainment & Communication",
            "vids": screen_vids
        })

    return synth



def _build_segment_feature_record(
    fid: int, 
    fname: str, 
    cat: str, 
    eq_variants: set, 
    milestones: List[int],
    base_year: int,
    curr_year: int,
    year_variants: Dict[int, List[int]],
    year_variant_map: Dict[int, Dict[int, Dict[str, Any]]],
    tata_variants_year: Dict[int, List[int]],
    comp_variants_year: Dict[int, List[int]],
    spec_value: Optional[str] = None
) -> Optional[Dict[str, Any]]:
    rates = {}
    floors = {}
    floor_winners = {}
    floor_is_tata = {}
    tata_floors = {}
    tata_floor_winners = {}
    comp_floors = {}
    comp_floor_winners = {}
    tata_rates = {}
    comp_rates = {}

    for y in milestones:
        denom = len(year_variants[y])
        if denom == 0:
            rates[y] = 0.0
            floors[y] = None
            floor_winners[y] = None
            floor_is_tata[y] = False
            tata_floors[y] = None
            tata_floor_winners[y] = None
            comp_floors[y] = None
            comp_floor_winners[y] = None
            tata_rates[y] = 0.0
            comp_rates[y] = 0.0
            continue

        y_equipped = [vid for vid in year_variants[y] if vid in eq_variants]
        rates[y] = round((len(y_equipped) / denom) * 100, 1)

        y_prices = [
            (
                year_variant_map[y][vid]["price"],
                year_variant_map[y][vid]["company"],
                year_variant_map[y][vid]["model"],
                year_variant_map[y][vid]["is_tata"],
                year_variant_map[y][vid].get("variant")
            )
            for vid in y_equipped if year_variant_map[y][vid]["price"] and year_variant_map[y][vid]["price"] > 0
        ]
        if y_prices:
            min_item = min(y_prices, key=lambda x: x[0])
            floors[y] = round(min_item[0], 2)
            raw_vname = min_item[4] if len(min_item) > 4 else min_item[2]
            v_clean = _format_car_variant(min_item[2], raw_vname)
            floor_winners[y] = v_clean
            floor_is_tata[y] = bool(min_item[3])

            tata_prices = [p for p in y_prices if p[3]]
            if tata_prices:
                min_tata = min(tata_prices, key=lambda x: x[0])
                tata_floors[y] = round(min_tata[0], 2)
                raw_tata_vname = min_tata[4] if len(min_tata) > 4 else min_tata[2]
                tata_floor_winners[y] = _format_car_variant(min_tata[2], raw_tata_vname)
            else:
                tata_floors[y] = None
                tata_floor_winners[y] = None

            comp_prices = [p for p in y_prices if not p[3]]
            if comp_prices:
                min_comp = min(comp_prices, key=lambda x: x[0])
                comp_floors[y] = round(min_comp[0], 2)
                raw_comp_vname = min_comp[4] if len(min_comp) > 4 else min_comp[2]
                comp_floor_winners[y] = _format_car_variant(min_comp[2], raw_comp_vname)
            else:
                comp_floors[y] = None
                comp_floor_winners[y] = None
        else:
            floors[y] = None
            floor_winners[y] = None
            floor_is_tata[y] = False
            tata_floors[y] = None
            tata_floor_winners[y] = None
            comp_floors[y] = None
            comp_floor_winners[y] = None

        t_denom = len(tata_variants_year[y])
        t_eq = len([vid for vid in tata_variants_year[y] if vid in eq_variants])
        tata_rates[y] = round((t_eq / t_denom) * 100, 1) if t_denom > 0 else 0.0

        c_denom = len(comp_variants_year[y])
        c_eq = len([vid for vid in comp_variants_year[y] if vid in eq_variants])
        comp_rates[y] = round((c_eq / c_denom) * 100, 1) if c_denom > 0 else 0.0

    p_base = rates.get(base_year, 0.0)
    p_curr = rates.get(curr_year, 0.0)
    delta_p = round(p_curr - p_base, 1)

    # Exclude features that never appeared in this segment during active period (F08)
    # Features with middle-period observations are KEPT.
    active_milestone_rates = [rates.get(y, 0.0) for y in milestones if y in rates]
    if all(r == 0.0 for r in active_milestone_rates):
        return None  # Truly never present across any active milestone — exclude

    # Earliest milestone where floor exists and > 0 (Earliest Market Entry Floor)
    f_base = None
    f_base_year = base_year
    for y in milestones:
        if floors.get(y) is not None and floors[y] > 0:
            f_base = floors[y]
            f_base_year = y
            break

    f_curr = floors.get(curr_year)
    f_curr_year = curr_year
    if f_curr is None:
        for y in reversed(milestones):
            if floors.get(y) is not None and floors[y] > 0:
                f_curr = floors[y]
                f_curr_year = y
                break

    price_drop_pct = None
    if f_base and f_curr and f_base > 0 and f_base > f_curr and f_base_year < f_curr_year:
        price_drop_pct = round(((f_base - f_curr) / f_base) * 100, 1)

    fn_lower = fname.lower().strip()
    is_baseline = fn_lower in MANDATORY_BASELINE
    is_legacy = fn_lower in GENUINE_LEGACY
    is_strategic = (fn_lower in STRATEGIC_FEATURES) or (delta_p >= 20.0) or (p_curr >= 60.0 and p_base == 0.0)

    # Domain-Accurate Lifecycle Status (F13, F08)
    # Clean, intuitive lifecycle classification (Option A: Standard, Trending, Popular, New, Top End Only, Discontinued)
    if p_curr == 0.0:
        lifecycle = "Discontinued"
        lifecycle_type = "legacy_phased_out" if is_legacy else "discontinued"
        quadrant = "Initial State or Phase Out"
        quadrant_color = "rose" if is_legacy else "slate"
    elif delta_p <= -15.0 or (is_legacy and delta_p <= -5.0):
        lifecycle = "Discontinued" if is_legacy else "Declining"
        lifecycle_type = "legacy_phased_out" if is_legacy else "declining_adoption"
        quadrant = "Initial State or Phase Out"
        quadrant_color = "orange"
    elif (is_baseline and p_curr >= 50.0) or p_curr >= 85.0:
        lifecycle = "Standard"
        lifecycle_type = "baseline" if is_baseline else "mature"
        quadrant = "Mature / Standard Baseline"
        quadrant_color = "emerald"
    elif delta_p >= 20.0 and p_curr < 85.0:
        lifecycle = "Trending"
        lifecycle_type = "accelerating"
        quadrant = "Accelerating Megatrends"
        quadrant_color = "blue"
    elif p_curr >= 50.0:
        lifecycle = "Popular"
        lifecycle_type = "mature"
        quadrant = "Mature / Standard Baseline"
        quadrant_color = "emerald"
    elif p_base == 0.0 and p_curr < 50.0:
        lifecycle = "New"
        lifecycle_type = "new_introduced"
        quadrant = "Emerging Tech / Differentiator"
        quadrant_color = "amber"
    else:
        lifecycle = "Top End Only"
        lifecycle_type = "differentiator"
        quadrant = "Emerging Tech / Differentiator"
        quadrant_color = "amber"

    # Monotone Momentum Score (F09):
    if delta_p > 0 and p_base < 100.0:
        velocity_norm_seg = min(100.0, (delta_p / (100.0 - p_base)) * 100.0)
    else:
        velocity_norm_seg = 0.0

    penetration_score_seg = p_curr
    demo_score_seg = _compute_demo_score(price_drop_pct, p_curr)

    raw_score_seg = 0.40 * velocity_norm_seg + 0.40 * penetration_score_seg + 0.20 * demo_score_seg
    momentum_score = int(round(raw_score_seg))
    momentum_score = max(5, min(99, momentum_score))

    rec = {
        "feature_id": fid,
        "feature_name": fname,
        "category_name": cat,
        "rate_base": p_base,
        "rate_curr": p_curr,
        "delta_p": delta_p,
        "floor_base": f_base,
        "floor_base_year": f_base_year,
        "floor_curr": f_curr,
        "floor_curr_year": f_curr_year,
        "floor_winner_curr": floor_winners.get(curr_year) or (floor_winners.get(f_curr_year) if f_curr_year else None),
        "is_competitor_floor": not (floor_is_tata.get(curr_year) if curr_year in floor_is_tata else floor_is_tata.get(f_curr_year, False)),
        "tata_floor_curr": tata_floors.get(curr_year) or (tata_floors.get(f_curr_year) if f_curr_year else None),
        "tata_floor_winner_curr": tata_floor_winners.get(curr_year) or (tata_floor_winners.get(f_curr_year) if f_curr_year else None),
        "comp_floor_curr": comp_floors.get(curr_year) or (comp_floors.get(f_curr_year) if f_curr_year else None),
        "comp_floor_winner_curr": comp_floor_winners.get(curr_year) or (comp_floor_winners.get(f_curr_year) if f_curr_year else None),
        "price_drop_pct": price_drop_pct,
        "momentum_score": momentum_score,
        "lifecycle": lifecycle,
        "lifecycle_type": lifecycle_type,
        "quadrant": quadrant,
        "quadrant_color": quadrant_color,
        "tata_rate_curr": tata_rates.get(curr_year, 0.0),
        "comp_rate_curr": comp_rates.get(curr_year, 0.0),
        "is_strategic": is_strategic,
        "is_baseline": is_baseline,
        "is_legacy": is_legacy,
        "spec_value": spec_value
    }
    for y in milestones:
        rec[f"rate_{y}"] = rates.get(y, 0.0)

    return rec


# ==============================================================================
# 3. HELPER FUNCTIONS: NORMALIZATION & SYNTHETIC SPECS
# ==============================================================================


def compute_segment_specifications(
    cursor: sqlite3.Cursor,
    segment_id: int,
    segment_name: str,
    vehicle_type_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    Computes purely technical vehicle specifications across all competing models in a market segment.
    Compares dimensions, powertrain ratings, and capacities with best-in-class leaders,
    segment ranges (min-max), and segment averages.
    """
    vt_cond = "AND cm.vehicle_type_id = ?" if vehicle_type_id else ""
    params = [segment_id, vehicle_type_id] if vehicle_type_id else [segment_id]

    cursor.execute(f"""
        SELECT cm.model_id, cm.model_name, comp.company_name
        FROM car_models cm
        JOIN companies comp ON cm.company_id = comp.company_id
        WHERE cm.segment_id = ? {vt_cond}
        ORDER BY CASE WHEN UPPER(comp.company_name) = 'TATA' THEN 0 ELSE 1 END, comp.company_name, cm.model_name
    """, params)
    models = cursor.fetchall()

    if not models:
        return {
            "spec_items": [],
            "spec_stats": {"total": 0, "leads": 0, "gaps": 0, "parity": 0},
            "competitors": [],
            "tata_model": None
        }

    tata_model = None
    competitors = []
    model_specs_map = {}

    for m in models:
        m_name = m["model_name"]
        m_comp = m["company_name"]
        is_tata = (m_comp or "").strip().upper() == "TATA"
        if is_tata and not tata_model:
            tata_model = m_name
        if not is_tata:
            competitors.append({"model_name": m_name, "company_name": m_comp})
        raw = _extract_current_model_specs(cursor, m_name)
        model_specs_map[m_name] = (m_comp, raw)

    SPEC_DEFINITIONS = [
        {"key": "power", "name": "Max Power (Peak)", "category": "Engine & Powertrain", "keys": ["Max Power"], "pat": r"(\d+(?:\.\d+)?)\s*bhp", "unit": "bhp", "hib": True},
        {"key": "torque", "name": "Max Torque (Peak)", "category": "Engine & Powertrain", "keys": ["Max Torque"], "pat": r"(\d+(?:\.\d+)?)\s*nm", "unit": "Nm", "hib": True},
        {"key": "displacement", "name": "Engine Displacement", "category": "Engine & Powertrain", "keys": ["Displacement"], "pat": r"(\d+)", "unit": "cc", "hib": True},
        {"key": "diesel_mileage", "name": "ARAI Mileage (Diesel)", "category": "Fuel & Performance", "keys": ["Diesel Mileage ARAI", "ARAI Mileage", "Mileage (ARAI)"], "pat": r"(\d+(?:\.\d+)?)\s*kmpl", "unit": "kmpl", "hib": True},
        {"key": "petrol_mileage", "name": "ARAI Mileage (Petrol)", "category": "Fuel & Performance", "keys": ["Petrol Mileage ARAI", "ARAI Mileage", "Mileage (ARAI)"], "pat": r"(\d+(?:\.\d+)?)\s*kmpl", "unit": "kmpl", "hib": True},
        {"key": "turning_radius", "name": "Turning Radius", "category": "Suspension, Steering & Brakes", "keys": ["Turning Radius"], "pat": r"(\d+(?:\.\d+)?)", "unit": "m", "hib": False},
        {"key": "ground_clearance", "name": "Ground Clearance", "category": "Dimensions & Capacity", "keys": ["Ground Clearance Unladen", "Reported Ground Clearance (Unladen)", "Ground Clearance (Laden)", "Ground Clearance"], "pat": r"(\d+)", "unit": "mm", "hib": True},
        {"key": "boot_space", "name": "Boot Space (Max)", "category": "Dimensions & Capacity", "keys": ["Boot Space", "Reported Boot Space"], "pat": r"(\d+)", "unit": "L", "hib": True},
        {"key": "wheelbase", "name": "Wheel Base", "category": "Dimensions & Capacity", "keys": ["Wheel Base", "Wheelbase"], "pat": r"(\d+)", "unit": "mm", "hib": True},
        {"key": "length", "name": "Overall Length", "category": "Dimensions & Capacity", "keys": ["Length"], "pat": r"(\d+)", "unit": "mm", "hib": None},
        {"key": "width", "name": "Overall Width", "category": "Dimensions & Capacity", "keys": ["Width"], "pat": r"(\d+)", "unit": "mm", "hib": True},
        {"key": "height", "name": "Overall Height", "category": "Dimensions & Capacity", "keys": ["Height"], "pat": r"(\d+)", "unit": "mm", "hib": True},
        {"key": "fuel_tank", "name": "Fuel Tank Capacity", "category": "Dimensions & Capacity", "keys": ["Petrol Fuel Tank Capacity", "Diesel Fuel Tank Capacity", "Fuel Tank Capacity"], "pat": r"(\d+)", "unit": "L", "hib": True},
        {"key": "kerb_weight", "name": "Kerb Weight", "category": "Dimensions & Capacity", "keys": ["Kerb Weight"], "pat": r"(\d+)", "unit": "kg", "hib": None},
        {"key": "seating_capacity", "name": "Seating Capacity", "category": "Dimensions & Capacity", "keys": ["Seating Capacity"], "pat": r"(\d+)", "unit": "Seats", "hib": True},
    ]

    spec_items = []
    leads_cnt = 0
    gaps_cnt = 0
    parity_cnt = 0

    for s in SPEC_DEFINITIONS:
        competitor_values = {}
        all_nums = []
        model_num_map = {}

        for m_name, (m_comp, raw) in model_specs_map.items():
            t_vals = []
            for k in s["keys"]:
                t_vals.extend(list(raw.get(k, [])))
            t_nums = []
            for v in t_vals:
                mat = re.search(s["pat"], v, re.I)
                if mat:
                    t_nums.append(float(mat.group(1)))
            num = max(t_nums) if t_nums else VERIFIED_OEM_SPECS.get(m_name.strip().upper(), {}).get(s["key"])
            if num is not None:
                val_str = f"{num:g} {s['unit']}"
                if (m_comp or "").strip().upper() != "TATA" and m_name != tata_model:
                    competitor_values[m_name] = val_str
                all_nums.append(num)
                model_num_map[m_name] = num
            else:
                if (m_comp or "").strip().upper() != "TATA" and m_name != tata_model:
                    competitor_values[m_name] = "—"

        if not all_nums:
            continue

        avg_val = round(sum(all_nums) / len(all_nums), 1)
        min_val = min(all_nums)
        max_val = max(all_nums)

        if s["hib"] is True:
            leader_val = max_val
            leader_model = [m for m, n in model_num_map.items() if n == max_val][0]
        elif s["hib"] is False:
            leader_val = min_val
            leader_model = [m for m, n in model_num_map.items() if n == min_val][0]
        else:
            leader_val = max_val
            leader_model = [m for m, n in model_num_map.items() if n == max_val][0]

        tata_num = model_num_map.get(tata_model) if tata_model else None
        tata_val_str = competitor_values.get(tata_model, "—") if tata_model else "—"

        status = "parity"
        delta_num = 0.0
        delta_str = "Parity"

        if tata_num is not None and avg_val > 0:
            diff = tata_num - avg_val
            pct = round((diff / avg_val) * 100, 1)
            delta_num = pct
            if s["hib"] is True:
                if pct >= 2.0:
                    status = "lead"
                    delta_str = f"+{pct}% Lead"
                    leads_cnt += 1
                elif pct <= -2.0:
                    status = "gap"
                    delta_str = f"{pct}% Gap"
                    gaps_cnt += 1
                else:
                    status = "parity"
                    delta_str = "Parity"
                    parity_cnt += 1
            elif s["hib"] is False:
                if pct <= -2.0:
                    status = "lead"
                    delta_str = f"+{abs(pct)}% Lead"
                    leads_cnt += 1
                elif pct >= 2.0:
                    status = "gap"
                    delta_str = f"-{pct}% Gap"
                    gaps_cnt += 1
                else:
                    status = "parity"
                    delta_str = "Parity"
                    parity_cnt += 1
            else:
                status = "parity"
                delta_str = f"{pct:+.1f}%"
                parity_cnt += 1
        else:
            parity_cnt += 1

        chart_bars = []
        for m in models:
            m_name = m["model_name"]
            m_comp = m["company_name"]
            n_val = model_num_map.get(m_name)
            if n_val is not None:
                chart_bars.append({
                    "model_name": m_name,
                    "company_name": m_comp,
                    "full_name": f"{m_comp} {m_name}",
                    "value": n_val,
                    "unit": s["unit"],
                    "is_tata": ((m_comp or "").strip().upper() == "TATA"),
                    "is_leader": (m_name == leader_model)
                })

        is_tata_leader = any(b["is_tata"] and b["model_name"] == leader_model for b in chart_bars)

        spec_items.append({
            "spec_key": s["key"],
            "spec_name": s["name"],
            "category": s["category"],
            "unit": s["unit"],
            "tata_value": tata_val_str,
            "tata_num": tata_num,
            "segment_avg": f"{avg_val:g} {s['unit']}",
            "segment_avg_num": avg_val,
            "segment_min": f"{min_val:g} {s['unit']}",
            "segment_max": f"{max_val:g} {s['unit']}",
            "leader_model": leader_model,
            "leader_val": f"{leader_val:g} {s['unit']}",
            "is_tata_leader": is_tata_leader,
            "competitive_status": status,
            "delta_vs_peer": delta_str,
            "delta_num": delta_num,
            "higher_is_better": s["hib"],
            "competitor_values": competitor_values,
            "chart_bars": chart_bars
        })

    return {
        "spec_items": spec_items,
        "spec_stats": {
            "total": len(spec_items),
            "leads": leads_cnt,
            "gaps": gaps_cnt,
            "parity": parity_cnt
        },
        "competitors": competitors,
        "tata_model": tata_model
    }


def compute_segment_trends(
    segment_name: str, 
    vehicle_type: str = "ICE", 
    category_filter: Optional[str] = None
) -> Dict[str, Any]:
    """
    Computes macro feature adoption trends across an entire vehicle segment.
    Uses domain-validated taxonomy to guarantee:
      - Zero essential baseline components in 'Declining / Phasing Out'.
      - Accurate price democratization ladder and momentum scores.
    """
    conn = get_historical_db_connection()
    c = conn.cursor()

    c.execute("SELECT segment_id FROM segments WHERE segment_name = ?", (segment_name,))
    s_row = c.fetchone()
    if not s_row:
        conn.close()
        return {"error": f"Segment '{segment_name}' not found."}
    segment_id = s_row["segment_id"]

    v_type_clean = vehicle_type.strip().upper()
    c.execute("SELECT vehicle_type_id FROM vehicle_types WHERE UPPER(type_name) = ?", (v_type_clean,))
    vt_row = c.fetchone()
    vehicle_type_id = vt_row["vehicle_type_id"] if vt_row else None

    type_filter_hist = "AND m.vehicle_type_id = ?" if vehicle_type_id else ""
    type_filter_live = "AND cm.vehicle_type_id = ?" if vehicle_type_id else ""
    params = [segment_id, vehicle_type_id] if vehicle_type_id else [segment_id]

    # 1. Historical variants for 2018, 2020, 2022, 2024
    c.execute(f"""
        SELECT v.variant_id, v.variant_name, v.price_lakhs, m.model_id, m.model_name, 
               m.model_year_range, co.company_name
        FROM historical_variants v
        JOIN historical_car_models m ON v.model_id = m.model_id
        JOIN companies co ON m.company_id = co.company_id
        WHERE m.segment_id = ? {type_filter_hist}
    """, params)
    raw_hist_variants = c.fetchall()

    # 2. Live production variants for 2026 (Current Active Showroom Fleet)
    c.execute(f"""
        SELECT v.variant_id, v.variant_name, v.price_lakhs, cm.model_id, cm.model_name,
               co.company_name
        FROM variants v
        JOIN car_models cm ON v.model_id = cm.model_id
        JOIN companies co ON cm.company_id = co.company_id
        WHERE cm.segment_id = ? {type_filter_live}
    """, params)
    raw_live_variants = c.fetchall()

    milestones = [2018, 2020, 2022, 2024, 2026]
    LIVE_OFFSET = 10000000

    if not raw_hist_variants and not raw_live_variants:
        specs_data = compute_segment_specifications(c, segment_id, segment_name, vehicle_type_id)
        conn.close()
        return {
            "mode": "segment",
            "segment_name": segment_name,
            "vehicle_type": vehicle_type,
            "total_variants": 0,
            "base_year": 2018,
            "current_year": 2026,
            "active_years": [2018, 2020, 2022, 2024, 2026],
            "milestone_active_counts": {},
            "features": [],
            "kpi": {
                "top_megatrend": None,
                "top_democratization": None,
                "tata_posture": {"leads": [], "gaps": [], "lead_count": 0, "gap_count": 0}
            },
            "quadrants": {"accelerating": [], "mature": [], "emerging": [], "declining": []},
            "s_curves": [],
            "ladder": [],
            "specifications": specs_data
        }

    # When no category_filter is specified (e.g. initial segment selection overview)
    if not category_filter or category_filter.strip() == "" or category_filter in ["All Categories", "All"]:
        specs_data = compute_segment_specifications(c, segment_id, segment_name, vehicle_type_id)
        conn.close()
        return {
            "mode": "segment",
            "segment_name": segment_name,
            "vehicle_type": vehicle_type,
            "available_categories": get_feature_categories(vehicle_type, segment_name),
            "total_variants": len(raw_live_variants) or len(raw_hist_variants),
            "base_year": 2018,
            "current_year": 2026,
            "active_years": [2018, 2020, 2022, 2024, 2026],
            "milestone_active_counts": {},
            "features": [],
            "kpi": {
                "top_megatrend": None,
                "top_democratization": None,
                "tata_posture": {"leads": [], "gaps": [], "lead_count": 0, "gap_count": 0}
            },
            "quadrants": {"accelerating": [], "mature": [], "emerging": [], "declining": []},
            "s_curves": [],
            "ladder": [],
            "specifications": specs_data
        }

    year_variants: Dict[int, List[int]] = {y: [] for y in milestones}
    year_variant_map: Dict[int, Dict[int, Dict[str, Any]]] = {y: {} for y in milestones}
    tata_variants_year: Dict[int, List[int]] = {y: [] for y in milestones}
    comp_variants_year: Dict[int, List[int]] = {y: [] for y in milestones}

    # Populate 2018, 2020, 2022, 2024 from historical records
    for r in raw_hist_variants:
        vid = r["variant_id"]
        p = r["price_lakhs"]
        yr = r["model_year_range"]
        is_tata = (r["company_name"].strip().upper() == "TATA")

        m = re.match(r"(\d{4})-(\d{4})", yr)
        if m:
            sy, ey = int(m.group(1)), int(m.group(2))
            for y in [2018, 2020, 2022, 2024]:
                if sy <= y <= ey:
                    year_variants[y].append(vid)
                    year_variant_map[y][vid] = {
                        "price": p,
                        "model": r["model_name"],
                        "variant": r["variant_name"],
                        "company": r["company_name"],
                        "is_tata": is_tata
                    }
                    if is_tata:
                        tata_variants_year[y].append(vid)
                    else:
                        comp_variants_year[y].append(vid)

    # Populate 2026 from Live Showroom Fleet
    if raw_live_variants:
        for r in raw_live_variants:
            vid = LIVE_OFFSET + r["variant_id"]
            p = r["price_lakhs"]
            is_tata = (r["company_name"].strip().upper() == "TATA")
            year_variants[2026].append(vid)
            year_variant_map[2026][vid] = {
                "price": p,
                "model": r["model_name"],
                "variant": r["variant_name"],
                "company": r["company_name"],
                "is_tata": is_tata
            }
            if is_tata:
                tata_variants_year[2026].append(vid)
            else:
                comp_variants_year[2026].append(vid)
    else:
        # Fallback to historical 2026 if no live variants exist
        for r in raw_hist_variants:
            vid = r["variant_id"]
            p = r["price_lakhs"]
            yr = r["model_year_range"]
            is_tata = (r["company_name"].strip().upper() == "TATA")
            m = re.match(r"(\d{4})-(\d{4})", yr)
            if m:
                sy, ey = int(m.group(1)), int(m.group(2))
                if sy <= 2026 <= ey:
                    year_variants[2026].append(vid)
                    year_variant_map[2026][vid] = {
                        "price": p,
                        "model": r["model_name"],
                        "variant": r["variant_name"],
                        "company": r["company_name"],
                        "is_tata": is_tata
                    }
                    if is_tata:
                        tata_variants_year[2026].append(vid)
                    else:
                        comp_variants_year[2026].append(vid)

    active_years = [y for y in milestones if len(year_variants[y]) > 0]
    base_year = active_years[0] if active_years else 2018
    curr_year = active_years[-1] if active_years else 2026

    v_type_clean = (vehicle_type or "ICE").strip().upper()
    valid_cats = EV_FEATURE_CATEGORIES if v_type_clean == "EV" else ICE_FEATURE_CATEGORIES

    if category_filter and category_filter not in ["All Categories", "All", "", None]:
        # Guard: If a technical specification category is passed to consumer feature trends,
        # return empty consumer trends so it does not render false 100% adoption curves.
        if category_filter.strip().lower() in SPEC_CATEGORIES_TO_EXCLUDE:
            specs_data = compute_segment_specifications(c, segment_id, segment_name, vehicle_type_id)
            conn.close()
            return {
                "segment": segment_name,
                "segment_name": segment_name,
                "vehicle_type": vehicle_type,
                "category": category_filter,
                "note": f"'{category_filter}' is a Technical Specification and is analyzed in the Technical Specifications tab.",
                "features": [],
                "s_curves": [],
                "democratization_ladder": [],
                "quadrants": {"mature": [], "accelerating": [], "emerging": [], "declining": []},
                "specifications": specs_data
            }
    cat_cond_hist = f"AND fc.category_name IN ({','.join(['?'] * len(valid_cats))})"
    cat_cond_live = f"AND fc.category_name IN ({','.join(['?'] * len(valid_cats))})"
    cat_params = list(valid_cats)

    hist_vids = [r["variant_id"] for r in raw_hist_variants]
    live_vids = [r["variant_id"] for r in raw_live_variants]

    canonical_segment_map: Dict[str, Dict[str, Any]] = {}

    # 1. Map Historical Features
    if hist_vids:
        hist_placeholders = ",".join(["?"] * len(hist_vids))
        c.execute(f"""
            SELECT f.feature_id, f.feature_name, fc.category_name, vf.variant_id, vf.feature_value
            FROM historical_features f
            JOIN historical_feature_categories fc ON f.category_id = fc.category_id
            JOIN historical_variant_features vf ON f.feature_id = vf.feature_id
            WHERE vf.variant_id IN ({hist_placeholders})
              {cat_cond_hist}
              AND LOWER(TRIM(vf.feature_value)) NOT IN ('no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil')
        """, hist_vids + cat_params)
        for fid, raw_name, cat, vid, fval in c.fetchall():
            norm_name = _normalize_feature_name(raw_name)
            low_norm = norm_name.lower().strip()
            if low_norm in TEST_TRACK_NOISE:
                continue
            if low_norm in EXCLUDED_ATTRIBUTES:
                continue
            canon_cat = CANONICAL_CATEGORY_MAP.get(norm_name, cat)
            if category_filter and category_filter not in ('All Categories', 'All', '', None):
                if canon_cat.strip().lower() != category_filter.strip().lower():
                    continue
            if norm_name not in canonical_segment_map:
                canonical_segment_map[norm_name] = {"fid": fid, "cat": canon_cat, "vids": set(), "raw_vals": []}
            canonical_segment_map[norm_name]["vids"].add(vid)
            if fval and str(fval).strip() not in ('-', 'N/A', '', 'nil'):
                canonical_segment_map[norm_name]["raw_vals"].append(str(fval).strip())

    # 2. Map Live Features (offset by LIVE_OFFSET)
    if live_vids:
        live_placeholders = ",".join(["?"] * len(live_vids))
        c.execute(f"""
            SELECT f.feature_id, f.feature_name, fc.category_name, vf.variant_id, vf.feature_value
            FROM features f
            JOIN feature_categories fc ON f.category_id = fc.category_id
            JOIN variant_features vf ON f.feature_id = vf.feature_id
            WHERE vf.variant_id IN ({live_placeholders})
              {cat_cond_live}
              AND LOWER(TRIM(vf.feature_value)) NOT IN ('no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil')
        """, live_vids + cat_params)
        for fid, raw_name, cat, vid, fval in c.fetchall():
            norm_name = _normalize_feature_name(raw_name)
            low_norm = norm_name.lower().strip()
            if low_norm in TEST_TRACK_NOISE:
                continue
            if low_norm in EXCLUDED_ATTRIBUTES:
                continue
            canon_cat = CANONICAL_CATEGORY_MAP.get(norm_name, cat)
            if category_filter and category_filter not in ('All Categories', 'All', '', None):
                if canon_cat.strip().lower() != category_filter.strip().lower():
                    continue
            if norm_name not in canonical_segment_map:
                canonical_segment_map[norm_name] = {"fid": fid, "cat": canon_cat, "vids": set(), "raw_vals": []}
            canonical_segment_map[norm_name]["vids"].add(LIVE_OFFSET + vid)
            if fval and str(fval).strip() not in ('-', 'N/A', '', 'nil'):
                canonical_segment_map[norm_name]["raw_vals"].append(str(fval).strip())

    # Dimensional Chassis Propagation:
    # Specs like Ground Clearance, Length, Width, Height, Wheel Base, Boot Space, Seating Capacity
    # are vehicular properties of the model. If recorded for any variant of a model, propagate to sibling variants.
    vid_to_model = {}
    for r in raw_hist_variants:
        vid_to_model[r["variant_id"]] = r["model_name"]
    for r in raw_live_variants:
        vid_to_model[LIVE_OFFSET + r["variant_id"]] = r["model_name"]

    for spec_name in DIMENSION_SPECS:
        if spec_name in canonical_segment_map:
            equipped_models = set(vid_to_model[v] for v in canonical_segment_map[spec_name]["vids"] if v in vid_to_model)
            for v, mname in vid_to_model.items():
                if mname in equipped_models:
                    canonical_segment_map[spec_name]["vids"].add(v)

    # High-value synthetic features across both historical and live fleet (F05)
    synthetic_features = _generate_synthetic_features(
        c, hist_vids, ",".join(["?"] * len(hist_vids)) if hist_vids else "", live_vids=live_vids, live_offset=LIVE_OFFSET
    )
    if category_filter and category_filter not in ('All Categories', 'All', '', None):
        synthetic_features = [
            sf for sf in synthetic_features 
            if sf['category_name'].strip().lower() == category_filter.strip().lower()
        ]

    feature_records = []
    seen_names = set()

    for sf in synthetic_features:
        norm_name = _normalize_feature_name(sf["feature_name"])
        seen_names.add(norm_name.lower())
        spec_val = "≥ 6 Airbags" if "airbag" in norm_name.lower() else ("≥ 10.0-inch" if "touchscreen" in norm_name.lower() else None)
        rec = _build_segment_feature_record(
            fid=sf["feature_id"],
            fname=norm_name,
            cat=sf["category_name"],
            eq_variants=sf["vids"],
            milestones=milestones,
            base_year=base_year,
            curr_year=curr_year,
            year_variants=year_variants,
            year_variant_map=year_variant_map,
            tata_variants_year=tata_variants_year,
            comp_variants_year=comp_variants_year,
            spec_value=spec_val
        )
        if rec:
            feature_records.append(rec)

    for norm_name, sdata in canonical_segment_map.items():
        low_norm = norm_name.lower().strip()
        if low_norm in seen_names:
            continue
        seen_names.add(low_norm)
        spec_val = _compute_spec_value(norm_name, sdata.get("raw_vals", []))

        rec = _build_segment_feature_record(
            fid=sdata["fid"],
            fname=norm_name,
            cat=sdata["cat"],
            eq_variants=sdata["vids"],
            milestones=milestones,
            base_year=base_year,
            curr_year=curr_year,
            year_variants=year_variants,
            year_variant_map=year_variant_map,
            tata_variants_year=tata_variants_year,
            comp_variants_year=comp_variants_year,
            spec_value=spec_val
        )
        if rec:
            feature_records.append(rec)

    # Sort: strategic differentiating features first
    feature_records.sort(key=lambda x: (x["is_baseline"], not x["is_strategic"], -x["momentum_score"], -x["delta_p"]))

    # S-Curves: Top strategic features demonstrating adoption progression
    # Never show flat 100% or static baselines that start at >= 80% in S-Curves
    s_curve_candidates = [
        f for f in feature_records 
        if not f["is_baseline"] 
        and f.get("rate_base", 0.0) < 80.0
        and (f["delta_p"] >= 10.0 or (f["rate_curr"] >= 40.0 and f["rate_base"] <= 20.0))
    ]
    if len(s_curve_candidates) < 6:
        non_baseline = [
            f for f in feature_records 
            if not f["is_baseline"] 
            and f not in s_curve_candidates
            and f.get("rate_base", 0.0) < 80.0
            and f["delta_p"] > 2.0
        ]
        s_curve_candidates.extend(non_baseline[:(6 - len(s_curve_candidates))])
    if len(s_curve_candidates) < 6:
        extra = [
            f for f in feature_records 
            if f not in s_curve_candidates 
            and f.get("rate_base", 0.0) < 80.0 
            and not (f.get("rate_base", 0.0) >= 80.0 and f.get("rate_curr", 0.0) >= 80.0)
        ]
        s_curve_candidates.extend(extra[:(6 - len(s_curve_candidates))])

    s_curves = []
    for f in s_curve_candidates[:6]:
        data_points = []
        for y in active_years:
            data_points.append({
                "year": y,
                "rate": f.get(f"rate_{y}", 0.0)
            })
        s_curves.append({
            "feature_id": f["feature_id"],
            "feature_name": f["feature_name"],
            "spec_value": f.get("spec_value"),
            "data": data_points
        })

    # Democratization Ladder (Multi-Tier Robust Engine, F01, F09)
    # Tier 1: True Deflation (Strict nominal entry barrier drop: floor_curr < floor_base and price_drop_pct > 0)
    tier1_candidates = [
        f for f in feature_records 
        if f.get("floor_base") and f.get("floor_curr")
        and f["floor_curr"] < f["floor_base"]
        and f.get("price_drop_pct", 0) > 0
        and not f.get("is_baseline")
        and not f.get("is_legacy")
        and f["feature_name"].lower().strip() not in GENUINE_LEGACY
        and f.get("lifecycle_type") not in ("legacy_phased_out", "discontinued", "declining_adoption", "data_gap")
    ]
    tier1_candidates.sort(key=lambda x: (x.get("price_drop_pct") or 0), reverse=True)

    # Tier 2: Category View Fallback
    # If a specific category view has fewer than 6 deflationary features (e.g. Dimensions & Capacity, Engine & Transmission),
    # include the prominent features of that category with valid entry floors so the ladder comparison is never blank/missing.
    tier2_candidates = []
    if len(tier1_candidates) < 6:
        existing_names = set(x["feature_name"].lower().strip() for x in tier1_candidates)
        t2_pool = [
            f for f in feature_records
            if f["feature_name"].lower().strip() not in existing_names
            and f.get("floor_base") is not None
            and f.get("floor_curr") is not None
            and f["feature_name"].lower().strip() not in TEST_TRACK_NOISE
            and f.get("lifecycle_type") not in ("legacy_phased_out", "discontinued")
        ]
        t2_pool.sort(key=lambda x: (x.get("rate_curr", 0), -x.get("floor_curr", 0)), reverse=True)
        tier2_candidates = t2_pool[:(6 - len(tier1_candidates))]

    ladder_candidates = (tier1_candidates + tier2_candidates)[:6]
    ladder = []
    for f in ladder_candidates:
        fb = f.get("floor_base") or f.get("floor_curr")
        fc = f.get("floor_curr") or fb
        f_b_year = f.get("floor_base_year") or base_year
        f_c_year = f.get("floor_curr_year") or curr_year
        if fb and fc:
            context = _compute_inflation_context(fb, fc, f_b_year, f_c_year)
        else:
            context = {
                "nominal_change_pct": None,
                "real_change_pct": None,
                "inflation_scenario_note": None,
                "inflation_years": 0,
                "inflation_factor": 1.0,
                "is_genuine_democratization_scenario": None,
                "is_genuine_democratization": None,
                "real_equiv_curr_price": None
            }

        ladder.append({
            "feature_name": f["feature_name"],
            "spec_value": f.get("spec_value"),
            "floor_base": fb,
            "floor_curr": fc,
            "base_year": f_b_year,
            "curr_year": f_c_year,
            "price_drop_pct": f.get("price_drop_pct"),
            "winner_curr": f.get("floor_winner_curr"),
            "is_genuine_democratization": context["is_genuine_democratization"],
            "is_genuine_democratization_scenario": context["is_genuine_democratization_scenario"],
            "real_change_pct": context["real_change_pct"],
            "nominal_change_pct": context["nominal_change_pct"],
            "inflation_years": context["inflation_years"],
            "inflation_factor": context["inflation_factor"],
            "real_equiv_curr_price": context["real_equiv_curr_price"],
            "inflation_scenario_note": context["inflation_scenario_note"]
        })

    # Strategic Quadrant classification buckets
    quadrants = {
        "accelerating": [f for f in feature_records if f["quadrant"] == "Accelerating Megatrends"][:8],
        "mature": [f for f in feature_records if f["quadrant"] == "Mature / Standard Baseline"][:8],
        "emerging": [f for f in feature_records if f["quadrant"] == "Emerging Tech / Differentiator"][:8],
        "declining": [f for f in feature_records if f["quadrant"] in ("Initial State or Phase Out", "Phased Out / Sunset Tech")][:8],
    }

    # Top Executive KPIs
    top_megatrend = s_curve_candidates[0] if s_curve_candidates else (feature_records[0] if feature_records else None)
    top_democratization = ladder[0] if ladder else None

    # Tata Competitive Posture
    tata_leads = []
    tata_gaps = []
    for f in feature_records:
        if f["is_baseline"]:
            continue
        diff = round(f["tata_rate_curr"] - f["comp_rate_curr"], 1)
        if diff >= 5.0:
            tata_leads.append({
                "feature": f["feature_name"],
                "lead": diff,
                "selected_model": "TATA Segment Average",
                "selected_rate": f["tata_rate_curr"],
                "peer_rate": f["comp_rate_curr"],
                "tata": f["tata_rate_curr"],
                "comp": f["comp_rate_curr"],
                "tata_winner": f.get("tata_floor_winner_curr"),
                "comp_winner": f.get("comp_floor_winner_curr")
            })
        elif diff <= -5.0:
            tata_gaps.append({
                "feature": f["feature_name"],
                "gap": abs(diff),
                "selected_model": "TATA Segment Average",
                "selected_rate": f["tata_rate_curr"],
                "peer_rate": f["comp_rate_curr"],
                "tata": f["tata_rate_curr"],
                "comp": f["comp_rate_curr"],
                "tata_winner": f.get("tata_floor_winner_curr"),
                "comp_winner": f.get("comp_floor_winner_curr")
            })

    tata_leads.sort(key=lambda x: x["lead"], reverse=True)
    tata_gaps.sort(key=lambda x: x["gap"], reverse=True)

    specs_data = compute_segment_specifications(c, segment_id, segment_name, vehicle_type_id)
    conn.close()

    return {
        "mode": "segment",
        "segment_name": segment_name,
        "vehicle_type": vehicle_type,
        "price_context": "Democratization prices reflect nominal ex-showroom floors. In the Indian automotive sector (2018-2026), cumulative inflation of ~50% means nominal price stability or mild drops represent significant real-term democratization.",
        "base_year": base_year,
        "current_year": curr_year,
        "active_years": active_years,
        "total_variants": len(year_variants.get(curr_year, [])),
        "milestone_active_counts": {str(y): len(year_variants[y]) for y in active_years},
        "kpi": {
            "top_megatrend": top_megatrend,
            "top_democratization": {
                "feature_name": top_democratization["feature_name"],
                "spec_value": top_democratization.get("spec_value"),
                "floor_base": top_democratization["floor_base"],
                "floor_curr": top_democratization["floor_curr"],
                "price_drop_pct": top_democratization["price_drop_pct"]
            } if top_democratization else None,
            "tata_posture": {
                "leads": tata_leads,
                "gaps": tata_gaps,
                "lead_count": len(tata_leads),
                "gap_count": len(tata_gaps)
            }
        },
        "s_curves": s_curves,
        "ladder": ladder,
        "ladder_status": _segment_ladder_status(feature_records, ladder),
        "quadrants": quadrants,
        "features": feature_records,
        "specifications": specs_data
    }



