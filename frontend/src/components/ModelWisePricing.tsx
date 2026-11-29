import React, { useState, useEffect, useMemo } from "react";
import {
  Car,
  IndianRupee,
  TrendingUp,
  SlidersHorizontal,
  Search,
  Filter,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Sparkles,
  Zap,
  Fuel,
  GitBranch,
  Calendar,
  Award
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  LineChart,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  Cell
} from "recharts";
import { BASE_URL, cachedPost } from "./BrandIntelligence";
import Spinner from "./Spinner";

interface Props {
  vehicleType?: string;
}

interface PriceModelMeta {
  model_id: number;
  model_name: string;
  segment_name: string;
  min_price: number;
  max_price: number;
  avg_price: number;
  variant_count: number;
  gen_count: number;
}

interface GenTimelinePoint {
  generation: string;
  gen_label: string;
  year_range: string;
  base_price: number;
  top_price: number;
  avg_price: number;
  median_price: number;
  spread: number;
  variant_count: number;
  is_current: boolean;
}

interface VariantLadderItem {
  variant_id: number;
  variant_name: string;
  price_lakhs: number;
  variant_tag: string;
  fuel: string;
  transmission: string;
  feature_count: number;
  value_score: number;
}

interface CompetitorBenchmark {
  model_name: string;
  company_name: string;
  color?: string;
  variant_count: number;
  base_variant: string;
  base_price: number;
  base_feature_count?: number;
  base_value_score?: number;
  mid_variant: string;
  mid_price: number;
  mid_feature_count?: number;
  mid_value_score?: number;
  top_variant: string;
  top_price: number;
  top_feature_count?: number;
  top_value_score?: number;
  avg_price: number;
  avg_feature_count?: number;
  avg_value_score?: number;
  price_spread: number;
  delta_vs_tata_base: number;
  delta_vs_tata_top: number;
  delta_vs_tata_avg: number;
  tata_posture_base: "lead" | "gap" | "parity";
  variants?: VariantLadderItem[];
}

interface CompetitorTimelinePoint {
  gen_label: string;
  year_range: string;
  start_year: number;
  base_price: number;
  top_price: number;
  avg_price: number;
  variant_count: number;
  is_current: boolean;
}

interface CompetitorTimeline {
  model_name: string;
  company_name: string;
  color: string;
  timeline: CompetitorTimelinePoint[];
}

interface PriceSpectrumItem {
  model_name: string;
  company_name: string;
  base_price: number;
  top_price: number;
  avg_price: number;
  price_spread: number;
  variant_count: number;
  is_tata: boolean;
  color: string;
  delta_vs_tata_base: number;
  delta_vs_tata_top: number;
}

interface EraModelItem {
  model_name: string;
  company_name: string;
  is_tata: boolean;
  color: string;
  gen_label: string;
  base_price: number;
  top_price: number;
  avg_price: number;
  variant_count: number;
}

interface CalendarEraBenchmark {
  era_label: string;
  models: EraModelItem[];
}

interface ValueBenchmarkItem {
  model_name: string;
  company_name: string;
  is_tata: boolean;
  color: string;
  variant_count: number;
  base_variant: string;
  base_price: number;
  base_feature_count?: number;
  base_value_score?: number;
  mid_variant: string;
  mid_price: number;
  mid_feature_count?: number;
  mid_value_score?: number;
  top_variant: string;
  top_price: number;
  top_feature_count?: number;
  top_value_score?: number;
  avg_price: number;
  avg_feature_count?: number;
  avg_value_score?: number;
  price_spread?: number;
  delta_vs_tata_base?: number;
  delta_vs_tata_top?: number;
  delta_vs_tata_avg?: number;
  tata_posture_base?: string;
  variants?: VariantLadderItem[];
}

interface KeyTrimComparisonItem {
  brand: string;
  model: string;
  short_name: string;
  variant: string;
  price_lakhs: number;
  feature_count: number;
  value_score: number;
  is_tata: boolean;
  color: string;
}

interface KeyTrimComparisonTier {
  tier_key: "base" | "mid" | "top";
  tier_label: string;
  description: string;
  items: KeyTrimComparisonItem[];
}

interface ModelPriceData {
  model_name: string;
  company: string;
  vehicle_type: string;
  segment_name: string;
  generational_timeline: GenTimelinePoint[];
  variant_ladder: VariantLadderItem[];
  full_variant_ladder?: VariantLadderItem[];
  fuel_transmission_map?: Record<string, string[]>;
  transmission_fuel_map?: Record<string, string[]>;
  total_unfiltered_variants: number;
  competitor_benchmarks: CompetitorBenchmark[];
  competitor_timelines?: CompetitorTimeline[];
  price_spectrum?: PriceSpectrumItem[];
  calendar_era_benchmarks?: CalendarEraBenchmark[];
  value_benchmarks?: ValueBenchmarkItem[];
  key_trim_comparison?: KeyTrimComparisonTier[];
  multi_brand_chart_data?: any[];
  peer_averages: {
    base_price: number;
    top_price: number;
    avg_price: number;
  };
  inflation_analysis?: {
    start_year: number;
    current_year: number;
    years_elapsed: number;
    inflation_factor: number;
    nominal_base_change_pct: number;
    real_base_change_pct: number;
    real_base_price_lakhs: number;
    scenario_note: string;
  };
  kpis: {
    current_base_price: number;
    current_top_price: number;
    price_band_width: number;
    total_variants: number;
    peer_avg_base: number;
    peer_avg_top: number;
    base_price_advantage: number;
    generations_tracked: number;
    best_value_variant: string | null;
    best_value_score: number;
  };
  available_fuels?: string[];
  available_transmissions?: string[];
}

const FUEL_COLORS: Record<string, string> = {
  Petrol: "#334155", // Slate-700 (Dark Charcoal Graphite - NOT Blue)
  Diesel: "#c2410c", // Orange-700 (Burnt Sienna/Amber - NOT Red)
  CNG: "#0284c7",    // Sky-600 (Clean Gas Cyan - NOT Green)
  EV: "#059669"      // Emerald-600 (Exclusively for EV)
};

