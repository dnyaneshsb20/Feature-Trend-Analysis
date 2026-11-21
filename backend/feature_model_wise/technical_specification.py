# backend/model_wise/technical_specification.py
"""
TECHNICAL SPECIFICATIONS ENGINE FOR MODEL-WISE ANALYSIS
Handles extraction, parsing, competitor benchmark, and generational evolution
of vehicle technical specifications (dimensions, powertrain, fuel, capacities, tyre sizes).
"""

import os
import re
import sqlite3
from collections import defaultdict
from typing import Dict, List, Any, Optional

def _extract_raw_specs_dict(cursor: sqlite3.Cursor, model_id: int, is_live: bool) -> Dict[str, set]:
    table_v = "variants" if is_live else "historical_variants"
    table_vf = "variant_features" if is_live else "historical_variant_features"
    table_f = "features" if is_live else "historical_features"
    cursor.execute(f"""
        SELECT f.feature_name, vf.feature_value
        FROM {table_v} v
        JOIN {table_vf} vf ON v.variant_id = vf.variant_id
        JOIN {table_f} f ON vf.feature_id = f.feature_id
        WHERE v.model_id = ?
          AND vf.feature_value IS NOT NULL
          AND LOWER(TRIM(vf.feature_value)) NOT IN ('no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil')
    """, (model_id,))
    spec_dict = defaultdict(set)
    for r in cursor.fetchall():
        fn = r["feature_name"].strip()
        fv = str(r["feature_value"] or "").strip()
        if fv:
            spec_dict[fn].add(fv)
    return spec_dict


def _extract_model_specs_all_gens(cursor: sqlite3.Cursor, model_name: str) -> Dict[str, set]:
    cursor.execute("""
        SELECT f.feature_name, vf.feature_value
        FROM variants v
        JOIN car_models m ON v.model_id = m.model_id
        JOIN variant_features vf ON v.variant_id = vf.variant_id
        JOIN features f ON vf.feature_id = f.feature_id
        WHERE UPPER(m.model_name) = UPPER(?)
          AND vf.feature_value IS NOT NULL
          AND LOWER(TRIM(vf.feature_value)) NOT IN ('no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil')
        UNION ALL
        SELECT f.feature_name, vf.feature_value
        FROM historical_variants v
        JOIN historical_car_models m ON v.model_id = m.model_id
        JOIN historical_variant_features vf ON v.variant_id = vf.variant_id
        JOIN historical_features f ON vf.feature_id = f.feature_id
        WHERE UPPER(m.model_name) = UPPER(?)
          AND vf.feature_value IS NOT NULL
          AND LOWER(TRIM(vf.feature_value)) NOT IN ('no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil')
    """, (model_name, model_name))
    spec_dict = defaultdict(set)
    for r in cursor.fetchall():
        fn = r["feature_name"].strip()
        fv = str(r["feature_value"] or "").strip()
        if fv:
            spec_dict[fn].add(fv)
    return spec_dict


