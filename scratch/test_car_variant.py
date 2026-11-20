import sqlite3, re

def _format_car_variant(model_name: str, raw_variant: str) -> str:
    if not raw_variant:
        return model_name
    v = raw_variant.strip()
    v = re.sub(r'^(TATA|MARUTI SUZUKI|MARUTI|HYUNDAI|MAHINDRA|KIA|HONDA|TOYOTA|MG|RENAULT|NISSAN|SKODA|VOLKSWAGEN)\s+', '', v, flags=re.IGNORECASE)
    v = re.sub(r'\b\d{4}-\d{4}\b\s*', '', v)
    v = re.sub(r'\b(Maruti Suzuki|Maruti|Tata|Hyundai|Mahindra|Kia|Honda|Toyota|Renault|Nissan|Skoda|Volkswagen)\s+', '', v, flags=re.IGNORECASE)
    m_clean = model_name.strip()
    v = re.sub(rf'\b{re.escape(m_clean)}\s+{re.escape(m_clean)}\b', m_clean, v, flags=re.IGNORECASE)
    if not v.lower().startswith(m_clean.lower()):
        v = f'{m_clean} {v}'
    v = re.sub(r'\s+', ' ', v).strip()
    return v

conn = sqlite3.connect('Database/car_scrapping_export.db')
c = conn.cursor()

c.execute('''
    SELECT f.feature_name, MIN(v.price_lakhs) as floor_price, v.variant_name
    FROM variants v
    JOIN variant_features vf ON v.variant_id = vf.variant_id
    JOIN features f ON vf.feature_id = f.feature_id
    WHERE v.model_id = (SELECT model_id FROM car_models WHERE model_name = 'Tiago')
      AND LOWER(TRIM(vf.feature_value)) NOT IN ('no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil')
      AND v.price_lakhs > 0
    GROUP BY f.feature_id
    LIMIT 15
''')
for fn, fl, vn in c.fetchall():
    print(f"{fn:30}: ₹{fl}L -> {_format_car_variant('Tiago', vn)}")
print("\n--- SPECIFIC FEATURES ---")
features = ['Blind Spot Monitor', 'Rear Camera', 'Touchscreen', 'Alloy Wheels', 'Sunroof', 'Automatic Climate Control']
for fn in features:
    c.execute('''
        SELECT f.feature_name, MIN(v.price_lakhs) as floor_price, v.variant_name
        FROM variants v
        JOIN variant_features vf ON v.variant_id = vf.variant_id
        JOIN features f ON vf.feature_id = f.feature_id
        WHERE v.model_id = (SELECT model_id FROM car_models WHERE model_name = 'Tiago')
          AND f.feature_name = ?
          AND LOWER(TRIM(vf.feature_value)) NOT IN ('no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil')
          AND v.price_lakhs > 0
        GROUP BY f.feature_id
    ''', (fn,))
    row = c.fetchone()
    if row:
        print(f"{row[0]:28}: ₹{row[1]}L -> {_format_car_variant('Tiago', row[2])}")
print("\n--- COMPETITORS TEST ---")
for rival in ['Swift', 'Wagon R', 'Grand i10 Nios', 'Celerio']:
    c.execute('''
        SELECT f.feature_name, MIN(v.price_lakhs) as floor_price, v.variant_name
        FROM variants v
        JOIN variant_features vf ON v.variant_id = vf.variant_id
        JOIN features f ON vf.feature_id = f.feature_id
        WHERE v.model_id = (SELECT model_id FROM car_models WHERE model_name = ?)
          AND f.feature_name = 'Rear Camera'
          AND LOWER(TRIM(vf.feature_value)) NOT IN ('no', 'not available', '0', 'none', 'false', 'n/a', '-', '', 'nil')
          AND v.price_lakhs > 0
        GROUP BY f.feature_id
    ''', (rival,))
    row = c.fetchone()
    if row:
        print(f"{rival:15} Rear Camera: ₹{row[1]}L -> {_format_car_variant(rival, row[2])}")
