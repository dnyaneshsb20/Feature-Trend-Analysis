import React, { useState, useEffect, useMemo } from "react";
import { Spinner } from "./Spinner";
import {
  TrendingUp,
  AlertCircle,
  ShieldCheck,
  Flame,
  Search,
  ArrowUpRight,
  ArrowDownRight,
  Layers,
  Sparkles,
  Filter,
  SlidersHorizontal,
  Zap
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar
} from "recharts";

import { BASE_URL, cachedPost } from './BrandIntelligence';

const LINE_COLORS = [
  "#2563eb", // blue
  "#16a34a", // green
  "#d97706", // amber
  "#9333ea", // purple
  "#0891b2", // cyan
  "#e11d48", // rose
  "#4f46e5", // indigo
  "#059669"  // emerald
];

const splitFeatureName = (name: string): [string, string] => {
  if (!name) return ["", ""];
  const words = name.split(" ");
  if (words.length <= 1) return [name, ""];
  if (words.length === 2) return [words[0], words[1]];

  const mid = name.length / 2;
  let accumulated = 0;
  let splitIndex = 1;
  let minDiff = Infinity;

  for (let i = 0; i < words.length - 1; i++) {
    accumulated += words[i].length + (i > 0 ? 1 : 0);
    const diff = Math.abs(accumulated - mid);
    if (diff < minDiff) {
      minDiff = diff;
      splitIndex = i + 1;
    }
  }

  return [
    words.slice(0, splitIndex).join(" "),
    words.slice(splitIndex).join(" ")
  ];
};

const CustomLadderTick: React.FC<any> = ({ x, y, payload }) => {
  const [line1, line2] = splitFeatureName(payload?.value || "");

  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={0}
        textAnchor="middle"
        fill="#64748b"
        fontSize={10}
        fontWeight={500}
      >
        <tspan x={0} dy={12}>{line1}</tspan>
        {line2 && <tspan x={0} dy={12}>{line2}</tspan>}
      </text>
    </g>
  );
};

interface GenerationMeta {
  gen_index: number;
  gen_label: string;
  year_range: string;
  model_id?: number;
  variant_count: number;
  min_price: number | null;
  max_price: number | null;
}

interface FeatureRecord {
  feature_id?: number;
  feature_name: string;
  category_name: string;
  rate_base: number;
  rate_curr: number;
  rate_2018?: number;
  rate_2020?: number;
  rate_2022?: number;
  rate_2024?: number;
  rate_2026?: number;
  rates_by_gen?: { [genLabel: string]: number };
  floors_by_gen?: { [genLabel: string]: number | null };
  delta_p: number;
  floor_base: number | null;
  floor_curr: number | null;
  floor_winner_curr?: string | null;
  price_drop_pct: number | null;
  momentum_score: number;
  quadrant: string;
  quadrant_color: "blue" | "green" | "amber" | "red";
  lifecycle?: string;
  is_baseline?: boolean;
  is_strategic?: boolean;
  spec_value?: string | null;
}

interface SCurveSeries {
  feature_id?: number;
  feature_name: string;
  category_name?: string;
  momentum_score?: number;
  delta_p?: number;
  spec_value?: string | null;
  data: { year: string | number; rate: number }[];
}

interface LadderItem {
  feature_name: string;
  spec_value?: string | null;
  floor_base: number;
  floor_curr: number;
  base_year: string | number;
  curr_year: string | number;
  price_drop_pct: number;
  winner_curr?: string;
}

interface TrendDataResponse {
  mode?: "model" | "segment";
  model_name?: string;
  company_name?: string;
  segment_name: string;
  vehicle_type: string;
  base_year?: string | number;
  generations?: GenerationMeta[];
  active_years: (string | number)[];
  total_variants: number;
  kpi: {
    top_megatrend: FeatureRecord | null;
    top_democratization: {
      feature_name: string;
      spec_value?: string | null;
      floor_base: number;
      floor_curr: number;
      price_drop_pct: number;
    } | null;
    tata_posture: {
      leads: { feature: string; lead: number; tata: number; comp: number }[];
      gaps: { feature: string; gap: number; tata: number; comp: number }[];
      lead_count: number;
      gap_count: number;
    };
  };
  s_curves: SCurveSeries[];
  ladder: LadderItem[];
  ladder_status?: { state:string; reason:string; comparable_pairs:number; missing_pair_count:number; nominal_reductions:number };
  quadrants: {
    accelerating: FeatureRecord[];
    mature: FeatureRecord[];
    emerging: FeatureRecord[];
    declining: FeatureRecord[];
  };
  features: FeatureRecord[];
}



