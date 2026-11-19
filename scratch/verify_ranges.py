import sys
sys.path.append('backend')
from price_model_wise import compute_model_price_progression

print("=== CHECKING LAST HISTORICAL VS CURRENT GENERATION ===")
for m in ['Tiago', 'Nexon', 'Altroz', 'Harrier', 'Safari', 'Punch', 'Tigor', 'Curvv']:
    res = compute_model_price_progression(m, 'Tata', 'ICE')
    timeline = res.get('generational_timeline', [])
    last_hist = timeline[-2] if len(timeline) >= 2 else None
    current = timeline[-1]
    last_range = last_hist['year_range'] if last_hist else 'None'
    curr_range = current['year_range']
    print(f"{m:10}: Last Hist = {last_range:15} -> Current = {curr_range}")

print("\n=== CHECKING EV MODELS ===")
for m in ['Tiago.ev', 'Nexon.ev', 'Punch.ev', 'Curvv.ev']:
    res = compute_model_price_progression(m, 'Tata', 'EV')
    timeline = res.get('generational_timeline', [])
    last_hist = timeline[-2] if len(timeline) >= 2 else None
    current = timeline[-1]
    last_range = last_hist['year_range'] if last_hist else 'None'
    curr_range = current['year_range']
    print(f"{m:10}: Last Hist = {last_range:15} -> Current = {curr_range}")