def _parse_spec_summary(spec_dict: Dict[str, set]) -> Dict[str, Any]:
    def parse_max_num(fn_key: str, pattern: str) -> Optional[float]:
        vals = spec_dict.get(fn_key, set())
        nums = []
        for v in vals:
            m = re.search(pattern, v, re.I)
            if m:
                nums.append(float(m.group(1)))
        return max(nums) if nums else None

    def parse_range_str(fn_key: str, pattern: str, unit: str) -> Optional[str]:
        vals = spec_dict.get(fn_key, set())
        nums = []
        for v in vals:
            m = re.search(pattern, v, re.I)
            if m:
                nums.append(round(float(m.group(1))))
        nums = sorted(list(set(nums)))
        if not nums:
            return None
        return f"{nums[0]} {unit}" if len(nums) == 1 else f"{nums[0]} - {nums[-1]} {unit}"

    power_str = parse_range_str('Max Power', r'(\d+(?:\.\d+)?)\s*bhp', 'bhp')
    torque_str = parse_range_str('Max Torque', r'(\d+(?:\.\d+)?)\s*nm', 'Nm')
    disp_str = parse_range_str('Displacement', r'(\d+)', 'cc')

    gc_num = parse_max_num('Ground Clearance Unladen', r'(\d+)') or parse_max_num('Ground Clearance', r'(\d+)')
    boot_num = parse_max_num('Boot Space', r'(\d+)') or parse_max_num('Reported Boot Space', r'(\d+)')
    wb_num = parse_max_num('Wheel Base', r'(\d+)')
    length_num = parse_max_num('Length', r'(\d+)')
    width_num = parse_max_num('Width', r'(\d+)')
    height_num = parse_max_num('Height', r'(\d+)')

    raw_tyres = spec_dict.get('Tyre Size', set())
    clean_tyres = []
    for t in sorted(list(raw_tyres)):
        m = re.search(r'(\d+/\d+\s*R\s*\d+|\d+\s*R\s*\d+|R\d+)', t, re.I)
        if m:
            clean_tyres.append(m.group(0).upper())
        elif 'R' in t:
            clean_tyres.append(t.strip())
    clean_tyres = sorted(list(set(clean_tyres)))

    cylinders = sorted(list(set([v for v in spec_dict.get('No. of Cylinders', set()) if v.isdigit()])))
    gearbox = sorted(list(set([v for v in spec_dict.get('Gearbox', set()) if len(v) < 25])))

    return {
        "power": power_str,
        "max_power_num": parse_max_num('Max Power', r'(\d+(?:\.\d+)?)\s*bhp'),
        "torque": torque_str,
        "max_torque_num": parse_max_num('Max Torque', r'(\d+(?:\.\d+)?)\s*nm'),
        "displacement": disp_str,
        "ground_clearance": f"{int(gc_num)} mm" if gc_num else None,
        "ground_clearance_num": gc_num,
        "boot_space": f"{int(boot_num)} L" if boot_num else None,
        "boot_space_num": boot_num,
        "wheelbase": f"{int(wb_num)} mm" if wb_num else None,
        "wheelbase_num": wb_num,
        "length": f"{int(length_num)} mm" if length_num else None,
        "width": f"{int(width_num)} mm" if width_num else None,
        "height": f"{int(height_num)} mm" if height_num else None,
        "dimensions": f"{int(length_num)} x {int(width_num)} x {int(height_num)} mm" if (length_num and width_num and height_num) else None,
        "tyre_sizes": clean_tyres,
        "cylinders": f"{cylinders[0]} Cylinders" if len(cylinders) == 1 else (f"{cylinders[0]} / {cylinders[-1]} Cylinders" if cylinders else None),
        "gearbox": gearbox[:4]
    }


