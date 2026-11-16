# backend/brand_intelligence_module/feature_trends/common.py
"""
COMMON INFRASTRUCTURE, CONSTANTS, DATABASE CONNECTION & UTILITIES
FOR FEATURE TREND INTELLIGENCE MODULE
"""

import os
import sqlite3
import re
from typing import Dict, List, Any, Optional

_CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
_ROOT_DIR = os.path.dirname(_CURRENT_DIR)
DB_PATH = os.path.join(_ROOT_DIR, "Database", "car_scrapping_export.db")

NEGATIVE_VALUES = {
    'no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil', 'optional'
}

ICE_FEATURE_CATEGORIES = [
    'Engine & Transmission',
    'Fuel & Performance',
    'Suspension, Steering & Brakes',
    'Dimensions & Capacity',
    'Comfort & Convenience',
    'Interior',
    'Exterior',
    'Safety',
    'Entertainment & Communication',
    'ADAS Feature',
    'Advance Internet Feature'
]

EV_FEATURE_CATEGORIES = ICE_FEATURE_CATEGORIES + ['Charging']
CONSUMER_CATEGORIES = EV_FEATURE_CATEGORIES

# Mandatory Baseline Components: Core automotive architecture that is statutory/structural.
MANDATORY_BASELINE = {
    'air conditioner', 'power steering', 'heater', 'accessory power outlet',
    'glove box', 'trunk opener', 'cabin lamp', 'rear seat belts', 'driver airbag',
    'passenger airbag', 'child safety locks', 'engine immobilizer', 'crash sensor',
    'engine check warning', 'low fuel warning light', 'digital clock',
    'electronic multi-tripmeter', 'power door locks', 'side impact beams',
    'front impact beams', 'centrally mounted fuel tank', 'passenger side rear view mirror',
    'inside rear view mirror', 'outside rear view mirror', 'day & night rear view mirror',
    'seat belt warning', 'door ajar warning', 'adjustable seats', 'anti-lock braking system (abs)',
    'anti-theft device', 'anti-theft alarm', 'ebd', 'electronic brakeforce distribution (ebd)',
    'speedometer', 'tachometer', 'trip meter', 'headlamp beam adjuster', 'adjustable headlamps'
}

# Genuine Legacy Technologies
GENUINE_LEGACY = {
    'cd player', 'dvd player', 'cassette player', 'usb & auxiliary input',
    'audio system remote control', 'cigarette lighter', 'manual antenna',
    'halogen headlamps', 'fog lights - front', 'fog lights - rear', 'clutch lock'
}

# Key Strategic Modern Features
STRATEGIC_FEATURES = {
    'electric sunroof', 'sunroof', 'sun roof', 'panoramic sunroof', 'cruise control',
    'touchscreen', 'touchscreen size', 'ventilated front seats', 'ventilated seats',
    '360 view camera', 'blind spot monitor', 'wireless phone charging',
    'tyre pressure monitoring system (tpms)', 'air quality control', 'automatic climate control',
    'push button start', 'rear camera', 'led drls', 'led headlamps', 'projector headlamps',
    'electronic stability control (esc)', 'hill assist', 'traction control',
    'side airbag', 'side airbag-rear', 'no. of airbags', 'wireless android auto',
    'apple carplay', 'android auto', 'heads-up display (hud)', 'voice commands',
    'over the air (ota) updates', 'smartwatch app', 'remote ac on/off',
    'blind spot camera', 'lane keep assist', 'forward collision warning',
    'automatic emergency braking', 'adaptive cruise control', 'rear ac vents',
    '6+ airbags (standard / curtain)', 'large touchscreen (≥10-inch)',
    '360-degree surround camera'
}

