import sys
sys.path.append('backend')
from model_wise import compute_model_progression
from price_model_wise import compute_model_price_progression

models = ['Tiago', 'Nexon', 'Altroz', 'Harrier', 'Safari', 'Punch', 'Tigor', 'Curvv']

print("--- FEATURE TREND ANALYSIS GENERATIONS ---")
for m in models:
    res = compute_model_progression(m, 'Tata', 'ICE')
    gens = res.get('generations', [])
    print(f"=== {m} ===")
    for g in gens:
        print(f"  {g['gen_index']}: {g['gen_label']} | range={g['year_range']} | live={g['is_live']}")

print("\n--- CURRENT PRICE TREND ANALYSIS GENERATIONS ---")
for m in models:
    res = compute_model_price_progression(m, 'Tata', 'ICE')
    timeline = res.get('generational_timeline', [])
    print(f"=== {m} ===")
    for t in timeline:
        print(f"  {t['generation']}: {t['gen_label']} | range={t['year_range']} | current={t['is_current']}")
