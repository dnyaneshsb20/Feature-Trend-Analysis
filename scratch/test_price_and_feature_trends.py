import sys
sys.path.append('backend')
from model_wise import compute_model_progression
from price_model_wise import compute_model_price_progression

models_ice = ['Tiago', 'Nexon', 'Altroz', 'Harrier', 'Safari', 'Punch', 'Tigor', 'Curvv']
models_ev = ['Tiago.ev', 'Nexon.ev', 'Punch.ev', 'Curvv.ev']

print("--- TESTING PRICE TREND TIMELINE CHRONOLOGY ---")
for m in models_ice:
    res = compute_model_price_progression(m, 'Tata', 'ICE')
    timeline = res.get('generational_timeline', [])
    print(f"\nModel: {m}")
    for t in timeline:
        print(f"  {t['generation']}: label='{t['gen_label']}', range='{t['year_range']}', current={t['is_current']}, trims={t['variant_count']}")

    # Check for timeline overlap
    for i in range(len(timeline) - 1):
        prev = timeline[i]
        nxt = timeline[i+1]
        # prev year_range
        p_yr = prev['year_range']
        n_yr = nxt['year_range']
        if '-' in p_yr and '-' in n_yr:
            p_end = int(p_yr.split('-')[1].split()[0])
            n_start = int(n_yr.split('-')[0].split()[0])
            assert p_end <= n_start, f"Overlap detected in {m}: {p_yr} followed by {n_yr}"
print("\nALL ICE MODELS PRICE TIMELINE VERIFIED: NO OVERLAPS!")

print("\n--- TESTING EV MODELS PRICE TIMELINE ---")
for m in models_ev:
    res = compute_model_price_progression(m, 'Tata', 'EV')
    timeline = res.get('generational_timeline', [])
    print(f"\nModel: {m}")
    for t in timeline:
        print(f"  {t['generation']}: label='{t['gen_label']}', range='{t['year_range']}', current={t['is_current']}, trims={t['variant_count']}")

print("\n--- TESTING FILTERS ON TIAGO & NEXON ---")
for tf in ['Manual', 'AMT', 'All']:
    res = compute_model_price_progression('Tiago', 'Tata', 'ICE', transmission_filter=tf)
    cur_gen = [g for g in res['generational_timeline'] if g['is_current']][0]
    print(f"Tiago Transmission={tf:7}: {cur_gen['variant_count']} trims, Base=₹{cur_gen['base_price']}L, Top=₹{cur_gen['top_price']}L")

for ff in ['Petrol', 'CNG', 'All']:
    res = compute_model_price_progression('Tiago', 'Tata', 'ICE', fuel_filter=ff)
    cur_gen = [g for g in res['generational_timeline'] if g['is_current']][0]
    print(f"Tiago Fuel={ff:7}: {cur_gen['variant_count']} trims, Base=₹{cur_gen['base_price']}L, Top=₹{cur_gen['top_price']}L")

print("\nALL TESTS PASSED SUCCESSFULLY!")
