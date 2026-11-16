import React, { useState, useEffect, useMemo } from "react";
import {
  Car,
  Layers,
  TrendingUp,
  TrendingDown,
  Search,
  Calendar,
  ArrowRight,
  SlidersHorizontal,
  AlertCircle,
  Minus,
  X,
  Award,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  RefreshCw
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend
} from "recharts";

import { BASE_URL, cachedPost } from './BrandIntelligence';

const LINE_COLORS = [
  "#2563eb", // blue (Tata primary)
  "#ea580c", // orange (Rival 1)
  "#059669", // emerald (Rival 2)
  "#9333ea", // purple (Rival 3)
  "#e11d48", // rose (Rival 4)
  "#0891b2", // cyan
  "#d97706", // amber
  "#4f46e5"  // indigo
];

// Specific feature categories in alphabetical order
const ICE_CATEGORIES = [
  "ADAS Feature",
  "Advance Internet Feature",
  "Comfort & Convenience",
  "Dimensions & Capacity",
  "Engine & Transmission",
  "Entertainment & Communication",
  "Exterior",
  "Fuel & Performance",
  "Interior",
  "Safety",
  "Suspension, Steering & Brakes"
];

const EV_CATEGORIES = [
  "ADAS Feature",
  "Advance Internet Feature",
  "Charging",
  "Comfort & Convenience",
  "Dimensions & Capacity",
  "Engine & Transmission",
  "Entertainment & Communication",
  "Exterior",
  "Fuel & Performance",
  "Interior",
  "Safety",
  "Suspension, Steering & Brakes"
];

interface ModelMeta {
  model_name: string;
  company_name: string;
  segment_name: string;
  gen_count: number;
  total_variants: number;
  earliest_generation?: string;
  latest_generation?: string;
  available_categories?: string[];
}

interface GenerationMeta {
  gen_index: number;
  gen_label: string;
  display_title?: string;
  year_range: string;
  model_id: number;
  variant_count: number;
  min_price: number | null;
  max_price: number | null;
  is_live?: boolean;
}

interface CompetitorMeta {
  model_name: string;
  company_name: string;
  color: string;
  launch_year: number;
}

interface FeatureRecord {
  feature_name: string;
  category_name: string;
  spec_value?: string | null;
  rates_by_gen: { [genLabel: string]: number };
  floors_by_gen?: { [genLabel: string]: number | null };
  rate_base: number;
  rate_curr: number;
  delta_p: number;
  delta_total?: number;
  delta_recent?: number;
  peak_rate?: number;
  peak_gen?: string;
  superseded_by?: string | null;
  is_multi_gen?: boolean;
  floor_base: number | null;
  floor_curr: number | null;
  price_drop_pct: number | null;
  introduced_in?: string | null;
  lifecycle?: string;
  lifecycle_badge?: string;
  lifecycle_type?: string;
  momentum_score: number;
  is_strategic?: boolean;
  is_baseline?: boolean;
  peer_avg_rate?: number;
  peer_max_rate?: number;
  peer_min_rate?: number;
  delta_vs_peer_avg?: number;
  competitive_status?: "lead" | "lag" | "parity";
  feature_tier?: "standard" | "differentiating" | "emerging";
  competitor_rates?: {
    [rivalName: string]: {
      company_name: string;
      color: string;
      launch_year: number;
      current_rate: number;
      rates_by_gen: { [genLabel: string]: number };
      rates_by_year: { [year: string | number]: number };
    };
  };
  timeline_series?: {
    name: string;
    company: string;
    color: string;
    is_oem: boolean;
    launch_year?: number;
    data: { year: number; rate: number; gen_label: string; variant_count?: number }[];
  }[];
}

interface SCurveSeries {
  feature_id?: number;
  feature_name: string;
  spec_value?: string | null;
  data: { year: string | number; rate: number }[];
}

interface CompetitivePostureItem {
  feature: string;
  category?: string;
  tata: number;
  comp: number;
  comp_max?: number;
  delta: number;
  tier?: string;
}

interface ModelProgressionResponse {
  mode: string;
  model_name: string;
  company_name: string;
  segment_name: string;
  vehicle_type: string;
  is_single_gen?: boolean;
  single_gen_year_range?: string;
  generations: GenerationMeta[];
  active_years: (string | number)[];
  total_variants: number;
  available_categories?: string[];
  competitors?: CompetitorMeta[];
  timeline_years?: number[];
  tata_leads?: CompetitivePostureItem[];
  tata_gaps?: CompetitivePostureItem[];
  tata_parity?: CompetitivePostureItem[];
  kpi?: {
    top_megatrend?: any;
    top_democratization?: any;
    tata_posture?: {
      leads: CompetitivePostureItem[];
      gaps: CompetitivePostureItem[];
      lead_count: number;
      gap_count: number;
      parity_count?: number;
    };
    competitive_posture?: {
      leads: CompetitivePostureItem[];
      gaps: CompetitivePostureItem[];
      lead_count: number;
      gap_count: number;
      parity_count?: number;
    };
  };
  features: FeatureRecord[];
  s_curves: SCurveSeries[];
}