const ModelWisePricing: React.FC<Props> = ({ vehicleType = "ICE" }) => {
  const [models, setModels] = useState<PriceModelMeta[]>([]);
  const [modelsLoading, setModelsLoading] = useState<boolean>(true);
  const [selectedModel, setSelectedModel] = useState<string>("");
  const [fuelFilter, setFuelFilter] = useState<string>("All");
  const [transFilter, setTransFilter] = useState<string>("All");

  // Dedicated filters FOR THIS TABLE ONLY (Variant Ladder)
  const [tableFuelFilter, setTableFuelFilter] = useState<string>("All");
  const [tableTransFilter, setTableTransFilter] = useState<string>("All");

  const [data, setData] = useState<ModelPriceData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"timeline" | "ladder" | "benchmarking" | "valuemap">("timeline");
  const [chartViewMode, setChartViewMode] = useState<"band" | "base" | "top" | "avg">("band");
  const [activePricingCard, setActivePricingCard] = useState<"trajectory" | "spectrum" | "milestones">("trajectory");

  // Reset table filters when selected model or vehicle type changes
  useEffect(() => {
    setTableFuelFilter("All");
    setTableTransFilter("All");
    setSearchQuery("");
  }, [selectedModel, vehicleType]);

  // 1. Fetch available models
  useEffect(() => {
    const fetchModels = async () => {
      setModelsLoading(true);
      try {
        const res = await cachedPost(`${BASE_URL}/price-trends/models`, {
          company: "TATA",
          vehicle_type: vehicleType
        });
        if (res.data?.status === "success" && Array.isArray(res.data.models)) {
          const validModels = res.data.models.filter(
            (m: PriceModelMeta) => m.model_name.toUpperCase() !== "SAFARI STORME"
          );
          setModels(validModels);
          // Keep existing selection if available in new models list, else default to "" (Select Tata Model)
          const hasExisting = validModels.some((m: PriceModelMeta) => m.model_name === selectedModel);
          if (!hasExisting) {
            setSelectedModel("");
            setData(null);
          }
        }
      } catch (err: any) {
        console.error("Failed to load price models:", err);
      } finally {
        setModelsLoading(false);
      }
    };
    fetchModels();
  }, [vehicleType]);

  // 2. Fetch price data when model or filters change
  useEffect(() => {
    if (!selectedModel) return;

    const fetchData = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await cachedPost(`${BASE_URL}/price-trends/model-data`, {
          model_name: selectedModel,
          company: "TATA",
          vehicle_type: vehicleType,
          fuel: fuelFilter === "All" ? null : fuelFilter,
          transmission: transFilter === "All" ? null : transFilter
        });
        if (res.data?.status === "success" && res.data.data) {
          setData(res.data.data);
        } else {
          setError(res.data?.message || "Failed to load price data");
        }
      } catch (err: any) {
        setError(err.message || "Failed to communicate with price intelligence server");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [selectedModel, vehicleType, fuelFilter, transFilter]);

  // Master variants list (unfiltered showroom variant ladder)
  const masterVariants = useMemo(() => {
    return data?.full_variant_ladder && data.full_variant_ladder.length > 0
      ? data.full_variant_ladder
      : (data?.variant_ladder || []);
  }, [data?.full_variant_ladder, data?.variant_ladder]);

  // Dynamic Fuel Options for Variant Ladder table with live counts based on current context
  const tableFuelOptions = useMemo(() => {
    const relevantVariants = tableTransFilter === "All"
      ? masterVariants
      : masterVariants.filter((v) => {
          if (tableTransFilter === "Automatic") return v.transmission.toLowerCase() !== "manual";
          return v.transmission.toLowerCase() === tableTransFilter.toLowerCase();
        });

    const FUEL_ORDER: Record<string, number> = {
      Petrol: 1,
      Diesel: 2,
      CNG: 3,
      EV: 4
    };

    const fuelCounts: Record<string, number> = {};
    for (const v of relevantVariants) {
      const f = v.fuel || "Petrol";
      fuelCounts[f] = (fuelCounts[f] || 0) + 1;
    }

    const presentFuels = Object.keys(fuelCounts).sort(
      (a, b) => (FUEL_ORDER[a] ?? 99) - (FUEL_ORDER[b] ?? 99)
    );

    if (presentFuels.length === 0) return [];

    // If ONLY ONE fuel option exists:
    // Only show that single toggle (no "All", no other fuels)
    if (presentFuels.length === 1) {
      const f = presentFuels[0];
      return [
        { id: f, label: f, shortLabel: f, count: fuelCounts[f] }
      ];
    }

    // If MORE THAN ONE fuel option exists: show "All" + available fuels
    const totalCount = relevantVariants.length;
    const list = [
      { id: "All", label: "All Powertrains", shortLabel: "All", count: totalCount }
    ];

    for (const f of presentFuels) {
      list.push({
        id: f,
        label: f,
        shortLabel: f,
        count: fuelCounts[f]
      });
    }
    return list;
  }, [masterVariants, tableTransFilter]);

  // Dynamic Transmission Options for Variant Ladder table with live counts based on current context
  const tableTransOptions = useMemo(() => {
    const relevantVariants = tableFuelFilter === "All"
      ? masterVariants
      : masterVariants.filter((v) => v.fuel.toLowerCase() === tableFuelFilter.toLowerCase());

    let manualCount = 0;
    let autoCount = 0;
    for (const v of relevantVariants) {
      if ((v.transmission || "Manual").toLowerCase() === "manual") {
        manualCount++;
      } else {
        autoCount++;
      }
    }

    if (manualCount === 0 && autoCount === 0) return [];

    // If ONLY ONE transmission option exists:
    if (manualCount > 0 && autoCount === 0) {
      return [{ id: "Manual", label: "Manual (MT)", shortLabel: "Manual", count: manualCount }];
    }
    if (manualCount === 0 && autoCount > 0) {
      return [{ id: "Automatic", label: "Automatic", shortLabel: "Automatic", count: autoCount }];
    }

    // If BOTH exist: show "All" + Manual + Automatic
    return [
      { id: "All", label: "All Transmissions", shortLabel: "All", count: relevantVariants.length },
      { id: "Manual", label: "Manual (MT)", shortLabel: "Manual", count: manualCount },
      { id: "Automatic", label: "Automatic", shortLabel: "Automatic", count: autoCount }
    ];
  }, [masterVariants, tableFuelFilter]);

  // Auto-adapt transmission filter if selected transmission is not available in tableTransOptions
  useEffect(() => {
    if (tableTransOptions.length === 1) {
      if (tableTransFilter !== tableTransOptions[0].id) {
        setTableTransFilter(tableTransOptions[0].id);
      }
    } else if (tableTransOptions.length > 1) {
      const isValid = tableTransFilter === "All" || tableTransOptions.some((opt) => opt.id.toLowerCase() === tableTransFilter.toLowerCase());
      if (!isValid) {
        setTableTransFilter("All");
      }
    }
  }, [tableTransOptions, tableTransFilter]);

  // Auto-adapt fuel filter if selected fuel is not available in tableFuelOptions
  useEffect(() => {
    if (tableFuelOptions.length === 1) {
      if (tableFuelFilter !== tableFuelOptions[0].id) {
        setTableFuelFilter(tableFuelOptions[0].id);
      }
    } else if (tableFuelOptions.length > 1) {
      const isValid = tableFuelFilter === "All" || tableFuelOptions.some((opt) => opt.id.toLowerCase() === tableFuelFilter.toLowerCase());
      if (!isValid) {
        setTableFuelFilter("All");
      }
    }
  }, [tableFuelOptions, tableFuelFilter]);

  // Table Fuel Selection Handler
  const handleTableFuelSelect = (fId: string) => {
    if (fId === tableFuelFilter) return;
    setTableFuelFilter(fId);

    // If switching to a specific fuel and currently a specific transmission is active,
    // verify if that transmission is offered in the new fuel.
    if (fId !== "All" && tableTransFilter !== "All") {
      const validTransForNewFuel: string[] = masterVariants
        .filter((v) => v.fuel.toLowerCase() === fId.toLowerCase())
        .map((v) => (v.transmission.toLowerCase() === "manual" ? "manual" : "automatic"));

      if (!validTransForNewFuel.includes(tableTransFilter.toLowerCase())) {
        const distinct = Array.from(new Set(validTransForNewFuel));
        if (distinct.length === 1) {
          setTableTransFilter(distinct[0] === "manual" ? "Manual" : "Automatic");
        } else {
          setTableTransFilter("All");
        }
      }
    }
  };

  // Table Transmission Selection Handler
  const handleTableTransSelect = (tId: string) => {
    if (tId === tableTransFilter) return;
    setTableTransFilter(tId);

    // If switching to a specific transmission and currently a specific fuel is active,
    // verify if that fuel is offered in the new transmission.
    if (tId !== "All" && tableFuelFilter !== "All") {
      const validFuelsForNewTrans = masterVariants
        .filter((v) => {
          if (tId === "Automatic") return v.transmission.toLowerCase() !== "manual";
          return v.transmission.toLowerCase() === "manual";
        })
        .map((v) => v.fuel.toLowerCase());

      if (!validFuelsForNewTrans.includes(tableFuelFilter.toLowerCase())) {
        const distinct = Array.from(new Set(validFuelsForNewTrans));
        if (distinct.length === 1) {
          const match = masterVariants.find((v) => {
            if (tId === "Automatic") return v.transmission.toLowerCase() !== "manual";
            return v.transmission.toLowerCase() === "manual";
          });
          setTableFuelFilter(match ? match.fuel : "All");
        } else {
          setTableFuelFilter("All");
        }
      }
    }
  };

  // Filtered variant ladder for this table (instant client-side slicing)
  const filteredVariants = useMemo(() => {
    return masterVariants.filter((v) => {
      // Fuel match (table-specific)
      if (tableFuelFilter !== "All" && v.fuel.toLowerCase() !== tableFuelFilter.toLowerCase()) {
        return false;
      }
      // Transmission match (table-specific)
      if (tableTransFilter !== "All") {
        if (tableTransFilter === "Automatic") {
          if (v.transmission.toLowerCase() === "manual") return false;
        } else if (v.transmission.toLowerCase() !== tableTransFilter.toLowerCase()) {
          return false;
        }
      }
      // Search match
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = v.variant_name.toLowerCase().includes(q);
        const matchesFuel = v.fuel.toLowerCase().includes(q);
        const matchesTrans = v.transmission.toLowerCase().includes(q);
        const matchesTag = (v.variant_tag || "").toLowerCase().includes(q);
        if (!matchesName && !matchesFuel && !matchesTrans && !matchesTag) {
          return false;
        }
      }
      return true;
    });
  }, [masterVariants, tableFuelFilter, tableTransFilter, searchQuery]);

  const currentGen = useMemo(() => {
    if (!data?.generational_timeline || data.generational_timeline.length === 0) return null;
    return data.generational_timeline.find((g) => g.is_current) || data.generational_timeline[data.generational_timeline.length - 1];
  }, [data?.generational_timeline]);

  const currentYearRange = currentGen?.year_range || "Current";
  const currentGenIndex = useMemo(() => {
    if (!data?.generational_timeline) return null;
    const idx = data.generational_timeline.findIndex((g) => g.is_current);
    return idx >= 0 ? idx + 1 : data.generational_timeline.length;
  }, [data?.generational_timeline]);

  const spectrumBounds = useMemo(() => {
    if (!data?.price_spectrum || data.price_spectrum.length === 0) {
      return { minPrice: 0, maxPrice: 20, range: 20 };
    }
    const minP = Math.min(...data.price_spectrum.map((s) => s.base_price));
    const maxP = Math.max(...data.price_spectrum.map((s) => s.top_price));
    const floorMin = Math.floor(minP * 0.95);
    const ceilMax = Math.ceil(maxP * 1.05);
    return { minPrice: floorMin, maxPrice: ceilMax, range: Math.max(1, ceilMax - floorMin) };
  }, [data?.price_spectrum]);

  const historicalEras = useMemo(() => {
    if (!data?.calendar_era_benchmarks) return [];
    return data.calendar_era_benchmarks;
  }, [data?.calendar_era_benchmarks]);

  // Multi-brand chart data with 0 origin anchor so all lines connect to the bottom-left corner at 0
  const multiBrandChartData = useMemo(() => {
    const rawData = data?.multi_brand_chart_data;
    if (!rawData || rawData.length === 0) return [];

    const firstPoint = rawData[0];
    const originPoint: Record<string, any> = {
      year: (firstPoint.year || 2016) - 1,
      label: "",
      tata_base: 0,
      tata_top: 0,
      tata_avg: 0,
    };

    if (data?.competitor_timelines) {
      data.competitor_timelines.forEach((comp) => {
        const cleanKey = comp.model_name.replace(/[^a-zA-Z0-9]/g, "_");
        originPoint[`${cleanKey}_base`] = 0;
        originPoint[`${cleanKey}_top`] = 0;
        originPoint[`${cleanKey}_avg`] = 0;
      });
    }

    return [originPoint, ...rawData];
  }, [data?.multi_brand_chart_data, data?.competitor_timelines]);

  const [valueMapScope, setValueMapScope] = useState<"sample" | "all" | "entry">("sample");
  const [valueMapView, setValueMapView] = useState<"trim_battle" | "brand_deepdive" | "model_avg">("trim_battle");
  const [selectedTrimTier, setSelectedTrimTier] = useState<"all" | "base" | "mid" | "top">("base");
  const [selectedBrandModel, setSelectedBrandModel] = useState<string>("TATA");

  // Reset selected brand model when Tata model changes
  useEffect(() => {
    setSelectedBrandModel("TATA");
  }, [selectedModel]);

  // Active variants for Brand Deep Dive
  const activeBrandVariants = useMemo(() => {
    if (!data) return [];
    if (selectedBrandModel === "TATA" || !data.value_benchmarks) {
      return data.variant_ladder || [];
    }
    const found = data.value_benchmarks.find(
      (b) => b.model_name.toLowerCase() === selectedBrandModel.toLowerCase()
    );
    return found?.variants || data.variant_ladder || [];
  }, [data, selectedBrandModel]);

  const valueMapVariants = useMemo(() => {
    const ladder = activeBrandVariants;
    if (!ladder || ladder.length === 0) return [];

    if (valueMapScope === "all") {
      return ladder;
    }

    if (valueMapScope === "entry") {
      return ladder.slice(0, 16);
    }

    // "sample": sample 16 representative variants evenly from base to top flagship across all tiers
    if (ladder.length <= 16) return ladder;
    const count = 16;
    const step = (ladder.length - 1) / (count - 1);
    const seen = new Set<number>();
    const sampled: VariantLadderItem[] = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.round(i * step);
      if (!seen.has(idx) && ladder[idx]) {
        seen.add(idx);
        sampled.push(ladder[idx]);
      }
    }
    return sampled;
  }, [activeBrandVariants, valueMapScope]);

  // Trim battle data for head-to-head comparison
  const trimBattleData = useMemo(() => {
    if (!data?.key_trim_comparison) return [];
    if (selectedTrimTier === "all") {
      const result: any[] = [];
      for (const tier of data.key_trim_comparison) {
        for (const item of tier.items) {
          result.push({
            ...item,
            display_name: `${item.short_name} (${tier.tier_label.split(' ')[0]})`,
            tier_label: tier.tier_label
          });
        }
      }
      return result;
    }
    const tier = data.key_trim_comparison.find((t) => t.tier_key === selectedTrimTier);
    if (!tier) return [];
    return [...tier.items]
      .map((item) => ({
        ...item,
        display_name: item.short_name
      }))
      .sort((a, b) => b.value_score - a.value_score);
  }, [data?.key_trim_comparison, selectedTrimTier]);

  // Model average value density data
  const modelAvgData = useMemo(() => {
    if (!data?.value_benchmarks) return [];
    return [...data.value_benchmarks]
      .map((b) => ({
        model_name: b.is_tata ? `Tata ${b.model_name}` : `${b.company_name} ${b.model_name}`,
        short_name: b.model_name,
        avg_value_score: b.avg_value_score || 0,
        avg_price: b.avg_price,
        avg_feature_count: b.avg_feature_count,
        is_tata: b.is_tata,
        color: b.color || (b.is_tata ? "#2563eb" : "#64748b")
      }))
      .sort((a, b) => b.avg_value_score - a.avg_value_score);
  }, [data?.value_benchmarks]);

  return (
    <div className="space-y-4">
      {/* 1. SELECTION BAR & VIEW TABS CARD */}
      <div className="bg-white rounded-xl border border-slate-200 p-2.5 sm:p-3 shadow-2xs space-y-2">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2.5 w-full">
          {/* Left Side: 3 Dropdowns strictly in one horizontal row */}
          <div className="flex items-end gap-2 flex-nowrap min-w-0">
            {/* Dropdown 1: Tata Model */}
            <div className="w-[180px] sm:w-[195px] xl:w-[215px] flex-shrink-0">
              <label className="flex items-center gap-1 text-[11px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px] truncate">
                <Car className="text-[13px] text-blue-600 flex-shrink-0" />
                Select Tata Model
              </label>
              <select
                className="w-full p-[6px_8px] text-[12.5px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 disabled:opacity-60 truncate"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                disabled={modelsLoading}
              >
                {modelsLoading ? (
                  <option>Loading models...</option>
                ) : models.length === 0 ? (
                  <option>No models available</option>
                ) : (
                  <>
                    <option value="">Select Tata Model</option>
                    {models.map((m) => (
                      <option key={m.model_name} value={m.model_name}>
                        Tata {m.model_name} (₹{m.min_price}L - ₹{m.max_price}L)
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>

            {/* VEHICLE TYPE CONTEXTUAL FILTERS */}
            {vehicleType === "EV" ? (
              /* EV Context: Single Powertrain and Direct Drive Transmission Badges */
              <div className="flex flex-nowrap items-end gap-2 pb-0.5">
                <div className="flex-shrink-0">
                  <label className="flex items-center gap-1 text-[11px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px] truncate">
                    <Zap className="text-[13px] text-emerald-600 flex-shrink-0" />
                    Powertrain
                  </label>
                  <div className="flex items-center gap-1 px-2.5 py-[6px] bg-emerald-50 border border-emerald-200 rounded-[8px] text-emerald-800 text-[12px] font-bold">
                    <span>Electric (Zero-Emission)</span>
                  </div>
                </div>
                <div className="flex-shrink-0">
                  <label className="flex items-center gap-1 text-[11px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px] truncate">
                    <GitBranch className="text-[13px] text-blue-600 flex-shrink-0" />
                    Transmission
                  </label>
                  <div className="flex items-center gap-1 px-2.5 py-[6px] bg-blue-50 border border-blue-200 rounded-[8px] text-blue-800 text-[12px] font-bold">
                    <span>Single-Speed Direct Drive</span>
                  </div>
                </div>
              </div>
            ) : (
              /* ICE Context: Dynamic Fuel and Transmission Dropdowns */
              <>
                {/* Dropdown 2: Fuel Type Filter */}
                <div className="w-[125px] sm:w-[130px] xl:w-[140px] flex-shrink-0">
                  <label className="flex items-center gap-1 text-[11px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px] truncate">
                    <Fuel className="text-[13px] text-blue-600 flex-shrink-0" />
                    Fuel Filter
                  </label>
                  <select
                    className="w-full p-[6px_8px] text-[12.5px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 disabled:opacity-60 disabled:cursor-not-allowed truncate"
                    value={fuelFilter}
                    onChange={(e) => setFuelFilter(e.target.value)}
                    disabled={!selectedModel || !data}
                  >
                    <option value="All">All Powertrains</option>
                    {data?.available_fuels ? (
                      data.available_fuels.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="Petrol">Petrol</option>
                        <option value="Diesel">Diesel</option>
                        <option value="CNG">CNG</option>
                      </>
                    )}
                  </select>
                </div>

                {/* Dropdown 3: Transmission Filter */}
                <div className="w-[130px] sm:w-[135px] xl:w-[145px] flex-shrink-0">
                  <label className="flex items-center gap-1 text-[11px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px] truncate">
                    <GitBranch className="text-[13px] text-blue-600 flex-shrink-0" />
                    Transmission
                  </label>
                  <select
                    className="w-full p-[6px_8px] text-[12.5px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 disabled:opacity-60 disabled:cursor-not-allowed truncate"
                    value={transFilter}
                    onChange={(e) => setTransFilter(e.target.value)}
                    disabled={!selectedModel || !data}
                  >
                    <option value="All">All Transmissions</option>
                    {(!data?.available_transmissions || data.available_transmissions.includes("Manual")) && (
                      <option value="Manual">Manual (MT)</option>
                    )}
                    {(!data?.available_transmissions || data.available_transmissions.some((t) => t !== "Manual")) && (
                      <option value="Automatic">Automatic</option>
                    )}
                  </select>
                </div>
              </>
            )}
          </div>

          {/* Right Side: The 4 Toggles strictly on the same line */}
          <div className="flex-shrink-0 self-end">
            <div className="flex bg-slate-100 p-0.5 rounded-[8px] border border-slate-200 gap-0.5 xl:gap-1 h-[34px] sm:h-[36px] items-center">
              <button
                onClick={() => setActiveTab("timeline")}
                className={`h-full px-2 sm:px-2.5 xl:px-3 rounded-[6px] text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 sm:gap-1.5 ${
                  activeTab === "timeline" ? "bg-blue-600 text-white shadow-2xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Price Evolution</span>
              </button>
              <button
                onClick={() => setActiveTab("ladder")}
                className={`h-full px-2 sm:px-2.5 xl:px-3 rounded-[6px] text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 sm:gap-1.5 ${
                  activeTab === "ladder" ? "bg-blue-600 text-white shadow-2xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Layers className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Variant Ladder</span>
              </button>
              {/* Competitor Benchmark Tab commented out per requirement */}
              {/* <button
                onClick={() => setActiveTab("benchmarking")}
                className={`h-full px-2 sm:px-2.5 xl:px-3 rounded-[6px] text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 sm:gap-1.5 ${
                  activeTab === "benchmarking" ? "bg-blue-600 text-white shadow-2xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Competitor Benchmark</span>
              </button> */}
              <button
                onClick={() => setActiveTab("valuemap")}
                className={`h-full px-2 sm:px-2.5 xl:px-3 rounded-[6px] text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 sm:gap-1.5 ${
                  activeTab === "valuemap" ? "bg-blue-600 text-white shadow-2xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Feature-Value Map</span>
              </button>
            </div>
          </div>
        </div>

        {/* Current Showroom Baseline directly below the first dropdown */}
        {data && (
          <div className="flex items-center gap-2 pt-1.5 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-800 tracking-tight flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse inline-block" />
              Current Showroom Baseline
            </span>
            <span className="bg-blue-100 text-blue-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-blue-200 shadow-2xs">
              {currentGenIndex ? `Gen ${currentGenIndex} • ` : ""}{currentYearRange} Lineup
            </span>
            {data.segment_name && (
              <span className="text-[11px] font-medium text-slate-500">
                • Segment: <strong className="text-slate-700">{data.segment_name}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {!selectedModel && !modelsLoading && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-2xs text-center space-y-3">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto border border-blue-100 shadow-2xs">
            <Car className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Select a Tata Model to View Price Intelligence & Competitor Benchmarks
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
            Please choose a vehicle from the <strong className="text-slate-700">Select Tata Model</strong> dropdown above (such as{" "}
            <strong className="text-slate-700">Nexon</strong>,{" "}
            <strong className="text-slate-700">Harrier</strong>,{" "}
            <strong className="text-slate-700">Safari</strong>,{" "}
            <strong className="text-slate-700">Punch</strong>,{" "}
            <strong className="text-slate-700">Altroz</strong>, or{" "}
            <strong className="text-slate-700">Tiago</strong>) to view its generational pricing trajectory, showroom variant ladder, and competitor benchmarks.
          </p>
        </div>
      )}

      {loading && (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-2xs">
          <Spinner />
          <p className="text-xs text-slate-500 mt-2">Computing price trajectory and rival benchmarks...</p>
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
          {/* Active Filter Pill Bar */}
          {(fuelFilter !== "All" || transFilter !== "All") && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/70 border border-blue-200 rounded-xl px-3 py-2 text-xs text-blue-900 shadow-2xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold flex items-center gap-1 text-blue-800">
                  <Filter className="w-3.5 h-3.5" />
                  Active Filter:
                </span>
                {fuelFilter !== "All" && (
                  <span className="bg-white border border-blue-200 px-2 py-0.5 rounded-md font-semibold text-blue-950">
                    Powertrain: {fuelFilter}
                  </span>
                )}
                {transFilter !== "All" && (
                  <span className="bg-white border border-blue-200 px-2 py-0.5 rounded-md font-semibold text-blue-950">
                    Transmission: {transFilter}
                  </span>
                )}
                <span className="text-slate-600 font-medium">
                  Showing <strong>{data.kpis.total_variants}</strong> of <strong>{data.total_unfiltered_variants || data.variant_ladder.length}</strong> total trims
                </span>
              </div>
              <button
                onClick={() => {
                  setFuelFilter("All");
                  setTransFilter("All");
                }}
                className="text-[11px] font-bold text-blue-700 hover:text-blue-900 underline cursor-pointer"
              >
                Reset to All Variants
              </button>
            </div>
          )}



          {/* 2. EXECUTIVE KPI CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {/* KPI 1: Entry Price */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                    Showroom Entry
                  </span>
                  <span className="text-[9.5px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200/60 whitespace-nowrap">
                    {currentYearRange}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-lg font-extrabold text-blue-900">
                    ₹{data.kpis.current_base_price.toFixed(2)}L
                  </span>
                </div>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5 truncate">
                Base Trim ({currentYearRange})
              </span>
            </div>

            {/* KPI 2: Flagship Ceiling */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                    Flagship Ceiling
                  </span>
                  <span className="text-[9.5px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200/60 whitespace-nowrap">
                    {currentYearRange}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-lg font-extrabold text-purple-900">
                    ₹{data.kpis.current_top_price.toFixed(2)}L
                  </span>
                </div>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5 truncate">
                Top-Spec Variant ({currentYearRange})
              </span>
            </div>

            {/* KPI 3: Price Spread */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                    Price Band Width
                  </span>
                  <span className="text-[9.5px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded whitespace-nowrap">
                    {currentYearRange}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-lg font-extrabold text-slate-900">
                    ₹{data.kpis.price_band_width.toFixed(2)}L
                  </span>
                </div>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5 truncate">
                Trim Span Coverage
              </span>
            </div>

            {/* KPI 4: Peer Advantage */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                    Base Advantage
                  </span>
                  <span className="text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/60 whitespace-nowrap">
                    vs Rivals
                  </span>
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span
                    className={`text-lg font-extrabold ${data.kpis.base_price_advantage > 0
                      ? "text-emerald-700"
                      : data.kpis.base_price_advantage < 0
                        ? "text-rose-700"
                        : "text-slate-700"
                      }`}
                  >
                    {data.kpis.base_price_advantage > 0
                      ? `+₹${data.kpis.base_price_advantage.toFixed(2)}L`
                      : data.kpis.base_price_advantage < 0
                        ? `-₹${Math.abs(data.kpis.base_price_advantage).toFixed(2)}L`
                        : "Parity"}
                  </span>
                </div>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5 truncate">
                {data.kpis.base_price_advantage > 0 ? "Lower than peer avg" : "Above peer avg"} ({currentYearRange})
              </span>
            </div>

            {/* KPI 5: Total Trim Variants */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                    Variant Fleet
                  </span>
                  <span className="text-[9.5px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200/60 whitespace-nowrap">
                    {currentYearRange}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-lg font-extrabold text-slate-900">{data.kpis.total_variants}</span>
                  <span className="text-xs text-slate-500 font-normal">
                    {data.total_unfiltered_variants && data.total_unfiltered_variants !== data.kpis.total_variants
                      ? `of ${data.total_unfiltered_variants} Trims`
                      : "Trims"}
                  </span>
                </div>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5 truncate">
                {transFilter !== "All"
                  ? `${transFilter} Trims (${currentYearRange})`
                  : fuelFilter !== "All"
                    ? `${fuelFilter} Trims (${currentYearRange})`
                    : `Active Lineup (${data.kpis.generations_tracked} Total Gens Tracked)`}
              </span>
            </div>

            {/* KPI 6: Best Value Variant */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                    Best Value Trim
                  </span>
                  <span className="text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/60 whitespace-nowrap">
                    {currentYearRange}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-lg font-extrabold text-emerald-700">
                    {data.kpis.best_value_score}
                  </span>
                  <span className="text-xs text-slate-500 font-normal">
                    Feat/Lakh
                  </span>
                </div>
              </div>
              <span
                className="text-[10px] text-slate-500 block mt-0.5 truncate"
                title={data.kpis.best_value_variant || ""}
              >
                Trim: <strong className="text-blue-900 font-semibold">{data.kpis.best_value_variant?.replace(/^Tata\s+/i, "") || "Smart"}</strong>
              </span>
            </div>
          </div>

          {/* 3. TAB CONTENT */}

          {/* TAB 1: GENERATIONAL PRICE EVOLUTION & COMPETITIVE BENCHMARKING */}
          {activeTab === "timeline" && (
            <div className="space-y-4">
              {/* Card Switcher Toggles (No scrolling needed!) */}
              <div className="flex items-center justify-between flex-wrap gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2 px-3 shadow-2xs">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                  Select Card View:
                </span>
                <div className="flex bg-white p-0.5 rounded-lg border border-slate-200 gap-1 flex-wrap shadow-2xs">
                  <button
                    onClick={() => setActivePricingCard("trajectory")}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${activePricingCard === "trajectory" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
                      }`}
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    Price Evolution
                  </button>
                  <button
                    onClick={() => setActivePricingCard("spectrum")}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${activePricingCard === "spectrum" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
                      }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Showroom Price Spectrum
                  </button>
                  {/* Historical Milestones tab commented out per requirement */}
                  {/* {historicalEras && historicalEras.length > 0 && (
                    <button
                      onClick={() => setActivePricingCard("milestones")}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${activePricingCard === "milestones" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
                        }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      Historical Milestones
                    </button>
                  )} */}
                </div>
              </div>

              {/* CARD 1: PRICE TRAJECTORY */}
              {activePricingCard === "trajectory" && (
                <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-1 border-b border-slate-100">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                        <TrendingUp className="w-4 h-4 text-blue-600" />
                        <span>Tata {data.model_name} — Generational Price Trajectory & Market Benchmarking</span>
                        {transFilter !== "All" && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 bg-blue-100 text-blue-800 rounded-md">
                            {transFilter}
                          </span>
                        )}
                        {fuelFilter !== "All" && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-md">
                            {fuelFilter}
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Historical generational evolution and cross-brand multi-era competitor comparisons.
                      </p>
                    </div>

                    {/* Trajectory Mode Switcher Buttons moved right to the header row */}
                    <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 gap-1 flex-wrap shrink-0">
                      <button
                        onClick={() => setChartViewMode("band")}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all duration-200 cursor-pointer ${chartViewMode === "band"
                          ? "bg-blue-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                          }`}
                      >
                        Tata Price Band
                      </button>
                      <button
                        onClick={() => setChartViewMode("base")}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all duration-200 cursor-pointer ${chartViewMode === "base"
                          ? "bg-blue-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                          }`}
                      >
                        Compare Entry Floor (Base)
                      </button>
                      <button
                        onClick={() => setChartViewMode("top")}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all duration-200 cursor-pointer ${chartViewMode === "top"
                          ? "bg-blue-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                          }`}
                      >
                        Compare Flagship Ceiling (Top)
                      </button>
                      <button
                        onClick={() => setChartViewMode("avg")}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all duration-200 cursor-pointer ${chartViewMode === "avg"
                          ? "bg-blue-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                          }`}
                      >
                        Compare Fleet Average
                      </button>
                    </div>
                  </div>

                  {/* Chart Area - Expanded height for spacious Y-axis */}
                  <div key={chartViewMode} className="h-[380px] w-full pt-1 transition-opacity duration-300">
                    {chartViewMode === "band" ? (
                      <ResponsiveContainer key="container-band" width="100%" height="100%">
                        <ComposedChart
                          key="composed-band"
                          data={data.generational_timeline}
                          margin={{ top: 10, right: 30, left: 20, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis
                            dataKey="gen_label"
                            tickFormatter={(val: string) => (val ? val.replace(/^Current\s*\((.*)\)$/i, "$1").replace("2024-26", "2024-2026") : "")}
                            tick={{ fill: "#64748b", fontSize: 11, fontWeight: 600 }}
                            axisLine={{ stroke: "#cbd5e1" }}
                            padding={{ left: 40, right: 40 }}
                          />
                          <YAxis
                            unit="L"
                            domain={[0, "auto"]}
                            tick={{ fill: "#64748b", fontSize: 11 }}
                            axisLine={{ stroke: "#cbd5e1" }}
                            tickMargin={8}
                            width={55}
                          />
                          <Tooltip
                            formatter={(val: any, name: any) => [
                              `₹${Number(val).toFixed(2)} Lakh`,
                              name === "base_price"
                                ? "Base Variant"
                                : name === "avg_price"
                                  ? "Average Fleet Price"
                                  : name === "top_price"
                                    ? "Flagship Variant"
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
                          {/* Price Band Shading */}
                          <Area
                            type="monotone"
                            dataKey="top_price"
                            name="Price Ceiling"
                            fill="#9333ea"
                            fillOpacity={0.12}
                            stroke="#9333ea"
                            strokeWidth={2}
                            isAnimationActive={true}
                            animationDuration={800}
                            animationEasing="ease-out"
                          />
                          <Line
                            type="monotone"
                            dataKey="avg_price"
                            name="Fleet Average"
                            stroke="#f59e0b"
                            strokeWidth={2.5}
                            strokeDasharray="4 4"
                            dot={{ r: 4, fill: "#f59e0b" }}
                            isAnimationActive={true}
                            animationDuration={800}
                            animationEasing="ease-out"
                          />
                          <Area
                            type="monotone"
                            dataKey="base_price"
                            name="Entry Floor"
                            fill="#2563eb"
                            fillOpacity={0.2}
                            stroke="#2563eb"
                            strokeWidth={2.5}
                            dot={{ r: 4, fill: "#2563eb" }}
                            isAnimationActive={true}
                            animationDuration={800}
                            animationEasing="ease-out"
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    ) : (
                      <ResponsiveContainer key={`container-${chartViewMode}`} width="100%" height="100%">
                        <LineChart
                          key={`linechart-${chartViewMode}`}
                          data={multiBrandChartData}
                          margin={{ top: 10, right: 30, left: 20, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis
                            dataKey="label"
                            tick={{ fill: "#64748b", fontSize: 11, fontWeight: 600 }}
                            axisLine={{ stroke: "#cbd5e1" }}
                            padding={{ left: 0, right: 30 }}
                          />
                          <YAxis
                            unit="L"
                            domain={[0, "auto"]}
                            tick={{ fill: "#64748b", fontSize: 11 }}
                            axisLine={{ stroke: "#cbd5e1" }}
                            tickMargin={8}
                            width={55}
                          />
                          <Tooltip
                            formatter={(val: any, name: any) => {
                              if (val === null || val === undefined || Number(val) <= 0) return null;
                              return [`₹${Number(val).toFixed(2)} Lakh`, name];
                            }}
                            labelStyle={{ display: "none" }}
                            contentStyle={{
                              backgroundColor: "#ffffff",
                              borderRadius: "8px",
                              border: "1px solid #e2e8f0",
                              fontSize: "12px",
                              boxShadow: "0 4px 6px -1px rgba(0,0,0,0.1)",
                              padding: "6px 10px"
                            }}
                          />
                          <Legend
                            verticalAlign="top"
                            align="right"
                            iconType="circle"
                            wrapperStyle={{ fontSize: 11, paddingBottom: 10 }}
                          />
                          {/* Tata Line */}
                          <Line
                            type="monotone"
                            dataKey={chartViewMode === "base" ? "tata_base" : chartViewMode === "top" ? "tata_top" : "tata_avg"}
                            name={`Tata ${data.model_name}`}
                            stroke="#2563eb"
                            strokeWidth={3}
                            dot={(dotProps: any) => {
                              const { cx, cy, value } = dotProps;
                              if (value === null || value === undefined || Number(value) <= 0) return null;
                              return <circle key={`dot-tata-${cx}`} cx={cx} cy={cy} r={5} fill="#2563eb" />;
                            }}
                            connectNulls={true}
                            isAnimationActive={true}
                            animationDuration={800}
                            animationEasing="ease-out"
                          />
                          {/* Competitor Lines */}
                          {(data.competitor_timelines || []).map((comp) => {
                            const cleanKey = comp.model_name.replace(/[^a-zA-Z0-9]/g, "_");
                            const dataKey = `${cleanKey}_${chartViewMode === "base" ? "base" : chartViewMode === "top" ? "top" : "avg"}`;
                            return (
                              <Line
                                key={`${comp.model_name}-${chartViewMode}`}
                                type="monotone"
                                dataKey={dataKey}
                                name={`${comp.model_name} (${comp.company_name})`}
                                stroke={comp.color}
                                strokeWidth={2}
                                strokeDasharray="4 3"
                                dot={(dotProps: any) => {
                                  const { cx, cy, value } = dotProps;
                                  if (value === null || value === undefined || Number(value) <= 0) return null;
                                  return <circle key={`dot-${cleanKey}-${cx}`} cx={cx} cy={cy} r={4} fill={comp.color} />;
                                }}
                                connectNulls={true}
                                isAnimationActive={true}
                                animationDuration={800}
                                animationEasing="ease-out"
                              />
                            );
                          })}
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>

                  {/* Generational Breakdown Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:flex lg:flex-row gap-2 pt-2 border-t border-slate-100">
                    {data.generational_timeline.map((gen) => (
                      <div
                        key={gen.gen_label}
                        className={`flex-1 min-w-0 p-2.5 rounded-lg border text-xs ${gen.is_current ? "bg-blue-50/50 border-blue-200" : "bg-slate-50/60 border-slate-200"
                          }`}
                      >
                        <div className="flex items-center justify-between mb-1.5 gap-1">
                          <span
                            className="font-bold text-slate-800 text-xs truncate"
                            title={gen.is_current && gen.year_range ? gen.year_range : gen.gen_label}
                          >
                            {gen.is_current && gen.year_range ? gen.year_range : gen.gen_label}
                          </span>
                          {gen.is_current && (
                            <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.2 rounded font-semibold whitespace-nowrap">
                              Current
                            </span>
                          )}
                        </div>
                        <div className="space-y-1 text-slate-600">
                          <div className="flex items-center justify-between gap-1.5 text-[11px]">
                            <span className="text-slate-500 whitespace-nowrap">Entry Base:</span>
                            <span className="font-bold text-blue-900 whitespace-nowrap">₹{gen.base_price}L</span>
                          </div>
                          <div className="flex items-center justify-between gap-1.5 text-[11px]">
                            <span className="text-slate-500 whitespace-nowrap">Top Trim:</span>
                            <span className="font-bold text-purple-900 whitespace-nowrap">₹{gen.top_price}L</span>
                          </div>
                          <div className="flex items-center justify-between gap-1.5 text-[11px]">
                            <span className="text-slate-500 whitespace-nowrap">Span Width:</span>
                            <span className="font-semibold text-slate-700 whitespace-nowrap">₹{gen.spread}L</span>
                          </div>
                          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-200/60 text-[10.5px]">
                            <span className="text-slate-500 whitespace-nowrap">Variants:</span>
                            <span className="font-semibold text-slate-800 whitespace-nowrap">{gen.variant_count} Trims</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. CURRENT SHOWROOM PRICE BAND SPECTRUM */}
              {activePricingCard === "spectrum" && data.price_spectrum && data.price_spectrum.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
                  <div className="border-b border-slate-100 pb-2.5">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                      <span>Current Showroom Price Band Spectrum ({currentYearRange} Lineup Comparison)</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Direct segment horizontal price bracket comparison: Ex-showroom base entry to flagship ceiling on a synchronized scale.
                    </p>
                  </div>

                  {/* Shared Scale Marker Axis */}
                  <div className="relative pt-1 pb-1">
                    <div className="flex justify-between text-[10px] font-semibold text-slate-400 mb-1 px-1">
                      <span>₹{spectrumBounds.minPrice}L</span>
                      <span>₹{((spectrumBounds.minPrice + spectrumBounds.maxPrice) / 2).toFixed(1)}L</span>
                      <span>₹{spectrumBounds.maxPrice}L</span>
                    </div>
                    <div className="w-full h-1 bg-slate-100 rounded-full" />
                  </div>

                  {/* Range Bars */}
                  <div className="space-y-2.5 pt-1">
                    {data.price_spectrum.map((item) => {
                      const leftPercent = Math.max(
                        0,
                        Math.min(100, ((item.base_price - spectrumBounds.minPrice) / spectrumBounds.range) * 100)
                      );
                      const widthPercent = Math.max(
                        3,
                        Math.min(100 - leftPercent, ((item.top_price - item.base_price) / spectrumBounds.range) * 100)
                      );

                      return (
                        <div
                          key={item.model_name}
                          className={`p-2.5 rounded-lg border transition-all ${item.is_tata
                            ? "bg-blue-50/40 border-blue-200 shadow-2xs"
                            : "bg-slate-50/50 border-slate-200 hover:bg-slate-50"
                            }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span
                                className={`text-xs font-bold ${item.is_tata ? "text-blue-950 font-extrabold" : "text-slate-900"
                                  }`}
                              >
                                {item.model_name}
                              </span>
                              <span className="text-[10.5px] text-slate-500 font-medium">({item.company_name})</span>
                              {item.is_tata && (
                                <span className="bg-blue-600 text-white text-[9.5px] font-bold px-1.5 py-0.2 rounded">
                                  OEM Target
                                </span>
                              )}
                              <span className="bg-slate-100 text-slate-700 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-slate-200">
                                {item.variant_count} Trims
                              </span>
                            </div>

                            <div className="flex items-center gap-2 text-xs flex-wrap">
                              <span className="font-extrabold text-slate-900">
                                ₹{item.base_price.toFixed(2)}L – ₹{item.top_price.toFixed(2)}L
                              </span>
                              <span className="text-[11px] text-slate-500 font-medium">
                                (Spread: ₹{item.price_spread.toFixed(2)}L)
                              </span>
                              {!item.is_tata && (
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${item.delta_vs_tata_base > 0.3
                                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                    : item.delta_vs_tata_base < -0.3
                                      ? "bg-rose-50 text-rose-800 border border-rose-200"
                                      : "bg-slate-100 text-slate-700 border border-slate-200"
                                    }`}
                                >
                                  {item.delta_vs_tata_base > 0.3
                                    ? `Tata -₹${item.delta_vs_tata_base.toFixed(2)}L Cheaper`
                                    : item.delta_vs_tata_base < -0.3
                                      ? `Tata +₹${Math.abs(item.delta_vs_tata_base).toFixed(2)}L Premium`
                                      : "Parity (±0.3L)"}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Visual Horizontal Span Bar */}
                          <div className="relative h-6 bg-slate-200/50 rounded-md overflow-hidden flex items-center">
                            <div
                              className="absolute h-4 rounded-sm flex items-center justify-between px-2 text-[9.5px] font-bold text-white transition-all duration-300 shadow-2xs"
                              style={{
                                left: `${leftPercent}%`,
                                width: `${widthPercent}%`,
                                backgroundColor: item.color
                              }}
                            >
                              <span className="drop-shadow-xs truncate">₹{item.base_price}L</span>
                              <span className="drop-shadow-xs truncate">₹{item.top_price}L</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 5. HISTORICAL ERA-BY-ERA COMPETITOR BENCHMARKING MATRIX - Commented out per requirement */}
              {/* {activePricingCard === "milestones" && historicalEras && historicalEras.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
                  <div className="border-b border-slate-100 pb-2.5">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-blue-600" />
                      <span>Historical Era Milestones & Launch Progression</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Segment comparison aligned by chronological launch, facelift, and current active showroom milestones across generations.
                    </p>
                  </div>

                  <div className={`grid grid-cols-1 ${historicalEras.length === 1 ? "md:grid-cols-1 max-w-xl" : historicalEras.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3"} gap-3`}>
                    {historicalEras.map((era) => {
                      const isCurrentEra = era.era_label.includes("Current") || era.era_label.includes("Phase 3");
                      return (
                        <div
                          key={era.era_label}
                          className={`rounded-xl p-3 flex flex-col justify-between ${
                            isCurrentEra
                              ? "bg-blue-50/40 border border-blue-200/90 shadow-2xs"
                              : "bg-slate-50/70 border border-slate-200"
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1 border-b border-slate-200 pb-2 mb-2.5">
                              <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                                <span
                                  className={`w-2 h-2 rounded-full inline-block ${
                                    isCurrentEra ? "bg-emerald-500 animate-pulse" : "bg-blue-600"
                                  }`}
                                />
                                {era.era_label}
                              </span>
                              <span className="text-[10px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                                {era.models.length} Models
                              </span>
                            </div>

                          <div className="space-y-2">
                            {era.models.map((m) => (
                              <div
                                key={`${m.model_name}-${m.gen_label}`}
                                className={`p-2 rounded-lg border text-xs transition-all ${m.is_tata ? "bg-blue-50/80 border-blue-200 shadow-2xs" : "bg-white border-slate-200"
                                  }`}
                              >
                                <div className="flex items-center justify-between mb-1 gap-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className="w-2 h-2 rounded-full flex-shrink-0"
                                      style={{ backgroundColor: m.color }}
                                    />
                                    <span
                                      className={`font-bold truncate ${m.is_tata ? "text-blue-950 font-extrabold" : "text-slate-900"
                                        }`}
                                    >
                                      {m.model_name}
                                    </span>
                                    <span className="bg-slate-100 text-slate-700 text-[10px] font-semibold px-1.5 py-0.2 rounded border border-slate-200/80 truncate">
                                      {m.gen_label}
                                    </span>
                                  </div>
                                  {m.is_tata && (
                                    <span className="bg-blue-600 text-white text-[9px] font-bold px-1.5 py-0.2 rounded flex-shrink-0">
                                      OEM
                                    </span>
                                  )}
                                </div>

                                <div className="grid grid-cols-3 gap-1 text-[10.5px] text-slate-600 pt-1 border-t border-slate-100">
                                  <div>
                                    <span className="text-[9.5px] text-slate-400 block uppercase">Base</span>
                                    <span className="font-extrabold text-blue-900">₹{m.base_price.toFixed(2)}L</span>
                                  </div>
                                  <div>
                                    <span className="text-[9.5px] text-slate-400 block uppercase">Top</span>
                                    <span className="font-extrabold text-purple-900">₹{m.top_price.toFixed(2)}L</span>
                                  </div>
                                  <div>
                                    <span className="text-[9.5px] text-slate-400 block uppercase">Fleet</span>
                                    <span className="font-semibold text-slate-800">{m.variant_count} Trims</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  </div>
                </div>
              )} */}
            </div>
          )}

          {/* TAB 2: VARIANT PRICE LADDER */}
          {activeTab === "ladder" && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
              {/* Single Unified Header Row: Title + Toggles in remaining space + Search + Total Trims */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pb-0.5">
                {/* 1. Title on Left */}
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <Layers className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <h3 className="text-sm font-bold text-slate-900 whitespace-nowrap">
                    Tata {data.model_name} Variant Ladder
                  </h3>
                </div>

                {/* 2. Toggles using the remaining space in the middle of the same line */}
                {vehicleType !== "EV" && (
                  <div className="flex items-center gap-3 flex-wrap min-w-0">
                    {/* Fuel Toggles: Petrol -> Diesel -> CNG (Clean dynamic buttons) */}
                    {tableFuelOptions.length > 0 && (
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
                          <Fuel className="w-3.5 h-3.5 text-blue-600" />
                          Fuel:
                        </span>
                        <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200/80 gap-1">
                          {tableFuelOptions.map((opt) => {
                            const isSelected = tableFuelFilter.toLowerCase() === opt.id.toLowerCase();
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleTableFuelSelect(opt.id)}
                                title={`${opt.label} (${opt.count} trims)`}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                                  isSelected
                                    ? "bg-blue-600 text-white shadow-2xs font-extrabold"
                                    : "bg-white text-slate-700 hover:bg-slate-50 shadow-2xs border border-slate-200/60"
                                }`}
                              >
                                <span>{opt.shortLabel}</span>
                                <span
                                  className={`text-[9.5px] ${
                                    isSelected ? "text-blue-100 font-extrabold" : "opacity-75"
                                  }`}
                                >
                                  ({opt.count})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Transmission Toggles: Manual -> AMT -> DCA (Clean dynamic buttons) */}
                    {tableTransOptions.length > 0 && (
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
                          <GitBranch className="w-3.5 h-3.5 text-blue-600" />
                          Trans:
                        </span>
                        <div className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-200/80 gap-1">
                          {tableTransOptions.map((opt) => {
                            const isSelected = tableTransFilter.toLowerCase() === opt.id.toLowerCase();
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleTableTransSelect(opt.id)}
                                title={`${opt.label} (${opt.count} trims)`}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer ${
                                  isSelected
                                    ? "bg-blue-600 text-white shadow-2xs font-extrabold"
                                    : "bg-white text-slate-700 hover:bg-slate-50 shadow-2xs border border-slate-200/60"
                                }`}
                              >
                                <span>{opt.shortLabel}</span>
                                <span
                                  className={`text-[9.5px] ${
                                    isSelected ? "text-blue-100 font-extrabold" : "opacity-75"
                                  }`}
                                >
                                  ({opt.count})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. Search Bar & Total Trims on Right */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className="relative w-[170px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search trim..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-7 pr-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  {/* Total Trims Display */}
                  <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200/80 whitespace-nowrap">
                    Total Trims :- <span className="text-blue-700 font-extrabold">{filteredVariants.length}</span>
                  </span>
                </div>
              </div>

              {/* Variant Table with Center-Aligned Headers/Cells & Equal Column Gap */}
              <div className="overflow-auto rounded-lg border border-slate-200 max-h-[520px]">
                <table className="w-full table-fixed border-collapse text-xs">
                  <colgroup>
                    <col className="w-[22%]" />
                    <col className="w-[13%]" />
                    <col className="w-[13%]" />
                    <col className="w-[13%]" />
                    <col className="w-[13%]" />
                    <col className="w-[13%]" />
                    <col className="w-[13%]" />
                  </colgroup>
                  <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-700 font-bold z-10">
                    <tr>
                      <th className="py-2.5 px-2 text-center align-middle font-bold">Variant Trim Name</th>
                      <th className="py-2.5 px-2 text-center align-middle font-bold">Powertrain</th>
                      <th className="py-2.5 px-2 text-center align-middle font-bold">Transmission</th>
                      <th className="py-2.5 px-2 text-center align-middle font-bold">Badge / Tag</th>
                      <th className="py-2.5 px-2 text-center align-middle font-bold">Feature Count</th>
                      <th className="py-2.5 px-2 text-center align-middle font-bold">Value Density</th>
                      <th className="py-2.5 px-2 text-center align-middle font-bold">Ex-Showroom Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredVariants.length > 0 ? (
                      filteredVariants.map((v) => (
                        <tr key={v.variant_id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-2 text-center align-middle font-semibold text-slate-900">
                            <div className="truncate px-1" title={v.variant_name}>
                              {v.variant_name}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center align-middle">
                            <div className="flex items-center justify-center">
                              <span
                                className="px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white shadow-2xs tracking-wide"
                                style={{ backgroundColor: FUEL_COLORS[v.fuel] || "#475569" }}
                              >
                                {v.fuel}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center align-middle font-medium text-slate-700">
                            <div className="flex items-center justify-center">
                              <span>{v.transmission}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center align-middle">
                            <div className="flex items-center justify-center">
                              {v.variant_tag && v.variant_tag !== "Not Available" && v.variant_tag !== "Standard" ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                  {v.variant_tag}
                                </span>
                              ) : (
                                <span className="text-slate-300 font-bold">—</span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center align-middle font-semibold text-slate-700">
                            <div className="flex items-center justify-center">
                              <span>{v.feature_count} features</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center align-middle">
                            <div className="flex items-center justify-center">
                              <span className="inline-block px-1.5 py-0.5 rounded font-bold text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200">
                                {v.value_score} feat/L
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center align-middle font-extrabold text-blue-900 text-[12.5px]">
                            <div className="flex items-center justify-center">
                              <span>₹{v.price_lakhs.toFixed(2)} Lakh</span>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-12 text-center align-middle text-slate-500 bg-slate-50/50">
                          <div className="max-w-xs mx-auto space-y-2 text-center">
                            <Filter className="w-8 h-8 mx-auto text-slate-300" />
                            <p className="font-bold text-slate-700 text-sm">No variant trims found</p>
                            <p className="text-xs text-slate-500">
                              No variants match the current filter or search criteria.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setTableFuelFilter("All");
                                setTableTransFilter("All");
                                setSearchQuery("");
                              }}
                              className="mt-2 px-3 py-1 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition shadow-2xs cursor-pointer"
                            >
                              Reset All Filters
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: COMPETITOR HEAD-TO-HEAD BENCHMARKING - Commented out per requirement */}
          {/* {activeTab === "benchmarking" && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                  Tata {data.model_name} vs Direct Segment Competitors — Price Matrix
                </h3>
                <p className="text-xs text-slate-500">
                  Head-to-head comparison of entry floor, mid-spec median, flagship ceiling, and net pricing delta.
                </p>
              </div>

              <div className="overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-center border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <tr>
                      <th className="py-2.5 px-3 text-left">Vehicle Model</th>
                      <th className="py-2.5 px-2">Brand / OEM</th>
                      <th className="py-2.5 px-2">Entry Floor (Base)</th>
                      <th className="py-2.5 px-2">Mid-Spec Trim</th>
                      <th className="py-2.5 px-2">Flagship (Top)</th>
                      <th className="py-2.5 px-2">Price Spread</th>
                      <th className="py-2.5 px-2">Variants</th>
                      <th className="py-2.5 px-2">Advantage vs Tata Base</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    <tr className="bg-blue-50/60 font-bold border-y-2 border-blue-300">
                      <td className="py-2.5 px-3 text-left text-blue-950 font-extrabold flex items-center gap-1.5">
                        <Car className="w-3.5 h-3.5 text-blue-700" />
                        Tata {data.model_name} (OEM Target)
                      </td>
                      <td className="py-2.5 px-2 text-blue-900">TATA MOTORS</td>
                      <td className="py-2.5 px-2 text-blue-950 font-extrabold">₹{data.kpis.current_base_price.toFixed(2)}L</td>
                      <td className="py-2.5 px-2 text-blue-900">
                        ₹{(data.variant_ladder[Math.floor(data.variant_ladder.length / 2)]?.price_lakhs || 0).toFixed(2)}L
                      </td>
                      <td className="py-2.5 px-2 text-purple-950 font-extrabold">₹{data.kpis.current_top_price.toFixed(2)}L</td>
                      <td className="py-2.5 px-2 text-slate-700">₹{data.kpis.price_band_width.toFixed(2)}L</td>
                      <td className="py-2.5 px-2">{data.kpis.total_variants} Trims</td>
                      <td className="py-2.5 px-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                          Baseline OEM
                        </span>
                      </td>
                    </tr>

                    {data.competitor_benchmarks.map((comp) => {
                      const delta = comp.delta_vs_tata_base;
                      return (
                        <tr key={comp.model_name} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2 px-3 text-left font-semibold text-slate-900">{comp.model_name}</td>
                          <td className="py-2 px-2 text-slate-600">{comp.company_name}</td>
                          <td className="py-2 px-2 font-bold text-slate-900">₹{comp.base_price.toFixed(2)}L</td>
                          <td className="py-2 px-2 text-slate-700">₹{comp.mid_price.toFixed(2)}L</td>
                          <td className="py-2 px-2 font-bold text-purple-900">₹{comp.top_price.toFixed(2)}L</td>
                          <td className="py-2 px-2 text-slate-600">₹{comp.price_spread.toFixed(2)}L</td>
                          <td className="py-2 px-2 text-slate-600">{comp.variant_count}</td>
                          <td className="py-2 px-2">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${delta > 0.3
                                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                : delta < -0.3
                                  ? "bg-rose-50 text-rose-800 border border-rose-200"
                                  : "bg-slate-100 text-slate-700 border border-slate-200"
                                }`}
                            >
                              {delta > 0.3
                                ? `Tata -₹${delta.toFixed(2)}L Cheaper`
                                : delta < -0.3
                                  ? `Tata +₹${Math.abs(delta).toFixed(2)}L Premium`
                                  : "Parity (±0.3L)"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}

                    <tr className="bg-slate-100 font-bold border-t-2 border-slate-300">
                      <td className="py-2.5 px-3 text-left text-slate-800 font-extrabold">Peer Competitor Average</td>
                      <td className="py-2.5 px-2 text-slate-500">—</td>
                      <td className="py-2.5 px-2 font-extrabold text-slate-900">
                        ₹{data.peer_averages.base_price.toFixed(2)}L
                      </td>
                      <td className="py-2.5 px-2 text-slate-600">—</td>
                      <td className="py-2.5 px-2 font-extrabold text-purple-900">
                        ₹{data.peer_averages.top_price.toFixed(2)}L
                      </td>
                      <td className="py-2.5 px-2 text-slate-700">
                        ₹{(data.peer_averages.top_price - data.peer_averages.base_price).toFixed(2)}L
                      </td>
                      <td className="py-2.5 px-2 text-slate-500">—</td>
                      <td className="py-2.5 px-2">
                        <span className="font-extrabold text-blue-900">
                          {data.kpis.base_price_advantage > 0
                            ? `Tata ₹${data.kpis.base_price_advantage.toFixed(2)}L Lower`
                            : data.kpis.base_price_advantage < 0
                              ? `Tata ₹${Math.abs(data.kpis.base_price_advantage).toFixed(2)}L Higher`
                              : "At Par"}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )} */}

          {/* TAB 4: FEATURE-VALUE MAP */}
          {activeTab === "valuemap" && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 sm:p-4 shadow-2xs space-y-3.5">
              {/* Header Title & Subtitle */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2 border-b border-slate-100">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-blue-600 flex-shrink-0" />
                    <span>Price vs Feature Count Density Analysis</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/60">
                      Tata {data.model_name} vs Competitors
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Value efficiency metric: <strong>Feature Count per Lakh</strong> across showroom variants. Higher score represents greater consumer value proposition.
                  </p>
                </div>

                {/* View Mode Switcher */}
                <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 gap-1 flex-shrink-0 self-start lg:self-auto">
                  <button
                    onClick={() => setValueMapView("trim_battle")}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                      valueMapView === "trim_battle"
                        ? "bg-blue-600 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>Key Trim Battle</span>
                  </button>
                  <button
                    onClick={() => setValueMapView("model_avg")}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                      valueMapView === "model_avg"
                        ? "bg-blue-600 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Model Benchmark</span>
                  </button>
                  <button
                    onClick={() => setValueMapView("brand_deepdive")}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                      valueMapView === "brand_deepdive"
                        ? "bg-blue-600 text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Variant Deep-Dive</span>
                  </button>
                </div>
              </div>

              {/* 1. SEGMENT HEAD-TO-HEAD VALUE CARDS */}
              {data.value_benchmarks && data.value_benchmarks.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wide flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-blue-600" />
                      Segment Lineup Value Density Overview
                    </span>
                    <span className="text-[10.5px] text-slate-400">
                      Click any card to inspect its variant ladder
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2">
                    {data.value_benchmarks.map((b) => {
                      const isSelected =
                        (b.is_tata && selectedBrandModel === "TATA") ||
                        (!b.is_tata && selectedBrandModel.toLowerCase() === b.model_name.toLowerCase());
                      return (
                        <div
                          key={b.model_name}
                          onClick={() => {
                            setSelectedBrandModel(b.is_tata ? "TATA" : b.model_name);
                            setValueMapView("brand_deepdive");
                          }}
                          className={`p-2.5 rounded-xl border transition-all cursor-pointer shadow-2xs flex flex-col justify-between ${
                            b.is_tata
                              ? isSelected && valueMapView === "brand_deepdive"
                                ? "bg-blue-50/80 border-blue-500 ring-2 ring-blue-400/40"
                                : "bg-blue-50/40 border-blue-300 hover:border-blue-500 hover:shadow-xs"
                              : isSelected && valueMapView === "brand_deepdive"
                                ? "bg-slate-50 border-slate-500 ring-2 ring-slate-400/40"
                                : "bg-white border-slate-200 hover:border-slate-300 hover:shadow-xs"
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1 mb-1.5">
                              <span className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                                {!b.is_tata && (
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: b.color }}
                                  />
                                )}
                                {b.is_tata ? `Tata ${b.model_name}` : `${b.company_name} ${b.model_name}`}
                              </span>
                              {b.is_tata ? (
                                <span className="bg-blue-600 text-white text-[9px] font-bold px-1.5 py-0.2 rounded whitespace-nowrap">
                                  OEM Target
                                </span>
                              ) : (
                                <span className="bg-slate-100 text-slate-600 text-[9px] font-semibold px-1.5 py-0.2 rounded border border-slate-200 whitespace-nowrap">
                                  Rival
                                </span>
                              )}
                            </div>

                            {/* Key Metrics: Entry, Mid, Top */}
                            <div className="space-y-1 text-[11px]">
                              <div className="flex items-center justify-between text-slate-600">
                                <span>Entry Floor:</span>
                                <div>
                                  <span className="font-extrabold" style={{ color: b.color || (b.is_tata ? "#2563eb" : "#0f172a") }}>
                                    {b.base_value_score ? `${b.base_value_score} feat/L` : "—"}
                                  </span>
                                  <span className="font-normal text-slate-500 text-[9.5px] ml-1">(₹{b.base_price}L)</span>
                                </div>
                              </div>
                              <div className="flex items-center justify-between text-slate-600">
                                <span>Core Mid:</span>
                                <div>
                                  <span className="font-semibold" style={{ color: b.color || (b.is_tata ? "#2563eb" : "#1e293b") }}>
                                    {b.mid_value_score ? `${b.mid_value_score} feat/L` : "—"}
                                  </span>
                                  <span className="font-normal text-slate-500 text-[9.5px] ml-1">(₹{b.mid_price}L)</span>
                                </div>
                              </div>
                              <div className="flex items-center justify-between text-slate-600">
                                <span>Flagship Top:</span>
                                <div>
                                  <span className="font-semibold" style={{ color: b.color || (b.is_tata ? "#2563eb" : "#1e293b") }}>
                                    {b.top_value_score ? `${b.top_value_score} feat/L` : "—"}
                                  </span>
                                  <span className="font-normal text-slate-500 text-[9.5px] ml-1">(₹{b.top_price}L)</span>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Lineup Average density badge */}
                          <div className="mt-2 pt-1.5 border-t border-slate-200/70 flex items-center justify-between">
                            <span className="text-[10px] text-slate-500 font-semibold uppercase">Lineup Avg</span>
                            <span
                              style={{
                                color: b.color || (b.is_tata ? "#2563eb" : "#1e293b"),
                                backgroundColor: `${b.color || (b.is_tata ? "#2563eb" : "#64748b")}18`,
                                borderColor: `${b.color || (b.is_tata ? "#2563eb" : "#64748b")}35`
                              }}
                              className="text-xs font-black px-2 py-0.5 rounded border"
                            >
                              {b.avg_value_score || 0} feat/L
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. CONTEXTUAL FILTER TOOLBAR FOR CURRENT CHART VIEW */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-100">
                {valueMapView === "trim_battle" && (
                  <>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-600 uppercase">Trim Tier:</span>
                      <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 gap-1">
                        <button
                          onClick={() => setSelectedTrimTier("base")}
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                            selectedTrimTier === "base"
                              ? "bg-blue-600 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Entry Base
                        </button>
                        <button
                          onClick={() => setSelectedTrimTier("mid")}
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                            selectedTrimTier === "mid"
                              ? "bg-blue-600 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Core Mid
                        </button>
                        <button
                          onClick={() => setSelectedTrimTier("top")}
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                            selectedTrimTier === "top"
                              ? "bg-blue-600 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Flagship Top
                        </button>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      Cross-brand comparison of equivalent showroom trims
                    </span>
                  </>
                )}

                {valueMapView === "model_avg" && (
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-semibold text-slate-700">
                      Segment Value Density Leaderboard (Higher is better)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Average feature count delivered per ₹1 Lakh across full lineup
                    </span>
                  </div>
                )}

                {valueMapView === "brand_deepdive" && (
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 w-full">
                    {/* Brand Model Toggles */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-slate-600 uppercase flex items-center gap-1">
                        <Car className="w-3.5 h-3.5 text-blue-600" />
                        Brand Model:
                      </span>
                      <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 gap-1 flex-wrap">
                        {data.value_benchmarks?.map((b) => {
                          const isSelected =
                            (b.is_tata && selectedBrandModel === "TATA") ||
                            (!b.is_tata && selectedBrandModel.toLowerCase() === b.model_name.toLowerCase());
                          return (
                            <button
                              key={b.model_name}
                              onClick={() => setSelectedBrandModel(b.is_tata ? "TATA" : b.model_name)}
                              className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                                isSelected
                                  ? "bg-blue-600 text-white shadow-2xs font-extrabold"
                                  : "text-slate-700 hover:text-slate-900 hover:bg-slate-200/60"
                              }`}
                            >
                              <span>{b.is_tata ? `Tata ${b.model_name}` : b.model_name}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Live Dynamic Counter Pill */}
                      <span className="text-[11px] font-semibold text-blue-900 bg-blue-50 border border-blue-200/70 px-2 py-0.5 rounded-md">
                        {valueMapScope === "all"
                          ? `Showing all ${valueMapVariants.length} trims`
                          : valueMapScope === "sample"
                            ? `Showing ${valueMapVariants.length} of ${activeBrandVariants.length} trims (Sampled)`
                            : `Showing ${valueMapVariants.length} of ${activeBrandVariants.length} trims (Entry Trims)`}
                      </span>
                    </div>

                    {/* Trims Scope Switcher */}
                    <div className="flex items-center gap-1.5 flex-shrink-0 self-start lg:self-auto">
                      <span className="text-[11px] font-semibold text-slate-500">Scope:</span>
                      <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 gap-1">
                        <button
                          onClick={() => setValueMapScope("sample")}
                          title="16 representative trims sampled evenly from base to top flagship"
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                            valueMapScope === "sample"
                              ? "bg-blue-600 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Key Sample (16)
                        </button>
                        <button
                          onClick={() => setValueMapScope("all")}
                          title={`Display all ${activeBrandVariants.length} showroom variants (with horizontal scroll)`}
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                            valueMapScope === "all"
                              ? "bg-blue-600 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          All Trims ({activeBrandVariants.length})
                        </button>
                        <button
                          onClick={() => setValueMapScope("entry")}
                          title="First 16 base entry variants"
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                            valueMapScope === "entry"
                              ? "bg-blue-600 text-white shadow-2xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Entry Trims
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. CHART VISUALIZATION */}
              <div key={`valuemap-container-${valueMapView}`} className="w-full pt-1 overflow-x-auto animate-fadeIn">
                <div
                  style={{
                    minWidth:
                      valueMapView === "brand_deepdive" && valueMapScope === "all" && valueMapVariants.length > 20
                        ? `${Math.max(900, valueMapVariants.length * 36)}px`
                        : "100%",
                    height: "340px"
                  }}
                >
                <ResponsiveContainer width="100%" height="100%">
                  {valueMapView === "trim_battle" ? (
                    <BarChart
                      data={trimBattleData}
                      margin={{ top: 15, right: 30, left: 20, bottom: 50 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="display_name"
                        tick={{ fill: "#64748b", fontSize: 10 }}
                        interval={0}
                        angle={-25}
                        textAnchor="end"
                        height={55}
                        padding={{ left: 20, right: 20 }}
                      />
                      <YAxis
                        domain={[0, "auto"]}
                        tick={{ fill: "#64748b", fontSize: 11 }}
                        unit=" feat/L"
                        tickMargin={8}
                        width={65}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload || !payload.length) return null;
                          const d = payload[0].payload;
                          return (
                            <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-md text-xs space-y-1">
                              <div className="font-extrabold text-slate-900 flex items-center justify-between gap-2">
                                <span>{d.variant}</span>
                                {d.is_tata && (
                                  <span className="bg-blue-600 text-white text-[9.5px] px-1.5 py-0.2 rounded">
                                    Tata OEM
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-600 font-semibold">{d.brand} {d.model}</div>
                              <div className="text-blue-600 font-bold">
                                Value Density: {Number(d.value_score).toFixed(1)} features per Lakh
                              </div>
                              <div className="text-slate-500 text-[11px] flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
                                <span>Ex-Showroom Price: <strong>₹{d.price_lakhs}L</strong></span>
                                <span>Features Count: <strong>{d.feature_count}</strong></span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar
                        key={`bar-battle-${valueMapView}`}
                        dataKey="value_score"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={true}
                        animationDuration={750}
                        animationEasing="ease-out"
                      >
                        {trimBattleData.map((entry, index) => (
                          <Cell
                            key={`battle-cell-${index}`}
                            fill={entry.color || (entry.is_tata ? "#2563eb" : "#ea580c")}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  ) : valueMapView === "model_avg" ? (
                    <BarChart
                      data={modelAvgData}
                      margin={{ top: 15, right: 30, left: 20, bottom: 40 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="model_name"
                        tick={{ fill: "#64748b", fontSize: 11, fontWeight: "bold" }}
                        interval={0}
                        height={45}
                        padding={{ left: 30, right: 30 }}
                      />
                      <YAxis
                        domain={[0, "auto"]}
                        tick={{ fill: "#64748b", fontSize: 11 }}
                        unit=" feat/L"
                        tickMargin={8}
                        width={65}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload || !payload.length) return null;
                          const d = payload[0].payload;
                          return (
                            <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-md text-xs space-y-1">
                              <div className="font-extrabold text-slate-900 flex items-center justify-between gap-2">
                                <span>{d.model_name}</span>
                                {d.is_tata && (
                                  <span className="bg-blue-600 text-white text-[9.5px] px-1.5 py-0.2 rounded">
                                    OEM Baseline
                                  </span>
                                )}
                              </div>
                              <div className="text-blue-600 font-bold">
                                Fleet Average Value: {Number(d.avg_value_score).toFixed(1)} feat/L
                              </div>
                              <div className="text-slate-500 text-[11px] flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
                                <span>Average Showroom Price: <strong>₹{d.avg_price}L</strong></span>
                                <span>Average Features Count: <strong>{d.avg_feature_count}</strong></span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar
                        key={`bar-avg-${valueMapView}`}
                        dataKey="avg_value_score"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={true}
                        animationDuration={750}
                        animationEasing="ease-out"
                      >
                        {modelAvgData.map((entry, index) => (
                          <Cell
                            key={`avg-cell-${index}`}
                            fill={entry.color || (entry.is_tata ? "#2563eb" : "#64748b")}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  ) : (
                    <BarChart
                      data={valueMapVariants}
                      margin={{ top: 15, right: 30, left: 20, bottom: 45 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="variant_name"
                        tick={{ fill: "#64748b", fontSize: 10 }}
                        interval={0}
                        angle={-25}
                        textAnchor="end"
                        height={50}
                        padding={{ left: 20, right: 20 }}
                      />
                      <YAxis
                        domain={[0, "auto"]}
                        tick={{ fill: "#64748b", fontSize: 11 }}
                        unit=" feat/L"
                        tickMargin={8}
                        width={65}
                      />
                      <Tooltip
                        formatter={(val: any, name: any, item: any) => [
                          `${Number(val).toFixed(1)} features per Lakh (₹${item.payload.price_lakhs}L, ${item.payload.feature_count} features)`,
                          "Value Density"
                        ]}
                        contentStyle={{
                          backgroundColor: "#ffffff",
                          borderRadius: "8px",
                          border: "1px solid #e2e8f0",
                          fontSize: "12px",
                          boxShadow: "0 2px 4px rgba(0,0,0,0.05)"
                        }}
                      />
                      <Bar
                        key={`bar-dive-${valueMapView}`}
                        dataKey="value_score"
                        fill="#3b82f6"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={true}
                        animationDuration={750}
                        animationEasing="ease-out"
                      >
                        {valueMapVariants.map((entry, index) => (
                          <Cell
                            key={`deepdive-cell-${index}`}
                            fill={entry.value_score >= 15 ? "#059669" : entry.value_score >= 12 ? "#2563eb" : "#9333ea"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  )}
                </ResponsiveContainer>
                </div>
              </div>

              {/* 4. LEGEND & VALUE BENCHMARK INTELLIGENCE FOOTER */}
              <div className="pt-2 border-t border-slate-100">
                {valueMapView === "trim_battle" ? (
                  <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                    <span className="font-semibold text-slate-600">Brand Legend:</span>
                    <div className="flex items-center gap-4 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <div className="w-3 h-3 bg-blue-600 rounded-sm" />
                        <span className="text-slate-700 font-bold">Tata Motors (Baseline)</span>
                      </div>
                      {data.competitor_benchmarks?.map((cb) => (
                        <div key={cb.model_name} className="flex items-center gap-1.5">
                          <div
                            className="w-3 h-3 rounded-sm"
                            style={{ backgroundColor: cb.color || "#64748b" }}
                          />
                          <span className="text-slate-700 font-medium">{cb.company_name} {cb.model_name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : valueMapView === "model_avg" ? (
                  <div className="flex items-center justify-center gap-6 text-xs text-slate-600 flex-wrap">
                    <span>
                      High value density indicates superior standard equipment delivered per unit of showroom price.
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-6 text-xs text-slate-600 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 bg-emerald-600 rounded-sm" />
                      <span className="text-slate-600 font-medium">Sweet Spot (≥15 features/Lakh)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 bg-blue-600 rounded-sm" />
                      <span className="text-slate-600 font-medium">Balanced Core (12-15 features/Lakh)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 bg-purple-600 rounded-sm" />
                      <span className="text-slate-600 font-medium">Premium Tech Focus (&lt;12 features/Lakh)</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ModelWisePricing;