# Attribute exclusions
EXCLUDED_ATTRIBUTES = {
    'tyre size', 'tyre type', 'wheel size', 'spare wheel', 'emission control',
    'gross weight', 'engine type', 'displacement',
    'no of cylinders', 'valves per cylinder', 'fuel supply system', 'bore', 'stroke',
    'gear box', 'drive type',
    'additional features', 'digital cluster size', 'no. of speakers', 'tweeters',
    'global ncap safety rating', 'global ncap child safety rating',
    'bharat ncap safety rating', 'bharat ncap child safety rating', 'braking (100-0kmph)',
    'braking (80-0 kmph)', 'braking (60-0 kmph)', '0-100kmph (tested)', 'acceleration 0-100kmph',
    'top speed', 'quarter mile', 'quarter mile (tested)', 'city driveability (20-80kmph)',
    'petrol highway mileage', 'diesel highway mileage', 'cng mileage arai',
    'front tread', 'rear tread', 'gearbox',
    'drive mode types', 'drive modes', 'ambient light colour (numbers)', 'upholstery',
    'lighting', 'antenna', 'cup holders', 'boot opening', 'safety airbags',
    'alloy wheel size', 'wheels type', 'acceleration', '0-100kmph', 'petrol mileage arai',
    'diesel mileage arai', 'shock absorbers type',
    'foldable rear seat', 'central console armrest', 'parking sensors',
    'usb charger', 'inbuilt apps'
}

TEST_TRACK_NOISE = {
    '0-100kmph (tested)', 'acceleration 0-100kmph', 'top speed', 'quarter mile', 
    'quarter mile (tested)', 'city driveability (20-80kmph)', 'braking (100-0kmph)', 
    'braking (80-0 kmph)', 'braking (60-0 kmph)', '3rd gear (30-80kmph)', 
    '4th gear (40-100kmph)', 'additional features', 'lighting', 'antenna', 
    'cup holders', 'boot opening'
}

DIMENSION_SPECS = {'Length', 'Width', 'Height', 'Wheel Base', 'Ground Clearance', 'Seating Capacity', 'Boot Space'}

ALIAS_GROUPS = {
    'Electric Sunroof': ['sun roof', 'sunroof', 'voice assisted sunroof', 'electric sunroof', 'single pane sunroof'],
    'Rear Parking Camera': ['rear view camera', 'rear camera', 'rear parking camera', 'reverse camera'],
    '360 View Camera': ['360 view camera', '360 camera', '360-degree camera', '360-degree surround camera', 'surround view camera'],
    'Height Adjustable Driver Seat': ['height adjustable driver seat', 'adjustable seats', 'driver seat adjustment', 'height adjustable front seat'],
    'Ventilated Front Seats': ['ventilated front seats', 'ventilated seats', 'ventilated front seat'],
    'Rear Seat Headrest': ['rear seat headrest', 'rear headrest'],
    'Adjustable Headrest': ['adjustable headrest', 'front headrest', 'rear seat headrest', 'rear headrest'],
    'Outside Rear View Mirror (ORVM)': ['outside rear view mirror (orvm)', 'outside rear view mirror', 'passenger side rear view mirror', 'orvm'],
    'Rear Window Defogger': ['rear window defogger', 'rear defogger'],
    'Rear Window Wiper': ['rear window wiper', 'rear wiper', 'rear window washer', 'rear wiper and washer'],
    'Front Fog Lamps': ['fog lights - front', 'fog lights', 'led fog lamps', 'front fog lamps'],
    'Adjustable Headlamps': ['adjustable headlamps', 'headlamp beam adjuster'],
    'Power Windows': ['power windows', 'power window', 'anti-pinch power windows', 'power windows front & rear', 'power windows front only'],
    'Adjustable Steering': ['adjustable steering', 'tilt steering', 'steering column', 'tilt & telescopic steering'],
    'Automatic Climate Control': ['automatic climate control', 'auto climate control', 'climate control', 'automatic air conditioner'],
    'Speakers': ['speakers', 'no. of speakers', 'speaker system'],
    'Touchscreen Size': ['touchscreen size', 'touchscreen', 'infotainment screen', 'infotainment system'],
    'Wireless Phone Charging': ['wireless phone charging', 'wireless charger'],
    'USB Ports / Charging': ['usb ports', 'usb charger', 'usb & auxiliary input', 'usb port'],
    'Digital Cluster': ['digital cluster', 'digital cluster size', 'digital instrument cluster'],
    'Apple CarPlay': ['apple carplay', 'apple car play'],
    'Android Auto': ['android auto', 'android auto & apple carplay'],
    'Over the Air (OTA) Updates': ['over the air (ota) updates', 'ota updates'],
    'Anti-lock Braking System (ABS)': ['abs', 'anti-lock braking system', 'anti-lock braking system (abs)', 'anti lock braking system'],
    'Electronic Brakeforce Distribution (EBD)': ['ebd', 'electronic brakeforce distribution', 'electronic brakeforce distribution (ebd)'],
    'Electronic Stability Control (ESC)': ['esc', 'electronic stability control', 'electronic stability control (esc)', 'vehicle stability control system'],
    'Tyre Pressure Monitoring System (TPMS)': ['tpms', 'tyre pressure monitoring system (tpms)', 'tyre pressure monitor'],
    'Brake Assist': ['brake assist', 'electronic brake assist (eba)'],
    'KeyLess Entry': ['keyless entry', 'smart keyless entry', 'smart key band', 'push button start / keyless entry'],
    'Boot / Trunk Opener': ['trunk opener', 'remote trunk opener', 'boot opener', 'power boot'],
    'Blind Spot Monitor': ['blind spot monitor', 'blind spot camera', 'blind spot collision avoidance assist', 'blind spot detection', 'blind spot warning', 'blind spot view monitor'],
    'Cruise Control': ['cruise control', 'electronic cruise control', 'adaptive cruise control'],
    'Rain Sensing Wipers': ['rain sensing wipers', 'rain sensing wiper', 'automatic wipers', 'auto wipers'],
    'Automatic Headlamps': ['automatic headlamps', 'auto headlamps', 'automatic headlights'],
    'Connected Car Tech': ['connected car tech', 'connected car features', 'inbuilt apps', 'telematics', 'i-connect', 'suzuki connect', 'bluelink', 'kia connect', 'ira']
}