interface Props {
  vehicleType?: string;
}

const ModelWiseProgression: React.FC<Props> = ({ vehicleType = "ICE" }) => {
  // Tata Models & Categories
  const [tataModels, setTataModels] = useState<ModelMeta[]>([]);
  const [modelsLoading, setModelsLoading] = useState<boolean>(true);
  const [selectedModel, setSelectedModel] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [selectedFeature, setSelectedFeature] = useState<string>("");

  // Competitive filter state: 'all' | 'leads' | 'gaps' | 'parity'
  const [postureFilter, setPostureFilter] = useState<"all" | "leads" | "gaps" | "parity">("all");

  // Progression Data State
  const [data, setData] = useState<ModelProgressionResponse | null>(null);
  const [modelOverview, setModelOverview] = useState<ModelProgressionResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  // Table Filtering & Sorting
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortField, setSortField] = useState<string>("delta_vs_peer_avg");
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  // Active Categories based on vehicle type
  const categories = useMemo(() => {
    return vehicleType === "EV" ? EV_CATEGORIES : ICE_CATEGORIES;
  }, [vehicleType]);

  // Current selected model metadata
  const currentMeta = tataModels.find(
    (m) => m.model_name.toLowerCase() === selectedModel.toLowerCase()
  );

  // 1. Fetch Tata Models
  useEffect(() => {
    let isMounted = true;
    const fetchModels = async () => {
      setModelsLoading(true);
      try {
        const res = await cachedPost(`${BASE_URL}/feature-trends/models`, {
          company: "TATA",
          vehicle_type: vehicleType
        });
        if (res.data?.status === "success" && Array.isArray(res.data.models)) {
          const allTata: ModelMeta[] = res.data.models;
          const filtered = allTata
            .filter((m) =>
              vehicleType === "EV" ? m.model_name.endsWith(".ev") : !m.model_name.endsWith(".ev")
            )
            .sort((a, b) => a.model_name.localeCompare(b.model_name));

          if (isMounted) {
            setTataModels(filtered);
          }
        }
      } catch (err: any) {
        console.error("Failed to load Tata models:", err);
      } finally {
        if (isMounted) {
          setModelsLoading(false);
        }
      }
    };

    fetchModels();
    return () => {
      isMounted = false;
    };
  }, [vehicleType]);

  // Immediate state reset when vehicleType switches between ICE and EV
  useEffect(() => {
    setData(null);
    setModelOverview(null);
    setError("");
    setSelectedModel("");
    setSelectedCategory("");
    setSelectedFeature("");
    setPostureFilter("all");
  }, [vehicleType]);

  // 2. Fetch Model Overview for Generation Timeline whenever model changes
  useEffect(() => {
    let isMounted = true;
    if (!selectedModel) {
      setModelOverview(null);
      return;
    }
    if (vehicleType === "EV" && !selectedModel.endsWith(".ev")) return;
    if (vehicleType === "ICE" && selectedModel.endsWith(".ev")) return;

    const fetchOverview = async () => {
      try {
        const res = await cachedPost(`${BASE_URL}/feature-trends/model-data`, {
          model_name: selectedModel,
          company: "TATA",
          vehicle_type: vehicleType
        });
        if (
          isMounted &&
          res.data?.status === "success" &&
          res.data.data &&
          !res.data.data.error &&
          Array.isArray(res.data.data.generations)
        ) {
          setModelOverview(res.data.data);
        }
      } catch (err) {
        console.error("Failed to fetch model overview:", err);
      }
    };

    fetchOverview();
    return () => {
      isMounted = false;
    };
  }, [selectedModel, vehicleType]);

  // 3. Fetch Category Data when a category is selected
  useEffect(() => {
    let isMounted = true;
    if (!selectedModel || !selectedCategory) {
      setData(null);
      setLoading(false);
      return;
    }
    if (vehicleType === "EV" && !selectedModel.endsWith(".ev")) return;
    if (vehicleType === "ICE" && selectedModel.endsWith(".ev")) return;

    setLoading(true);
    setError("");

    const fetchData = async () => {
      try {
        const res = await cachedPost(`${BASE_URL}/feature-trends/model-data`, {
          model_name: selectedModel,
          company: "TATA",
          vehicle_type: vehicleType,
          category: selectedCategory
        });

        if (isMounted) {
          if (
            res.data?.status === "success" &&
            res.data.data &&
            !res.data.data.error &&
            Array.isArray(res.data.data.generations)
          ) {
            setData(res.data.data);
          } else {
            setError(
              res.data?.data?.error || res.data?.message || "Failed to load model progression data."
            );
          }
        }
      } catch (err: any) {
        if (isMounted) {
          setError(
            err.response?.data?.message ||
              err.message ||
              "Network error loading model progression trends."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchData();
    return () => {
      isMounted = false;
    };
  }, [selectedModel, selectedCategory, vehicleType]);

  // Reset selected feature when model, category, or vehicleType changes
  useEffect(() => {
    setSelectedFeature("");
    setPostureFilter("all");
  }, [selectedModel, selectedCategory, vehicleType]);

  // Unique available features for the currently loaded category
  const availableFeatures = useMemo(() => {
    if (!data?.features || !Array.isArray(data.features)) return [];
    const unique = Array.from(new Set(data.features.map((f) => f.feature_name)));
    return unique.sort((a, b) => a.localeCompare(b));
  }, [data?.features]);

  // Active generations (from category data or model overview)
  const activeGenerations = useMemo(() => {
    const list = data?.generations || modelOverview?.generations;
    return Array.isArray(list) ? list : [];
  }, [data?.generations, modelOverview?.generations]);

  // Active competitors list
  const competitorsList = useMemo(() => {
    return data?.competitors || [];
  }, [data?.competitors]);

  // Selected feature object with competitor timeline series
  const selectedFeatureObj = useMemo(() => {
    if (!selectedFeature.trim() || !data?.features) return null;
    return (
      data.features.find(
        (f) => f.feature_name.toLowerCase() === selectedFeature.trim().toLowerCase()
      ) || null
    );
  }, [selectedFeature, data?.features]);

  // Posture summary counts
  const postureStats = useMemo(() => {
    if (!data?.features) return { leads: 0, gaps: 0, parity: 0, total: 0 };
    let leads = 0;
    let gaps = 0;
    let parity = 0;

    data.features.forEach((f) => {
      if (f.competitive_status === "lead") leads++;
      else if (f.competitive_status === "lag") gaps++;
      else parity++;
    });

    return { leads, gaps, parity, total: data.features.length };
  }, [data?.features]);

  // Filtered & Sorted Features Table Data
  const filteredFeatures = useMemo(() => {
    if (!data?.features) return [];
    let list = [...data.features];

    // 1. Posture tab filter
    if (postureFilter === "leads") {
      list = list.filter((f) => f.competitive_status === "lead");
    } else if (postureFilter === "gaps") {
      list = list.filter((f) => f.competitive_status === "lag");
    } else if (postureFilter === "parity") {
      list = list.filter((f) => f.competitive_status === "parity");
    }

    // 2. Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (f) =>
          f.feature_name.toLowerCase().includes(q) ||
          (f.spec_value && f.spec_value.toLowerCase().includes(q)) ||
          (f.feature_tier && f.feature_tier.toLowerCase().includes(q))
      );
    }

    // 3. Sorting
    list.sort((a, b) => {
      let aVal: any = a[sortField as keyof FeatureRecord];
      let bVal: any = b[sortField as keyof FeatureRecord];

      if (sortField === "delta_vs_peer_avg") {
        aVal = a.delta_vs_peer_avg ?? 0;
        bVal = b.delta_vs_peer_avg ?? 0;
      } else if (sortField === "rate_curr") {
        aVal = a.rate_curr ?? 0;
        bVal = b.rate_curr ?? 0;
      } else if (sortField === "peer_avg_rate") {
        aVal = a.peer_avg_rate ?? 0;
        bVal = b.peer_avg_rate ?? 0;
      } else if (sortField.startsWith("comp_")) {
        const rivalName = sortField.replace("comp_", "");
        aVal = a.competitor_rates?.[rivalName]?.current_rate ?? 0;
        bVal = b.competitor_rates?.[rivalName]?.current_rate ?? 0;
      } else if (sortField.startsWith("gen_")) {
        const genLabel = sortField.replace("gen_", "");
        aVal = a.rates_by_gen?.[genLabel] ?? 0;
        bVal = b.rates_by_gen?.[genLabel] ?? 0;
      }

      if (typeof aVal === "string") {
        return sortAsc ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return sortAsc ? (aVal ?? 0) - (bVal ?? 0) : (bVal ?? 0) - (aVal ?? 0);
    });

    return list;
  }, [data?.features, postureFilter, searchQuery, sortField, sortAsc]);

  // Multi-brand timeline chart data for selected feature
  const isFeatureComparisonMode = Boolean(selectedFeature.trim() && selectedFeatureObj?.timeline_series);

  const timelineYears = useMemo(() => {
    if (!selectedFeatureObj?.timeline_series) return [];
    const yearsSet = new Set<number>();
    selectedFeatureObj.timeline_series.forEach((s) => {
      s.data.forEach((pt) => yearsSet.add(pt.year));
    });
    return Array.from(yearsSet).sort((a, b) => a - b);
  }, [selectedFeatureObj]);

  const formattedTimelineData = useMemo(() => {
    if (!isFeatureComparisonMode || !selectedFeatureObj?.timeline_series || timelineYears.length === 0) {
      return [];
    }
    return timelineYears.map((yr) => {
      const row: Record<string, any> = { year: yr, label: String(yr) };
      selectedFeatureObj.timeline_series!.forEach((series, sIdx) => {
        const exactPt = series.data.find((d) => d.year === yr);
        if (exactPt) {
          row[`series_${sIdx}`] = exactPt.rate;
        } else {
          // Carry forward latest prior rate or 0
          const pastPts = series.data.filter((d) => d.year <= yr);
          row[`series_${sIdx}`] = pastPts.length > 0 ? pastPts[pastPts.length - 1].rate : 0;
        }
      });
      return row;
    });
  }, [isFeatureComparisonMode, selectedFeatureObj, timelineYears]);

  // S-Curve series for category overview when no single feature is focused
  const activeChartSeries = useMemo(() => {
    if (isFeatureComparisonMode) return [];
    return data?.s_curves || [];
  }, [isFeatureComparisonMode, data?.s_curves]);

  const formattedSCurveData = useMemo(() => {
    if (
      isFeatureComparisonMode ||
      !activeChartSeries ||
      activeChartSeries.length === 0 ||
      !data?.generations ||
      !Array.isArray(data.generations) ||
      data.generations.length === 0
    )
      return [];
    return data.generations.map((g) => {
      const row: Record<string, any> = {
        label: g.gen_label,
        year: g.year_range
      };
      activeChartSeries.forEach((series, idx) => {
        const pt = series.data?.find(
          (d) => String(d.year) === String(g.year_range) || String(d.year) === String(g.gen_label)
        );
        row[`feature_${idx}`] = pt ? pt.rate : 0;
      });
      return row;
    });
  }, [isFeatureComparisonMode, activeChartSeries, data?.generations]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. SELECTION BAR (THREE CLEAN DROPDOWNS) */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex flex-wrap gap-3 items-center">
        {/* Dropdown 1: Tata Model */}
        <div className="flex-1 min-w-[170px]">
          <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
            <Car className="text-[14px] text-blue-600" />
            Select Tata Model
          </label>
          <select
            className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed"
            value={selectedModel}
            onChange={(e) => {
              setSelectedModel(e.target.value);
              setSelectedCategory("");
              setSelectedFeature("");
            }}
            disabled={modelsLoading}
          >
            {modelsLoading ? (
              <option>Loading models...</option>
            ) : tataModels.length === 0 ? (
              <option>No models available</option>
            ) : (
              <>
                <option value="">Choose a model</option>
                {tataModels.map((m) => {
                  const genCount = m.gen_count;
                  const genLabel = genCount != null ? ` (${genCount} Gen${genCount > 1 ? "s" : ""})` : "";
                  return (
                    <option key={m.model_name} value={m.model_name}>
                      Tata {m.model_name}{genLabel}
                    </option>
                  );
                })}
              </>
            )}
          </select>
        </div>

        {/* Dropdown 2: Feature Category */}
        <div className="flex-1 min-w-[140px]">
          <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
            <Layers className="text-[14px] text-blue-600" />
            Select Category
          </label>
          <select
            className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-[#f1f5f9]"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setSelectedFeature("");
            }}
            disabled={modelsLoading || !selectedModel}
          >
            {!selectedModel ? (
              <option value="">Select first the model</option>
            ) : categories.length === 0 ? (
              <option>No categories available</option>
            ) : (
              <>
                <option value="">Choose a category</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </>
            )}
          </select>
        </div>

        {/* Dropdown 3: Feature Focus (Optional) */}
        <div className="flex-1 min-w-[140px]">
          <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
            <SlidersHorizontal className="text-[14px] text-blue-600" />
            Feature Focus <span className="text-[10px] text-gray-400 font-normal lowercase">(optional)</span>
          </label>
          <select
            className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-[#f1f5f9]"
            value={selectedFeature}
            onChange={(e) => setSelectedFeature(e.target.value)}
            disabled={loading || !selectedModel || !selectedCategory || availableFeatures.length === 0}
          >
            {loading ? (
              <option>Loading features...</option>
            ) : !selectedModel ? (
              <option value="">Select first the model</option>
            ) : !selectedCategory ? (
              <option value="">Select first the category</option>
            ) : availableFeatures.length === 0 ? (
              <option>No features available</option>
            ) : (
              <>
                <option value="">All Features (Feature Trends Overview)</option>
                {availableFeatures.map((fName) => (
                  <option key={fName} value={fName}>
                    {fName}
                  </option>
                ))}
              </>
            )}
          </select>
        </div>
      </div>

      {/* 2. GENERATIONAL EVOLUTION TIMELINE BANNER */}
      {selectedModel && activeGenerations.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {data?.is_single_gen || modelOverview?.is_single_gen ? (
                  <>
                    Tata {selectedModel} — Single Generation Lifespan (
                    {data?.single_gen_year_range || modelOverview?.single_gen_year_range || `${activeGenerations[0].year_range}-${activeGenerations[activeGenerations.length - 1].year_range}`}
                    )
                  </>
                ) : (
                  <>
                    Tata {selectedModel} — Generational Evolution Timeline ({activeGenerations.length} Versions Recorded)
                  </>
                )}
              </span>
            </div>
            <span className="text-[10px] text-slate-500 font-medium">
              Lifespan:{" "}
              {data?.is_single_gen || modelOverview?.is_single_gen
                ? data?.single_gen_year_range || modelOverview?.single_gen_year_range || `${activeGenerations[0].year_range} - ${activeGenerations[activeGenerations.length - 1].year_range}`
                : `${activeGenerations[0].year_range} ➔ ${activeGenerations[activeGenerations.length - 1].year_range}`}
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {activeGenerations.map((gen, idx) => (
              <React.Fragment key={gen.gen_label}>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 min-w-[190px] flex-1 hover:border-blue-300 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      {gen.display_title || gen.gen_label}
                    </span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-blue-100 text-blue-800">
                      {gen.variant_count} Variants
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 flex items-center justify-between">
                    <span>Price Range:</span>
                    <span className="font-semibold text-slate-800">
                      {gen.min_price ? `₹${gen.min_price.toFixed(2)}L` : "—"} -{" "}
                      {gen.max_price ? `₹${gen.max_price.toFixed(2)}L` : "—"}
                    </span>
                  </div>
                </div>
                {idx < activeGenerations.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-blue-400 flex-shrink-0" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* 3. PLACEHOLDER MESSAGE: NO MODEL SELECTED */}
      {!selectedModel && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-2xs text-center space-y-3">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto border border-blue-100 shadow-2xs">
            <Car className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Select a Tata Model to Explore Feature Progression & Competitor Benchmark
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
            Please choose a vehicle from the <strong className="text-slate-700">Tata Model</strong> dropdown above (such as{" "}
            <strong className="text-slate-700">Nexon</strong>,{" "}
            <strong className="text-slate-700">Harrier</strong>,{" "}
            <strong className="text-slate-700">Safari</strong>,{" "}
            <strong className="text-slate-700">Punch</strong>,{" "}
            <strong className="text-slate-700">Altroz</strong>, or{" "}
            <strong className="text-slate-700">Tiago</strong>) to view its feature availability, competitive benchmarking against key rivals, and generational evolution.
          </p>
        </div>
      )}

      {/* 4. PLACEHOLDER MESSAGE: MODEL SELECTED BUT NO CATEGORY SELECTED */}
      {selectedModel && !selectedCategory && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-2xs text-center space-y-3">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto border border-blue-100 shadow-2xs">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Select a Feature Category for Tata {selectedModel}
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
            Please choose a specific feature category from the dropdown above (such as{" "}
            <strong className="text-slate-700">Safety</strong>,{" "}
            <strong className="text-slate-700">ADAS Feature</strong>,{" "}
            <strong className="text-slate-700">Entertainment & Communication</strong>, or{" "}
            <strong className="text-slate-700">Comfort & Convenience</strong>) to view head-to-head competitor comparisons and feature adoption matrices.
          </p>
        </div>
      )}

      {/* Loading & Error States */}
      {loading && (
        <div className="py-12 text-center text-slate-500 text-sm flex flex-col items-center justify-center gap-2">
          <div className="w-7 h-7 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="font-semibold text-slate-700">
            Analyzing {selectedCategory} trends & competitor benchmarks for Tata {selectedModel}...
          </p>
        </div>
      )}

      {error && !loading && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-xl text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold">Unable to calculate model feature progression</p>
            <p className="text-xs text-rose-600 mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* 5. MAIN CONTENT: CHARTS AND COMPETITIVE MATRIX */}
      {!loading && !error && selectedCategory && data && Array.isArray(data.generations) && data.generations.length > 0 && (
        <>
          {/* A. EXECUTIVE COMPETITIVE SCORECARD */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Total Features */}
            <button
              onClick={() => setPostureFilter("all")}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                postureFilter === "all"
                  ? "bg-blue-50/80 border-blue-500 shadow-xs ring-1 ring-blue-500"
                  : "bg-white border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px]">All Features</span>
                <SlidersHorizontal className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900">{postureStats.total}</div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Analyzed in {selectedCategory}
              </p>
            </button>

            {/* Tata Leadership Features */}
            <button
              onClick={() => setPostureFilter("leads")}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                postureFilter === "leads"
                  ? "bg-emerald-50/80 border-emerald-500 shadow-xs ring-1 ring-emerald-500"
                  : "bg-white border-slate-200 hover:border-emerald-300"
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px] text-emerald-700">Tata Advantage</span>
                <Award className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold text-emerald-700">{postureStats.leads}</div>
              <p className="text-[11px] text-emerald-600 mt-0.5">
                Tata leads peers by $\ge 5\%$
              </p>
            </button>

            {/* Competitive Gaps */}
            <button
              onClick={() => setPostureFilter("gaps")}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                postureFilter === "gaps"
                  ? "bg-rose-50/80 border-rose-500 shadow-xs ring-1 ring-rose-500"
                  : "bg-white border-slate-200 hover:border-rose-300"
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px] text-rose-700">Competitive Gaps</span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <div className="text-2xl font-bold text-rose-700">{postureStats.gaps}</div>
              <p className="text-[11px] text-rose-600 mt-0.5">
                Peers lead Tata by $\ge 5\%$
              </p>
            </button>

            {/* Parity & Standard Baseline */}
            <button
              onClick={() => setPostureFilter("parity")}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                postureFilter === "parity"
                  ? "bg-slate-100 border-slate-400 shadow-xs ring-1 ring-slate-400"
                  : "bg-white border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px] text-slate-700">Competitive Parity</span>
                <CheckCircle2 className="w-4 h-4 text-slate-600" />
              </div>
              <div className="text-2xl font-bold text-slate-800">{postureStats.parity}</div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Standard baseline or equal adoption
              </p>
            </button>
          </div>

          {/* B. GRAPH CARD: DUAL-MODE (MULTI-BRAND TIMELINE WHEN FEATURE IS SELECTED, S-CURVES OTHERWISE) */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex flex-col justify-between">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                  {isFeatureComparisonMode ? (
                    <>Head-to-Head Adoption Timeline: {selectedFeature}</>
                  ) : (
                    <>Feature Trend Analysis: Tata {data.model_name}</>
                  )}
                </h3>
                <p className="text-xs text-slate-500">
                  {isFeatureComparisonMode
                    ? `Chronological adoption trajectory comparing Tata ${data.model_name} against competitors (${competitorsList.map((c) => c.model_name).join(", ")}) across calendar years.`
                    : `Fastest-moving feature trajectories for Tata ${data.model_name}. Click any feature row below to see competitor comparisons.`}
                </p>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {isFeatureComparisonMode && (
                  <button
                    onClick={() => setSelectedFeature("")}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-300 px-2.5 py-1 rounded-lg hover:bg-blue-100 transition-colors cursor-pointer"
                    title="Return to Category Overview"
                  >
                    <RefreshCw className="w-3 h-3 text-blue-600" />
                    Reset to Feature Trends Overview
                  </button>
                )}
                <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded w-fit">
                  {selectedCategory}
                </span>
              </div>
            </div>

            <div className="w-full h-80 mt-1">
              {isFeatureComparisonMode ? (
                // MULTI-BRAND COMPARISON TIMELINE CHART
                formattedTimelineData.length > 0 && selectedFeatureObj?.timeline_series ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={300}>
                    <LineChart
                      data={formattedTimelineData}
                      margin={{ top: 10, right: 30, left: 6, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis
                        dataKey="label"
                        stroke="#94a3b8"
                        fontSize={11}
                        tickLine={false}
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
                          const sIdx = parseInt(String(name).replace("series_", ""), 10);
                          const series = selectedFeatureObj.timeline_series?.[sIdx];
                          const label = series ? `${series.name} (${series.company})` : name;
                          return [`${val}% Equipped`, label];
                        }}
                        labelFormatter={(label) => `Year: ${label}`}
                        contentStyle={{
                          backgroundColor: "#ffffff",
                          borderRadius: "8px",
                          border: "1px solid #e2e8f0",
                          fontSize: "11px"
                        }}
                      />
                      <Legend
                        formatter={(value) => {
                          const sIdx = parseInt(String(value).replace("series_", ""), 10);
                          const series = selectedFeatureObj.timeline_series?.[sIdx];
                          return (
                            <span className={`text-[11px] font-medium ${series?.is_oem ? "font-bold text-blue-700" : "text-slate-700"}`}>
                              {series ? `${series.name} (${series.company})` : value}
                            </span>
                          );
                        }}
                        wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }}
                      />
                      {selectedFeatureObj.timeline_series.map((series, idx) => (
                        <Line
                          key={series.name || idx}
                          type="monotone"
                          dataKey={`series_${idx}`}
                          name={`series_${idx}`}
                          stroke={series.is_oem ? "#2563eb" : series.color || LINE_COLORS[(idx + 1) % LINE_COLORS.length]}
                          strokeWidth={series.is_oem ? 3.5 : 2}
                          strokeDasharray={series.is_oem ? undefined : "4 2"}
                          dot={{ r: series.is_oem ? 5 : 3.5, strokeWidth: series.is_oem ? 2 : 1 }}
                          activeDot={{ r: 7 }}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg bg-slate-50 text-center text-slate-500">
                    <p className="text-sm font-semibold text-slate-700">No longitudinal competitor data available for this feature</p>
                    <p className="text-xs">Feature details are displayed in the comparison table below.</p>
                  </div>
                )
              ) : (
                // CATEGORY S-CURVES CHART
                formattedSCurveData.length > 0 && activeChartSeries.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={300}>
                    <LineChart
                      data={formattedSCurveData}
                      margin={{ top: 10, right: 25, left: 6, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis
                        dataKey="label"
                        stroke="#94a3b8"
                        fontSize={11}
                        tickLine={false}
                        padding={{ left: 60, right: 60 }}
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
                          const feat = activeChartSeries[idx];
                          const displayName = feat?.spec_value
                            ? `${feat.feature_name} (${feat.spec_value})`
                            : feat ? feat.feature_name : name;
                          return [`${val}% Availability`, displayName];
                        }}
                        labelFormatter={(label) => `Generation: ${label}`}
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
                          const feat = activeChartSeries[idx];
                          const displayName = feat?.spec_value
                            ? `${feat.feature_name} (${feat.spec_value})`
                            : feat ? feat.feature_name : value;
                          return (
                            <span className="text-[11px] font-medium text-slate-700">
                              {displayName}
                            </span>
                          );
                        }}
                        wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }}
                      />
                      {activeChartSeries.map((series, idx) => (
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
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg bg-slate-50 text-center text-slate-500">
                    <p className="text-sm font-semibold text-slate-700">No feature curve trajectories recorded</p>
                    <p className="text-xs">Feature details are available in the table below.</p>
                  </div>
                )
              )}
            </div>
          </div>

          {/* C. HEAD-TO-HEAD COMPARISON TABLE CARD */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                    Tata {data.model_name} vs Competitors — Feature Intelligence Matrix ({filteredFeatures.length} Feature{filteredFeatures.length === 1 ? "" : "s"})
                  </h3>
                  {selectedFeature && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-300 px-2 py-0.5 rounded-full">
                      Focused: {selectedFeature}
                      <button
                        onClick={() => setSelectedFeature("")}
                        className="ml-0.5 text-blue-600 hover:text-blue-950 font-bold cursor-pointer"
                        title="Show all features"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Head-to-head comparison of feature availability across Tata {data.model_name} and direct rivals. Click any row to view its timeline adoption chart above.
                </p>
              </div>

              {/* Search Bar */}
              <div className="relative min-w-[210px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search feature..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Table Container */}
            <div className="overflow-x-auto rounded-lg border border-slate-200 max-h-[550px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 z-10 text-slate-600 font-bold">
                  <tr>
                    <th
                      className="py-2.5 px-3 cursor-pointer hover:bg-slate-100 transition-colors min-w-[200px]"
                      onClick={() => handleSort("feature_name")}
                    >
                      Feature {sortField === "feature_name" && (sortAsc ? "↑" : "↓")}
                    </th>

                    <th className="py-2.5 px-2 text-center min-w-[100px]">Tier</th>

                    {/* TATA MODEL CURRENT AVAILABILITY */}
                    <th
                      className="py-2.5 px-2 text-center cursor-pointer hover:bg-blue-50 transition-colors min-w-[110px] bg-blue-50/50 text-blue-900 border-x border-blue-200"
                      onClick={() => handleSort("rate_curr")}
                    >
                      Tata {data.model_name} {sortField === "rate_curr" && (sortAsc ? "↑" : "↓")}
                    </th>

                    {/* COMPETITOR COLUMNS */}
                    {competitorsList.map((comp) => (
                      <th
                        key={comp.model_name}
                        className="py-2.5 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors min-w-[85px]"
                        onClick={() => handleSort(`comp_${comp.model_name}`)}
                        title={`${comp.model_name} (${comp.company_name})`}
                      >
                        {comp.model_name} {sortField === `comp_${comp.model_name}` && (sortAsc ? "↑" : "↓")}
                      </th>
                    ))}

                    {/* PEER BENCHMARK AVERAGE */}
                    <th
                      className="py-2.5 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors min-w-[85px]"
                      onClick={() => handleSort("peer_avg_rate")}
                    >
                      Peer Avg {sortField === "peer_avg_rate" && (sortAsc ? "↑" : "↓")}
                    </th>

                    {/* NET COMPETITIVE ADVANTAGE (DELTA) */}
                    <th
                      className="py-2.5 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors min-w-[110px]"
                      onClick={() => handleSort("delta_vs_peer_avg")}
                    >
                      Advantage (Δ) {sortField === "delta_vs_peer_avg" && (sortAsc ? "↑" : "↓")}
                    </th>

                    {/* STARTING PRICE FLOOR */}
                    <th
                      className="py-2.5 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors min-w-[85px]"
                      onClick={() => handleSort("floor_curr")}
                    >
                      Price Floor {sortField === "floor_curr" && (sortAsc ? "↑" : "↓")}
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredFeatures.length > 0 ? (
                    filteredFeatures.map((f) => {
                      const isSelected = selectedFeature.toLowerCase() === f.feature_name.toLowerCase();
                      const delta = f.delta_vs_peer_avg ?? 0;
                      const status = f.competitive_status || (delta >= 5 ? "lead" : delta <= -5 ? "lag" : "parity");

                      return (
                        <tr
                          key={f.feature_name}
                          onClick={() => setSelectedFeature(f.feature_name)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-blue-50/70 border-l-4 border-l-blue-600 font-semibold"
                              : "hover:bg-slate-50/80"
                          }`}
                        >
                          {/* Feature Name & Spec */}
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{f.feature_name}</span>
                              {f.spec_value && (
                                <span className="text-[10px] font-normal text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-md whitespace-nowrap">
                                  {f.spec_value}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Classification Tier */}
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                f.feature_tier === "standard" || f.is_baseline
                                  ? "bg-slate-100 text-slate-700 border-slate-300"
                                  : f.feature_tier === "differentiating"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-amber-50 text-amber-700 border-amber-200"
                              }`}
                            >
                              {f.feature_tier === "standard" || f.is_baseline
                                ? "Standard"
                                : f.feature_tier === "differentiating"
                                ? "Differentiating"
                                : "Emerging"}
                            </span>
                          </td>

                          {/* Tata Model Current Rate */}
                          <td className="py-2 px-2 text-center bg-blue-50/40 border-x border-blue-100">
                            <span
                              className={`inline-block px-2 py-0.5 rounded font-bold text-xs ${
                                f.rate_curr >= 80
                                  ? "text-blue-800 bg-blue-100"
                                  : f.rate_curr >= 40
                                  ? "text-blue-700 bg-blue-50"
                                  : f.rate_curr > 0
                                  ? "text-slate-700 bg-slate-100"
                                  : "text-slate-400"
                              }`}
                            >
                              {f.rate_curr > 0 ? `${f.rate_curr.toFixed(1)}%` : "0.0%"}
                            </span>
                          </td>

                          {/* Competitor Columns */}
                          {competitorsList.map((comp) => {
                            const compData = f.competitor_rates?.[comp.model_name];
                            const rate = compData?.current_rate;

                            return (
                              <td key={comp.model_name} className="py-2 px-2 text-center">
                                {rate !== undefined && rate > 0 ? (
                                  <span
                                    className={`inline-block px-1.5 py-0.5 rounded font-semibold text-xs ${
                                      rate >= 80
                                        ? "text-slate-800 bg-slate-100"
                                        : rate >= 40
                                        ? "text-slate-700 bg-slate-50"
                                        : "text-slate-600 bg-slate-50"
                                    }`}
                                  >
                                    {rate.toFixed(1)}%
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-medium">0.0%</span>
                                )}
                              </td>
                            );
                          })}

                          {/* Peer Average */}
                          <td className="py-2 px-2 text-center font-medium text-slate-700">
                            {f.peer_avg_rate !== undefined ? `${f.peer_avg_rate.toFixed(1)}%` : "—"}
                          </td>

                          {/* Net Advantage Delta */}
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-bold ${
                                status === "lead"
                                  ? "text-emerald-700 bg-emerald-50 border border-emerald-300"
                                  : status === "lag"
                                  ? "text-rose-700 bg-rose-50 border border-rose-300"
                                  : "text-slate-600 bg-slate-100 border border-slate-300"
                              }`}
                            >
                              {status === "lead" ? (
                                <>
                                  <TrendingUp className="w-3 h-3 text-emerald-600" />
                                  +{delta.toFixed(1)}% Lead
                                </>
                              ) : status === "lag" ? (
                                <>
                                  <TrendingDown className="w-3 h-3 text-rose-600" />
                                  {delta.toFixed(1)}% Gap
                                </>
                              ) : (
                                <>
                                  <Minus className="w-3 h-3 text-slate-400" />
                                  Parity
                                </>
                              )}
                            </span>
                          </td>

                          {/* Starting Price Floor */}
                          <td className="py-2 px-2 text-center font-semibold text-slate-700 whitespace-nowrap">
                            {f.floor_curr ? `₹${f.floor_curr.toFixed(2)}L` : "—"}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={competitorsList.length + 5}
                        className="py-8 text-center text-slate-400 italic"
                      >
                        No features matched your filters in {selectedCategory}.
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

export default ModelWiseProgression;