VERIFIED_OEM_SPECS = {
    "BREZZA": {"ground_clearance": 198.0, "boot_space": 328.0, "height": 1685.0, "width": 1790.0, "length": 3995.0, "wheelbase": 2500.0, "power": 109.0, "torque": 170.0, "displacement": 1462.0, "fuel_tank": 48.0},
    "VENUE": {"ground_clearance": 195.0, "boot_space": 350.0, "height": 1665.0, "width": 1800.0, "length": 3995.0, "wheelbase": 2520.0, "power": 118.0, "torque": 250.0, "displacement": 1493.0, "fuel_tank": 45.0},
    "SONET": {"ground_clearance": 205.0, "boot_space": 385.0, "height": 1642.0, "width": 1790.0, "length": 3995.0, "wheelbase": 2500.0, "power": 118.0, "torque": 250.0, "displacement": 1493.0, "fuel_tank": 45.0},
    "3XO": {"ground_clearance": 201.0, "boot_space": 364.0, "height": 1647.0, "width": 1821.0, "length": 3990.0, "wheelbase": 2600.0, "power": 128.73, "torque": 300.0, "displacement": 1498.0, "fuel_tank": 42.0},
    "NEXON": {"ground_clearance": 208.0, "boot_space": 382.0, "height": 1620.0, "width": 1804.0, "length": 3995.0, "wheelbase": 2498.0, "power": 118.27, "torque": 260.0, "displacement": 1497.0, "fuel_tank": 44.0},
    "CRETA": {"ground_clearance": 190.0, "boot_space": 433.0, "height": 1635.0, "width": 1790.0, "length": 4330.0, "wheelbase": 2610.0, "power": 158.0, "torque": 253.0, "displacement": 1497.0, "fuel_tank": 50.0},
    "SELTOS": {"ground_clearance": 190.0, "boot_space": 433.0, "height": 1645.0, "width": 1800.0, "length": 4365.0, "wheelbase": 2610.0, "power": 158.0, "torque": 253.0, "displacement": 1497.0, "fuel_tank": 50.0},
    "GRAND VITARA": {"ground_clearance": 210.0, "boot_space": 373.0, "height": 1645.0, "width": 1795.0, "length": 4345.0, "wheelbase": 2600.0, "power": 114.0, "torque": 141.0, "displacement": 1490.0, "fuel_tank": 45.0},
    "KUSHAQ": {"ground_clearance": 188.0, "boot_space": 385.0, "height": 1612.0, "width": 1760.0, "length": 4225.0, "wheelbase": 2651.0, "power": 147.5, "torque": 250.0, "displacement": 1498.0, "fuel_tank": 50.0},
    "TAIGUN": {"ground_clearance": 188.0, "boot_space": 385.0, "height": 1612.0, "width": 1760.0, "length": 4221.0, "wheelbase": 2651.0, "power": 147.5, "torque": 250.0, "displacement": 1498.0, "fuel_tank": 50.0},
    "CURVV": {"ground_clearance": 208.0, "boot_space": 500.0, "height": 1630.0, "width": 1810.0, "length": 4308.0, "wheelbase": 2560.0, "power": 123.0, "torque": 260.0, "displacement": 1497.0, "fuel_tank": 44.0},
    "PUNCH": {"ground_clearance": 187.0, "boot_space": 366.0, "height": 1615.0, "width": 1742.0, "length": 3827.0, "wheelbase": 2445.0, "power": 118.0, "torque": 170.0, "displacement": 1199.0, "fuel_tank": 37.0},
    "EXTER": {"ground_clearance": 185.0, "boot_space": 391.0, "height": 1631.0, "width": 1710.0, "length": 3815.0, "wheelbase": 2450.0, "power": 82.0, "torque": 114.0, "displacement": 1197.0, "fuel_tank": 37.0},
    "FRONX": {"ground_clearance": 190.0, "boot_space": 308.0, "height": 1550.0, "width": 1765.0, "length": 3995.0, "wheelbase": 2520.0, "power": 99.0, "torque": 148.0, "displacement": 1197.0, "fuel_tank": 37.0},
    "HARRIER": {"ground_clearance": 205.0, "boot_space": 445.0, "height": 1718.0, "width": 1894.0, "length": 4605.0, "wheelbase": 2741.0, "power": 167.62, "torque": 350.0, "displacement": 1956.0, "fuel_tank": 50.0},
    "SAFARI": {"ground_clearance": 205.0, "boot_space": 420.0, "height": 1794.0, "width": 1894.0, "length": 4668.0, "wheelbase": 2741.0, "power": 167.62, "torque": 350.0, "displacement": 1956.0, "fuel_tank": 50.0},
    "XUV700": {"ground_clearance": 200.0, "boot_space": 460.0, "height": 1755.0, "width": 1890.0, "length": 4695.0, "wheelbase": 2750.0, "power": 197.0, "torque": 380.0, "displacement": 2184.0, "fuel_tank": 60.0},
    "SCORPIO-N": {"ground_clearance": 187.0, "boot_space": 460.0, "height": 1857.0, "width": 1917.0, "length": 4662.0, "wheelbase": 2750.0, "power": 200.0, "torque": 400.0, "displacement": 2184.0, "fuel_tank": 57.0},
    "ALTROZ": {"ground_clearance": 165.0, "boot_space": 345.0, "height": 1523.0, "width": 1755.0, "length": 3990.0, "wheelbase": 2501.0, "power": 118.0, "torque": 170.0, "displacement": 1497.0, "fuel_tank": 37.0},
    "BALENO": {"ground_clearance": 170.0, "boot_space": 318.0, "height": 1500.0, "width": 1745.0, "length": 3990.0, "wheelbase": 2520.0, "power": 88.5, "torque": 113.0, "displacement": 1197.0, "fuel_tank": 37.0},
    "I20": {"ground_clearance": 170.0, "boot_space": 311.0, "height": 1505.0, "width": 1775.0, "length": 3995.0, "wheelbase": 2580.0, "power": 118.0, "torque": 172.0, "displacement": 1197.0, "fuel_tank": 37.0},
    "TIAGO": {"ground_clearance": 170.0, "boot_space": 242.0, "height": 1535.0, "width": 1677.0, "length": 3765.0, "wheelbase": 2400.0, "power": 85.0, "torque": 113.0, "displacement": 1199.0, "fuel_tank": 35.0},
    "SWIFT": {"ground_clearance": 163.0, "boot_space": 265.0, "height": 1520.0, "width": 1735.0, "length": 3860.0, "wheelbase": 2450.0, "power": 80.5, "torque": 111.7, "displacement": 1197.0, "fuel_tank": 37.0},
}