interface Props {
  vehicleType?: string;
}

const SegmentWiseProgression: React.FC<Props> = ({ vehicleType = "ICE" }) => {
  // Metadata Lists
  const [segments, setSegments] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);

  // Selected State
  const [selectedSegment, setSelectedSegment] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [tableSortField, setTableSortField] = useState<string>("feature_name");
  const [tableSortAsc, setTableSortAsc] = useState<boolean>(true);

  // Data & Loading State
  const [data, setData] = useState<TrendDataResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [metadataLoading, setMetadataLoading] = useState<boolean>(true);
  const [categoriesLoading, setCategoriesLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  // Load available segments when in segment view mode or vehicleType changes
  useEffect(() => {
    const fetchSegments = async () => {
      setMetadataLoading(true);
      try {
        const segmentsRes = await cachedPost(`${BASE_URL}/feature-trends/segments`, { vehicle_type: vehicleType });
        if (segmentsRes.data?.status === "success") {
          const segs: string[] = segmentsRes.data.segments || [];
          setSegments(segs);
        }
      } catch (err: any) {
        console.error("Failed to fetch feature trends segments", err);
      } finally {
        setMetadataLoading(false);
      }
    };
    fetchSegments();
  }, [vehicleType]);

  // Load available categories when selectedSegment or vehicleType changes
  useEffect(() => {
    if (!selectedSegment) {
      setCategories([]);
      setSelectedCategory("");
      return;
    }
    const fetchCategories = async () => {
      setCategoriesLoading(true);
      try {
        const res = await cachedPost(`${BASE_URL}/feature-trends/categories`, {
          vehicle_type: vehicleType,
          segment: selectedSegment
        });
        if (res.data?.status === "success") {
          const fetchedCats: string[] = res.data.categories || [];
          const sortedCats = fetchedCats
            .filter((c) => c !== "All Categories" && c !== "All")
            .sort((a, b) => a.localeCompare(b));
          setCategories(sortedCats);
        }
      } catch (err: any) {
        console.error("Failed to fetch feature categories for segment", err);
      } finally {
        setCategoriesLoading(false);
      }
    };
    fetchCategories();
  }, [selectedSegment, vehicleType]);

  // Fetch trend data whenever segment, vehicleType or category changes
  useEffect(() => {
    if (!selectedSegment || !selectedCategory) {
      setData(null);
      setLoading(false);
      return;
    }

    const fetchData = async () => {
      setLoading(true);
      setError("");
      try {
        const payload: any = {
          segment: selectedSegment,
          vehicle_type: vehicleType,
          category: selectedCategory
        };

        const res = await cachedPost(`${BASE_URL}/feature-trends/data`, payload);
        if (res.data?.status === "success") {
          setData(res.data.data);
        } else {
          setError(res.data?.message || "Failed to retrieve segment trend analytics");
        }
      } catch (err: any) {
        setError(err.response?.data?.message || err.message || "Network error loading feature trend data");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [selectedSegment, vehicleType, selectedCategory]);

  // Filtered and sorted table features
  const filteredFeatures = useMemo(() => {
    if (!data?.features) return [];
    let list = [...data.features];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (f) =>
          f.feature_name.toLowerCase().includes(q) ||
          f.category_name.toLowerCase().includes(q) ||
          f.quadrant.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      let valA: any = (a as any)[tableSortField];
      let valB: any = (b as any)[tableSortField];
      if (valA === null || valA === undefined) valA = -999999;
      if (valB === null || valB === undefined) valB = -999999;
      if (typeof valA === "string") {
        return tableSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return tableSortAsc ? valA - valB : valB - valA;
    });

    return list;
  }, [data?.features, searchQuery, tableSortField, tableSortAsc]);

  // Format Recharts data for S-Curves
  const formattedSCurveData = useMemo(() => {
    if (!data?.s_curves || data.s_curves.length === 0 || !data.active_years) return [];
    const years = data.active_years;
    return years.map((year) => {
      const row: any = { year: String(year) };
      data.s_curves.forEach((series, idx) => {
        const pt = series.data.find((d) => String(d.year) === String(year));
        row[`feature_${idx}`] = pt ? pt.rate : 0;
      });
      return row;
    });
  }, [data?.s_curves, data?.active_years]);

  // Format Ladder Bar Chart Data
  const formattedLadderData = useMemo(() => {
    if (!data?.ladder) return [];
    return data.ladder.map((item) => {
      const displayName = item.spec_value ? `${item.feature_name} (${item.spec_value})` : item.feature_name;
      return {
        name: displayName,
        fullName: displayName,
        featureName: item.feature_name,
        specValue: item.spec_value,
        baseFloor: item.floor_base,
        currFloor: item.floor_curr,
        priceDrop: item.price_drop_pct
      };
    });
  }, [data?.ladder]);

  const handleSort = (field: string) => {
    if (tableSortField === field) {
      setTableSortAsc(!tableSortAsc);
    } else {
      setTableSortField(field);
      setTableSortAsc(false);
    }
  };

  const getQuadrantBadge = (q: string) => {
    switch (q) {
      case "Accelerating Megatrends":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "Mature / Standard Baseline":
      case "Mature / Table-Stakes":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Emerging Tech / Differentiator":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "Phased Out / Sunset Tech":
      case "Declining / Phasing Out":
        return "bg-rose-50 text-rose-700 border-rose-200";
      default:
        return "bg-gray-100 text-gray-700 border-gray-200";
    }
  };

  const getScoreBadgeColor = (score: number) => {
    if (score >= 80) return "bg-blue-100 text-blue-800 font-bold border-blue-300";
    if (score >= 60) return "bg-emerald-100 text-emerald-800 font-semibold border-emerald-300";
    if (score >= 40) return "bg-amber-100 text-amber-800 font-semibold border-amber-300";
    return "bg-rose-100 text-rose-800 font-semibold border-rose-300";
  };


  return (
    <div>
      {/* 1. TOP TITLE & MODE TOGGLE */}

      {/* 2. FILTER CONTROLS BAR (SEGMENT DROPDOWN & CATEGORY DROPDOWN) */}
      <div className="bg-gradient-to-br from-white to-[#f8f9fa] rounded-[12px] p-3 mb-4 flex gap-2 flex-wrap items-end shadow-sm border border-gray-100">
        {/* Dropdown 1: Segment Dropdown */}
        <div className="flex-1 min-w-[140px]">
          <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
            <Layers className="text-[14px] text-blue-600" />
            Select Segment
          </label>
          <select
            className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-[#f1f5f9] disabled:hover:border-[#e0e0e0]"
            value={selectedSegment}
            onChange={(e) => {
              setSelectedSegment(e.target.value);
              setSelectedCategory("");
              setData(null);
            }}
            disabled={metadataLoading || loading}
          >
            {metadataLoading ? (
              <option>Loading segments...</option>
            ) : segments.length === 0 ? (
              <option>No segments available</option>
            ) : (
              <>
                <option value="">Choose a segment</option>
                {segments.map((seg) => (
                  <option key={seg} value={seg}>
                    {seg}
                  </option>
                ))}
              </>
            )}
          </select>
        </div>

        {/* Dropdown 2: Category Dropdown */}
        <div className="flex-1 min-w-[140px]">
          <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
            <Filter className="text-[14px] text-blue-600" />
            Select Category
          </label>
          <select
            className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-[#f1f5f9] disabled:hover:border-[#e0e0e0]"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setData(null);
            }}
            disabled={metadataLoading || categoriesLoading || loading || !selectedSegment}
          >
            {categoriesLoading ? (
              <option>Loading categories...</option>
            ) : !selectedSegment ? (
              <option value="">Select first the segment</option>
            ) : categories.length === 0 ? (
              <option>No categories available</option>
            ) : (
              <>
                <option value="">Choose a category</option>
                {categories
                  .filter((c) => c !== "All Categories" && c !== "All")
                  .map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
              </>
            )}
          </select>
        </div>
      </div>

      {/* 3. PLACEHOLDER: NO SEGMENT SELECTED */}
      {!selectedSegment && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-2xs text-center space-y-3">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto border border-blue-100 shadow-2xs">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Select a Segment to Explore Feature Trends
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
            Please choose a vehicle segment from the <strong className="text-slate-700">Segment</strong> dropdown above (such as Compact SUV, Mid-Size SUV, Premium Hatchback, etc.) to view market-wide feature adoption and macro trends.
          </p>
        </div>
      )}

      {/* 4. PLACEHOLDER: SEGMENT SELECTED BUT NO CATEGORY SELECTED */}
      {selectedSegment && !selectedCategory && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-2xs text-center space-y-3">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto border border-blue-100 shadow-2xs">
            <Filter className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Select a Feature Category for {selectedSegment}
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
            Please choose a specific feature category from the <strong className="text-slate-700">Category</strong> dropdown above to analyze macro adoption trajectories and price democratization trends in the {selectedSegment} segment.
          </p>
        </div>
      )}

      {loading && <Spinner message="Analyzing feature trends and adoption patterns..." />}

      {error && !loading && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-xl text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold">Unable to calculate trends</p>
            <p className="text-xs text-rose-600 mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {!loading && !error && selectedSegment && selectedCategory && data && (
        <>
          {/* 3. EXECUTIVE KPI CARDS (3 CARDS GRID) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-stretch">
            {/* Card 1: Top Strategic Megatrend / Generational Leap */}
            <div className="bg-white rounded-xl border-l-4 border-l-blue-600 border border-slate-200 p-2.5 shadow-2xs hover:shadow-sm transition-shadow flex flex-col justify-between h-full">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 flex items-center gap-1">
                    <TrendingUp className="w-3.5 h-3.5" />
                    Top Strategic Megatrend
                  </span>
                </div>
                <h3 className="text-[15px] font-bold text-slate-900 mt-1.5 truncate">
                  {data.kpi.top_megatrend?.feature_name || "Electronic Stability Control (ESC)"}
                  {data.kpi.top_megatrend?.spec_value && (
                    <span className="ml-1.5 text-xs font-normal text-slate-500">
                      ({data.kpi.top_megatrend.spec_value})
                    </span>
                  )}
                </h3>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-xl font-extrabold text-blue-600">
                    +{data.kpi.top_megatrend?.delta_p || 0}%
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">
                    Market Penetration Growth
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                  Adopted across variants from {data.kpi.top_megatrend?.rate_base}% in initial period to{" "}
                  {data.kpi.top_megatrend?.rate_curr}% in current production.
                </p>
              </div>
              <div className="mt-auto pt-2 border-t border-slate-100 flex items-center justify-between text-xs min-h-[34px]">
                <span className="text-slate-400">Current Starting Price:</span>
                <span className="font-bold text-slate-800">
                  {data.kpi.top_megatrend?.floor_curr ? `₹${data.kpi.top_megatrend.floor_curr.toFixed(2)}L` : "N/A"}
                </span>
              </div>
            </div>

            {/* Card 2: Price Democratization Alert */}
            <div className="bg-white rounded-xl border-l-4 border-l-emerald-600 border border-slate-200 p-2.5 shadow-2xs hover:shadow-sm transition-shadow flex flex-col justify-between h-full">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    Democratization Alert
                  </span>
                </div>
                <h3 className="text-[15px] font-bold text-slate-900 mt-1.5 truncate">
                  {data.kpi.top_democratization?.feature_name || (data.kpi.top_megatrend ? `${data.kpi.top_megatrend.feature_name} (Floor Price)` : "Vehicle Entry Floor")}
                  {data.kpi.top_democratization?.spec_value && (
                    <span className="ml-1.5 text-xs font-normal text-slate-500">
                      ({data.kpi.top_democratization.spec_value})
                    </span>
                  )}
                </h3>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-xl font-extrabold text-emerald-600">
                    {data.kpi.top_democratization?.floor_curr 
                      ? `₹${data.kpi.top_democratization.floor_curr.toFixed(2)}L` 
                      : (data.kpi.top_megatrend?.floor_curr ? `₹${data.kpi.top_megatrend.floor_curr.toFixed(2)}L` : '—')}
                  </span>
                  {data.kpi.top_democratization?.floor_base && (
                    <span className="text-[11px] text-slate-400 line-through">
                      ₹{data.kpi.top_democratization.floor_base.toFixed(2)}L
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                  {data.kpi.top_democratization?.price_drop_pct && data.kpi.top_democratization.price_drop_pct > 0
                    ? `Entry barrier reduced by ${data.kpi.top_democratization.price_drop_pct}% over the analysis timeline.`
                    : data.kpi.top_democratization
                    ? `Entry floor established at ₹${data.kpi.top_democratization.floor_curr?.toFixed(2)}L for this selection.`
                    : 'Entry floor price progression across generations.'}
                </p>
              </div>
              <div className="mt-auto pt-2 border-t border-slate-100 flex items-center justify-between text-xs min-h-[34px]">
                <span className="text-slate-400">Total Acquisition Deflation:</span>
                <span className="font-bold text-emerald-700">
                  {data.kpi.top_democratization?.price_drop_pct && data.kpi.top_democratization.price_drop_pct > 0
                    ? `${data.kpi.top_democratization.price_drop_pct}% Barrier Drop`
                    : data.kpi.top_democratization ? "No nominal reduction" : "Not available"}
                </span>
              </div>
            </div>

            {/* Card 3: Competitive Posture */}
            <div className="bg-white rounded-xl border-l-4 border-l-purple-600 border border-slate-200 p-2.5 shadow-2xs hover:shadow-sm transition-shadow flex flex-col justify-between h-full">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Tata Competitive Posture
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1.5">
                  <div className="bg-purple-50/80 rounded-lg p-1.5 flex-1 text-center border border-purple-100">
                    <span className="block text-xl font-black text-purple-700 leading-none mb-0.5">
                      {data.kpi.tata_posture.lead_count}
                    </span>
                    <span className="text-[10px] font-semibold text-purple-900 uppercase tracking-tight">First-Mover Leads</span>
                  </div>
                  <div className="bg-amber-50/80 rounded-lg p-1.5 flex-1 text-center border border-amber-100">
                    <span className="block text-xl font-black text-amber-700 leading-none mb-0.5">
                      {data.kpi.tata_posture.gap_count}
                    </span>
                    <span className="text-[10px] font-semibold text-amber-900 uppercase tracking-tight">Opportunity Gaps</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                  Longitudinal benchmark of feature equipment rates vs peer OEM market competitors.
                </p>
              </div>
              <div className="mt-auto pt-2 border-t border-slate-100 flex items-center justify-between text-xs min-h-[34px]">
                <span className="text-slate-500 truncate">
                  Key Lead: {data.kpi.tata_posture.leads[0]?.feature || "Safety Architecture"}
                </span>
                <span className="text-purple-700 font-bold ml-1 whitespace-nowrap">
                  +{data.kpi.tata_posture.leads[0]?.lead || 0}%
                </span>
              </div>
            </div>
          </div>

          {/* 4. VISUAL CHARTS SECTION (2 COLUMNS: S-CURVES & PRICE LADDER) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {/* Chart 1: Feature Adoption Trend */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-blue-600" />
                    Feature Adoption Trend
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Industry Diffusion
                  </span>
                </div>
                <p className="text-xs text-slate-500 mb-2">
                  Multi-series progression showing rapid acceleration vs market saturation.
                </p>
              </div>

              <div className="w-full h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={formattedSCurveData} margin={{ top: 10, right: 25, left: 6, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis
                      dataKey="year"
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={(v) => v === 2026 || v === "2026" ? "2026 (Current)" : `${v}`}
                      padding={{ left: 40, right: 40 }}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      width={46}
                      tickMargin={6}
                      tickFormatter={(v) => `${v}%`}
                      domain={[0, 100]}
                    />
                    <Tooltip
                      formatter={(val: any, name: any) => {
                        const idx = parseInt(name.replace("feature_", ""), 10);
                        const feat = data.s_curves[idx];
                        const displayName = feat?.spec_value
                          ? `${feat.feature_name} (${feat.spec_value})`
                          : (feat ? feat.feature_name : name);
                        return [`${val}% Feature Availability`, displayName];
                      }}
                      labelFormatter={(label) => label === 2026 || label === "2026" ? "Period: 2026 (Current Showroom Fleet)" : `Period: ${label}`}
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        fontSize: "11px"
                      }}
                    />
                    <Legend
                      formatter={(value) => {
                        const idx = parseInt(value.replace("feature_", ""), 10);
                        const feat = data.s_curves[idx];
                        const displayName = feat?.spec_value
                          ? `${feat.feature_name} (${feat.spec_value})`
                          : (feat ? feat.feature_name : value);
                        return (
                          <span className="text-[11px] font-medium text-slate-700">
                            {displayName}
                          </span>
                        );
                      }}
                      wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }}
                    />
                    {data.s_curves.map((series, idx) => (
                      <Line
                        key={series.feature_name || idx}
                        type="monotone"
                        dataKey={`feature_${idx}`}
                        name={`feature_${idx}`}
                        stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                        strokeWidth={2.5}
                        dot={{ r: 4, strokeWidth: 1.5 }}
                        activeDot={{ r: 6 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Price Democratization Ladder */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-emerald-600" />
                    Price Democratization Ladder
                  </h3>
                  <span className="text-[11px] text-slate-400">Entry Floor Deflation</span>
                </div>
                <p className="text-xs text-slate-500 mb-2">
                  Comparison of lowest vehicle acquisition price (in ₹ Lakhs) unlocking each feature.
                </p>
              </div>

              <div className="w-full h-80">
                {formattedLadderData.length > 0 ? (<ResponsiveContainer width="100%" height="100%">
                  <BarChart data={formattedLadderData} margin={{ top: 10, right: 15, left: 6, bottom: 15 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="name"
                      stroke="#94a3b8"
                      interval={0}
                      tick={<CustomLadderTick />}
                      height={46}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      width={46}
                      tickMargin={6}
                      tickFormatter={(v) => `₹${v}L`}
                    />
                    <Tooltip
                      formatter={(val: any, name: any, item: any) => {
                        const isBase = name === "baseFloor" || name === "Initial Starting Price (₹L)";
                        const label = isBase ? "Initial Starting Price" : "Current Starting Price";
                        const drop = item?.payload?.priceDrop;
                        if (!isBase && drop && drop > 0) {
                          return [`₹${val} Lakhs (-${drop}% drop)`, label];
                        } else if (!isBase && (drop === null || drop <= 0)) {
                          return [`₹${val} Lakhs (Baseline segment price)`, label];
                        }
                        return [`₹${val} Lakhs`, label];
                      }}
                      labelFormatter={(label, payload) => payload[0]?.payload?.fullName || label}
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        fontSize: "11px"
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }} />
                    {/* Initial Starting Price: RED, Current Starting Price: GREEN */}
                    <Bar dataKey="baseFloor" name="Initial Starting Price (₹L)" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={48} />
                    <Bar dataKey="currFloor" name="Current Starting Price (₹L)" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={48} />
                  </BarChart>
                </ResponsiveContainer>) : (<div role="status" className="flex h-full flex-col items-center justify-center gap-2 rounded-lg bg-slate-50 px-6 text-center">
                    <p className="text-sm font-semibold text-slate-700">No qualifying price comparison</p>
                    <p className="max-w-sm text-xs leading-5 text-slate-500">
                      {data.ladder_status?.reason === 'missing_prices'
                        ? 'Both initial and final entry prices are needed; comparable historical prices are unavailable in this selection.'
                        : data.ladder_status?.reason === 'no_price_reduction'
                        ? 'Available initial-to-final entry prices have not decreased. Other features may lack a historical price.'
                        : 'No feature meets the ladder criteria for this filter. Missing prices are not treated as zero.'}
                    </p>
                  </div>)}
              </div>
            </div>
          </div>

          {/* 5. FEATURE LIFECYCLE 4-QUADRANT MATRIX */}
          <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-blue-600" />
                  Feature Lifecycle 4-Quadrant Matrix
                </h3>
                <p className="text-[11px] text-slate-500">
                  Automated classification based on Market Saturation (%) and Tri-Factor Momentum Score.
                </p>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded">
                Segment: {data.segment_name}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-0.5">
              {/* Quadrant 1: Accelerating Megatrends */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/30 p-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-800 flex items-center gap-1.5">
                    <ArrowUpRight className="w-4 h-4 text-blue-600" />
                    ACCELERATING MEGATRENDS
                  </span>
                  <span className="text-[10px] text-blue-600 font-medium">Rapid adoption, high momentum</span>
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {data.quadrants.accelerating.length > 0 ? (
                    data.quadrants.accelerating.map((f) => (
                      <span
                        key={f.feature_name}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs bg-white border border-blue-200 text-slate-800 shadow-2xs font-medium"
                      >
                        <span>{f.feature_name}</span>
                        {f.spec_value && (
                          <span className="text-[10px] font-normal text-slate-500">
                            ({f.spec_value})
                          </span>
                        )}
                        <span className={`px-1.5 py-0.2 rounded text-[10px] ${getScoreBadgeColor(f.momentum_score)}`}>
                          {f.momentum_score}
                        </span>
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400 italic">No accelerating megatrends in this filter</span>
                  )}
                </div>
              </div>

              {/* Quadrant 2: Mature / Standard Baseline */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    MATURE / STANDARD BASELINE
                  </span>
                  <span className="text-[10px] text-emerald-600 font-medium">High saturation, table-stakes</span>
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {data.quadrants.mature.length > 0 ? (
                    data.quadrants.mature.map((f) => (
                      <span
                        key={f.feature_name}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs bg-white border border-emerald-200 text-slate-800 shadow-2xs font-medium"
                      >
                        <span>{f.feature_name}</span>
                        {f.spec_value && (
                          <span className="text-[10px] font-normal text-slate-500">
                            ({f.spec_value})
                          </span>
                        )}
                        <span className={`px-1.5 py-0.2 rounded text-[10px] ${getScoreBadgeColor(f.momentum_score)}`}>
                          {f.momentum_score}
                        </span>
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400 italic">No mature baseline features in this filter</span>
                  )}
                </div>
              </div>

              {/* Quadrant 3: Emerging Tech / Differentiator */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/30 p-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-amber-600" />
                    EMERGING TECH / DIFFERENTIATOR
                  </span>
                  <span className="text-[10px] text-amber-600 font-medium">Low penetration, premium edge</span>
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {data.quadrants.emerging.length > 0 ? (
                    data.quadrants.emerging.map((f) => (
                      <span
                        key={f.feature_name}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs bg-white border border-amber-200 text-slate-800 shadow-2xs font-medium"
                      >
                        <span>{f.feature_name}</span>
                        {f.spec_value && (
                          <span className="text-[10px] font-normal text-slate-500">
                            ({f.spec_value})
                          </span>
                        )}
                        <span className={`px-1.5 py-0.2 rounded text-[10px] ${getScoreBadgeColor(f.momentum_score)}`}>
                          {f.momentum_score}
                        </span>
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400 italic">No emerging technologies identified</span>
                  )}
                </div>
              </div>

              {/* Quadrant 4: Phased Out / Sunset Tech */}
              <div className="rounded-xl border border-rose-200 bg-rose-50/30 p-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                    <ArrowDownRight className="w-4 h-4 text-rose-600" />
                    PHASED OUT / SUNSET TECH
                  </span>
                  <span className="text-[10px] text-rose-600 font-medium">Verified legacy or sunset technologies</span>
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {data.quadrants.declining.length > 0 ? (
                    data.quadrants.declining.map((f) => (
                      <span
                        key={f.feature_name}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs bg-white border border-rose-200 text-slate-800 shadow-2xs font-medium"
                      >
                        <span>{f.feature_name}</span>
                        {f.spec_value && (
                          <span className="text-[10px] font-normal text-slate-500">
                            ({f.spec_value})
                          </span>
                        )}
                        <span className={`px-1.5 py-0.2 rounded text-[10px] ${getScoreBadgeColor(f.momentum_score)}`}>
                          {f.momentum_score}
                        </span>
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400 italic">No declining or sunset tech identified</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 6. MASTER FEATURE TRENDS TABLE */}
          <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                  Master Feature Trends & Momentum Catalog
                </h3>
                <p className="text-xs text-slate-500">
                  Comprehensive specification table ranked by momentum engine ({filteredFeatures.length} features)
                </p>
              </div>

              {/* Search Bar */}
              <div className="relative min-w-[240px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search feature or category..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Table Container */}
            <div className="overflow-auto rounded-lg border border-slate-200 max-h-[500px] relative">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 z-20 text-slate-600 font-bold">
                  <tr>
                    <th
                      className="sticky top-0 left-0 z-30 bg-slate-100 py-2 px-2.5 cursor-pointer hover:bg-slate-200 transition-colors border-r border-b border-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)] min-w-[200px]"
                      onClick={() => handleSort("feature_name")}
                    >
                      Feature Name {tableSortField === "feature_name" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="py-2 px-2.5 cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("category_name")}
                    >
                      Category {tableSortField === "category_name" && (tableSortAsc ? "↑" : "↓")}
                    </th>

                    <th
                      className="py-2 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("rate_base")}
                    >
                      Initial Availability ({data.base_year || 2018}) {tableSortField === "rate_base" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="py-2 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("rate_2022")}
                    >
                      Mid Availability (2022) {tableSortField === "rate_2022" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="py-2 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("rate_curr")}
                    >
                      Current Availability (2026) {tableSortField === "rate_curr" && (tableSortAsc ? "↑" : "↓")}
                    </th>

                    <th
                      className="py-2 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("delta_p")}
                    >
                      Change (Δ) {tableSortField === "delta_p" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="py-2 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("floor_curr")}
                    >
                      Starting Price (₹L) {tableSortField === "floor_curr" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="py-2 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("momentum_score")}
                    >
                      Score {tableSortField === "momentum_score" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th className="py-2 px-2 text-center">Lifecycle Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredFeatures.map((f) => (
                    <tr key={f.feature_name} className="hover:bg-slate-50/80 transition-colors group">
                      <td className="sticky left-0 z-10 py-2 px-2.5 font-semibold text-slate-900 bg-white group-hover:bg-slate-50 border-r border-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)] min-w-[200px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{f.feature_name}</span>
                          {f.spec_value && (
                            <span className="text-[10px] font-normal text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-md whitespace-nowrap">
                              {f.spec_value}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2.5 text-slate-500">{f.category_name}</td>

                      <td className="py-2 px-2 text-center text-slate-600">
                        {f.rate_base !== undefined ? `${f.rate_base.toFixed(1)}%` : "—"}
                      </td>
                      <td className="py-2 px-2 text-center text-slate-600">
                        {f.rate_2022 !== undefined ? `${f.rate_2022.toFixed(1)}%` : "—"}
                      </td>
                      <td className="py-2 px-2 text-center font-semibold text-slate-900">
                        {f.rate_curr !== undefined ? `${f.rate_curr.toFixed(1)}%` : "—"}
                      </td>

                      {/* Change (Δ) - Centered */}
                      <td
                        className={`py-2 px-2 text-center font-bold ${
                          f.delta_p > 0 ? "text-blue-600" : f.delta_p < 0 ? "text-rose-600" : "text-slate-400"
                        }`}
                      >
                        {f.delta_p > 0 ? `+${f.delta_p.toFixed(1)}%` : `${f.delta_p.toFixed(1)}%`}
                      </td>

                      {/* Current Floor - Centered */}
                      <td className="py-2 px-2 text-center text-slate-700 font-medium">
                        {f.floor_curr ? `₹${f.floor_curr.toFixed(2)}L` : "—"}
                      </td>

                      {/* Score - Centered */}
                      <td className="py-2 px-2 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold border ${getScoreBadgeColor(
                            f.momentum_score
                          )}`}
                        >
                          {f.momentum_score}
                        </span>
                      </td>

                      {/* Lifecycle Status - Centered */}
                      <td className="py-2 px-2 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getQuadrantBadge(
                            f.quadrant
                          )}`}
                        >
                          {f.quadrant}
                        </span>
                      </td>
                    </tr>
                  ))}

                  {filteredFeatures.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400">
                        No features match your query "{searchQuery}"
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default SegmentWiseProgression;