CANONICAL_CATEGORY_MAP = {
    'Electric Sunroof': 'Comfort & Convenience',
    'Rear Parking Camera': 'Safety',
    '360 View Camera': 'Safety',
    'Height Adjustable Driver Seat': 'Comfort & Convenience',
    'Ventilated Front Seats': 'Comfort & Convenience',
    'Rear Seat Headrest': 'Comfort & Convenience',
    'Adjustable Headrest': 'Comfort & Convenience',
    'Power Windows': 'Comfort & Convenience',
    'Outside Rear View Mirror (ORVM)': 'Exterior',
    'Rear Window Defogger': 'Exterior',
    'Rear Window Wiper': 'Exterior',
    'Front Fog Lamps': 'Exterior',
    'Adjustable Headlamps': 'Exterior',
    'Adjustable Steering': 'Comfort & Convenience',
    'Automatic Climate Control': 'Comfort & Convenience',
    'Speakers': 'Entertainment & Communication',
    'Touchscreen Size': 'Entertainment & Communication',
    'Wireless Phone Charging': 'Entertainment & Communication',
    'USB Ports / Charging': 'Entertainment & Communication',
    'Digital Cluster': 'Interior',
    'Apple CarPlay': 'Entertainment & Communication',
    'Android Auto': 'Entertainment & Communication',
    'Over the Air (OTA) Updates': 'Advance Internet Feature',
    'Anti-lock Braking System (ABS)': 'Safety',
    'Electronic Brakeforce Distribution (EBD)': 'Safety',
    'Electronic Stability Control (ESC)': 'Safety',
    'Tyre Pressure Monitoring System (TPMS)': 'Safety',
    'Brake Assist': 'Safety',
    'KeyLess Entry': 'Comfort & Convenience',
    'Boot / Trunk Opener': 'Comfort & Convenience',
}

TECH_SUCCESSION = {
    'projector headlamps': 'LED Headlamps',
    'halogen headlamps': 'LED Headlamps',
    'vehicle stability control system': 'Electronic Stability Control (ESC)',
}


