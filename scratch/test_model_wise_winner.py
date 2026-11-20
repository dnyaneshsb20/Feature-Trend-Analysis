import sys
sys.path.append('backend')
from model_wise import compute_model_progression

res = compute_model_progression('Tiago', 'Tata', 'ICE', category_filter='Safety')
features = res.get('features', [])
print(f"Total Safety features: {len(features)}")
for f in features:
    if any(k in f['feature_name'] for k in ['Blind Spot', 'Airbag', 'Camera', 'Lock', 'Brake']):
        print(f"{f['feature_name']:32}: floor={f.get('floor_curr')}, winner='{f.get('floor_winner_curr')}', is_comp={f.get('is_competitor_floor')}")
print("\n--- ADAS FEATURES ---")
res = compute_model_progression('Tiago', 'Tata', 'ICE', category_filter='ADAS Feature')
features = res.get('features', [])
for f in features:
    print(f"{f['feature_name']}: floor={f.get('floor_curr')}, winner='{f.get('floor_winner_curr')}', is_comp={f.get('is_competitor_floor')}")
print("\n--- NEXON SAFETY FEATURES ---")
res = compute_model_progression('Nexon', 'Tata', 'ICE', category_filter='Safety')
features = res.get('features', [])
for f in features[:6]:
    print(f"{f['feature_name']:30}: floor={f.get('floor_curr')}, winner='{f.get('floor_winner_curr')}', is_comp={f.get('is_competitor_floor')}")