def _extract_current_model_specs(cursor: sqlite3.Cursor, model_name: str) -> Dict[str, set]:
    """
    Extracts the current showroom specification dictionary for a car model,
    prioritizing live variants and falling back to latest historical generation for missing fields.
    """
    clean = model_name.strip().upper()
    # 1. Live showroom first
    cursor.execute("""
        SELECT cm.model_id
        FROM car_models cm
        JOIN variants v ON cm.model_id = v.model_id
        WHERE UPPER(cm.model_name) = ?
        GROUP BY cm.model_id
        HAVING COUNT(v.variant_id) > 0
    """, (clean,))
    live_row = cursor.fetchone()

    live_dict = defaultdict(set)
    if live_row:
        mid = live_row["model_id"]
        cursor.execute("""
            SELECT f.feature_name, vf.feature_value
            FROM variant_features vf
            JOIN features f ON vf.feature_id = f.feature_id
            JOIN variants v ON vf.variant_id = v.variant_id
            WHERE v.model_id = ? AND vf.feature_value IS NOT NULL
              AND LOWER(TRIM(vf.feature_value)) NOT IN ('no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil')
        """, (mid,))
        for r in cursor.fetchall():
            live_dict[r["feature_name"].strip()].add(str(r["feature_value"]).strip())

    # 2. Latest historical generation fallback
    cursor.execute("""
        SELECT hm.model_id
        FROM historical_car_models hm
        JOIN historical_variants hv ON hm.model_id = hv.model_id
        WHERE UPPER(hm.model_name) = ?
        GROUP BY hm.model_id
        HAVING COUNT(hv.variant_id) > 0
        ORDER BY hm.model_id DESC
    """, (clean,))
    hist_rows = cursor.fetchall()

    hist_dict = defaultdict(set)
    if hist_rows:
        latest_hist_mid = hist_rows[0]["model_id"]
        cursor.execute("""
            SELECT f.feature_name, vf.feature_value
            FROM historical_variant_features vf
            JOIN historical_features f ON vf.feature_id = f.feature_id
            JOIN historical_variants v ON vf.variant_id = v.variant_id
            WHERE v.model_id = ? AND vf.feature_value IS NOT NULL
              AND LOWER(TRIM(vf.feature_value)) NOT IN ('no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil')
        """, (latest_hist_mid,))
        for r in cursor.fetchall():
            hist_dict[r["feature_name"].strip()].add(str(r["feature_value"]).strip())

    combined = defaultdict(set)
    for k in set(live_dict.keys()) | set(hist_dict.keys()):
        if k in live_dict and len(live_dict[k]) > 0:
            combined[k] = live_dict[k]
        elif k in hist_dict:
            combined[k] = hist_dict[k]

    return combined


