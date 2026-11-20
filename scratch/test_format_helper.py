import sqlite3, re

def _format_car_variant(model_name: str, raw_variant: str) -> str:
    if not raw_variant:
        return model_name.strip()
    v = raw_variant.strip()
    # Strip leading brand names
    v = re.sub(r'^(TATA|MARUTI SUZUKI|MARUTI|HYUNDAI|MAHINDRA|KIA|HONDA|TOYOTA|MG|RENAULT|NISSAN|SKODA|VOLKSWAGEN)\s+', '', v, flags=re.IGNORECASE)
    # Strip year ranges like '2020-2026 ', '2024-2026 '
    v = re.sub(r'\b\d{4}-\d{4}\b\s*', '', v)
    # Strip internal brand mentions
    v = re.sub(r'\b(Maruti Suzuki|Maruti|Tata|Hyundai|Mahindra|Kia|Honda|Toyota|Renault|Nissan|Skoda|Volkswagen)\s+', '', v, flags=re.IGNORECASE)
    m_clean = model_name.strip()
    # Remove duplicate model words like 'Swift Swift'
    v = re.sub(rf'\b{re.escape(m_clean)}\s+{re.escape(m_clean)}\b', m_clean, v, flags=re.IGNORECASE)
    # Ensure it starts with car name
    if not v.lower().startswith(m_clean.lower()):
        v = f"{m_clean} {v}"
    # Normalize spaces
    v = re.sub(r'\s+', ' ', v).strip()
    return v

conn = sqlite3.connect('Database/car_scrapping_export.db')
c = conn.cursor()

# Test across multiple models
for mname in ['Tiago', 'Swift', 'Wagon R', 'Celerio', 'Grand i10 Nios', 'Nexon', 'Brezza', 'Harrier']:
    c.execute('''
        SELECT DISTINCT v.variant_name
        FROM variants v
        WHERE v.model_id = (SELECT model_id FROM car_models WHERE model_name = ?)
        LIMIT 3
    ''', (mname,))
    rows = c.fetchall()
    print(f"=== {mname} ===")
    for r in rows:
        print(f"  '{r[0]}' -> '{_format_car_variant(mname, r[0])}'")
