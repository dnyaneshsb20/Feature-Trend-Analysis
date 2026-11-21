# backend/feature_segment_wise/technical_specification.py
"""
FEATURE SEGMENT-WISE TECHNICAL SPECIFICATIONS COMPARATOR
Compares dimensions, powertrain ratings, and capacities with best-in-class leaders,
segment ranges (min-max), and segment averages.
"""

import re
import sqlite3
from typing import Dict, List, Any, Optional

try:
    from feature_model_wise.technical_specification import _extract_current_model_specs, VERIFIED_OEM_SPECS
except (ImportError, ValueError):
    from ..feature_model_wise.technical_specification import _extract_current_model_specs, VERIFIED_OEM_SPECS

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

