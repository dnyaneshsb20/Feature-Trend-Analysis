import sys, os
sys.path.insert(0, os.path.abspath("backend"))
sys.path.insert(0, os.path.abspath("."))
from segment_wise import compute_segment_trends

res = compute_segment_trends('High SUV', 'ICE', category_filter='Advance Internet Feature')
post = res['kpi']['tata_posture']
print('LEADS COUNT:', len(post['leads']))
for i, l in enumerate(post['leads']):
    print(f"{i+1}. {l['feature']} | Tata: {l['tata']}% ({l.get('tata_winner')}) vs Comp: {l['comp']}% ({l.get('comp_winner')}) | Lead: +{l['lead']}%")
print('\nGAPS COUNT:', len(post['gaps']))
for i, g in enumerate(post['gaps']):
    print(f"{i+1}. {g['feature']} | Comp: {g['comp']}% ({g.get('comp_winner')}) vs Tata: {g['tata']}% ({g.get('tata_winner')}) | Gap: -{g['gap']}%")
