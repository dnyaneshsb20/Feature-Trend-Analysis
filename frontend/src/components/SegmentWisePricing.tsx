import React, { useState, useEffect, useMemo } from "react";
import {
  Layers,
  IndianRupee,
  TrendingUp,
  TrendingDown,
  SlidersHorizontal,
  Search,
  Car,
  AlertCircle,
  HelpCircle,
  Clock,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Zap,
  Fuel,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  CheckCircle2,
  Filter
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  LineChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from "recharts";
import { BASE_URL, cachedPost } from "./BrandIntelligence";
import Spinner from "./Spinner";

interface Props {
  vehicleType?: string;
}

interface PriceSegmentMeta {
  segment_id: number;
  segment_name: string;
  model_count: number;
  variant_count: number;
  min_price: number;
  max_price: number;
}

interface ModelPositioning {
  model_id: number;
  model_name: string;
  company_name: string;
  brand_color?: string;
  is_tata: boolean;
  base_price: number;
  top_price: number;
  avg_price: number;
  price_spread: number;
  variant_count: number;
  base_variant: string | null;
  top_variant: string | null;
  fuel_breakdown?: Record<string, number>;
  transmission_breakdown?: Record<string, number>;
  avg_features: number;
  value_density_score: number;
  value_rank?: number;
  delta_vs_tata_base?: number;
  delta_vs_tata_top?: number;
}

interface HistoricalBand {
  period: string;
  min_price: number;
  max_price: number;
  avg_price: number;
  spread: number;
  models_count: number;
  variants_count: number;
  is_current: boolean;
}

interface CompetitorProgressionModel {
  model_id: number;
  model_name: string;
  company_name: string;
  brand_color: string;
  is_tata: boolean;
  first_year: number;
  first_base_price: number;
  first_top_price: number;
  first_avg_price: number;
  current_base_price: number;
  current_top_price: number;
  current_avg_price: number;
  base_growth: number;
  base_growth_pct: number;
  top_growth: number;
  top_growth_pct: number;
  strategy_tag: string;
}

interface UpcomingDisruption {
  model_name: string;
  company_name: string;
  brand_color?: string;
  expected_min: number | null;
  expected_max: number | null;
  expected_price_raw: string;
  expected_launch: string;
  status: string;
  tata_rival: string;
}

interface SegmentPriceData {
  segment_name: string;
  vehicle_type: string;
  fuel_type?: string;
  transmission?: string;
  brand_positioning: ModelPositioning[];
  historical_price_bands: HistoricalBand[];
  competitor_timeline?: any[];
  competitor_progression_summary?: CompetitorProgressionModel[];
  upcoming_disruptions: UpcomingDisruption[];
  kpis: {
    segment_min_price: number;
    segment_max_price: number;
    segment_spread: number;
    total_competing_models: number;
    total_variants: number;
    tata_models_count: number;
    tata_variant_share_pct: number;
    entry_floor_leader: string | null;
    premium_ceiling_leader: string | null;
    upcoming_models_count: number;
    floor_cagr?: number;
    ceiling_cagr?: number;
    avg_cagr?: number;
    cagr_span_years?: number;
  };
}

const DISTINCT_CONTRAST_PALETTE = [
  "#2563eb", // 0: Pure Royal Blue (Tata primary benchmark anchor)
  "#ea580c", // 1: Flame Orange
  "#16a34a", // 2: Vivid Emerald Green
  "#dc2626", // 3: Bright Crimson Red
  "#9333ea", // 4: Vibrant Violet Purple
  "#eab308", // 5: Golden Sun Yellow
  "#db2777", // 6: Vivid Magenta Pink
  "#0d9488", // 7: Deep Sea Teal
  "#78350f", // 8: Warm Chocolate Brown
  "#0f172a", // 9: Jet Charcoal Slate
  "#65a30d", // 10: Vivid Chartreuse Lime
  "#831843", // 11: Deep Burgundy Berry
  "#581c87", // 12: Deep Grape Plum
  "#475569", // 13: Medium Steel Slate
  "#f43f5e", // 14: Bright Rose Coral
  "#14532d"  // 15: Deep Forest Pine
];

const SegmentWisePricing: React.FC<Props> = ({ vehicleType = "ICE" }) => {
  const [segments, setSegments] = useState<PriceSegmentMeta[]>([]);
  const [segmentsLoading, setSegmentsLoading] = useState<boolean>(true);
  const [selectedSegment, setSelectedSegment] = useState<string>("");
  const [fuelFilter, setFuelFilter] = useState<string>("All");
  const [transFilter, setTransFilter] = useState<string>("All");

  const [data, setData] = useState<SegmentPriceData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"positioning" | "historical" | "table">("positioning");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Tab 1: Spectrum sorting & expansion
  const [spectrumSortBy, setSpectrumSortBy] = useState<"base_asc" | "top_desc" | "spread_desc" | "trims_desc" | "value_desc">("base_asc");
  const [expandedModel, setExpandedModel] = useState<string | null>(null);

  // Tab 2: Evolution view mode & metric selector
  const [evolutionView, setEvolutionView] = useState<"competitor" | "macro">("competitor");
  const [competitorMetric, setCompetitorMetric] = useState<"base" | "avg" | "top">("base");

  // Tab 3: Table sorting
  const [tableSortKey, setTableSortKey] = useState<keyof ModelPositioning>("base_price");
  const [tableSortDir, setTableSortDir] = useState<"asc" | "desc">("asc");

  // 1. Fetch available segments
  useEffect(() => {
    const fetchSegments = async () => {
      setSegmentsLoading(true);
      try {
        const res = await cachedPost(`${BASE_URL}/price-trends/segments`, {
          vehicle_type: vehicleType
        });
        if (res.data?.status === "success" && Array.isArray(res.data.segments)) {
          setSegments(res.data.segments);
          const hasExisting = res.data.segments.some((s: PriceSegmentMeta) => s.segment_name === selectedSegment);
          if (!hasExisting) {
            setSelectedSegment("");
            setData(null);
          }
        }
      } catch (err: any) {
        console.error("Failed to load price segments:", err);
      } finally {
        setSegmentsLoading(false);
      }
    };
    fetchSegments();
  }, [vehicleType]);

  // Reset fuel filter when switching vehicle type
  useEffect(() => {
    if (vehicleType === "EV") {
      setFuelFilter("All");
    }
  }, [vehicleType]);

  // 2. Fetch segment price data
  useEffect(() => {
    if (!selectedSegment) {
      setData(null);
      return;
    }

    const fetchData = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await cachedPost(`${BASE_URL}/price-trends/segment-data`, {
          segment: selectedSegment,
          vehicle_type: vehicleType,
          fuel_type: fuelFilter,
          transmission: transFilter
        });
        if (res.data?.status === "success" && res.data.data) {
          setData(res.data.data);
        } else {
          setError(res.data?.message || "Failed to load segment price data");
        }
      } catch (err: any) {
        setError(err.message || "Failed to communicate with segment price server");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [selectedSegment, vehicleType, fuelFilter, transFilter]);

  // Tata benchmarking metrics for KPI hover tooltips
  const tataModel = useMemo(() => {
    return data?.brand_positioning.find((b) => b.is_tata) || null;
  }, [data?.brand_positioning]);

  const floorDelta = useMemo(() => {
    if (!tataModel || !data?.kpis) return null;
    const diff = tataModel.base_price - data.kpis.segment_min_price;
    const pct = data.kpis.segment_min_price > 0 ? (diff / data.kpis.segment_min_price) * 100 : 0;
    const isLowest = Math.abs(diff) < 0.01;
    return {
      diff: Math.abs(diff),
      diffSigned: diff,
      pct: Math.abs(pct),
      isLowest,
      tataBase: tataModel.base_price,
      tataBaseTrim: tataModel.base_variant,
      tataModelName: tataModel.model_name
    };
  }, [tataModel, data?.kpis]);

  const ceilingDelta = useMemo(() => {
    if (!tataModel || !data?.kpis) return null;
    const diff = data.kpis.segment_max_price - tataModel.top_price;
    const pct = tataModel.top_price > 0 ? (diff / tataModel.top_price) * 100 : 0;
    const isHighest = Math.abs(diff) < 0.01;
    return {
      diff: Math.abs(diff),
      diffSigned: diff,
      pct: Math.abs(pct),
      isHighest,
      tataTop: tataModel.top_price,
      tataTopTrim: tataModel.top_variant,
      tataModelName: tataModel.model_name
    };
  }, [tataModel, data?.kpis]);

  const spreadDelta = useMemo(() => {
    if (!tataModel || !data?.kpis) return null;
    const tataSpread = tataModel.top_price - tataModel.base_price;
    const segSpread = data.kpis.segment_spread;
    const coveragePct = segSpread > 0 ? (tataSpread / segSpread) * 100 : 0;
    return {
      tataSpread,
      segSpread,
      coveragePct,
      tataModelName: tataModel.model_name
    };
  }, [tataModel, data?.kpis]);

  // Sorted competitor progression lines (competitors first, Tata last so Tata renders on top of SVG layer stack)
  const sortedCompetitorProgression = useMemo(() => {
    if (!data?.competitor_progression_summary) return [];
    return [...data.competitor_progression_summary].sort((a, b) => {
      if (a.is_tata === b.is_tata) return 0;
      return a.is_tata ? 1 : -1;
    });
  }, [data?.competitor_progression_summary]);

  // Distinct optical color map ensuring ZERO duplicate colors and ZERO confusing shades
  const modelColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (!data?.brand_positioning) return map;

    // Separate Tata models from competitor models
    const tataList = data.brand_positioning.filter(
      (m) => m.is_tata || m.company_name?.toUpperCase().includes("TATA")
    );
    const competitorList = data.brand_positioning.filter(
      (m) => !m.is_tata && !m.company_name?.toUpperCase().includes("TATA")
    );

    let paletteIdx = 0;

    // Primary Tata model ALWAYS gets Royal Blue (#2563eb, index 0)
    if (tataList.length > 0) {
      map[tataList[0].model_name] = DISTINCT_CONTRAST_PALETTE[0];
      paletteIdx = 1;
    }

    // Any secondary Tata models get next distinct colors
    for (let i = 1; i < tataList.length; i++) {
      map[tataList[i].model_name] = DISTINCT_CONTRAST_PALETTE[paletteIdx % DISTINCT_CONTRAST_PALETTE.length];
      paletteIdx++;
    }

    // Competitors each get a strictly UNIQUE color from the non-blue slots
    for (const comp of competitorList) {
      map[comp.model_name] = DISTINCT_CONTRAST_PALETTE[paletteIdx % DISTINCT_CONTRAST_PALETTE.length];
      paletteIdx++;
    }

    return map;
  }, [data?.brand_positioning]);

  // Tab 1: Sorted & filtered positioning spectrum
  const sortedPositioning = useMemo(() => {
    if (!data?.brand_positioning) return [];
    let list = [...data.brand_positioning];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (m) =>
          m.model_name.toLowerCase().includes(q) ||
          m.company_name.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      if (spectrumSortBy === "base_asc") return a.base_price - b.base_price;
      if (spectrumSortBy === "top_desc") return b.top_price - a.top_price;
      if (spectrumSortBy === "spread_desc") return b.price_spread - a.price_spread;
      if (spectrumSortBy === "trims_desc") return b.variant_count - a.variant_count;
      if (spectrumSortBy === "value_desc") return b.value_density_score - a.value_density_score;
      return 0;
    });

    return list;
  }, [data?.brand_positioning, spectrumSortBy, searchQuery]);

  // Tab 3: Sorted & filtered table models
  const sortedTableModels = useMemo(() => {
    if (!data?.brand_positioning) return [];
    let list = [...data.brand_positioning];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (m) =>
          m.model_name.toLowerCase().includes(q) ||
          m.company_name.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      let aVal = a[tableSortKey];
      let bVal = b[tableSortKey];

      if (aVal === undefined || aVal === null) return 1;
      if (bVal === undefined || bVal === null) return -1;

      if (typeof aVal === "string") {
        const cmp = aVal.localeCompare(bVal as string);
        return tableSortDir === "asc" ? cmp : -cmp;
      }

      const diff = (aVal as number) - (bVal as number);
      return tableSortDir === "asc" ? diff : -diff;
    });

    return list;
  }, [data?.brand_positioning, tableSortKey, tableSortDir, searchQuery]);

  const handleTableSort = (key: keyof ModelPositioning) => {
    if (tableSortKey === key) {
      setTableSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setTableSortKey(key);
      setTableSortDir("asc");
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. SELECTION & FILTER BAR */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3 flex-1 min-w-0">
          {/* Segment Selector */}
          <div className="flex-1 min-w-[280px] sm:min-w-[340px] max-w-[440px]">
            <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              Select Segment
            </label>
            <select
              className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 disabled:opacity-60 truncate"
              value={selectedSegment}
              onChange={(e) => setSelectedSegment(e.target.value)}
              disabled={segmentsLoading}
            >
              {segmentsLoading ? (
                <option>Loading segments...</option>
              ) : segments.length === 0 ? (
                <option>No segments available</option>
              ) : (
                <>
                  <option value="">Select Segment</option>
                  {segments.map((s) => (
                    <option key={s.segment_name} value={s.segment_name}>
                      {s.segment_name} ({s.model_count} Models | ₹{s.min_price}L - ₹{s.max_price}L)
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>

          {/* Fuel Filter (Only for ICE) */}
          {vehicleType !== "EV" && (
            <div className="w-[145px] sm:w-[165px] md:w-[180px] flex-shrink-0">
              <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
                <Fuel className="w-3.5 h-3.5 text-blue-600" />
                Powertrain
              </label>
              <select
                className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                value={fuelFilter}
                onChange={(e) => setFuelFilter(e.target.value)}
                disabled={loading || !selectedSegment}
              >
                <option value="All">All Powertrains</option>
                <option value="Petrol">Petrol</option>
                <option value="Diesel">Diesel</option>
                <option value="CNG">CNG</option>
              </select>
            </div>
          )}

          {/* Transmission Filter */}
          <div className="w-[150px] sm:w-[170px] md:w-[190px] flex-shrink-0">
            <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
              Transmission
            </label>
            <select
              className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 disabled:opacity-60"
              value={transFilter}
              onChange={(e) => setTransFilter(e.target.value)}
              disabled={loading || !selectedSegment}
            >
              <option value="All">All Transmissions</option>
              <option value="Manual">Manual (MT)</option>
              <option value="Automatic">Automatic (AT/DCT/AMT)</option>
            </select>
          </div>
        </div>

        {/* View Mode Tabs Switcher */}
        <div className="w-full sm:w-auto flex-shrink-0 sm:ml-auto">
          <label className="hidden sm:block text-[12px] font-semibold text-transparent mb-1 select-none pointer-events-none">
            View Tabs
          </label>
          <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 gap-1 flex-wrap">
            <button
              onClick={() => setActiveTab("positioning")}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === "positioning" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Car className="w-3.5 h-3.5" />
              Brand Positioning Spectrum
            </button>
            <button
              onClick={() => setActiveTab("historical")}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === "historical" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Segment Price Evolution
            </button>
            <button
              onClick={() => setActiveTab("table")}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === "table" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Competitive Price Table
            </button>
          </div>
        </div>
      </div>

      {loading && (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-2xs">
          <Spinner />
          <p className="text-xs text-slate-500 mt-2">Computing segment price bands and competitor spectra...</p>
        </div>
      )}

      {/* Prompt to Select Segment */}
      {!selectedSegment && !segmentsLoading && !loading && (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-2xs space-y-3">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto border border-blue-100">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Select a Vehicle Segment
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Please choose a vehicle segment from the dropdown above to view pricing bands, competitor price trajectory, and market positioning.
          </p>
        </div>
      )}

      {error && !loading && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-center text-xs text-rose-700">
          <AlertCircle className="w-5 h-5 mx-auto mb-1 text-rose-600" />
          <p className="font-semibold">{error}</p>
        </div>
      )}

      {data && !loading && (
        <>
          {/* 2. EXECUTIVE KPI CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {/* KPI 1: Entry Floor */}
            <div className="relative group bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs hover:border-blue-400 hover:shadow-xs transition-all cursor-pointer">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Segment Entry Floor
                </span>
                <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-1 py-0.2 rounded border border-blue-200/60 opacity-80 group-hover:opacity-100 transition-opacity">
                  vs Tata
                </span>
              </div>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-blue-900">
                  ₹{data.kpis.segment_min_price.toFixed(2)}L
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5 truncate" title={data.kpis.entry_floor_leader || ""}>
                {data.kpis.entry_floor_leader || "Lowest entry trim"}
              </span>

              {/* Tooltip on Hover */}
              <div className="absolute top-full left-0 mt-2 hidden group-hover:block z-50 w-72 bg-white rounded-xl shadow-xl border border-blue-200 p-3 text-xs pointer-events-none animate-fadeIn">
                <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-slate-100">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                    Tata Motors Benchmark
                  </div>
                  <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200">
                    vs Entry Floor
                  </span>
                </div>

                {floorDelta ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Tata {floorDelta.tataModelName} Base:</span>
                      <strong className="text-slate-900 font-bold">₹{floorDelta.tataBase.toFixed(2)}L</strong>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Segment Floor:</span>
                      <strong className="text-slate-900 font-bold">₹{data.kpis.segment_min_price.toFixed(2)}L</strong>
                    </div>

                    <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between">
                      <span className="font-semibold text-slate-700">Price Variance:</span>
                      {floorDelta.isLowest ? (
                        <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded text-[11px]">
                          Tata Anchors Lowest Entry
                        </span>
                      ) : (
                        <span className={`font-bold px-1.5 py-0.5 rounded text-[11px] ${
                          floorDelta.diffSigned > 0 ? "text-amber-800 bg-amber-50" : "text-emerald-700 bg-emerald-50"
                        }`}>
                          {floorDelta.diffSigned > 0
                            ? `+₹${floorDelta.diff.toFixed(2)}L (+${floorDelta.pct.toFixed(1)}%)`
                            : `-₹${floorDelta.diff.toFixed(2)}L (-${floorDelta.pct.toFixed(1)}%)`}
                        </span>
                      )}
                    </div>

                    {floorDelta.tataBaseTrim && (
                      <div className="text-[10px] text-slate-400 pt-0.5 truncate">
                        Tata Base Trim: {floorDelta.tataBaseTrim}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-slate-500 italic py-1">
                    No Tata model active in this segment.
                  </div>
                )}
              </div>
            </div>

            {/* KPI 2: Premium Ceiling */}
            <div className="relative group bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs hover:border-purple-400 hover:shadow-xs transition-all cursor-pointer">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Segment Price Ceiling
                </span>
                <span className="text-[10px] font-bold text-purple-600 bg-purple-50 px-1 py-0.2 rounded border border-purple-200/60 opacity-80 group-hover:opacity-100 transition-opacity">
                  vs Tata
                </span>
              </div>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-purple-900">
                  ₹{data.kpis.segment_max_price.toFixed(2)}L
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5 truncate" title={data.kpis.premium_ceiling_leader || ""}>
                {data.kpis.premium_ceiling_leader || "Highest flagship"}
              </span>

              {/* Tooltip on Hover */}
              <div className="absolute top-full left-0 mt-2 hidden group-hover:block z-50 w-72 bg-white rounded-xl shadow-xl border border-purple-200 p-3 text-xs pointer-events-none animate-fadeIn">
                <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-slate-100">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                    Tata Motors Benchmark
                  </div>
                  <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-purple-50 text-purple-700 border border-purple-200">
                    vs Price Ceiling
                  </span>
                </div>

                {ceilingDelta ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Tata {ceilingDelta.tataModelName} Top:</span>
                      <strong className="text-slate-900 font-bold">₹{ceilingDelta.tataTop.toFixed(2)}L</strong>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Segment Ceiling Leader:</span>
                      <strong className="text-slate-900 font-bold">₹{data.kpis.segment_max_price.toFixed(2)}L</strong>
                    </div>

                    <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between">
                      <span className="font-semibold text-slate-700">Ceiling Variance:</span>
                      {ceilingDelta.isHighest ? (
                        <span className="font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded text-[11px]">
                          Tata Leads Highest Ceiling
                        </span>
                      ) : (
                        <span className="font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded text-[11px]">
                          Rival reaches +₹{ceilingDelta.diff.toFixed(2)}L higher
                        </span>
                      )}
                    </div>

                    {ceilingDelta.tataTopTrim && (
                      <div className="text-[10px] text-slate-400 pt-0.5 truncate">
                        Tata Flagship Trim: {ceilingDelta.tataTopTrim}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-slate-500 italic py-1">
                    No Tata model active in this segment.
                  </div>
                )}
              </div>
            </div>

            {/* KPI 3: Segment Span Width */}
            <div className="relative group bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs hover:border-slate-400 hover:shadow-xs transition-all cursor-pointer">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Segment Spread
                </span>
                <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-1 py-0.2 rounded border border-slate-200 opacity-80 group-hover:opacity-100 transition-opacity">
                  vs Tata
                </span>
              </div>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-slate-900">
                  ₹{data.kpis.segment_spread.toFixed(2)}L
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5">Total market price breadth</span>

              {/* Tooltip on Hover */}
              <div className="absolute top-full left-0 mt-2 hidden group-hover:block z-50 w-72 bg-white rounded-xl shadow-xl border border-slate-200 p-3 text-xs pointer-events-none animate-fadeIn">
                <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-slate-100">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                    Tata Motors Benchmark
                  </div>
                  <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-slate-100 text-slate-700 border border-slate-200">
                    Price Span Coverage
                  </span>
                </div>

                {spreadDelta ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Tata {spreadDelta.tataModelName} Spread:</span>
                      <strong className="text-slate-900 font-bold">₹{spreadDelta.tataSpread.toFixed(2)}L</strong>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Segment Total Spread:</span>
                      <strong className="text-slate-900 font-bold">₹{spreadDelta.segSpread.toFixed(2)}L</strong>
                    </div>
                    <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between">
                      <span className="font-semibold text-slate-700">Tata Span Coverage:</span>
                      <span className="font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded text-[11px]">
                        {spreadDelta.coveragePct.toFixed(1)}% of Segment
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-500 italic py-1">
                    No Tata model active in this segment.
                  </div>
                )}
              </div>
            </div>

            {/* KPI 4: Competing Fleet */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Rival Models
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-slate-900">
                  {data.kpis.total_competing_models}
                </span>
                <span className="text-xs text-slate-500 font-normal">Cars</span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5">{data.kpis.total_variants} Total Active Trims</span>
            </div>

            {/* KPI 5: Tata Fleet Share */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Tata Lineup Presence
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-blue-900">
                  {data.kpis.tata_variant_share_pct}%
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {data.kpis.tata_models_count} Tata Model ({data.brand_positioning.find((b) => b.is_tata)?.variant_count || 0} Trims)
              </span>
            </div>

            {/* KPI 6: Price CAGR / Upcoming launches */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Segment Price CAGR
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-amber-700">
                  {(data.kpis.avg_cagr ?? 0) >= 0 ? `+${data.kpis.avg_cagr}` : data.kpis.avg_cagr}%
                </span>
                <span className="text-xs text-slate-500 font-normal">/yr</span>
              </div>
              <span className="text-[10px] text-amber-800 font-semibold block mt-0.5">
                Ceiling: {(data.kpis.ceiling_cagr ?? 0) >= 0 ? `+${data.kpis.ceiling_cagr}` : data.kpis.ceiling_cagr}%/yr
              </span>
            </div>
          </div>

          {/* 3. TAB CONTENT */}

          {/* TAB 1: BRAND POSITIONING SPECTRUM */}
          {activeTab === "positioning" && (
            <div key={`tab-pos-${fuelFilter}-${transFilter}`} className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs space-y-3.5 animate-fadeIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Car className="w-4 h-4 text-blue-600" />
                    {data.segment_name} — Brand Price Positioning Spectrum
                  </h3>
                  <p className="text-xs text-slate-500">
                    Horizontal price bracket comparison across competing OEMs on a synchronized segment scale.
                  </p>
                </div>

                {/* Sort & Search Controls */}
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px]">
                    <span className="px-1.5 py-0.5 text-slate-500 font-medium">Sort:</span>
                    <button
                      onClick={() => setSpectrumSortBy("base_asc")}
                      className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-all ${
                        spectrumSortBy === "base_asc" ? "bg-white text-blue-600 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Base Price
                    </button>
                    <button
                      onClick={() => setSpectrumSortBy("top_desc")}
                      className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-all ${
                        spectrumSortBy === "top_desc" ? "bg-white text-blue-600 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Top Price
                    </button>
                    <button
                      onClick={() => setSpectrumSortBy("spread_desc")}
                      className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-all ${
                        spectrumSortBy === "spread_desc" ? "bg-white text-blue-600 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Price Spread
                    </button>
                    <button
                      onClick={() => setSpectrumSortBy("value_desc")}
                      className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-all ${
                        spectrumSortBy === "value_desc" ? "bg-white text-blue-600 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Value Density
                    </button>
                  </div>

                  <div className="relative min-w-[160px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Filter model..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-7 pr-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Spectrum Bars */}
              <div className="space-y-2.5 pt-1">
                {sortedPositioning.map((m) => {
                  const segMin = data.kpis.segment_min_price;
                  const segMax = data.kpis.segment_max_price;
                  const totalRange = segMax - segMin || 1;

                  const leftPct = Math.max(0, Math.min(100, ((m.base_price - segMin) / totalRange) * 100));
                  const widthPct = Math.max(4, Math.min(100 - leftPct, ((m.top_price - m.base_price) / totalRange) * 100));
                  const brandColor = modelColorMap[m.model_name] || (m.is_tata ? "#2563eb" : "#475569");
                  const isExpanded = expandedModel === m.model_name;

                  return (
                    <div
                      key={m.model_name}
                      className={`p-2.5 rounded-xl border transition-all ${
                        m.is_tata
                          ? "bg-blue-50/50 border-blue-300 shadow-2xs"
                          : "bg-slate-50/60 border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      {/* Top Header Row */}
                      <div className="flex flex-wrap items-center justify-between text-xs mb-1.5 gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                            style={{ backgroundColor: brandColor }}
                          />
                          <span className={`font-bold ${m.is_tata ? "text-blue-900" : "text-slate-900"}`}>
                            {m.company_name} {m.model_name}
                          </span>
                          {m.is_tata && (
                            <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.2 rounded font-bold">
                              TATA OEM
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500">({m.variant_count} Trims)</span>

                          <button
                            onClick={() => setExpandedModel(isExpanded ? null : m.model_name)}
                            className="text-[11px] text-blue-600 hover:text-blue-800 font-medium ml-1 flex items-center gap-0.5 cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                Hide details <ChevronUp className="w-3 h-3" />
                              </>
                            ) : (
                              <>
                                Inspect <ChevronDown className="w-3 h-3" />
                              </>
                            )}
                          </button>
                        </div>

                        {/* Right Delta & Price Badges */}
                        <div className="flex items-center gap-2.5">
                          {/* Delta vs Tata Badge */}
                          {!m.is_tata && m.delta_vs_tata_base !== undefined && (
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                                m.delta_vs_tata_base > 0
                                  ? "bg-slate-100 text-slate-700 border border-slate-200"
                                  : m.delta_vs_tata_base < 0
                                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                  : "bg-blue-50 text-blue-800 border border-blue-200"
                              }`}
                            >
                              {m.delta_vs_tata_base > 0
                                ? `+₹${m.delta_vs_tata_base.toFixed(2)}L vs Tata Base`
                                : m.delta_vs_tata_base < 0
                                ? `-₹${Math.abs(m.delta_vs_tata_base).toFixed(2)}L vs Tata Base`
                                : "Base Parity vs Tata"}
                            </span>
                          )}

                          {m.is_tata && (
                            <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-blue-100 text-blue-900 border border-blue-200">
                              Tata Benchmark Anchor
                            </span>
                          )}

                          <span className="font-extrabold text-slate-900">
                            ₹{m.base_price.toFixed(2)}L → ₹{m.top_price.toFixed(2)}L
                          </span>
                          <span className="text-[11px] text-slate-500 font-medium hidden sm:inline">
                            (Spread: ₹{m.price_spread.toFixed(2)}L)
                          </span>
                        </div>
                      </div>

                      {/* Bar Visualization Container */}
                      <div className="relative pt-1 pb-1">
                        <div className="h-4 bg-slate-200/70 rounded-full relative overflow-hidden flex items-center">
                          <div
                            className="h-full rounded-full transition-all duration-300 shadow-2xs relative flex items-center justify-between px-2 text-[10px] font-bold text-white"
                            style={{
                              marginLeft: `${leftPct}%`,
                              width: `${widthPct}%`,
                              backgroundColor: brandColor
                            }}
                          >
                            <span className="truncate drop-shadow-2xs">₹{m.base_price.toFixed(2)}L</span>
                            {widthPct > 18 && (
                              <span className="truncate drop-shadow-2xs">₹{m.top_price.toFixed(2)}L</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Expandable Model Details Drawer */}
                      {isExpanded && (
                        <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                          <div className="bg-white p-2 rounded-lg border border-slate-100 shadow-2xs">
                            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Base Entry Trim</span>
                            <span className="font-bold text-slate-800 block truncate" title={m.base_variant || ""}>
                              {m.base_variant || "Standard Base"}
                            </span>
                            <span className="text-blue-900 font-bold text-[11px]">₹{m.base_price.toFixed(2)} Lakh</span>
                          </div>

                          <div className="bg-white p-2 rounded-lg border border-slate-100 shadow-2xs">
                            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Flagship Ceiling Trim</span>
                            <span className="font-bold text-slate-800 block truncate" title={m.top_variant || ""}>
                              {m.top_variant || "Top Flagship"}
                            </span>
                            <span className="text-purple-900 font-bold text-[11px]">₹{m.top_price.toFixed(2)} Lakh</span>
                          </div>

                          <div className="bg-white p-2 rounded-lg border border-slate-100 shadow-2xs">
                            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Powertrain Splits</span>
                            <div className="flex gap-1 flex-wrap mt-0.5">
                              {m.fuel_breakdown &&
                                Object.entries(m.fuel_breakdown).map(([fuel, count]) => (
                                  <span key={fuel} className="px-1.5 py-0.2 rounded text-[10px] bg-slate-100 text-slate-700 font-medium">
                                    {fuel}: {count}
                                  </span>
                                ))}
                            </div>
                          </div>

                          <div className="bg-white p-2 rounded-lg border border-slate-100 shadow-2xs">
                            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Value Proposition</span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                {m.value_density_score} feat/L
                              </span>
                              <span className="text-[11px] text-slate-500">Rank #{m.value_rank || 1}</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Synchronized Scale Bar */}
              <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-[11px] font-bold text-slate-500 px-1">
                <span>Entry: ₹{data.kpis.segment_min_price.toFixed(2)} Lakh</span>
                <span>Midpoint: ₹{((data.kpis.segment_min_price + data.kpis.segment_max_price) / 2).toFixed(2)} Lakh</span>
                <span>Ceiling: ₹{data.kpis.segment_max_price.toFixed(2)} Lakh</span>
              </div>
            </div>
          )}

          {/* TAB 2: HISTORICAL SEGMENT EVOLUTION */}
          {activeTab === "historical" && (
            <div key={`tab-hist-${fuelFilter}-${transFilter}`} className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs space-y-3.5 animate-fadeIn">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                  {data.segment_name} — Historical Segment Price Progression
                </h3>
                <p className="text-xs text-slate-500">
                  Tracking multi-year price trajectory of Tata vs direct rival OEMs, and overall segment expansion across generations.
                </p>
              </div>

              {/* Executive CAGR Insights Cards - Compact & Sleek */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {/* 1. Floor Card */}
                <div className="bg-slate-50/70 rounded-lg border border-slate-200/90 px-3 py-2 flex items-center justify-between shadow-2xs hover:bg-white transition-all">
                  <div>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Entry Floor CAGR
                      </span>
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-blue-100 text-blue-800">
                        Floor
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-base font-extrabold text-blue-900">
                        {(data.kpis.floor_cagr ?? 0) >= 0 ? `+${data.kpis.floor_cagr}` : data.kpis.floor_cagr}%
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">/ yr</span>
                    </div>
                  </div>
                  {(data.kpis.floor_cagr ?? 0) >= 0 ? (
                    <TrendingUp className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  ) : (
                    <TrendingDown className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  )}
                </div>

                {/* 2. Avg Card */}
                <div className="bg-slate-50/70 rounded-lg border border-slate-200/90 px-3 py-2 flex items-center justify-between shadow-2xs hover:bg-white transition-all">
                  <div>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Segment Avg Drift
                      </span>
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-amber-100 text-amber-800">
                        Average
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-base font-extrabold text-amber-900">
                        {(data.kpis.avg_cagr ?? 0) >= 0 ? `+${data.kpis.avg_cagr}` : data.kpis.avg_cagr}%
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">/ yr</span>
                    </div>
                  </div>
                  {(data.kpis.avg_cagr ?? 0) >= 0 ? (
                    <TrendingUp className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  ) : (
                    <TrendingDown className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  )}
                </div>

                {/* 3. Ceiling Card */}
                <div className="bg-slate-50/70 rounded-lg border border-slate-200/90 px-3 py-2 flex items-center justify-between shadow-2xs hover:bg-white transition-all">
                  <div>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Flagship Premiumization
                      </span>
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-purple-100 text-purple-800">
                        Ceiling
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-base font-extrabold text-purple-900">
                        {(data.kpis.ceiling_cagr ?? 0) >= 0 ? `+${data.kpis.ceiling_cagr}` : data.kpis.ceiling_cagr}%
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">/ yr</span>
                    </div>
                  </div>
                  {(data.kpis.ceiling_cagr ?? 0) >= 0 ? (
                    <TrendingUp className="w-4 h-4 text-purple-600 flex-shrink-0" />
                  ) : (
                    <TrendingDown className="w-4 h-4 text-slate-500 flex-shrink-0" />
                  )}
                </div>
              </div>

              {/* View Mode Switcher: Tata vs Competitors vs Segment Price Range */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-1.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
                  <button
                    onClick={() => setEvolutionView("competitor")}
                    className={`px-3 py-1 rounded-md font-bold cursor-pointer transition-all flex items-center gap-1.5 ${
                      evolutionView === "competitor"
                        ? "bg-white text-blue-600 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Tata vs Competitors
                  </button>
                  <button
                    onClick={() => setEvolutionView("macro")}
                    className={`px-3 py-1 rounded-md font-bold cursor-pointer transition-all flex items-center gap-1.5 ${
                      evolutionView === "macro"
                        ? "bg-white text-blue-600 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    Segment Price Range
                  </button>
                </div>

                {/* Metric Selector for Competitor Trajectory View */}
                {evolutionView === "competitor" && (
                  <div className="flex items-center gap-1 text-[11px] bg-slate-50 p-0.5 rounded-lg border border-slate-200">
                    <span className="text-slate-500 font-medium px-1.5">Metric:</span>
                    <button
                      onClick={() => setCompetitorMetric("base")}
                      className={`px-2.5 py-0.5 rounded font-semibold cursor-pointer transition-all ${
                        competitorMetric === "base"
                          ? "bg-blue-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Base Price
                    </button>
                    <button
                      onClick={() => setCompetitorMetric("avg")}
                      className={`px-2.5 py-0.5 rounded font-semibold cursor-pointer transition-all ${
                        competitorMetric === "avg"
                          ? "bg-blue-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Average Price
                    </button>
                    <button
                      onClick={() => setCompetitorMetric("top")}
                      className={`px-2.5 py-0.5 rounded font-semibold cursor-pointer transition-all ${
                        competitorMetric === "top"
                          ? "bg-blue-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Top Price
                    </button>
                  </div>
                )}
              </div>

              {/* VIEW 1: COMPETITOR TRAJECTORY BATTLE CHART */}
              {evolutionView === "competitor" && (
                <>
                  <div
                    key={`comp-traj-${competitorMetric}-${fuelFilter}-${transFilter}`}
                    className="h-[460px] w-full pt-1 animate-fadeIn"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        key={`linechart-${competitorMetric}`}
                        data={data.competitor_timeline || []}
                        margin={{ top: 15, right: 30, left: 15, bottom: 20 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                          dataKey="period"
                          tick={{ fill: "#64748b", fontSize: 11, fontWeight: 600 }}
                          axisLine={{ stroke: "#e2e8f0" }}
                          tickLine={{ stroke: "#cbd5e1" }}
                          tickMargin={10}
                          padding={{ left: 30, right: 30 }}
                        />
                        <YAxis
                          unit="L"
                          domain={[
                            (dataMin: number) => Math.max(0, Math.floor(dataMin - 1.5)),
                            (dataMax: number) => Math.ceil(dataMax + 1.2)
                          ]}
                          padding={{ bottom: 30, top: 20 }}
                          tick={{ fill: "#64748b", fontSize: 11, fontWeight: 600 }}
                          axisLine={{ stroke: "#e2e8f0" }}
                          tickLine={{ stroke: "#cbd5e1" }}
                          tickMargin={8}
                          width={60}
                        />
                        <Tooltip
                          formatter={(val: any, name: any) => [
                            val !== null && val !== undefined ? `₹${Number(val).toFixed(2)} Lakh` : "Not Available",
                            name
                          ]}
                          contentStyle={{
                            backgroundColor: "#ffffff",
                            borderRadius: "8px",
                            border: "1px solid #e2e8f0",
                            fontSize: "12px",
                            boxShadow: "0 2px 4px rgba(0,0,0,0.05)"
                          }}
                        />
                        <Legend
                          verticalAlign="top"
                          align="right"
                          iconType="circle"
                          wrapperStyle={{ fontSize: 11, paddingBottom: 10 }}
                        />
                        {sortedCompetitorProgression.map((m, idx) => {
                          const lineColor = modelColorMap[m.model_name] || (m.is_tata ? "#2563eb" : "#475569");
                          return (
                            <Line
                              key={`${m.model_name}-${competitorMetric}`}
                              type="monotone"
                              dataKey={`${m.model_name}_${competitorMetric}`}
                              name={`${m.company_name} ${m.model_name}`}
                              stroke={lineColor}
                              strokeWidth={m.is_tata ? 3.8 : 2}
                              strokeDasharray={m.is_tata ? undefined : "5 4"}
                              dot={{
                                r: m.is_tata ? 5.5 : 3,
                                fill: lineColor,
                                stroke: m.is_tata ? "#ffffff" : undefined,
                                strokeWidth: m.is_tata ? 1.5 : 0
                              }}
                              activeDot={{ r: m.is_tata ? 8 : 5 }}
                              connectNulls={false}
                              isAnimationActive={true}
                              animationDuration={850 + idx * 75}
                              animationEasing="ease-in-out"
                            />
                          );
                        })}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Competitor Multi-Year Generational Price Evolution Table */}
                  <div className="overflow-auto rounded-lg border border-slate-200">
                    <table className="w-full text-center border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                        <tr>
                          <th className="py-2.5 px-3 text-left">Model & OEM Brand</th>
                          <th className="py-2.5 px-2">Market Debut</th>
                          <th className="py-2.5 px-2">Launch Base</th>
                          <th className="py-2.5 px-2">Current Live Base</th>
                          <th className="py-2.5 px-2">Base Drift & Growth</th>
                          <th className="py-2.5 px-2">Launch Top</th>
                          <th className="py-2.5 px-2">Current Live Top</th>
                          <th className="py-2.5 px-2">Top Ceiling Drift</th>
                          <th className="py-2.5 px-2">Strategic Posture</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {(data.competitor_progression_summary || []).map((m) => (
                          <tr
                            key={m.model_name}
                            className={`hover:bg-slate-50/80 transition-colors ${
                              m.is_tata ? "bg-blue-50/40 font-semibold" : ""
                            }`}
                          >
                            <td className="py-2.5 px-3 text-left font-bold text-slate-900 flex items-center gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                style={{ backgroundColor: modelColorMap[m.model_name] || (m.is_tata ? "#2563eb" : "#475569") }}
                              />
                              {m.company_name} {m.model_name}
                              {m.is_tata && (
                                <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.2 rounded font-bold">
                                  TATA
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-slate-600">{m.first_year}</td>
                            <td className="py-2.5 px-2 font-semibold text-slate-800">₹{m.first_base_price.toFixed(2)}L</td>
                            <td className="py-2.5 px-2 font-bold text-blue-900">₹{m.current_base_price.toFixed(2)}L</td>
                            <td className="py-2.5 px-2">
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded font-bold text-[10px] ${
                                  m.base_growth > 0
                                    ? "bg-slate-100 text-slate-700"
                                    : m.base_growth < 0
                                    ? "bg-emerald-50 text-emerald-800"
                                    : "bg-blue-50 text-blue-800"
                              }`}
                              >
                                {m.base_growth >= 0 ? `+₹${m.base_growth.toFixed(2)}L` : `-₹${Math.abs(m.base_growth).toFixed(2)}L`} ({m.base_growth_pct >= 0 ? `+${m.base_growth_pct}%` : `${m.base_growth_pct}%`})
                              </span>
                            </td>
                            <td className="py-2.5 px-2 font-semibold text-slate-800">₹{m.first_top_price.toFixed(2)}L</td>
                            <td className="py-2.5 px-2 font-bold text-purple-900">₹{m.current_top_price.toFixed(2)}L</td>
                            <td className="py-2.5 px-2">
                              <span className="inline-block px-1.5 py-0.5 rounded font-bold text-[10px] bg-purple-50 text-purple-800">
                                {m.top_growth >= 0 ? `+₹${m.top_growth.toFixed(2)}L` : `-₹${Math.abs(m.top_growth).toFixed(2)}L`} ({m.top_growth_pct >= 0 ? `+${m.top_growth_pct}%` : `${m.top_growth_pct}%`})
                              </span>
                            </td>
                            <td className="py-2.5 px-2">
                              <span
                                className={`inline-block px-2 py-0.5 rounded font-bold text-[10px] border ${
                                  m.is_tata
                                    ? "bg-blue-100 text-blue-900 border-blue-200"
                                    : m.base_growth_pct > 15
                                    ? "bg-amber-100 text-amber-900 border-amber-200"
                                    : m.base_growth_pct < 0
                                    ? "bg-emerald-100 text-emerald-900 border-emerald-200"
                                    : "bg-slate-100 text-slate-800 border-slate-200"
                                }`}
                              >
                                {m.strategy_tag}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* VIEW 2: MACRO SEGMENT BAND CHART */}
              {evolutionView === "macro" && (
                <>
                  <div
                    key={`macro-band-${fuelFilter}-${transFilter}`}
                    className="h-[460px] w-full pt-1 animate-fadeIn"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        key={`composed-macro-${fuelFilter}-${transFilter}`}
                        data={data.historical_price_bands}
                        margin={{ top: 15, right: 30, left: 15, bottom: 20 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                          dataKey="period"
                          tick={{ fill: "#64748b", fontSize: 11, fontWeight: 600 }}
                          axisLine={{ stroke: "#e2e8f0" }}
                          tickLine={{ stroke: "#cbd5e1" }}
                          tickMargin={10}
                          padding={{ left: 30, right: 30 }}
                        />
                        <YAxis
                          unit="L"
                          domain={[
                            (dataMin: number) => Math.max(0, Math.floor(dataMin - 1.5)),
                            (dataMax: number) => Math.ceil(dataMax + 1.2)
                          ]}
                          padding={{ bottom: 30, top: 20 }}
                          tick={{ fill: "#64748b", fontSize: 11, fontWeight: 600 }}
                          axisLine={{ stroke: "#e2e8f0" }}
                          tickLine={{ stroke: "#cbd5e1" }}
                          tickMargin={8}
                          width={60}
                        />
                        <Tooltip
                          formatter={(val: any, name: any) => [
                            `₹${Number(val).toFixed(2)} Lakh`,
                            name === "max_price"
                              ? "Segment Flagship Ceiling"
                              : name === "avg_price"
                              ? "Segment Average"
                              : name === "min_price"
                              ? "Segment Entry Floor"
                              : name
                          ]}
                          contentStyle={{
                            backgroundColor: "#ffffff",
                            borderRadius: "8px",
                            border: "1px solid #e2e8f0",
                            fontSize: "12px",
                            boxShadow: "0 2px 4px rgba(0,0,0,0.05)"
                          }}
                        />
                        <Legend
                          verticalAlign="top"
                          align="right"
                          iconType="circle"
                          wrapperStyle={{ fontSize: 11, paddingBottom: 10 }}
                        />
                        <Area
                          type="monotone"
                          dataKey="max_price"
                          name="Segment Ceiling"
                          fill="#9333ea"
                          fillOpacity={0.12}
                          stroke="#9333ea"
                          strokeWidth={2}
                          isAnimationActive={true}
                          animationDuration={900}
                          animationEasing="ease-out"
                        />
                        <Line
                          type="monotone"
                          dataKey="avg_price"
                          name="Segment Average"
                          stroke="#f59e0b"
                          strokeWidth={2.5}
                          strokeDasharray="4 4"
                          dot={{ r: 4, fill: "#f59e0b" }}
                          isAnimationActive={true}
                          animationDuration={1100}
                          animationEasing="ease-in-out"
                        />
                        <Area
                          type="monotone"
                          dataKey="min_price"
                          name="Segment Floor"
                          fill="#2563eb"
                          fillOpacity={0.18}
                          stroke="#2563eb"
                          strokeWidth={2.5}
                          dot={{ r: 4, fill: "#2563eb" }}
                          isAnimationActive={true}
                          animationDuration={900}
                          animationEasing="ease-out"
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Macro Data Table */}
                  <div className="overflow-auto rounded-lg border border-slate-200">
                    <table className="w-full text-center border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                        <tr>
                          <th className="py-2.5 px-3 text-left">Timeframe Period</th>
                          <th className="py-2.5 px-2">Segment Floor (Min)</th>
                          <th className="py-2.5 px-2">Segment Average</th>
                          <th className="py-2.5 px-2">Segment Ceiling (Max)</th>
                          <th className="py-2.5 px-2">Price Span Width</th>
                          <th className="py-2.5 px-2">Active Models</th>
                          <th className="py-2.5 px-2">Variants Tracked</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {data.historical_price_bands.map((row) => (
                          <tr key={row.period} className="hover:bg-slate-50/80">
                            <td className="py-2 px-3 text-left font-bold text-slate-800 flex items-center gap-1.5">
                              {row.period}
                              {row.is_current && (
                                <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.2 rounded font-semibold">
                                  Live Showroom
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2 font-bold text-blue-900">₹{row.min_price.toFixed(2)}L</td>
                            <td className="py-2 px-2 text-slate-700 font-semibold">₹{row.avg_price.toFixed(2)}L</td>
                            <td className="py-2 px-2 font-bold text-purple-900">₹{row.max_price.toFixed(2)}L</td>
                            <td className="py-2 px-2 text-slate-600 font-medium">₹{row.spread.toFixed(2)}L</td>
                            <td className="py-2 px-2 text-slate-600">{row.models_count}</td>
                            <td className="py-2 px-2 text-slate-600">{row.variants_count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: COMPETITIVE PRICE TABLE */}
          {activeTab === "table" && (
            <div key={`tab-table-${fuelFilter}-${transFilter}`} className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs space-y-3.5 animate-fadeIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                    <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                    <span>{data.segment_name} — Detailed Competitor Price & Value Density Table</span>
                    <span className="bg-blue-50 text-blue-700 text-[11px] px-2 py-0.5 rounded font-bold border border-blue-200">
                      2026
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Sortable cross-brand comparison of active 2026 models in the {data.segment_name} category.
                  </p>
                </div>

                <div className="relative min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search model, OEM..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-center border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold select-none">
                    <tr>
                      <th
                        onClick={() => handleTableSort("model_name")}
                        className="py-2.5 px-3 text-left cursor-pointer hover:bg-slate-100 transition-colors"
                      >
                        <div className="flex items-center gap-1">
                          Model Name
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </div>
                      </th>
                      <th
                        onClick={() => handleTableSort("company_name")}
                        className="py-2.5 px-2 cursor-pointer hover:bg-slate-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          Brand OEM
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </div>
                      </th>
                      <th
                        onClick={() => handleTableSort("base_price")}
                        className="py-2.5 px-2 cursor-pointer hover:bg-slate-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          Entry Base
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </div>
                      </th>
                      <th
                        onClick={() => handleTableSort("top_price")}
                        className="py-2.5 px-2 cursor-pointer hover:bg-slate-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          Flagship Top
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </div>
                      </th>
                      <th
                        onClick={() => handleTableSort("avg_price")}
                        className="py-2.5 px-2 cursor-pointer hover:bg-slate-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          Fleet Average
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </div>
                      </th>
                      <th
                        onClick={() => handleTableSort("price_spread")}
                        className="py-2.5 px-2 cursor-pointer hover:bg-slate-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          Price Spread
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </div>
                      </th>
                      <th
                        onClick={() => handleTableSort("variant_count")}
                        className="py-2.5 px-2 cursor-pointer hover:bg-slate-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          Trims
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </div>
                      </th>
                      <th
                        onClick={() => handleTableSort("delta_vs_tata_base")}
                        className="py-2.5 px-2 cursor-pointer hover:bg-slate-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          vs Tata Base
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </div>
                      </th>
                      <th
                        onClick={() => handleTableSort("value_density_score")}
                        className="py-2.5 px-2 cursor-pointer hover:bg-slate-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          Value Density
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {sortedTableModels.map((m) => (
                      <tr
                        key={m.model_name}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          m.is_tata ? "bg-blue-50/40 font-semibold" : ""
                        }`}
                      >
                        <td className="py-2.5 px-3 text-left font-bold text-slate-900 flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full flex-shrink-0"
                            style={{ backgroundColor: modelColorMap[m.model_name] || (m.is_tata ? "#2563eb" : "#475569") }}
                          />
                          {m.model_name}
                          {m.is_tata && (
                            <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.2 rounded font-bold">
                              TATA
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-slate-600 font-medium">{m.company_name}</td>
                        <td className="py-2.5 px-2 font-bold text-blue-900">₹{m.base_price.toFixed(2)}L</td>
                        <td className="py-2.5 px-2 font-bold text-purple-900">₹{m.top_price.toFixed(2)}L</td>
                        <td className="py-2.5 px-2 font-semibold text-slate-700">₹{m.avg_price.toFixed(2)}L</td>
                        <td className="py-2.5 px-2 text-slate-600 font-medium">₹{m.price_spread.toFixed(2)}L</td>
                        <td className="py-2.5 px-2 text-slate-600">{m.variant_count}</td>
                        <td className="py-2.5 px-2">
                          {m.is_tata ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-blue-100 text-blue-900">
                              Benchmark
                            </span>
                          ) : m.delta_vs_tata_base !== undefined ? (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                m.delta_vs_tata_base > 0
                                  ? "bg-slate-100 text-slate-700"
                                  : m.delta_vs_tata_base < 0
                                  ? "bg-emerald-50 text-emerald-800"
                                  : "bg-blue-50 text-blue-800"
                              }`}
                            >
                              {m.delta_vs_tata_base > 0
                                ? `+₹${m.delta_vs_tata_base.toFixed(2)}L`
                                : m.delta_vs_tata_base < 0
                                ? `-₹${Math.abs(m.delta_vs_tata_base).toFixed(2)}L`
                                : "Parity"}
                            </span>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="py-2.5 px-2">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded font-bold text-[11px] border ${
                              m.value_density_score >= 13
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : m.value_density_score >= 11
                                ? "bg-blue-50 text-blue-800 border-blue-200"
                                : "bg-purple-50 text-purple-800 border-purple-200"
                            }`}
                          >
                            {m.value_density_score} feat/L (Rank #{m.value_rank})
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default SegmentWisePricing;