def get_historical_db_connection() -> sqlite3.Connection:
    """Provides a connection with sqlite3.Row factory to unified SQLite database."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _build_variant_filter(variant_name_filter: Optional[Dict[str, Any]], table_alias: str = "v") -> tuple:
    """Builds SQL WHERE conditions and parameters for variant name filtering."""
    if not variant_name_filter:
        return "", []

    clauses = []
    params = []

    excludes = variant_name_filter.get("exclude_patterns", [])
    if excludes:
        for pat in excludes:
            clauses.append(f"LOWER({table_alias}.variant_name) NOT LIKE ?")
            params.append(f"%{pat.lower().strip()}%")

    includes = variant_name_filter.get("include_patterns", [])
    if includes:
        inc_subclauses = []
        for pat in includes:
            inc_subclauses.append(f"LOWER({table_alias}.variant_name) LIKE ?")
            params.append(f"%{pat.lower().strip()}%")
        if inc_subclauses:
            clauses.append(f"({' OR '.join(inc_subclauses)})")

    if clauses:
        return "AND " + " AND ".join(clauses), params
    return "", []


def _normalize_feature_name(raw_name: str) -> str:
    """Normalizes scraped feature variations into canonical automotive terminology."""
    n = raw_name.strip()
    nl = n.lower()
    
    # 1. Dimensions
    if nl in ('ground clearance (laden)', 'ground clearance unladen', 'ground clearance', 'reported ground clearance (unladen)'):
        return 'Ground Clearance'
    if nl in ('boot space', 'reported boot space', 'boot space rear seat folding'):
        return 'Boot Space'
    if nl in ('wheelbase', 'wheel base'):
        return 'Wheel Base'

    # 2. Sunroof
    if nl in ('sun roof', 'sunroof', 'voice assisted sunroof', 'electric sunroof', 'single pane sunroof'):
        return 'Electric Sunroof'

    # 3. Vision & Cameras
    if nl in ('rear view camera', 'rear camera', 'rear parking camera', 'reverse camera'):
        return 'Rear Parking Camera'
    if nl in ('360 view camera', '360 camera', '360-degree camera', '360-degree surround camera', 'surround view camera'):
        return '360 View Camera'

    # 4. Seating & Ergonomics
    if nl in ('adjustable seats', 'height adjustable driver seat', 'driver seat adjustment', 'height adjustable front seat'):
        return 'Height Adjustable Driver Seat'
    if nl in ('ventilated front seats', 'ventilated seats', 'ventilated front seat'):
        return 'Ventilated Front Seats'
    if nl in ('rear seat headrest', 'rear headrest'):
        return 'Rear Seat Headrest'
    if nl in ('adjustable headrest', 'front headrest'):
        return 'Adjustable Headrest'

    # 5. Mirrors & Visibility
    if nl in ('outside rear view mirror (orvm)', 'outside rear view mirror', 'passenger side rear view mirror', 'orvm'):
        return 'Outside Rear View Mirror (ORVM)'
    if nl in ('rear window defogger', 'rear defogger'):
        return 'Rear Window Defogger'
    if nl in ('rear window wiper', 'rear wiper', 'rear window washer', 'rear wiper and washer'):
        return 'Rear Window Wiper'
    if nl in ('fog lights - front', 'fog lights', 'led fog lamps', 'front fog lamps'):
        return 'Front Fog Lamps'
    if nl in ('adjustable headlamps', 'headlamp beam adjuster'):
        return 'Adjustable Headlamps'

    # 6. Steering & Climate & Windows
    if nl in ('power windows', 'power window', 'anti-pinch power windows', 'power windows front & rear', 'power windows front only'):
        return 'Power Windows'
    if nl in ('adjustable steering', 'tilt steering', 'steering column', 'tilt & telescopic steering'):
        return 'Adjustable Steering'
    if nl in ('automatic climate control', 'auto climate control', 'climate control', 'automatic air conditioner'):
        return 'Automatic Climate Control'

    # 7. Infotainment & Connectivity
    if nl in ('speakers', 'no. of speakers', 'speaker system'):
        return 'Speakers'
    if nl in ('touchscreen size', 'touchscreen', 'infotainment screen', 'infotainment system', 'touch screen'):
        return 'Touchscreen Size'
    if nl in ('wireless phone charging', 'wireless charger'):
        return 'Wireless Phone Charging'
    if nl in ('usb ports', 'usb charger', 'usb & auxiliary input', 'usb port'):
        return 'USB Ports / Charging'
    if nl in ('digital cluster', 'digital cluster size', 'digital instrument cluster'):
        return 'Digital Cluster'
    if nl in ('over the air (ota) updates', 'ota updates'):
        return 'Over the Air (OTA) Updates'
    if nl in ('apple carplay', 'apple car play'):
        return 'Apple CarPlay'
    if nl in ('android auto', 'android auto & apple carplay'):
        return 'Android Auto'

    # 8. Braking, Chassis & Safety
    if nl in ('abs', 'anti-lock braking system', 'anti-lock braking system (abs)', 'anti lock braking system'):
        return 'Anti-lock Braking System (ABS)'
    if nl in ('ebd', 'electronic brakeforce distribution (ebd)', 'electronic brakeforce distribution'):
        return 'Electronic Brakeforce Distribution (EBD)'
    if nl in ('tpms', 'tyre pressure monitoring system (tpms)', 'tyre pressure monitor'):
        return 'Tyre Pressure Monitoring System (TPMS)'
    if nl in ('esc', 'electronic stability control (esc)', 'electronic stability control', 'vehicle stability control system'):
        return 'Electronic Stability Control (ESC)'
    if nl in ('brake assist', 'electronic brake assist (eba)'):
        return 'Brake Assist'
    if nl in ('keyless entry', 'smart keyless entry', 'smart key band', 'push button start / keyless entry'):
        return 'KeyLess Entry'
    if nl in ('trunk opener', 'remote trunk opener', 'boot opener', 'power boot'):
        return 'Boot / Trunk Opener'

    return n


def _compute_spec_value(fname: str, raw_vals: List[str]) -> Optional[str]:
    """Computes a concise automotive benchmark representation (e.g. 208 mm, 382 L, 118 bhp, 6 Airbags)."""
    if not raw_vals:
        return None
    cleaned = []
    fname_lower = fname.lower().strip()

    BOOLEAN_JUNK = {
        'yes', 'no', '1', '0', 'true', 'false', 'standard', 'optional', 
        'not available', '-', 'n/a', 'nil', '', 'none', 'available', 'no/nil'
    }

    for v in raw_vals:
        s = str(v).strip()
        if not s or s.lower() in BOOLEAN_JUNK:
            continue

        if 'airbag' in fname_lower:
            m = re.search(r'(\d+)', s)
            if m:
                cleaned.append(f"{m.group(1)} Airbags")
                continue
        if 'power' in fname_lower:
            m = re.search(r'(\d+(?:\.\d+)?)\s*bhp', s, re.IGNORECASE)
            if m:
                cleaned.append(f"{int(round(float(m.group(1))))} bhp")
                continue
        if 'torque' in fname_lower:
            m = re.search(r'(\d+(?:\.\d+)?)\s*nm', s, re.IGNORECASE)
            if m:
                cleaned.append(f"{int(round(float(m.group(1))))} Nm")
                continue
        if 'cylinder' in fname_lower:
            m = re.search(r'(\d+)', s)
            if m:
                cleaned.append(f"{m.group(1)} Cylinders")
                continue
        if 'displacement' in fname_lower:
            m = re.search(r'(\d+)', s)
            if m:
                cleaned.append(f"{m.group(1)} cc")
                continue
        if 'gearbox' in fname_lower:
            m = re.search(r'(\d+)', s)
            if m:
                cleaned.append(f"{m.group(1)}-Speed")
                continue
        if 'clearance' in fname_lower:
            m = re.search(r'(\d+)', s)
            if m and int(m.group(1)) > 50:
                cleaned.append(f"{m.group(1)} mm")
                continue
        if 'boot' in fname_lower:
            m = re.search(r'(\d+)', s)
            if m:
                cleaned.append(f"{m.group(1)} L")
                continue
        if 'tank' in fname_lower or ('capacity' in fname_lower and 'seating' not in fname_lower and 'battery' not in fname_lower):
            m = re.search(r'(\d+(?:\.\d+)?)', s)
            if m:
                cleaned.append(f"{m.group(1)} L")
                continue
        if 'mileage' in fname_lower:
            m = re.search(r'(\d+(?:\.\d+)?)', s)
            if m:
                unit = "km/kg" if "cng" in fname_lower else "kmpl"
                cleaned.append(f"{m.group(1)} {unit}")
                continue
        if 'battery' in fname_lower:
            m = re.search(r'(\d+(?:\.\d+)?)\s*(?:kwh)?', s, re.IGNORECASE)
            if m and float(m.group(1)) > 5:
                cleaned.append(f"{m.group(1)} kWh")
                continue
        if 'range' in fname_lower:
            m = re.search(r'(\d+)', s)
            if m and int(m.group(1)) > 50:
                cleaned.append(f"{m.group(1)} km")
                continue
        if 'touchscreen' in fname_lower or 'cluster' in fname_lower or 'screen' in fname_lower:
            m = re.search(r'(\d+(?:\.\d+)?)', s)
            if m and 4.0 <= float(m.group(1)) <= 20.0:
                cleaned.append(f"{m.group(1)}-inch")
                continue
        if 'star' in s.lower() or 'rating' in fname_lower or 'ncap' in fname_lower:
            m = re.search(r'(\d+)\s*star', s, re.IGNORECASE)
            if m:
                cleaned.append(f"{m.group(1)} Star")
                continue
        if any(d in fname_lower for d in ['length', 'width', 'height', 'wheel base', 'wheelbase', 'tread']):
            m = re.search(r'(\d+)', s)
            if m and int(m.group(1)) > 500:
                cleaned.append(f"{m.group(1)} mm")
                continue
        if 'seating' in fname_lower:
            m = re.search(r'(\d+)', s)
            if m:
                cleaned.append(f"{m.group(1)} Seater")
                continue
        if 'weight' in fname_lower:
            m = re.search(r'(\d+)', s)
            if m and int(m.group(1)) > 500:
                cleaned.append(f"{m.group(1)} kg")
                continue
        if 'radius' in fname_lower:
            m = re.search(r'(\d+(?:\.\d+)?)', s)
            if m:
                cleaned.append(f"{m.group(1)} m")
                continue
        if 'speaker' in fname_lower or 'tweeter' in fname_lower:
            m = re.search(r'(\d+)', s)
            if m:
                unit = "Speakers" if "speaker" in fname_lower else "Tweeters"
                cleaned.append(f"{m.group(1)} {unit}")
                continue
        if len(s) <= 25 and not any(ch in s for ch in [';', '{', '}', '\n']):
            cleaned.append(s)

    if not cleaned:
        return None
    from collections import Counter
    counts = Counter(cleaned)
    top_two = counts.most_common(2)
    if len(top_two) == 1 or top_two[0][1] >= 3 * top_two[1][1]:
        return top_two[0][0]
    return f"{top_two[0][0]} / {top_two[1][0]}"


def _compute_inflation_context(
    base_floor: float,
    curr_floor: float, 
    base_gen_start_yr: int,
    curr_gen_start_yr: int,
    annual_rate: float = 0.07
) -> dict:
    """Compute inflation-adjusted price accessibility change (F01)."""
    years = curr_gen_start_yr - base_gen_start_yr
    if years <= 0:
        return {
            "nominal_change_pct": round(((curr_floor - base_floor) / base_floor) * 100, 1) if base_floor > 0 else None,
            "real_change_pct": None,
            "inflation_scenario_note": "Same period — no inflation adjustment applicable",
            "inflation_years": 0,
            "inflation_factor": 1.0,
            "is_genuine_democratization_scenario": None,
            "is_genuine_democratization": None,
            "real_equiv_curr_price": curr_floor
        }
    factor = (1 + annual_rate) ** years
    curr_in_base_money = curr_floor / factor
    real_change_pct = round(((curr_in_base_money - base_floor) / base_floor) * 100, 2) if base_floor > 0 else None
    nominal_change_pct = round(((curr_floor - base_floor) / base_floor) * 100, 1) if base_floor > 0 else None
    
    return {
        "nominal_change_pct": nominal_change_pct,
        "real_change_pct": real_change_pct,
        "inflation_scenario_note": f"SCENARIO: assumes {int(annual_rate*100)}% annual inflation over {years} years (factor={factor:.4f}). Not empirically sourced.",
        "inflation_years": years,
        "inflation_factor": round(factor, 4),
        "is_genuine_democratization_scenario": (real_change_pct < 0) if real_change_pct is not None else None,
        "is_genuine_democratization": (real_change_pct < 0) if real_change_pct is not None else None,
        "real_equiv_curr_price": round(curr_in_base_money, 2)
    }


def _compute_demo_score(price_drop_pct: Optional[float], rate_curr: float) -> float:
    """Compute democratization score component (F09)."""
    if rate_curr >= 70.0:
        fallback = 60.0
    elif rate_curr >= 40.0:
        fallback = 35.0
    else:
        fallback = 10.0
    
    if price_drop_pct and price_drop_pct > 0:
        raw_drop_score = min(100.0, price_drop_pct * 2.0)
        return max(fallback, raw_drop_score)
    else:
        return fallback


def _get_feature_coverage(
    cursor: sqlite3.Cursor, 
    feature_ids: List[int], 
    model_id: int, 
    total_variants: int,
    v_clause: str = "",
    v_params: Optional[List[Any]] = None,
    is_live: bool = False
) -> Dict[str, Any]:
    """Returns coverage stats (F02): how many variants have Yes/No/Missing for a feature."""
    v_params = v_params or []
    if not feature_ids or total_variants == 0:
        return {
            "yes": 0, "no": 0, "missing": total_variants, "total": total_variants, 
            "known_rate": 0.0, "coverage_pct": 0.0,
            "rate_lower_bound": 0.0, "rate_upper_bound": 100.0 if total_variants > 0 else 0.0
        }
    
    table_v = "variants" if is_live else "historical_variants"
    table_vf = "variant_features" if is_live else "historical_variant_features"
    placeholders = ",".join(["?"] * len(feature_ids))
    cursor.execute(f"""
        SELECT 
            COUNT(DISTINCT CASE WHEN LOWER(TRIM(vf.feature_value)) NOT IN 
                ('no','not available','0','none','false','n/a','-','','nil','optional') 
                THEN v.variant_id END) as yes_count,
            COUNT(DISTINCT CASE WHEN LOWER(TRIM(vf.feature_value)) IN 
                ('no','not available','0','none','false','n/a','-','nil') 
                THEN v.variant_id END) as no_count,
            COUNT(DISTINCT vf.variant_id) as total_with_rows
        FROM {table_v} v
        LEFT JOIN {table_vf} vf ON v.variant_id = vf.variant_id 
            AND vf.feature_id IN ({placeholders})
        WHERE v.model_id = ? {v_clause if not is_live else ""}
    """, feature_ids + [model_id] + ([] if is_live else v_params))
    row = cursor.fetchone()
    yes = row[0] or 0
    no = row[1] or 0
    total_with_rows = row[2] or 0
    missing = max(0, total_variants - total_with_rows)
    
    known = yes + no
    return {
        "yes": yes, 
        "no": no, 
        "missing": missing, 
        "total": total_variants,
        "known_rate": round(yes / max(known, 1) * 100, 1),
        "coverage_pct": round(known / max(total_variants, 1) * 100, 1),
        "rate_lower_bound": round(yes / total_variants * 100, 1),
        "rate_upper_bound": round((yes + missing) / total_variants * 100, 1),
    }


def _union_alias_rates(
    cursor: sqlite3.Cursor, 
    model_id: int, 
    total_variants: int, 
    alias_group_names: List[str], 
    v_clause: str = "", 
    v_params: Optional[List[Any]] = None,
    is_live: bool = False
) -> tuple:
    """Get union of distinct variant IDs across all aliases (F04)."""
    v_params = v_params or []
    table_v = "variants" if is_live else "historical_variants"
    table_vf = "variant_features" if is_live else "historical_variant_features"
    table_f = "features" if is_live else "historical_features"
    placeholders = ",".join(["?"] * len(alias_group_names))
    cursor.execute(f"""
        SELECT COUNT(DISTINCT v.variant_id) as union_count, MIN(v.price_lakhs) as min_floor
        FROM {table_v} v
        JOIN {table_vf} vf ON v.variant_id = vf.variant_id
        JOIN {table_f} f ON vf.feature_id = f.feature_id
        WHERE v.model_id = ?
          {v_clause if not is_live else ""}
          AND LOWER(TRIM(f.feature_name)) IN ({placeholders})
          AND LOWER(TRIM(vf.feature_value)) NOT IN ('no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil')
    """, [model_id] + ([] if is_live else v_params) + [n.lower() for n in alias_group_names])
    row = cursor.fetchone()
    if row and row[0]:
        union_count = row[0]
        min_floor = row[1]
        union_rate = round((union_count / total_variants) * 100, 1) if total_variants > 0 else 0.0
        return union_rate, union_count, round(min_floor, 2) if min_floor else None
    return None, 0, None

