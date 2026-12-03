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
  RefreshCw,
  BarChart3
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  Cell,
  ReferenceLine,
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

// Pure Consumer Feature Categories (Engineering Specs belong strictly in Technical Specifications)
const SPEC_CATEGORIES_TO_EXCLUDE = new Set([
  "dimensions & capacity",
  "dimensions & stance",
  "engine & transmission",
  "engine & powertrain",
  "fuel & performance",
  "suspension, steering & brakes",
  "wheels & tyres"
]);

const ICE_CATEGORIES = [
  "ADAS Feature",
  "Advance Internet Feature",
  "Comfort & Convenience",
  "Entertainment & Communication",
  "Exterior",
  "Interior",
  "Safety"
];

const EV_CATEGORIES = [
  "ADAS Feature",
  "Advance Internet Feature",
  "Charging",
  "Comfort & Convenience",
  "Entertainment & Communication",
  "Exterior",
  "Interior",
  "Safety"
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

interface AdoptionMilestoneItem {
  model_name: string;
  company_name: string;
  intro_year: number;
  intro_rate: number;
  is_oem: boolean;
}

const isConfirmedTataPhaseOut = (feature?: FeatureRecord | null): boolean =>
  Boolean((feature?.adoption_milestones?.tata_posture || feature?.tata_posture || "").startsWith("Phased Out"));

interface AdoptionMilestones {
  pioneer_model: string | null;
  pioneer_year: number | null;
  pioneer_is_tata: boolean;
  tata_intro_year: number | null;
  tata_intro_rate: number | null;
  tata_posture: string;
  timeline_order: AdoptionMilestoneItem[];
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
  floor_winner_curr?: string | null;
  is_competitor_floor?: boolean;
  tata_floor_curr?: number | null;
  price_drop_pct: number | null;
  introduced_in?: string | null;
  tata_intro_year?: number | null;
  tata_intro_rate?: number | null;
  pioneer_model?: string | null;
  pioneer_year?: number | null;
  pioneer_is_tata?: boolean;
  tata_posture?: string;
  adoption_milestones?: AdoptionMilestones;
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
  feature_tier?: "standard" | "differentiating" | "differentiator" | "emerging";
  competitor_rates?: {
    [rivalName: string]: {
      company_name: string;
      color: string;
      launch_year: number;
      current_rate: number;
      current_floor?: number | null;
      intro_year?: number | null;
      intro_rate?: number | null;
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
    intro_year?: number | null;
    intro_rate?: number | null;
    is_introduced?: boolean;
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

interface ModelSpecSummary {
  power?: string | null;
  max_power_num?: number | null;
  torque?: string | null;
  max_torque_num?: number | null;
  displacement?: string | null;
  ground_clearance?: string | null;
  ground_clearance_num?: number | null;
  boot_space?: string | null;
  boot_space_num?: number | null;
  wheelbase?: string | null;
  wheelbase_num?: number | null;
  length?: string | null;
  width?: string | null;
  height?: string | null;
  dimensions?: string | null;
  tyre_sizes?: string[];
  cylinders?: string | null;
  gearbox?: string[];
  gen_label?: string;
  year_range?: string;
  variant_count?: number;
  model_name?: string;
  company_name?: string;
  is_target?: boolean;
}

interface SpecChartPoint {
  model: string;
  company: string;
  value: number;
  is_target: boolean;
  display: string;
}

interface SpecItem {
  spec_key: string;
  spec_name: string;
  category: string;
  unit: string;
  higher_is_better: boolean | null;
  tata_value: string;
  tata_num: number | null;
  peer_avg: string;
  peer_avg_num: number | null;
  delta_vs_peer: string;
  delta_pct: string;
  delta_num: number | null;
  competitive_status: "lead" | "gap" | "parity";
  gen_values?: { [genLabel: string]: string };
  competitor_values?: { [rivalName: string]: string };
  chart_data?: SpecChartPoint[];
}

interface SpecStats {
  total: number;
  leads: number;
  gaps: number;
  parity: number;
}

interface ModelSpecifications {
  current_specs?: ModelSpecSummary;
  gen_evolution?: ModelSpecSummary[];
  competitor_benchmarks?: ModelSpecSummary[];
  spec_items?: SpecItem[];
  spec_stats?: SpecStats;
  competitors?: CompetitorMeta[];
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
  specifications?: ModelSpecifications;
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

const formatCarVariantLabel = (modelName: string | null | undefined, rawVariant: string | null | undefined) => {
  const cleanModel = (modelName || "").replace(/\s+/g, " ").trim();
  if (!rawVariant) return cleanModel;

  let variant = rawVariant.replace(/\s+/g, " ").trim();
  const brandPattern = "^(TATA|MARUTI\\s+SUZUKI|MARUTI|HYUNDAI|MAHINDRA|KIA|HONDA|TOYOTA|MG\\s+MOTOR|MG|RENAULT|NISSAN|SKODA|VOLKSWAGEN|CITROEN|BYD|BMW|MERCEDES(?:\\s|-)?BENZ)\\s+";

  variant = variant.replace(new RegExp(brandPattern, "i"), "").trim();
  variant = variant.replace(/\b\d{4}-\d{4}\b\s*/g, "").trim();

  const baseModel = cleanModel.replace(/\.ev$/i, "").trim();
  const forms = Array.from(new Set([
    cleanModel,
    baseModel,
    `${baseModel} EV`,
    `${baseModel}.EV`,
    `${baseModel}.ev`
  ].filter(Boolean))).sort((a, b) => b.length - a.length);

  for (let pass = 0; pass < 5; pass++) {
    variant = variant.replace(new RegExp(brandPattern, "i"), "").trim();
    variant = variant.replace(/^EV(?:\s+|[.-]+)/i, "").trim();

    let changed = false;
    for (const form of forms) {
      const pattern = form
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(/\\\s/g, "[\\s\\.\\-]+");
      const next = variant.replace(new RegExp(`^${pattern}(?:\\s+|[.\\-]+|$)`, "i"), "").trim();
      if (next !== variant) {
        variant = next;
        changed = true;
        break;
      }
    }
    if (!changed) break;
  }

  variant = variant.replace(/\b\d{4}-\d{4}\b\s*/g, "").trim();
  variant = variant.replace(/^EV(?:\s+|[.-]+)/i, "").trim();
  variant = variant.replace(/\s+/g, " ").trim();

  if (!variant) return cleanModel;
  return `${cleanModel} ${variant}`;
};

// Helper to determine segment-wide price floor and whether a competitor undercuts Tata
const getPriceFloorInfo = (f: FeatureRecord, targetModelName?: string) => {
  let floor = f.floor_curr;
  let winner = f.floor_winner_curr;
  let isCompCheaper = f.is_competitor_floor ?? false;
  const tataFloor = f.tata_floor_curr ?? null;

  // Resilient fallback if floor_winner_curr is missing or wasn't set by backend
  if ((winner === undefined || winner === null) && f.competitor_rates) {
    let bestRivalFloor: number | null = null;
    let bestRivalModel: string | null = null;

    Object.entries(f.competitor_rates).forEach(([rName, rData]) => {
      const rf = (rData as any).current_floor;
      const rate = rData.current_rate ?? 0;
      if (rf != null && rf > 0 && rate > 0) {
        if (bestRivalFloor === null || rf < bestRivalFloor) {
          bestRivalFloor = rf;
          bestRivalModel = (rData as any).current_variant || rName;
        }
      }
    });

    const tf = f.tata_floor_curr ?? (f.rate_curr > 0 ? f.floor_curr : null);
    if (bestRivalFloor !== null && (tf === null || bestRivalFloor < tf)) {
      floor = bestRivalFloor;
      winner = bestRivalModel;
      isCompCheaper = true;
    } else if (tf !== null) {
      floor = tf;
      winner = (f as any).floor_variant_curr || targetModelName || "";
      isCompCheaper = false;
    }
  }

  // Ensure winner always has a clear model label whenever floor is present
  if (!winner && floor != null) {
    winner = (f as any).floor_variant_curr || targetModelName || "";
    isCompCheaper = false;
  }

  // Normalize the final label in both normal and fallback response paths.
  if (winner) {
    const winnerModel = isCompCheaper
      ? (Object.entries(f.competitor_rates || {}).find(([rivalName, rival]) => {
          const rawVariant = (rival as any).current_variant;
          const winnerLower = winner.toLowerCase();
          return rawVariant === winner
            || winnerLower.includes(rivalName.toLowerCase())
            || (typeof rawVariant === "string" && winnerLower.includes(rawVariant.toLowerCase()));
        })?.[0] || targetModelName)
      : targetModelName;
    winner = formatCarVariantLabel(winnerModel, winner);
  }

  return {
    floor,
    winner,
    isCompCheaper,
    tataFloor
  };
};

const ModelWiseProgression: React.FC<Props> = ({ vehicleType = "ICE" }) => {
  // Tata Models & Categories
  const [tataModels, setTataModels] = useState<ModelMeta[]>([]);
  const [modelsLoading, setModelsLoading] = useState<boolean>(true);
  const [selectedModel, setSelectedModel] = useState<string>("");
  const [modelCategories, setModelCategories] = useState<string[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState<boolean>(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [selectedFeature, setSelectedFeature] = useState<string>("");

  // Feature Comparison Rival Isolation Filter
  const [isolatedRival, setIsolatedRival] = useState<string | null>(null);

  // Competitive filter state: 'all' | 'leads' | 'gaps' | 'parity'
  const [postureFilter, setPostureFilter] = useState<"all" | "leads" | "gaps" | "parity">("all");

  // View mode switcher: 'features' (Consumer Feature Trends) vs 'specs' (Technical Specifications)
  const [subTab, setSubTab] = useState<"features" | "specs">("features");

  // Progression Data State
  const [data, setData] = useState<ModelProgressionResponse | null>(null);
  const [modelOverview, setModelOverview] = useState<ModelProgressionResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  // Technical Specifications Data (available on model selection or full load)
  const activeSpecs = data?.specifications || modelOverview?.specifications;
  const latestGenYearMatch = String(data?.generations?.[data.generations.length - 1]?.year_range || "").match(/(\d{4})\s*$/);
  const latestGenYear = latestGenYearMatch ? Number(latestGenYearMatch[1]) : null;

  // Table Filtering & Sorting (Consumer Features)
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortField, setSortField] = useState<string>("delta_vs_peer_avg");
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  // Technical Specifications Tab State
  const [specCategoryFilter, setSpecCategoryFilter] = useState<string>("");
  const [specPostureFilter, setSpecPostureFilter] = useState<"all" | "leads" | "gaps" | "parity">("all");
  const [selectedSpecKey, setSelectedSpecKey] = useState<string>("ground_clearance");
  const [specSearchQuery, setSpecSearchQuery] = useState<string>("");
  const [specSortField, setSpecSortField] = useState<string>("delta_num");
  const [specSortAsc, setSpecSortAsc] = useState<boolean>(false);

  // Active Categories strictly derived for the selected model (only categories with actual equipment in this vehicle)
  const categories = useMemo(() => {
    if (modelCategories.length > 0) return modelCategories;
    if (modelOverview?.available_categories && modelOverview.available_categories.length > 0) {
      return modelOverview.available_categories.filter((c) => !SPEC_CATEGORIES_TO_EXCLUDE.has(c.toLowerCase()));
    }
    return [];
  }, [modelCategories, modelOverview?.available_categories]);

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
            .filter((m) => m.model_name.toUpperCase() !== "SAFARI STORME")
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
    setModelCategories([]);
    setSelectedCategory("");
    setSelectedFeature("");
    setPostureFilter("all");
    setSpecCategoryFilter("");
    setSpecPostureFilter("all");
    setSelectedSpecKey("ground_clearance");
    setSpecSearchQuery("");
  }, [vehicleType]);

  // Fetch applicable categories for the selected model
  useEffect(() => {
    let isMounted = true;
    if (!selectedModel) {
      setModelCategories([]);
      return;
    }
    const fetchCats = async () => {
      setCategoriesLoading(true);
      try {
        const res = await cachedPost(`${BASE_URL}/feature-trends/categories`, {
          model_name: selectedModel,
          company: "TATA",
          vehicle_type: vehicleType
        });
        if (isMounted && res.data?.status === "success" && Array.isArray(res.data.categories)) {
          const rawCats: string[] = res.data.categories;
          const cleanCats = rawCats.filter((c) => !SPEC_CATEGORIES_TO_EXCLUDE.has(c.toLowerCase()));
          setModelCategories(cleanCats);
        }
      } catch (err) {
        console.error("Failed to load model categories:", err);
      } finally {
        if (isMounted) setCategoriesLoading(false);
      }
    };
    fetchCats();
    return () => {
      isMounted = false;
    };
  }, [selectedModel, vehicleType]);

  // If selectedCategory is not among the active categories for the selected model, reset it
  useEffect(() => {
    if (selectedCategory && categories.length > 0 && !categories.includes(selectedCategory)) {
      setSelectedCategory("");
      setSelectedFeature("");
    }
  }, [categories, selectedCategory]);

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
    setIsolatedRival(null);
  }, [selectedModel, selectedCategory, vehicleType]);

  // Reset isolated rival when focused feature changes
  useEffect(() => {
    setIsolatedRival(null);
  }, [selectedFeature]);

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
      } else if (sortField === "floor_curr") {
        aVal = getPriceFloorInfo(a).floor ?? (sortAsc ? 9999 : -1);
        bVal = getPriceFloorInfo(b).floor ?? (sortAsc ? 9999 : -1);
      } else if (sortField === "market_debut") {
        aVal = a.tata_intro_year ?? a.pioneer_year ?? (sortAsc ? 9999 : -1);
        bVal = b.tata_intro_year ?? b.pioneer_year ?? (sortAsc ? 9999 : -1);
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

  // Active timeline series: exclude models that never introduced this feature (0% across all years),
  // filter by isolated rival (if any), and sort so competitors are drawn first and Tata is drawn LAST (on top)
  const activeTimelineSeries = useMemo(() => {
    if (!selectedFeatureObj?.timeline_series) return [];
    let series = selectedFeatureObj.timeline_series.filter((s) => {
      const hasNonZeroRate = Array.isArray(s.data) && s.data.some((pt) => pt.rate > 0);
      return hasNonZeroRate && s.intro_year !== null && s.intro_year !== undefined;
    });
    if (isolatedRival) {
      series = series.filter(
        (s) => s.is_oem || s.name.toLowerCase() === isolatedRival.toLowerCase()
      );
    }
    // Competitors first, Tata last so Tata SVG path renders on top
    const rivals = series.filter((s) => !s.is_oem);
    const oem = series.filter((s) => s.is_oem);
    return [...rivals, ...oem];
  }, [selectedFeatureObj?.timeline_series, isolatedRival]);

  const isolatedRivalHasNoData = useMemo(() => {
    if (!isolatedRival || !selectedFeatureObj?.timeline_series) return false;
    const match = selectedFeatureObj.timeline_series.find(
      (s) => s.name.toLowerCase() === isolatedRival.toLowerCase()
    );
    return !match || !match.intro_year || !match.data?.some((pt) => pt.rate > 0);
  }, [isolatedRival, selectedFeatureObj?.timeline_series]);

  // Dynamic timeline bounds & tick calculation:
  // Clean even-year calendar scale with a fixed gap of 2 (e.g. 2016, 2018, 2020, 2022, 2024, 2026).
  // Odd-year data points (e.g. 2017, 2019, 2021) sit smoothly in the middle between even tick marks.
  const { minTimelineYear, maxTimelineYear, timelineTicks, timelineYears } = useMemo(() => {
    if (!activeTimelineSeries || activeTimelineSeries.length === 0) {
      return { minTimelineYear: 2016, maxTimelineYear: 2026, timelineTicks: [2016, 2018, 2020, 2022, 2024, 2026], timelineYears: [] };
    }
    const yearsSet = new Set<number>();
    activeTimelineSeries.forEach((s) => {
      s.data.forEach((pt) => {
        if (pt.rate > 0) yearsSet.add(pt.year);
      });
    });
    const sortedDataYears = Array.from(yearsSet).sort((a, b) => a - b);
    if (sortedDataYears.length === 0) {
      return { minTimelineYear: 2020, maxTimelineYear: 2026, timelineTicks: [2020, 2022, 2024, 2026], timelineYears: [] };
    }

    const rawMin = sortedDataYears[0];
    const rawMax = Math.max(sortedDataYears[sortedDataYears.length - 1], 2026);

    // If earliest year is odd (e.g. 2017, 2019, 2021), start scale at previous even year (2016, 2018, 2020)
    const axisStart = rawMin % 2 !== 0 ? rawMin - 1 : rawMin;
    const axisEnd = rawMax % 2 !== 0 ? rawMax + 1 : rawMax;

    // Fixed gap of 2 even years across the entire timeline
    const ticks: number[] = [];
    for (let y = axisStart; y <= axisEnd; y += 2) {
      ticks.push(y);
    }

    return {
      minTimelineYear: axisStart - 2, // domain extends left for 0% anchor (no tick shown here)
      maxTimelineYear: axisEnd,
      timelineTicks: ticks,           // ticks still start at axisStart so no extra year label appears
      timelineYears: sortedDataYears
    };
  }, [activeTimelineSeries]);

  // Combine all active data years plus left-edge 0% origin anchor and 2026 anchor
  const chartYears = useMemo(() => {
    const set = new Set<number>(timelineYears);
    if (timelineYears.length > 0) {
      set.add(minTimelineYear); // origin anchor at 0%
      set.add(2026);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [timelineYears, minTimelineYear]);

  const formattedTimelineData = useMemo(() => {
    if (!isFeatureComparisonMode || !activeTimelineSeries || activeTimelineSeries.length === 0 || chartYears.length === 0) {
      return [];
    }
    return chartYears.map((yr) => {
      const row: Record<string, any> = { year: yr, label: String(yr) };
      activeTimelineSeries.forEach((series, sIdx) => {
        const introYr: number | null | undefined = series.intro_year;

        // If the feature was never introduced by this model, do not plot any points
        if (introYr === null || introYr === undefined) {
          row[`series_${sIdx}`] = null;
          row[`series_${sIdx}_isMilestone`] = false;
          row[`series_${sIdx}_gen`] = null;
          return;
        }

        // Origin anchor: 0% at minTimelineYear so the curve visually ramps up from the baseline
        if (yr === minTimelineYear) {
          row[`series_${sIdx}`] = 0.0;
          row[`series_${sIdx}_isMilestone`] = false;
          row[`series_${sIdx}_gen`] = null;
          return;
        }

        // Prior to market introduction, keep points null
        if (yr < introYr) {
          row[`series_${sIdx}`] = null;
          row[`series_${sIdx}_isMilestone`] = false;
          row[`series_${sIdx}_gen`] = null;
          return;
        }

        const exactPt = series.data.find((d) => d.year === yr);
        if (exactPt) {
          row[`series_${sIdx}`] = exactPt.rate;
          row[`series_${sIdx}_isMilestone`] = true;
          row[`series_${sIdx}_gen`] = exactPt.gen_label;
        } else {
          // Carry forward latest prior rate across generation lifecycles
          const pastPts = series.data.filter((d) => d.year <= yr);
          const lastPast = pastPts.length > 0 ? pastPts[pastPts.length - 1] : null;
          row[`series_${sIdx}`] = lastPast !== null ? lastPast.rate : null;
          row[`series_${sIdx}_isMilestone`] = false;
          row[`series_${sIdx}_gen`] = lastPast?.gen_label ?? null;
        }
      });
      return row;
    });
  }, [isFeatureComparisonMode, activeTimelineSeries, chartYears]);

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
        const val = pt && typeof pt.rate === "number" ? pt.rate : 0.0;
        row[`feature_${idx}`] = val;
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

  // --- Technical Specifications Data & Memos ---
  const specItems: SpecItem[] = useMemo(() => {
    return activeSpecs?.spec_items || [];
  }, [activeSpecs?.spec_items]);

  const specStats: SpecStats = useMemo(() => {
    const itemsToCount = specCategoryFilter
      ? specItems.filter((s) => s.category?.toLowerCase() === specCategoryFilter.toLowerCase())
      : specItems;

    if (!specCategoryFilter && activeSpecs?.spec_stats) {
      return activeSpecs.spec_stats;
    }

    return {
      total: itemsToCount.length,
      leads: itemsToCount.filter((s) => s.competitive_status === "lead").length,
      gaps: itemsToCount.filter((s) => s.competitive_status === "gap").length,
      parity: itemsToCount.filter((s) => s.competitive_status === "parity").length
    };
  }, [activeSpecs?.spec_stats, specItems, specCategoryFilter]);

  const specCompetitorsList = useMemo(() => {
    const rawList = (activeSpecs?.competitors && activeSpecs.competitors.length > 0)
      ? activeSpecs.competitors
      : competitorsList;
    const currentModelClean = (data?.model_name || selectedModel || "")
      .toUpperCase()
      .replace(/^TATA\s+/, "")
      .trim();
    return rawList.filter(
      (c) =>
        c.company_name?.toUpperCase() !== "TATA" &&
        c.model_name?.toUpperCase().replace(/^TATA\s+/, "").trim() !== currentModelClean
    );
  }, [activeSpecs?.competitors, competitorsList, data?.model_name, selectedModel]);

  const specCategories = useMemo(() => {
    const set = new Set<string>();
    specItems.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return Array.from(set);
  }, [specItems]);

  // Filtered spec items for Dropdown 3 and charts based on Dropdown 2 (specCategoryFilter)
  const availableSpecItems = useMemo(() => {
    if (!specCategoryFilter) return specItems;
    return specItems.filter((s) => s.category?.toLowerCase() === specCategoryFilter.toLowerCase());
  }, [specItems, specCategoryFilter]);

  const filteredSpecs = useMemo(() => {
    let list = specItems.filter((item) => {
      // 1. Category filter
      if (specCategoryFilter && item.category?.toLowerCase() !== specCategoryFilter.toLowerCase()) {
        return false;
      }

      // 2. Posture filter
      if (specPostureFilter === "leads" && item.competitive_status !== "lead") return false;
      if (specPostureFilter === "gaps" && item.competitive_status !== "gap") return false;
      if (specPostureFilter === "parity" && item.competitive_status !== "parity") return false;

      // 3. Search query filter
      if (specSearchQuery.trim()) {
        const q = specSearchQuery.toLowerCase().trim();
        const matchName = item.spec_name.toLowerCase().includes(q);
        const matchCat = item.category.toLowerCase().includes(q);
        const matchTata = item.tata_value.toLowerCase().includes(q);
        const matchRivals = Object.values(item.competitor_values || {}).some((v) =>
          v.toLowerCase().includes(q)
        );
        if (!matchName && !matchCat && !matchTata && !matchRivals) return false;
      }
      return true;
    });

    // 4. Sorting
    list.sort((a, b) => {
      let aVal: any = 0;
      let bVal: any = 0;

      if (specSortField === "spec_name") {
        return specSortAsc
          ? a.spec_name.localeCompare(b.spec_name)
          : b.spec_name.localeCompare(a.spec_name);
      } else if (specSortField === "category") {
        return specSortAsc
          ? a.category.localeCompare(b.category)
          : b.category.localeCompare(a.category);
      } else if (specSortField === "delta_num") {
        aVal = a.delta_num ?? (a.competitive_status === "lead" ? 9999 : a.competitive_status === "gap" ? -9999 : 0);
        bVal = b.delta_num ?? (b.competitive_status === "lead" ? 9999 : b.competitive_status === "gap" ? -9999 : 0);
      } else if (specSortField === "tata_num") {
        aVal = a.tata_num ?? 0;
        bVal = b.tata_num ?? 0;
      } else if (specSortField === "peer_avg_num") {
        aVal = a.peer_avg_num ?? 0;
        bVal = b.peer_avg_num ?? 0;
      }

      if (typeof aVal === "string") {
        return specSortAsc ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return specSortAsc ? (aVal ?? 0) - (bVal ?? 0) : (bVal ?? 0) - (aVal ?? 0);
    });

    return list;
  }, [specItems, specCategoryFilter, specPostureFilter, specSearchQuery, specSortField, specSortAsc]);

  const selectedSpec = useMemo(() => {
    // If a category filter is active, look within availableSpecItems first!
    if (specCategoryFilter && availableSpecItems.length > 0) {
      if (selectedSpecKey) {
        const foundInCat = availableSpecItems.find((s) => s.spec_key === selectedSpecKey);
        if (foundInCat) return foundInCat;
      }
      return availableSpecItems[0];
    }
    // If no category filter is active:
    if (selectedSpecKey) {
      const found = specItems.find((s) => s.spec_key === selectedSpecKey);
      if (found) return found;
    }
    return specItems.find((s) => s.spec_key === "ground_clearance") || specItems[0] || null;
  }, [specItems, availableSpecItems, selectedSpecKey, specCategoryFilter]);

  const handleSpecSort = (field: string) => {
    if (specSortField === field) {
      setSpecSortAsc(!specSortAsc);
    } else {
      setSpecSortField(field);
      setSpecSortAsc(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. SELECTION BAR (THREE CLEAN DROPDOWNS + SUBTAB TOGGLE) */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex flex-wrap items-end justify-between gap-3">
        {/* Left Side: Filter Dropdowns */}
        <div className="flex flex-wrap items-end gap-3 flex-1 min-w-0">
          {/* Dropdown 1: Tata Model */}
          <div className="w-full sm:w-[200px] md:w-[220px] lg:w-[240px] flex-shrink-0">
            <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
              <Car className="text-[14px] text-blue-600" />
              Select Tata Model
            </label>
            <select
              className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed"
              value={selectedModel}
              onChange={(e) => {
                setSelectedModel(e.target.value);
                setModelCategories([]);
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

          {/* Dropdown 2: Feature Category OR Specification Category */}
          <div className="w-full sm:w-[240px] md:w-[260px] lg:w-[280px] flex-shrink-0">
            <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
              <Layers className="text-[14px] text-blue-600" />
              {subTab === "features" ? "Select Category" : "Specification Category"}
            </label>
            {subTab === "features" ? (
              <select
                className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-[#f1f5f9]"
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setPostureFilter("all");
                  setSelectedFeature("");
                }}
                disabled={modelsLoading || categoriesLoading || !selectedModel}
              >
                {!selectedModel ? (
                  <option value="">Select first the model</option>
                ) : categoriesLoading ? (
                  <option value="">Loading categories...</option>
                ) : categories.length === 0 ? (
                  <option value="">No categories available for this vehicle</option>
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
            ) : (
              <select
                className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-[#f1f5f9]"
                value={specCategoryFilter}
                onChange={(e) => {
                  const newCat = e.target.value;
                  setSpecCategoryFilter(newCat);
                  setSpecPostureFilter("all");
                  if (newCat) {
                    const itemsInCat = specItems.filter((s) => s.category?.toLowerCase() === newCat.toLowerCase());
                    if (itemsInCat.length > 0) {
                      setSelectedSpecKey(itemsInCat[0].spec_key);
                    }
                  } else {
                    setSelectedSpecKey("ground_clearance");
                  }
                }}
                disabled={!selectedModel}
              >
                {!selectedModel ? (
                  <option value="">Select first the model</option>
                ) : (
                  <>
                    <option value="">All Metric Categories (Overview)</option>
                    {specCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </>
                )}
              </select>
            )}
          </div>

          {/* Dropdown 3: Feature Focus OR Specification Focus */}
          <div className="w-full sm:w-[240px] md:w-[260px] lg:w-[280px] flex-shrink-0">
            <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
              <SlidersHorizontal className="text-[14px] text-blue-600" />
              {subTab === "features" ? "Feature Focus" : "Specification Focus"} <span className="text-[10px] text-gray-400 font-normal lowercase">(optional)</span>
            </label>
            {subTab === "features" ? (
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
            ) : (
              <select
                className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-[#f1f5f9]"
                value={selectedSpecKey}
                onChange={(e) => setSelectedSpecKey(e.target.value)}
                disabled={!selectedModel || availableSpecItems.length === 0}
              >
                {!selectedModel ? (
                  <option value="">Select first the model</option>
                ) : availableSpecItems.length === 0 ? (
                  <option>No specifications in this category</option>
                ) : (
                  <>
                    {availableSpecItems.map((s) => (
                      <option key={s.spec_key} value={s.spec_key}>
                        {s.spec_name} ({s.tata_value})
                      </option>
                    ))}
                  </>
                )}
              </select>
            )}
          </div>
        </div>

        {/* Right Side: SubTab Toggle Switcher */}
        <div className="w-full sm:w-auto flex-shrink-0 sm:ml-auto">
          <label className="hidden sm:block text-[12px] font-semibold text-transparent mb-1 select-none pointer-events-none">
            View Mode
          </label>
          <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button
              onClick={() => setSubTab("features")}
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center justify-center whitespace-nowrap ${subTab === "features"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
                }`}
            >
              Consumer Feature Trends
            </button>
            <button
              onClick={() => setSubTab("specs")}
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center justify-center whitespace-nowrap ${subTab === "specs"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
                }`}
            >
              Technical Specifications
            </button>
          </div>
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
                : `${activeGenerations[0].year_range} to ${activeGenerations[activeGenerations.length - 1].year_range}`}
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
      {subTab === "features" && selectedModel && !selectedCategory && (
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
      {subTab === "features" && !loading && !error && selectedCategory && data && Array.isArray(data.generations) && data.generations.length > 0 && (
        <>
          {/* A. EXECUTIVE COMPETITIVE SCORECARD */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Total Features */}
            <button
              onClick={() => setPostureFilter("all")}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${postureFilter === "all"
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
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${postureFilter === "leads"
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
                Tata leads peers by ≥ 5%
              </p>
            </button>

            {/* Competitive Gaps */}
            <button
              onClick={() => setPostureFilter("gaps")}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${postureFilter === "gaps"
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
                Peers lead Tata by ≥ 5%
              </p>
            </button>

            {/* Parity & Standard Baseline */}
            <button
              onClick={() => setPostureFilter("parity")}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${postureFilter === "parity"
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

            {/* EXECUTIVE FEATURE MILESTONE & DEBUT BANNER */}
            {isFeatureComparisonMode && selectedFeatureObj?.adoption_milestones && (
              <div className="bg-gradient-to-r from-blue-50/90 via-indigo-50/40 to-slate-50 border border-blue-200/80 rounded-xl p-3 mb-3 shadow-2xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                        Feature Market Debut & Segment Posture:
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${selectedFeatureObj.adoption_milestones.pioneer_is_tata
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                        : selectedFeatureObj.adoption_milestones.tata_intro_year
                          ? "bg-blue-100 text-blue-800 border border-blue-300"
                          : "bg-amber-100 text-amber-800 border border-amber-300"
                        }`}>
                        <Award className="w-3.5 h-3.5" />
                        {selectedFeatureObj.adoption_milestones.tata_posture}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {selectedFeatureObj.adoption_milestones.pioneer_is_tata ? (
                        <>
                          Tata {data.model_name} pioneered this feature in the segment in <strong>{selectedFeatureObj.adoption_milestones.pioneer_year}</strong> with <strong>{selectedFeatureObj.adoption_milestones.tata_intro_rate?.toFixed(1)}%</strong> equipment rate.
                        </>
                      ) : selectedFeatureObj.adoption_milestones.pioneer_model ? (
                        <>
                          First introduced in segment by <strong>{selectedFeatureObj.adoption_milestones.pioneer_model}</strong> in <strong>{selectedFeatureObj.adoption_milestones.pioneer_year}</strong>.
                          {selectedFeatureObj.adoption_milestones.tata_intro_year ? (
                            selectedFeatureObj.rate_curr > 0 ? (
                              <> Tata {data.model_name} adopted it in <strong>{selectedFeatureObj.adoption_milestones.tata_intro_year}</strong>.</>
                            ) : isConfirmedTataPhaseOut(selectedFeatureObj) ? (
                              <> Tata {data.model_name} introduced it in <strong>{selectedFeatureObj.adoption_milestones.tata_intro_year}</strong>, and phased it out in <strong>{latestGenYear || "the current generation"}</strong>.</>
                            ) : (
                              <> Tata {data.model_name} introduced it in <strong>{selectedFeatureObj.adoption_milestones.tata_intro_year}</strong>.</>
                            )
                          ) : (
                            <> Currently not equipped on Tata {data.model_name}.</>
                          )}
                        </>
                      ) : (
                        <>Not yet introduced by any vehicle in this segment.</>
                      )}
                    </p>
                  </div>

                  {selectedFeatureObj.adoption_milestones.timeline_order && selectedFeatureObj.adoption_milestones.timeline_order.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap bg-white/90 border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-[11px]">
                      <span className="font-semibold text-slate-500 mr-0.5">Adoption Sequence:</span>
                      {selectedFeatureObj.adoption_milestones.timeline_order.map((m, mIdx) => (
                        <React.Fragment key={m.model_name}>
                          {mIdx > 0 && <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />}
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-semibold ${m.is_oem
                            ? "bg-blue-600 text-white shadow-2xs"
                            : mIdx === 0
                              ? "bg-amber-100 text-amber-900 border border-amber-300"
                              : "bg-slate-100 text-slate-700"
                            }`}>
                            {m.model_name} ({m.intro_year})
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* AT-A-GLANCE EXECUTIVE SNAPSHOT CARDS */}
            {isFeatureComparisonMode && selectedFeatureObj && (
              <div className="flex flex-wrap sm:flex-nowrap gap-2 mb-2 w-full">
                {/* Tata Card */}
                <button
                  onClick={() => setIsolatedRival(null)}
                  className={`py-1.5 px-2.5 rounded-lg border text-left transition-all cursor-pointer flex-1 min-w-[130px] sm:min-w-0 ${!isolatedRival
                    ? "bg-blue-50/80 border-blue-400 shadow-2xs ring-1 ring-blue-400"
                    : "bg-white border-blue-200 hover:border-blue-300 hover:bg-blue-50/30"
                    }`}
                  title="Click to show all rivals"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-blue-900 truncate">
                      Tata {data.model_name}
                    </span>
                    {selectedFeatureObj.adoption_milestones?.pioneer_is_tata && (
                      <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                        Pioneer
                      </span>
                    )}
                  </div>
                  <div className="text-base font-bold text-blue-700 my-0.5 leading-tight">
                    {(selectedFeatureObj.rate_curr ?? 0).toFixed(1)}%
                  </div>
                  <div className="text-[10px] text-blue-800 font-medium flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-2.5 h-2.5 text-blue-600" />
                      {selectedFeatureObj.tata_intro_year ? `Debut: ${selectedFeatureObj.tata_intro_year}` : "Unreleased"}
                    </span>
                    {!isolatedRival && (
                      <span className="text-[9px] font-medium text-blue-600">Active</span>
                    )}
                  </div>
                </button>

                {/* Competitor Cards */}
                {competitorsList.map((comp, cIdx) => {
                  const cData = selectedFeatureObj.competitor_rates?.[comp.model_name];
                  const rate = cData?.current_rate ?? 0;
                  const isIso = isolatedRival?.toLowerCase() === comp.model_name.toLowerCase();
                  const isPioneer = selectedFeatureObj.adoption_milestones?.pioneer_model?.toLowerCase() === comp.model_name.toLowerCase();
                  const compColor = comp.color || cData?.color || LINE_COLORS[(cIdx + 1) % LINE_COLORS.length] || "#ea580c";

                  return (
                    <button
                      key={comp.model_name}
                      onClick={() => setIsolatedRival(isIso ? null : comp.model_name)}
                      className={`py-1.5 px-2.5 rounded-lg border text-left transition-all cursor-pointer flex-1 min-w-[130px] sm:min-w-0 ${!isIso
                        ? "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70"
                        : "shadow-2xs"
                        }`}
                      style={
                        isIso
                          ? {
                            borderColor: compColor,
                            backgroundColor: `${compColor}14`,
                            boxShadow: `0 0 0 1px ${compColor}`
                          }
                          : undefined
                      }
                      title={isIso ? "Click to clear isolation" : `Click to isolate Tata vs ${comp.model_name}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-[11px] font-bold truncate ${!isIso ? "text-slate-800" : ""
                            }`}
                          style={isIso ? { color: compColor } : undefined}
                        >
                          {comp.model_name}
                        </span>
                        {isPioneer && (
                          <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
                            Pioneer
                          </span>
                        )}
                      </div>
                      <div
                        className={`text-base font-bold my-0.5 leading-tight ${!isIso ? (rate > 0 ? "text-slate-800" : "text-slate-400") : ""
                          }`}
                        style={isIso ? { color: compColor } : undefined}
                      >
                        {rate.toFixed(1)}%
                      </div>
                      <div className="text-[10px] font-medium flex items-center justify-between text-slate-500">
                        <span>{cData?.intro_year ? `Debut: ${cData.intro_year}` : "Unreleased"}</span>
                        {isIso && (
                          <span
                            className="text-[9px] font-bold underline cursor-pointer"
                            style={{ color: compColor }}
                          >
                            Clear
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* RIVAL FILTER CONTROLS */}
            {isFeatureComparisonMode && (
              <div className="flex items-center justify-between gap-2 flex-wrap text-xs border-b border-slate-100 pb-2 mb-2">
                <div>
                  {isolatedRivalHasNoData && isolatedRival && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                      {isolatedRival}: 0.0% (Unreleased) — not plotted on chart
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                  <span className="text-slate-400 text-[11px] font-medium mr-0.5">Filter Rival:</span>
                  <button
                    onClick={() => setIsolatedRival(null)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${!isolatedRival
                      ? "bg-blue-600 text-white font-semibold"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                  >
                    All Rivals
                  </button>
                  {competitorsList.map((comp) => (
                    <button
                      key={comp.model_name}
                      onClick={() => setIsolatedRival(comp.model_name)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${isolatedRival?.toLowerCase() === comp.model_name.toLowerCase()
                        ? "bg-blue-600 text-white font-semibold"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                    >
                      vs {comp.model_name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="w-full mt-1">
              {isFeatureComparisonMode ? (
                // MULTI-BRAND COMPARISON TIMELINE CHART (LONGITUDINAL)
                formattedTimelineData.length > 0 && activeTimelineSeries.length > 0 ? (
                  <div className="h-[380px]">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={300}>
                      <LineChart
                        data={formattedTimelineData}
                        margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis
                          dataKey="year"
                          type="number"
                          scale="linear"
                          domain={[minTimelineYear, maxTimelineYear]}
                          ticks={timelineTicks}
                          tickFormatter={(v) => String(v)}
                          stroke="#94a3b8"
                          fontSize={11}
                          tickLine={false}
                          padding={{ left: 0, right: 24 }}
                        />
                        <YAxis
                          stroke="#94a3b8"
                          fontSize={11}
                          width={52}
                          tickMargin={8}
                          tickFormatter={(v) => `${v}%`}
                          domain={[0, 100]}
                        />
                        <Tooltip
                          content={({ active, payload, label }) => {
                            if (!active || !payload || payload.length === 0 || !label) return null;
                            const numLabel = Number(label);
                            if (!Number.isInteger(numLabel)) return null;
                            return (
                              <div className="bg-white rounded-lg border border-slate-200 shadow-md p-2.5 text-[11px] min-w-[240px]">
                                <div className="font-bold text-slate-800 pb-1.5 mb-1.5 border-b border-slate-100 flex items-center justify-between">
                                  <span>Calendar Year: {label}</span>
                                  <span className="text-[10px] font-normal text-slate-500">Adoption Rate</span>
                                </div>
                                <div className="space-y-1.5">
                                  {payload.map((entry: any) => {
                                    const sIdx = parseInt(String(entry.dataKey).replace("series_", ""), 10);
                                    const series = activeTimelineSeries[sIdx];
                                    if (!series) return null;
                                    const val = entry.value;
                                    const isMilestone = entry.payload?.[`series_${sIdx}_isMilestone`];
                                    const genLabel = entry.payload?.[`series_${sIdx}_gen`];
                                    const color = series.is_oem ? "#2563eb" : series.color || LINE_COLORS[(sIdx + 1) % LINE_COLORS.length];

                                    const isPhasedOut = Boolean(
                                      series.is_oem &&
                                      isConfirmedTataPhaseOut(selectedFeatureObj) &&
                                      series.intro_year &&
                                      numLabel >= series.intro_year &&
                                      val !== null &&
                                      val !== undefined &&
                                      Number(val) === 0
                                    );

                                    if ((val === null || val === undefined || Number(val) <= 0) && !isPhasedOut) {
                                      return (
                                        <div key={entry.dataKey} className="flex items-center justify-between text-slate-400">
                                          <span className="flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-slate-300" />
                                            <span>{series.name}</span>
                                          </span>
                                          <span className="text-[10px]">
                                            {series.intro_year ? `Debut: ${series.intro_year}` : "Unreleased"}
                                          </span>
                                        </div>
                                      );
                                    }

                                    return (
                                      <div key={entry.dataKey} className="flex flex-col gap-0.5">
                                        <div className="flex items-center justify-between font-medium">
                                          <span className="flex items-center gap-1.5">
                                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                                            <span className={series.is_oem ? "font-bold text-blue-700" : "text-slate-800"}>
                                              {series.name} ({series.company})
                                            </span>
                                          </span>
                                          <span className={`font-bold ${isPhasedOut ? "text-amber-600" : "text-slate-900"}`}>
                                            {Number(val).toFixed(1)}%{isPhasedOut ? " (Phased Out)" : ""}
                                          </span>
                                        </div>
                                        {genLabel && (
                                          <div className="text-[10px] text-slate-500 pl-4 flex items-center gap-1.5">
                                            <span>{genLabel}</span>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          }}
                        />
                        <Legend
                          formatter={(value) => {
                            const sIdx = parseInt(String(value).replace("series_", ""), 10);
                            const series = activeTimelineSeries[sIdx];
                            return (
                              <span className={`text-[11px] font-medium ${series?.is_oem ? "font-bold text-blue-700" : "text-slate-700"}`}>
                                {series ? `${series.name} (${series.company})` : value}
                              </span>
                            );
                          }}
                          wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }}
                        />
                        {activeTimelineSeries.map((series, idx) => {
                          const lineColor = series.is_oem ? "#2563eb" : series.color || LINE_COLORS[(idx + 1) % LINE_COLORS.length];
                          return (
                            <Line
                              key={series.name || idx}
                              type="monotone"
                              dataKey={`series_${idx}`}
                              name={`series_${idx}`}
                              connectNulls={true}
                              stroke={lineColor}
                              strokeWidth={series.is_oem ? 3.8 : 2}
                              strokeDasharray={series.is_oem ? undefined : "5 3"}
                              dot={(dotProps: any) => {
                                const { cx, cy, value, payload } = dotProps;
                                if (value === null || value === undefined) return null;
                                const isMilestone = payload?.[`series_${idx}_isMilestone`];
                                if (!isMilestone) return null; // Draw markers ONLY at actual generation milestones
                                if (Number(value) <= 0 && (!series.intro_year || payload.year < series.intro_year)) return null;
                                return (
                                  <circle
                                    key={`dot-${idx}-${payload.year}`}
                                    cx={cx}
                                    cy={cy}
                                    r={series.is_oem ? 6 : 4.5}
                                    stroke="#ffffff"
                                    strokeWidth={series.is_oem ? 2.5 : 1.8}
                                    fill={lineColor}
                                  />
                                );
                              }}
                              activeDot={{ r: series.is_oem ? 8 : 6 }}
                            />
                          );
                        })}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex h-72 flex-col items-center justify-center gap-2 rounded-lg bg-slate-50 text-center text-slate-500">
                    <p className="text-sm font-semibold text-slate-700">No active adoption trajectory available for this feature</p>
                    <p className="text-xs">Selected models have 0.0% availability. Full breakdown is shown in the comparison table below.</p>
                  </div>
                )
              ) : (
                // CATEGORY S-CURVES CHART
                formattedSCurveData.length > 0 && activeChartSeries.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={300}>
                    <LineChart
                      data={formattedSCurveData}
                      margin={{ top: 10, right: 25, left: 16, bottom: 0 }}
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
                        width={52}
                        tickMargin={8}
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
                          if (val === null || val === undefined || Number(val) <= 0) {
                            return ["0.0% (Not Equipped)", displayName];
                          }
                          return [`${Number(val).toFixed(1)}% Availability`, displayName];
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
                          connectNulls={true}
                          stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                          strokeWidth={2.5}
                          dot={{ r: 4.5, strokeWidth: 1.5, stroke: "#ffffff", fill: LINE_COLORS[idx % LINE_COLORS.length] }}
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
            <div className="overflow-auto rounded-lg border border-slate-200 max-h-[550px] relative">
              <table className="w-full text-center border-collapse text-xs">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 z-20 text-slate-600 font-bold">
                  <tr>
                    <th
                      className="sticky top-0 left-0 z-30 bg-slate-100 py-2.5 px-3 text-center cursor-pointer hover:bg-slate-200 transition-colors min-w-[200px] border-r border-b border-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]"
                      onClick={() => handleSort("feature_name")}
                    >
                      Feature {sortField === "feature_name" && (sortAsc ? "↑" : "↓")}
                    </th>

                    <th className="py-2.5 px-2 text-center min-w-[100px]">Tier</th>

                    {/* MARKET DEBUT COLUMN */}
                    <th
                      className="py-2.5 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors min-w-[130px]"
                      onClick={() => handleSort("market_debut")}
                      title="When this feature was first introduced in segment and by Tata"
                    >
                      Market Debut {sortField === "market_debut" && (sortAsc ? "↑" : "↓")}
                    </th>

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
                      className="py-2.5 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors min-w-[130px]"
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
                          className={`cursor-pointer transition-colors group ${isSelected
                            ? "bg-blue-50/70 font-semibold"
                            : "hover:bg-slate-50/80"
                            }`}
                        >
                          {/* Feature Name & Spec */}
                          <td className={`sticky left-0 z-10 py-2.5 px-3 font-semibold text-center border-r border-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)] ${isSelected
                            ? "bg-blue-50 text-blue-900 border-l-4 border-l-blue-600"
                            : "bg-white group-hover:bg-slate-50 text-slate-900"
                            }`}>
                            <div className="flex flex-col items-center justify-center gap-0.5 text-center">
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
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${f.feature_tier === "standard"
                                ? "bg-slate-100 text-slate-700 border-slate-300"
                                : f.feature_tier === "differentiating" || f.feature_tier === "differentiator"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-amber-50 text-amber-700 border-amber-200"
                                }`}
                            >
                              {f.feature_tier === "standard"
                                ? "Standard"
                                : f.feature_tier === "differentiating" || f.feature_tier === "differentiator"
                                  ? "Differentiator"
                                  : "Emerging"}
                            </span>
                          </td>

                          {/* Market Debut / Segment Pioneer */}
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            <div className="flex flex-col items-center justify-center gap-0.5">
                              {f.pioneer_is_tata ? (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
                                  <Award className="w-3 h-3 text-emerald-600" />
                                  TATA Pioneer ({f.tata_intro_year || "Debut"})
                                </span>
                              ) : f.pioneer_model ? (
                                <>
                                  <span className="text-[11px] font-semibold text-slate-800">
                                    {f.pioneer_model.replace(/^(TATA|MARUTI SUZUKI|MARUTI|HYUNDAI|MAHINDRA|KIA|HONDA|TOYOTA|MG|RENAULT|NISSAN|SKODA|VOLKSWAGEN)\s+/i, "")} ({f.pioneer_year})
                                  </span>
                                  <span className="text-[10px] text-slate-500">
                                    {f.tata_intro_year
                                      ? (f.rate_curr === 0 && isConfirmedTataPhaseOut(f)
                                          ? (f.pioneer_model && !/^TATA\b/i.test(f.pioneer_model)
                                              ? `Tata: ${f.tata_intro_year} • Phased Out (${latestGenYear || f.tata_intro_year})`
                                              : `Tata: Phased Out (${latestGenYear || f.tata_intro_year})`)
                                          : `Tata: ${f.tata_intro_year}`)
                                      : "Tata: Unreleased"}
                                  </span>
                                </>
                              ) : (
                                <span className="text-slate-400 text-xs">—</span>
                              )}
                            </div>
                          </td>

                          {/* Tata Model Current Rate & Debut */}
                          <td className="py-2 px-2 text-center bg-blue-50/40 border-x border-blue-100">
                            <div className="flex flex-col items-center justify-center gap-0.5">
                              <span
                                className={`inline-block px-2 py-0.5 rounded font-bold text-xs ${f.rate_curr >= 80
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
                              {/* Below-value debut / status commented out for now per requirement
                              {f.rate_curr > 0 ? (
                                f.tata_intro_year ? (
                                  <span className="text-[10px] font-medium text-blue-700">
                                    Since {f.tata_intro_year}
                                  </span>
                                ) : null
                              ) : f.tata_intro_year ? (
                                <span
                                  className="text-[10px] font-medium text-slate-500"
                                  title={`Introduced in ${f.tata_intro_year}, phased out in current generation`}
                                >
                                  Phased Out
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400 font-normal">
                                  Unreleased
                                </span>
                              )}
                              */}
                            </div>
                          </td>

                          {/* Competitor Columns & Debuts */}
                          {competitorsList.map((comp) => {
                            const compData = f.competitor_rates?.[comp.model_name];
                            const rate = compData?.current_rate;
                            const introYr = compData?.intro_year;

                            return (
                              <td key={comp.model_name} className="py-2 px-2 text-center">
                                <div className="flex flex-col items-center justify-center gap-0.5">
                                  {rate !== undefined && rate > 0 ? (
                                    <span
                                      className={`inline-block px-1.5 py-0.5 rounded font-semibold text-xs ${rate >= 80
                                        ? "text-slate-800 bg-slate-100"
                                        : rate >= 40
                                          ? "text-slate-700 bg-slate-50"
                                          : "text-slate-600 bg-slate-50"
                                        }`}
                                    >
                                      {rate.toFixed(1)}%
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 font-medium text-xs">0.0%</span>
                                  )}
                                  {/* Below-value debut / status commented out for now per requirement
                                  {rate !== undefined && rate > 0 ? (
                                    introYr ? (
                                      <span className="text-[10px] font-medium text-slate-600">
                                        Since {introYr}
                                      </span>
                                    ) : null
                                  ) : introYr ? (
                                    <span
                                      className="text-[10px] font-medium text-slate-500"
                                      title={`Introduced in ${introYr}, phased out in current generation`}
                                    >
                                      Phased Out
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-400 font-normal">
                                      Unreleased
                                    </span>
                                  )}
                                  */}
                                </div>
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
                              className={`inline-flex items-center justify-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-bold ${status === "lead"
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
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            {(() => {
                              const info = getPriceFloorInfo(f, data?.model_name || selectedModel);
                              if (!info.floor) {
                                return <span className="text-slate-400 font-normal">—</span>;
                              }
                              const isComp = info.isCompCheaper;
                              const winnerLabel = (info.winner || data?.model_name || selectedModel || "")
                                .replace(/^(TATA|MARUTI SUZUKI|MARUTI|HYUNDAI|MAHINDRA|KIA|HONDA|TOYOTA|MG|RENAULT|NISSAN|SKODA|VOLKSWAGEN)\s+/i, "")
                                .trim();

                              return (
                                <div className="flex items-center justify-center">
                                  <div
                                    className={`inline-flex items-center justify-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold shadow-2xs ${isComp
                                      ? "bg-amber-50 text-amber-900 border border-amber-200"
                                      : "bg-blue-50/80 text-blue-900 border border-blue-200"
                                      }`}
                                    title={
                                      isComp
                                        ? info.tataFloor
                                          ? `Competitor price floor: ₹${info.floor.toFixed(2)}L (${winnerLabel}) vs ${data?.model_name || selectedModel}: ₹${info.tataFloor.toFixed(2)}L`
                                          : `Available in competitor at ₹${info.floor.toFixed(2)}L (${winnerLabel}) — Not offered on ${data?.model_name || selectedModel}`
                                        : `Lowest entry price in segment offered by ${winnerLabel} (₹${info.floor.toFixed(2)}L)`
                                    }
                                  >
                                    <span className={`font-bold ${isComp ? "text-amber-950" : "text-blue-950"}`}>
                                      ₹{info.floor.toFixed(2)}L
                                    </span>
                                    <span
                                      className={`text-[10px] font-semibold bg-white/90 px-1.5 py-0.5 rounded border ${isComp ? "text-amber-800 border-amber-300" : "text-blue-700 border-blue-300"
                                        }`}
                                    >
                                      {winnerLabel}
                                    </span>
                                  </div>
                                </div>
                              );
                            })()}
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
                        {data?.features && data.features.length === 0
                          ? `No ${selectedCategory} features were offered on Tata ${data?.model_name || selectedModel} during its production lifecycle.`
                          : `No features matched your filters in ${selectedCategory}.`}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 6. TECHNICAL SPECIFICATIONS & BENCHMARKS DASHBOARD */}
      {subTab === "specs" && selectedModel && (
        <div className="space-y-4 animate-fadeIn">
          {/* A. EXECUTIVE SPECIFICATIONS SCORECARD */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* All Specifications */}
            <button
              onClick={() => setSpecPostureFilter("all")}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${specPostureFilter === "all"
                ? "bg-blue-50/80 border-blue-500 shadow-xs ring-1 ring-blue-500"
                : "bg-white border-slate-200 hover:border-slate-300"
                }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px]">All Specifications</span>
                <SlidersHorizontal className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900">{specStats.total}</div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {specCategoryFilter ? `Filtered in ${specCategoryFilter}` : "Analyzed across vehicle engineering metrics"}
              </p>
            </button>

            {/* Tata Advantage */}
            <button
              onClick={() => setSpecPostureFilter("leads")}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${specPostureFilter === "leads"
                ? "bg-emerald-50/80 border-emerald-500 shadow-xs ring-1 ring-emerald-500"
                : "bg-white border-slate-200 hover:border-emerald-300"
                }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px] text-emerald-700">Tata Advantage</span>
                <Award className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold text-emerald-700">{specStats.leads}</div>
              <p className="text-[11px] text-emerald-600 mt-0.5">
                Tata leads peers by ≥ 2%
              </p>
            </button>

            {/* Competitive Gaps */}
            <button
              onClick={() => setSpecPostureFilter("gaps")}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${specPostureFilter === "gaps"
                ? "bg-rose-50/80 border-rose-500 shadow-xs ring-1 ring-rose-500"
                : "bg-white border-slate-200 hover:border-rose-300"
                }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px] text-rose-700">Competitive Gaps</span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <div className="text-2xl font-bold text-rose-700">{specStats.gaps}</div>
              <p className="text-[11px] text-rose-600 mt-0.5">
                Peers lead Tata by ≥ 2%
              </p>
            </button>

            {/* Competitive Parity */}
            <button
              onClick={() => setSpecPostureFilter("parity")}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${specPostureFilter === "parity"
                ? "bg-slate-100 border-slate-400 shadow-xs ring-1 ring-slate-400"
                : "bg-white border-slate-200 hover:border-slate-300"
                }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span className="font-semibold uppercase tracking-wider text-[11px] text-slate-700">Competitive Parity</span>
                <CheckCircle2 className="w-4 h-4 text-slate-600" />
              </div>
              <div className="text-2xl font-bold text-slate-800">{specStats.parity}</div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Standard baseline or equal benchmark
              </p>
            </button>
          </div>

          {/* B. GRAPH CARD: SPECIFICATION BENCHMARK BAR CHART */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex flex-col justify-between">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                  Head-to-Head Specification Benchmark: {selectedSpec?.spec_name || "Vehicle Specification"}
                </h3>
                <p className="text-xs text-slate-500">
                  Benchmarking Tata {data?.model_name || selectedModel} against direct segment competitors ({specCompetitorsList.map((c) => c.model_name).join(", ")}) with peer average baseline. Click any row below to switch metrics.
                </p>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {selectedSpecKey && (
                  <button
                    onClick={() => setSelectedSpecKey("ground_clearance")}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-300 px-2.5 py-1 rounded-lg hover:bg-blue-100 transition-colors cursor-pointer"
                    title="Reset to Ground Clearance benchmark"
                  >
                    <RefreshCw className="w-3 h-3 text-blue-600" />
                    Reset to Ground Clearance
                  </button>
                )}
                {selectedSpec?.category && (
                  <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded w-fit">
                    {selectedSpec.category}
                  </span>
                )}
              </div>
            </div>

            <div className="w-full h-80 mt-1">
              {selectedSpec && selectedSpec.chart_data && selectedSpec.chart_data.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={300}>
                  <BarChart
                    data={selectedSpec.chart_data}
                    margin={{ top: 20, right: 30, left: 10, bottom: 25 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="model"
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      width={52}
                      tickFormatter={(v) => `${v}`}
                      unit={selectedSpec.unit !== "profile" ? ` ${selectedSpec.unit}` : ""}
                    />
                    <Tooltip
                      formatter={(val: any, name: any, item: any) => [
                        `${val} ${selectedSpec.unit}`,
                        item?.payload?.company ? `${item.payload.model} (${item.payload.company})` : item?.payload?.model
                      ]}
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        fontSize: "11px"
                      }}
                    />
                    {selectedSpec.peer_avg_num !== null && selectedSpec.peer_avg_num !== undefined && (
                      <ReferenceLine
                        y={selectedSpec.peer_avg_num}
                        stroke="#e11d48"
                        strokeDasharray="4 4"
                        label={{
                          value: `Peer Avg: ${selectedSpec.peer_avg_num} ${selectedSpec.unit}`,
                          position: "top",
                          fill: "#e11d48",
                          fontSize: 11,
                          fontWeight: 600
                        }}
                      />
                    )}
                    <Bar
                      dataKey="value"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={55}
                    >
                      {selectedSpec.chart_data.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.is_target ? "#2563eb" : LINE_COLORS[(index + 1) % LINE_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 rounded-lg bg-slate-50 text-center text-slate-500">
                  <p className="text-sm font-semibold text-slate-700">Textual Specification: {selectedSpec?.spec_name}</p>
                  <p className="text-xs">Detailed variant fitment and profile specs are listed in the comparison table below.</p>
                </div>
              )}
            </div>
          </div>

          {/* C. HEAD-TO-HEAD SPECIFICATION MATRIX TABLE */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                    Tata {data?.model_name || selectedModel} vs Competitors — Technical Specifications Matrix ({filteredSpecs.length} Specification{filteredSpecs.length === 1 ? "" : "s"})
                  </h3>
                  {selectedSpecKey && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-300 px-2 py-0.5 rounded-full">
                      Focused: {selectedSpec?.spec_name}
                      <button
                        onClick={() => setSelectedSpecKey("")}
                        className="ml-0.5 text-blue-600 hover:text-blue-950 font-bold cursor-pointer"
                        title="Show all specifications"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Head-to-head benchmarking of vehicle engineering specifications, dimensions, and powertrain metrics. Click any row to view its comparison chart above.
                </p>
              </div>

              {/* Search Bar */}
              <div className="relative min-w-[210px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search specification..."
                  value={specSearchQuery}
                  onChange={(e) => setSpecSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Table Container */}
            <div className="overflow-auto rounded-lg border border-slate-200 max-h-[550px] relative">
              <table className="w-full text-center border-collapse text-xs">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 z-20 text-slate-600 font-bold">
                  <tr>
                    <th
                      className="sticky top-0 left-0 z-30 bg-slate-100 py-2.5 px-3 text-center cursor-pointer hover:bg-slate-200 transition-colors min-w-[190px] border-r border-b border-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]"
                      onClick={() => handleSpecSort("spec_name")}
                    >
                      Specification Metric {specSortField === "spec_name" && (specSortAsc ? "↑" : "↓")}
                    </th>

                    {/* TATA MODEL CURRENT SPEC */}
                    <th
                      className="py-2.5 px-2 text-center cursor-pointer hover:bg-blue-50 transition-colors min-w-[110px] bg-blue-50/50 text-blue-900 border-x border-blue-200"
                      onClick={() => handleSpecSort("tata_num")}
                    >
                      Tata {data?.model_name || selectedModel} {specSortField === "tata_num" && (specSortAsc ? "↑" : "↓")}
                    </th>

                    {/* COMPETITOR COLUMNS */}
                    {specCompetitorsList.map((comp) => (
                      <th
                        key={comp.model_name}
                        className="py-2.5 px-2 text-center min-w-[85px]"
                        title={`${comp.model_name} (${comp.company_name})`}
                      >
                        {comp.model_name}
                      </th>
                    ))}

                    {/* PEER BENCHMARK AVERAGE */}
                    <th
                      className="py-2.5 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors min-w-[90px]"
                      onClick={() => handleSpecSort("peer_avg_num")}
                    >
                      Peer Avg {specSortField === "peer_avg_num" && (specSortAsc ? "↑" : "↓")}
                    </th>

                    {/* NET COMPETITIVE ADVANTAGE (DELTA) */}
                    <th
                      className="py-2.5 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors min-w-[125px]"
                      onClick={() => handleSpecSort("delta_num")}
                    >
                      Advantage (Δ) {specSortField === "delta_num" && (specSortAsc ? "↑" : "↓")}
                    </th>

                    {/* GENERATIONAL EVOLUTION */}
                    <th className="py-2.5 px-2 text-center min-w-[200px]">
                      Generational Evolution
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredSpecs.length > 0 ? (
                    filteredSpecs.map((s) => {
                      const isSelected = selectedSpec?.spec_key === s.spec_key;

                      return (
                        <tr
                          key={s.spec_key}
                          onClick={() => setSelectedSpecKey(s.spec_key)}
                          className={`cursor-pointer transition-colors group ${isSelected
                            ? "bg-blue-50/70 font-semibold"
                            : "hover:bg-slate-50/80"
                            }`}
                        >
                          {/* Metric Name */}
                          <td className={`sticky left-0 z-10 py-2.5 px-3 font-semibold text-center border-r border-slate-200 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)] ${isSelected
                            ? "bg-blue-50 text-blue-900 border-l-4 border-l-blue-600"
                            : "bg-white group-hover:bg-slate-50 text-slate-900"
                            }`}>
                            <div className="flex flex-col items-center justify-center gap-0.5 text-center">
                              <span>{s.spec_name}</span>
                              {s.unit && s.unit !== "profile" && (
                                <span className="text-[10px] font-normal text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-md whitespace-nowrap">
                                  {s.unit}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Tata Current Value */}
                          <td className="py-2.5 px-2 text-center bg-blue-50/40 border-x border-blue-100 whitespace-nowrap">
                            <span className="inline-block px-2 py-0.5 rounded font-bold text-xs text-blue-900 bg-blue-100/80 border border-blue-200">
                              {s.tata_value}
                            </span>
                          </td>

                          {/* Competitor Columns */}
                          {specCompetitorsList.map((comp) => {
                            const val = s.competitor_values?.[comp.model_name];
                            return (
                              <td key={comp.model_name} className="py-2.5 px-2 text-center whitespace-nowrap">
                                {val ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-800">
                                    {val}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-medium">—</span>
                                )}
                              </td>
                            );
                          })}

                          {/* Peer Average */}
                          <td className="py-2.5 px-2 text-center font-medium text-slate-700 whitespace-nowrap">
                            {s.peer_avg}
                          </td>

                          {/* Net Advantage Delta */}
                          <td className="py-2.5 px-2 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${s.competitive_status === "lead"
                                ? "text-emerald-700 bg-emerald-50 border border-emerald-300"
                                : s.competitive_status === "gap"
                                  ? "text-rose-700 bg-rose-50 border border-rose-300"
                                  : "text-slate-600 bg-slate-100 border border-slate-300"
                                }`}
                            >
                              {s.competitive_status === "lead" ? (
                                <>
                                  <TrendingUp className="w-3 h-3 text-emerald-600" />
                                  {s.delta_vs_peer} ({s.delta_pct})
                                </>
                              ) : s.competitive_status === "gap" ? (
                                <>
                                  <TrendingDown className="w-3 h-3 text-rose-600" />
                                  {s.delta_vs_peer} ({s.delta_pct})
                                </>
                              ) : (
                                <>
                                  <Minus className="w-3 h-3 text-slate-400" />
                                  Parity
                                </>
                              )}
                            </span>
                          </td>

                          {/* Generational Evolution */}
                          <td className="py-2.5 px-2 text-center">
                            <div className="flex items-center gap-1 flex-wrap justify-center text-[11px]">
                              {s.gen_values && Object.keys(s.gen_values).length > 0 ? (
                                Object.entries(s.gen_values).map(([gLabel, gVal], gIdx, arr) => (
                                  <React.Fragment key={gLabel}>
                                    <span className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded text-slate-700 font-medium">
                                      <span className="text-[9px] text-slate-400 font-semibold">{gLabel}:</span>
                                      <span>{gVal}</span>
                                    </span>
                                    {gIdx < arr.length - 1 && <span className="text-slate-300 text-xs font-bold">→</span>}
                                  </React.Fragment>
                                ))
                              ) : (
                                <span className="text-slate-500 italic">{s.tata_value}</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan={specCompetitorsList.length + 5}
                        className="py-8 text-center text-slate-400 italic"
                      >
                        No specifications matched your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ModelWiseProgression;
