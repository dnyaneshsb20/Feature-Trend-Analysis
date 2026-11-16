import sys
import main
from model_wise import get_available_models, compute_model_progression
from segment_wise import get_available_segments, compute_segment_trends

models = get_available_models()
print(f"Successfully loaded {len(models)} models from new backend!")
for m in models[:3]:
    print(f"  - {m['model_name']} ({m['gen_count']} gens, {m['total_variants']} vars)")

sample_nexon = compute_model_progression("Nexon", category_filter="Safety")
print(f"Nexon Safety feature count: {len(sample_nexon.get('features', []))}")
print("Competitors:", [c['model_name'] for c in sample_nexon.get('competitors', [])])
print("Leads count:", len(sample_nexon.get('tata_leads', [])))

segments = get_available_segments()
print(f"Successfully loaded {len(segments)} segments: {segments}")
if segments:
    sample_seg = compute_segment_trends(segment_name=segments[0])
    print(f"Segment '{segments[0]}' features count: {len(sample_seg.get('features', []))}")

print("All systems functional!")