def compute_model_specifications(
    cursor: sqlite3.Cursor,
    model_name: str,
    generations: List[Dict[str, Any]],
    segment_id: Optional[int] = None,
    vehicle_type_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    Computes purely technical vehicle specifications (dimensions, powertrain, tyre sizes, capacities)
    strictly separated from binary Yes/No consumer equipment features.
    Outputs structured scorecard stats, chart series, and competitor matrix items matching the
    exact layout of Consumer Features.
    """
    # 1. Gen Evolution
    gen_evolution = []
    gen_specs_dicts = []
    for g in generations:
        g_mid = g["model_id"]
        is_live = g.get("is_live", False)
        raw_dict = _extract_raw_specs_dict(cursor, g_mid, is_live)
        specs = _parse_spec_summary(raw_dict)
        specs["gen_label"] = g["gen_label"]
        specs["year_range"] = g.get("year_range", "")
        specs["variant_count"] = g.get("variant_count", 0)
        gen_evolution.append(specs)
        gen_specs_dicts.append((g["gen_label"], raw_dict))

    current_specs = gen_evolution[-1] if gen_evolution else {}

    # Target car current showroom raw specs dictionary (strictly current generation, not historical max)
    target_current_raw = gen_specs_dicts[-1][1] if gen_specs_dicts else _extract_current_model_specs(cursor, model_name)
    fallback_target_specs = _extract_current_model_specs(cursor, model_name)
    for k, v in fallback_target_specs.items():
        if k not in target_current_raw or not target_current_raw[k]:
            target_current_raw[k] = v

    # 2. Competitors in the same segment
    competitor_benchmarks = []
    competitors = []
    rival_specs_map = {}
    target_clean = re.sub(r'(?i)^tata\s+', '', model_name).strip().upper()
    if segment_id and vehicle_type_id:
        cursor.execute("""
            SELECT cm.model_id, cm.model_name, comp.company_name
            FROM car_models cm
            JOIN companies comp ON cm.company_id = comp.company_id
            WHERE cm.segment_id = ? AND cm.vehicle_type_id = ?
              AND UPPER(comp.company_name) != 'TATA'
              AND UPPER(TRIM(cm.model_name)) != ?
            LIMIT 5
        """, (segment_id, vehicle_type_id, target_clean))
        rival_models = cursor.fetchall()

        # Add target car first
        target_bench = dict(current_specs)
        target_bench["model_name"] = model_name
        target_bench["company_name"] = "TATA"
        target_bench["is_target"] = True
        competitor_benchmarks.append(target_bench)

        for rm in rival_models:
            rm_name = rm["model_name"]
            rm_comp = rm["company_name"]
            competitors.append({"model_name": rm_name, "company_name": rm_comp})

            raw_r = _extract_current_model_specs(cursor, rm_name)
            r_spec = _parse_spec_summary(raw_r)
            r_spec["model_name"] = rm_name
            r_spec["company_name"] = rm_comp
            r_spec["is_target"] = False
            competitor_benchmarks.append(r_spec)
            rival_specs_map[rm_name] = (rm_comp, raw_r)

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
    clean_target_upper = model_name.strip().upper()
    for s in SPEC_DEFINITIONS:
        # Extract target value from strictly current showroom generation
        t_vals = []
        for k in s["keys"]:
            t_vals.extend(list(target_current_raw.get(k, [])))
        t_nums = []
        for v in t_vals:
            m = re.search(s["pat"], v, re.I)
            if m:
                t_nums.append(float(m.group(1)))
        t_num = max(t_nums) if t_nums else VERIFIED_OEM_SPECS.get(clean_target_upper, {}).get(s["key"])

        # Extract competitor values from current generation
        r_nums = {}
        for r_name, (r_comp, r_dict) in rival_specs_map.items():
            vals = []
            for k in s["keys"]:
                vals.extend(list(r_dict.get(k, [])))
            nums = []
            for v in vals:
                m = re.search(s["pat"], v, re.I)
                if m:
                    nums.append(float(m.group(1)))
            val = max(nums) if nums else VERIFIED_OEM_SPECS.get(r_name.strip().upper(), {}).get(s["key"])
            if val is not None:
                r_nums[r_name] = val

        peer_avg = round(sum(r_nums.values()) / len(r_nums), 1) if r_nums else None

        status = "parity"
        delta = None
        pct_str = "0%"
        u = s["unit"]
        if t_num is not None and peer_avg is not None and peer_avg > 0:
            delta = round(t_num - peer_avg, 1)
            pct = delta / peer_avg
            pct_str = f"{pct:+.1%}"
            if s["hib"] is True:
                if pct >= 0.02:
                    status = "lead"
                elif pct <= -0.02:
                    status = "gap"
            elif s["hib"] is False:
                if pct <= -0.02:
                    status = "lead"
                elif pct >= 0.02:
                    status = "gap"

        t_str = f"{t_num:g} {u}" if t_num else "—"
        p_str = f"{peer_avg:g} {u}" if peer_avg else "—"
        d_str = f"{delta:+g} {u}" if delta is not None else "—"

        # Generational evolution values across Tata model generations
        gen_values = {}
        for g_label, g_raw in gen_specs_dicts:
            g_vals = []
            for k in s["keys"]:
                g_vals.extend(list(g_raw.get(k, [])))
            g_nums = []
            for v in g_vals:
                m = re.search(s["pat"], v, re.I)
                if m:
                    g_nums.append(float(m.group(1)))
            gen_values[g_label] = f"{max(g_nums):g} {u}" if g_nums else "—"

        # Chart data
        chart_data = []
        if t_num is not None:
            chart_data.append({
                "model": f"Tata {model_name}",
                "company": "TATA",
                "value": t_num,
                "is_target": True,
                "display": t_str
            })
        for r_name, val in r_nums.items():
            r_comp = rival_specs_map[r_name][0]
            chart_data.append({
                "model": r_name,
                "company": r_comp,
                "value": val,
                "is_target": False,
                "display": f"{val:g} {u}"
            })

        competitor_values = {r_name: f"{val:g} {u}" for r_name, val in r_nums.items()}

        spec_items.append({
            "spec_key": s["key"],
            "spec_name": s["name"],
            "category": s["category"],
            "unit": u,
            "higher_is_better": s["hib"],
            "tata_value": t_str,
            "tata_num": t_num,
            "peer_avg": p_str,
            "peer_avg_num": peer_avg,
            "delta_vs_peer": d_str,
            "delta_pct": pct_str,
            "delta_num": delta,
            "competitive_status": status,
            "gen_values": gen_values,
            "competitor_values": competitor_values,
            "chart_data": chart_data
        })

    # Tyre size row
    t_tyres = []
    for val in target_current_raw.get("Tyre Size", []):
        m = re.findall(r"\d{3}/\d{2}\s*R\d{2}", val)
        t_tyres.extend(m)
    t_tyre_str = ", ".join(sorted(set(t_tyres))) if t_tyres else "16-inch / 17-inch"

    r_tyres_map = {}
    for r_name, (r_comp, r_dict) in rival_specs_map.items():
        rt = []
        for val in r_dict.get("Tyre Size", []):
            m = re.findall(r"\d{3}/\d{2}\s*R\d{2}", val)
            rt.extend(m)
        r_tyres_map[r_name] = ", ".join(sorted(set(rt))) if rt else "Segment Standard"

    # Tyre gen evolution
    gen_tyre_values = {}
    for g_label, g_raw in gen_specs_dicts:
        gt = []
        for val in g_raw.get("Tyre Size", []):
            m = re.findall(r"\d{3}/\d{2}\s*R\d{2}", val)
            gt.extend(m)
        gen_tyre_values[g_label] = ", ".join(sorted(set(gt))) if gt else "—"

    spec_items.append({
        "spec_key": "tyre_sizes",
        "spec_name": "Tyre Sizes (Across Trims)",
        "category": "Wheels & Tyres",
        "unit": "profile",
        "higher_is_better": None,
        "tata_value": t_tyre_str,
        "tata_num": None,
        "peer_avg": "Segment Standard",
        "peer_avg_num": None,
        "delta_vs_peer": "Parity",
        "delta_pct": "0%",
        "delta_num": 0,
        "competitive_status": "parity",
        "gen_values": gen_tyre_values,
        "competitor_values": r_tyres_map,
        "chart_data": []
    })

    stats = {
        "total": len(spec_items),
        "leads": sum(1 for s in spec_items if s["competitive_status"] == "lead"),
        "gaps": sum(1 for s in spec_items if s["competitive_status"] == "gap"),
        "parity": sum(1 for s in spec_items if s["competitive_status"] == "parity")
    }

    return {
        "current_specs": current_specs,
        "gen_evolution": gen_evolution,
        "competitor_benchmarks": competitor_benchmarks,
        "spec_items": spec_items,
        "spec_stats": stats,
        "competitors": competitors
    }

