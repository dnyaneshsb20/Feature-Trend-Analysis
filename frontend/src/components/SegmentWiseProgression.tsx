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
  Zap,
  Award,
  CheckCircle2,
  AlertTriangle,
  Minus,
  Car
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
  Bar,
  Cell
} from "recharts";

import { BASE_URL, cachedPost } from './BrandIntelligence';

const LINE_COLORS = [
  "#2563eb", // blue
  "#7c3aed", // violet
  "#ea580c", // orange
  "#059669", // emerald
  "#dc2626", // red
  "#0891b2", // cyan
  "#db2777", // pink
  "#d97706", // amber
  "#4f46e5", // indigo
  "#16a34a", // green
  "#0284c7", // sky blue
  "#ca8a04"  // mustard
];

const SPEC_BAR_COLORS = [
  "#2563eb", // 0: Royal Blue
  "#7c3aed", // 1: Vibrant Purple
  "#ea580c", // 2: Tangerine Orange
  "#059669", // 3: Emerald Green
  "#dc2626", // 4: Crimson Red
  "#0891b2", // 5: Ocean Cyan
  "#db2777", // 6: Deep Pink / Magenta
  "#d97706", // 7: Golden Amber
  "#4f46e5", // 8: Deep Indigo
  "#16a34a", // 9: Fresh Leaf Green
  "#0284c7", // 10: Sky Blue
  "#ca8a04", // 11: Mustard Gold
  "#9333ea", // 12: Electric Purple
  "#e11d48", // 13: Rose Coral
  "#0d9488", // 14: Dark Teal
  "#475569"  // 15: Charcoal Slate
];

const SPEC_CATEGORIES_TO_EXCLUDE = new Set([
  "dimensions & capacity",
  "dimensions & stance",
  "engine & transmission",
  "engine & powertrain",
  "fuel & performance",
  "suspension, steering & brakes",
  "wheels & tyres"
]);

const parseFloorWinner = (f: FeatureRecord, defaultTataModel?: string | null) => {
  if (!f.floor_curr) {
    return { floor: null, label: "", isTata: true, tataFloor: null, tataWinner: "" };
  }

  const TATA_MODELS = ["HARRIER", "SAFARI", "NEXON", "CURVV", "ALTROZ", "TIAGO", "TIGOR", "PUNCH", "SIERRA"];
  let winner = (f.floor_winner_curr || "").trim();
  const rawUpper = winner.toUpperCase();

  let isTata = false;
  if ((f as any).is_competitor_floor !== undefined) {
    isTata = !(f as any).is_competitor_floor;
  } else {
    for (const tm of TATA_MODELS) {
      if (rawUpper.includes(tm)) {
        isTata = true;
        break;
      }
    }
  }

  if (!winner) {
    winner = defaultTataModel || "Nexon";
  }

  // Strip OEM prefix if present so only Car Name and Variant are displayed
  let label = winner
    .replace(/^(TATA|MARUTI SUZUKI|MARUTI|HYUNDAI|MAHINDRA|KIA|HONDA|TOYOTA|MG|RENAULT|NISSAN|SKODA|VOLKSWAGEN)\s+/i, "")
    .replace(/\b\d{4}-\d{4}\b\s*/g, "")
    .trim();

  // Extract Tata floor & winner for VS comparison
  let tataFloor = (f as any).tata_floor_curr ?? (isTata ? f.floor_curr : null);
  let rawTataWinner = ((f as any).tata_floor_winner_curr || (isTata ? label : "")).trim();
  let tataWinner = rawTataWinner
    .replace(/^(TATA|MARUTI SUZUKI|MARUTI|HYUNDAI|MAHINDRA|KIA|HONDA|TOYOTA|MG|RENAULT|NISSAN|SKODA|VOLKSWAGEN)\s+/i, "")
    .replace(/\b\d{4}-\d{4}\b\s*/g, "")
    .trim();

  return {
    floor: f.floor_curr,
    label: label,
    isTata: isTata,
    tataFloor: tataFloor,
    tataWinner: tataWinner
  };
};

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
  is_competitor_floor?: boolean;
  tata_floor_curr?: number | null;
  tata_floor_winner_curr?: string | null;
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

interface SpecBarItem {
  model_name: string;
  company_name: string;
  full_name: string;
  value: number;
  unit: string;
  is_tata: boolean;
  is_leader: boolean;
}

interface SpecItem {
  spec_key: string;
  spec_name: string;
  category: string;
  unit: string;
  tata_value: string;
  tata_num: number | null;
  segment_avg: string;
  segment_avg_num: number;
  segment_min: string;
  segment_max: string;
  leader_model: string;
  leader_val: string;
  is_tata_leader?: boolean;
  competitive_status: "lead" | "gap" | "parity";
  delta_vs_peer: string;
  delta_num: number;
  higher_is_better: boolean | null;
  competitor_values: Record<string, string>;
  chart_bars?: SpecBarItem[];
}

interface SpecStats {
  total: number;
  leads: number;
  gaps: number;
  parity: number;
}

interface SpecificationsData {
  spec_items: SpecItem[];
  spec_stats: SpecStats;
  competitors: { model_name: string; company_name: string }[];
  tata_model?: string | null;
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
      leads: { feature: string; lead: number; tata: number; comp: number; tata_winner?: string | null; comp_winner?: string | null }[];
      gaps: { feature: string; gap: number; tata: number; comp: number; tata_winner?: string | null; comp_winner?: string | null }[];
      lead_count: number;
      gap_count: number;
    };
  };
  s_curves: SCurveSeries[];
  ladder: LadderItem[];
  ladder_status?: { state: string; reason: string; comparable_pairs: number; missing_pair_count: number; nominal_reductions: number };
  quadrants: {
    accelerating: FeatureRecord[];
    mature: FeatureRecord[];
    emerging: FeatureRecord[];
    declining: FeatureRecord[];
  };
  features: FeatureRecord[];
  specifications?: SpecificationsData;
}

interface Props {
  vehicleType?: string;
}

const SegmentWiseProgression: React.FC<Props> = ({ vehicleType = "ICE" }) => {
  // SubTab Switcher: 'features' (Consumer Feature Trends) vs 'specs' (Technical Specifications)
  const [subTab, setSubTab] = useState<"features" | "specs">("features");

  // Metadata Lists
  const [segments, setSegments] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);

  // Selected State
  const [selectedSegment, setSelectedSegment] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [tableSortField, setTableSortField] = useState<string>("feature_name");
  const [tableSortAsc, setTableSortAsc] = useState<boolean>(true);

  // Technical Specs State
  const [specCategoryFilter, setSpecCategoryFilter] = useState<string>("");
  const [selectedSpecKey, setSelectedSpecKey] = useState<string>("ground_clearance");
  const [specPostureFilter, setSpecPostureFilter] = useState<"all" | "leads" | "gaps" | "parity">("all");
  const [specSearchQuery, setSpecSearchQuery] = useState<string>("");
  const [specSortField, setSpecSortField] = useState<string>("delta_num");
  const [specSortAsc, setSpecSortAsc] = useState<boolean>(false);

  // Data & Loading State
  const [segmentOverview, setSegmentOverview] = useState<TrendDataResponse | null>(null);
  const [data, setData] = useState<TrendDataResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [metadataLoading, setMetadataLoading] = useState<boolean>(true);
  const [categoriesLoading, setCategoriesLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  // 1. Load available segments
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

  // 2. Load available categories when selectedSegment or vehicleType changes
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
            .filter((c) => c !== "All Categories" && c !== "All" && !SPEC_CATEGORIES_TO_EXCLUDE.has(c.trim().toLowerCase()))
            .sort((a, b) => a.localeCompare(b));
          setCategories(sortedCats);
          if (selectedCategory && SPEC_CATEGORIES_TO_EXCLUDE.has(selectedCategory.trim().toLowerCase())) {
            setSelectedCategory("");
            setData(null);
          }
        }
      } catch (err: any) {
        console.error("Failed to fetch feature categories for segment", err);
      } finally {
        setCategoriesLoading(false);
      }
    };
    fetchCategories();
  }, [selectedSegment, vehicleType]);

  // 3. Fetch Segment Overview & Specifications as soon as a segment is selected
  useEffect(() => {
    if (!selectedSegment) {
      setSegmentOverview(null);
      return;
    }
    const fetchOverview = async () => {
      try {
        const res = await cachedPost(`${BASE_URL}/feature-trends/data`, {
          segment: selectedSegment,
          vehicle_type: vehicleType
        });
        if (res.data?.status === "success" && res.data.data) {
          setSegmentOverview(res.data.data);
        }
      } catch (err: any) {
        console.error("Failed to fetch segment overview:", err);
      }
    };
    fetchOverview();
  }, [selectedSegment, vehicleType]);

  // 4. Fetch category trend data when a consumer feature category is selected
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

  // --- Specifications Memo Calculations ---
  const activeSpecs = data?.specifications || segmentOverview?.specifications || null;

  const specItems: SpecItem[] = useMemo(() => {
    return activeSpecs?.spec_items || [];
  }, [activeSpecs?.spec_items]);

  const specCategories = useMemo(() => {
    const set = new Set<string>();
    specItems.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return Array.from(set);
  }, [specItems]);

  const availableSpecItems = useMemo(() => {
    if (!specCategoryFilter) return specItems;
    return specItems.filter((s) => s.category?.toLowerCase() === specCategoryFilter.toLowerCase());
  }, [specItems, specCategoryFilter]);

  const selectedSpec = useMemo(() => {
    if (specCategoryFilter && availableSpecItems.length > 0) {
      if (selectedSpecKey) {
        const foundInCat = availableSpecItems.find((s) => s.spec_key === selectedSpecKey);
        if (foundInCat) return foundInCat;
      }
      return availableSpecItems[0];
    }
    if (selectedSpecKey) {
      const found = specItems.find((s) => s.spec_key === selectedSpecKey);
      if (found) return found;
    }
    return specItems.find((s) => s.spec_key === "ground_clearance") || specItems[0] || null;
  }, [specItems, availableSpecItems, selectedSpecKey, specCategoryFilter]);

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
    if (activeSpecs?.competitors && activeSpecs.competitors.length > 0) {
      const tata = (activeSpecs.tata_model || "").toUpperCase().trim();
      return activeSpecs.competitors.filter(
        (c) =>
          c.company_name?.toUpperCase() !== "TATA" &&
          c.model_name?.toUpperCase().trim() !== tata
      );
    }
    return [];
  }, [activeSpecs?.competitors, activeSpecs?.tata_model]);

  const filteredSpecs = useMemo(() => {
    let list = specItems.filter((item) => {
      if (specCategoryFilter && item.category?.toLowerCase() !== specCategoryFilter.toLowerCase()) {
        return false;
      }
      if (specPostureFilter === "leads" && item.competitive_status !== "lead") return false;
      if (specPostureFilter === "gaps" && item.competitive_status !== "gap") return false;
      if (specPostureFilter === "parity" && item.competitive_status !== "parity") return false;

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
      } else if (specSortField.startsWith("comp_")) {
        const modelName = specSortField.replace("comp_", "");
        aVal = parseFloat(a.competitor_values?.[modelName] || "0") || 0;
        bVal = parseFloat(b.competitor_values?.[modelName] || "0") || 0;
      }

      return specSortAsc ? (aVal > bVal ? 1 : -1) : (aVal < bVal ? 1 : -1);
    });

    return list;
  }, [specItems, specCategoryFilter, specPostureFilter, specSearchQuery, specSortField, specSortAsc]);

  const specChartData = useMemo(() => {
    if (!selectedSpec) return [];
    if (selectedSpec.chart_bars && selectedSpec.chart_bars.length > 0) {
      return selectedSpec.chart_bars;
    }
    const bars: SpecBarItem[] = [];
    if (activeSpecs?.tata_model && selectedSpec.tata_num !== null) {
      bars.push({
        model_name: activeSpecs.tata_model,
        company_name: "TATA",
        full_name: `TATA ${activeSpecs.tata_model}`,
        value: selectedSpec.tata_num,
        unit: selectedSpec.unit,
        is_tata: true,
        is_leader: (activeSpecs.tata_model === selectedSpec.leader_model)
      });
    }
    Object.entries(selectedSpec.competitor_values || {}).forEach(([mName, valStr]) => {
      if (mName !== activeSpecs?.tata_model) {
        const num = parseFloat(valStr);
        if (!isNaN(num)) {
          bars.push({
            model_name: mName,
            company_name: "",
            full_name: mName,
            value: num,
            unit: selectedSpec.unit,
            is_tata: false,
            is_leader: (mName === selectedSpec.leader_model)
          });
        }
      }
    });
    return bars;
  }, [selectedSpec, activeSpecs]);

  // --- Consumer Features Memo Calculations ---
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

  const handleSpecSort = (field: string) => {
    if (specSortField === field) {
      setSpecSortAsc(!specSortAsc);
    } else {
      setSpecSortField(field);
      setSpecSortAsc(false);
    }
  };

  const getScoreBadgeColor = (score: number) => {
    if (score >= 80) return "bg-blue-100 text-blue-800 font-bold border-blue-300";
    if (score >= 60) return "bg-emerald-100 text-emerald-800 font-semibold border-emerald-300";
    if (score >= 40) return "bg-amber-100 text-amber-800 font-semibold border-amber-300";
    return "bg-rose-100 text-rose-800 font-semibold border-rose-300";
  };

  const getQuadrantBadgeColor = (quadrant: string, colorKey?: string) => {
    const q = (quadrant || "").toLowerCase();
    const c = (colorKey || "").toLowerCase();

    if (q.includes("accelerating") || c === "blue") {
      return "bg-blue-50 text-blue-700 border-blue-200";
    }
    if (q.includes("mature") || q.includes("standard") || c === "emerald" || c === "green") {
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    }
    if (q.includes("emerging") || q.includes("differentiator") || c === "amber" || c === "yellow") {
      return "bg-amber-50 text-amber-800 border-amber-200";
    }
    if (q.includes("initial") || q.includes("phase") || q.includes("phased") || q.includes("sunset") || q.includes("declining") || c === "rose" || c === "red" || c === "orange") {
      return "bg-rose-50 text-rose-700 border-rose-200";
    }
    return "bg-slate-50 text-slate-700 border-slate-200";
  };

  return (
    <div className="space-y-4">
      {/* 1. SELECTION BAR (SEGMENT + CATEGORY + SUBTAB TOGGLE) */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex flex-wrap items-end justify-between gap-3">
        {/* Left Side: Filter Dropdowns */}
        <div className="flex flex-wrap items-end gap-3 flex-1 min-w-0">
          {/* Dropdown 1: Segment */}
          <div className="w-full sm:w-[200px] md:w-[220px] lg:w-[240px] flex-shrink-0">
            <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
              <Layers className="text-[14px] text-blue-600" />
              Select Segment
            </label>
            <select
              className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed"
              value={selectedSegment}
              onChange={(e) => {
                setSelectedSegment(e.target.value);
                setSelectedCategory("");
                setData(null);
              }}
              disabled={metadataLoading}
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

          {/* Dropdown 2: Feature Category OR Specification Category */}
          <div className="w-full sm:w-[240px] md:w-[260px] lg:w-[280px] flex-shrink-0">
            <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
              <Filter className="text-[14px] text-blue-600" />
              {subTab === "features" ? "Select Category" : "Specification Category"}
            </label>
            {subTab === "features" ? (
              <select
                className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-[#f1f5f9]"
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
                disabled={!selectedSegment}
              >
                {!selectedSegment ? (
                  <option value="">Select first the segment</option>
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

          {/* Dropdown 3: Specification Focus (shown when in specs mode) */}
          {subTab === "specs" && (
            <div className="w-full sm:w-[240px] md:w-[260px] lg:w-[280px] flex-shrink-0">
              <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
                <SlidersHorizontal className="text-[14px] text-blue-600" />
                Specification Focus
              </label>
              <select
                className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 focus:shadow-[0_0_0_2px_rgba(59,130,246,0.1)] disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-[#f1f5f9]"
                value={selectedSpecKey}
                onChange={(e) => setSelectedSpecKey(e.target.value)}
                disabled={!selectedSegment || availableSpecItems.length === 0}
              >
                {!selectedSegment ? (
                  <option value="">Select first the segment</option>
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
            </div>
          )}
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

      {/* 2. PLACEHOLDER: NO SEGMENT SELECTED */}
      {!selectedSegment && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-2xs text-center space-y-3">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto border border-blue-100 shadow-2xs">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Select a Segment to Explore Market Trends & Benchmarks
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
            Please choose a vehicle segment from the <strong className="text-slate-700">Segment</strong> dropdown above (such as Compact SUV, Mid-Size SUV, Mid Hatch, High SUV, etc.) to view market-wide feature adoption and engineering benchmarks.
          </p>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODE A: TECHNICAL SPECIFICATIONS TAB */}
      {/* ============================================================== */}
      {subTab === "specs" && selectedSegment && (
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
                {specCategoryFilter ? `Filtered in ${specCategoryFilter}` : `Analyzed across ${selectedSegment} fleet`}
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
                {activeSpecs?.tata_model ? `Tata ${activeSpecs.tata_model} leads peers` : "Tata leads segment average"}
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
                Segment benchmark parity
              </p>
            </button>
          </div>

          {/* B. GRAPH CARD: SEGMENT SPECIFICATION BENCHMARK BAR CHART */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex flex-col justify-between">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                  Segment Benchmark: {selectedSpec?.spec_name || "Vehicle Specification"}
                </h3>
                <p className="text-xs text-slate-500">
                  Head-to-head engineering comparison across competing models in {selectedSegment}
                </p>
              </div>

              {selectedSpec && (() => {
                const isLeaderTata = Boolean(
                  selectedSpec.is_tata_leader ?? (
                    selectedSpec.chart_bars?.some((b: any) => b.is_tata && b.model_name === selectedSpec.leader_model) ||
                    activeSpecs?.competitors?.some((c: any) => c.company_name?.toUpperCase() === "TATA" && c.model_name === selectedSpec.leader_model) ||
                    ["HARRIER", "SAFARI", "NEXON", "CURVV", "ALTROZ", "TIAGO", "TIGOR", "PUNCH"].includes(selectedSpec.leader_model?.toUpperCase() || "")
                  )
                );

                return (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                      Segment Avg: {selectedSpec.segment_avg}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded border flex items-center gap-1 ${isLeaderTata
                        ? "bg-blue-50/80 text-blue-900 border-blue-200"
                        : "bg-amber-50 text-amber-900 border-amber-200"
                        }`}
                    >
                      <Award className={`w-3 h-3 ${isLeaderTata ? "text-blue-600" : "text-amber-600"}`} />
                      Leader: {selectedSpec.leader_model} ({selectedSpec.leader_val})
                    </span>
                  </div>
                );
              })()}
            </div>

            <div className="w-full h-64 pt-2">
              {specChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={specChartData} margin={{ top: 15, right: 25, left: 10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="full_name"
                      stroke="#64748b"
                      fontSize={11}
                      interval={0}
                      tickLine={false}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      width={45}
                      tickFormatter={(v) => `${v}`}
                    />
                    <Tooltip
                      formatter={(val: any, _name: any, item: any) => [
                        `${val} ${selectedSpec?.unit || ""}${item?.payload?.is_leader ? " (Best in Segment)" : ""}`,
                        item?.payload?.full_name || selectedSpec?.spec_name
                      ]}
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        fontSize: "11px",
                        boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)"
                      }}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={48}>
                      {specChartData.map((entry, idx) => (
                        <Cell
                          key={`cell-${idx}`}
                          fill={SPEC_BAR_COLORS[idx % SPEC_BAR_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-slate-400 text-xs italic">
                  No specification benchmark data available
                </div>
              )}
            </div>
          </div>

          {/* C. SPECIFICATIONS BENCHMARK MATRIX TABLE */}
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                  {selectedSegment} Engineering Benchmarks ({filteredSpecs.length} Metrics)
                </h3>
                <p className="text-xs text-slate-500">
                  Quantitative engineering metrics comparing {activeSpecs?.tata_model ? `Tata ${activeSpecs.tata_model}` : "Tata"} against direct segment peers.
                </p>
              </div>

              {/* Search Bar */}
              <div className="relative min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search metric..."
                  value={specSearchQuery}
                  onChange={(e) => setSpecSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Specs Table */}
            <div className="overflow-auto rounded-lg border border-slate-200 max-h-[500px] relative">
              <table className="w-full text-center border-collapse text-xs">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 z-10 text-slate-600 font-bold">
                  <tr>
                    <th
                      className="py-2.5 px-3 text-center cursor-pointer hover:bg-slate-100 transition-colors min-w-[180px]"
                      onClick={() => handleSpecSort("spec_name")}
                    >
                      Specification {specSortField === "spec_name" && (specSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="py-2.5 px-2 text-center bg-blue-50/50 text-blue-900 border-x border-blue-100 min-w-[110px] cursor-pointer hover:bg-blue-100/60"
                      onClick={() => handleSpecSort("tata_num")}
                    >
                      {activeSpecs?.tata_model ? `TATA ${activeSpecs.tata_model}` : "Tata Model"} {specSortField === "tata_num" && (specSortAsc ? "↑" : "↓")}
                    </th>

                    {specCompetitorsList.map((comp) => (
                      <th
                        key={comp.model_name}
                        className="py-2.5 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors min-w-[95px]"
                        onClick={() => handleSpecSort(`comp_${comp.model_name}`)}
                      >
                        {comp.model_name}
                      </th>
                    ))}

                    <th className="py-2.5 px-2 text-center bg-slate-100/60 min-w-[95px]">
                      Segment Avg
                    </th>
                    <th
                      className="py-2.5 px-2 text-center cursor-pointer hover:bg-slate-100 transition-colors min-w-[110px]"
                      onClick={() => handleSpecSort("delta_num")}
                    >
                      Advantage (Δ) {specSortField === "delta_num" && (specSortAsc ? "↑" : "↓")}
                    </th>
                    <th className="py-2.5 px-2 text-center min-w-[140px]">
                      Best in Segment
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredSpecs.length > 0 ? (
                    filteredSpecs.map((s) => (
                      <tr
                        key={s.spec_key}
                        className={`hover:bg-slate-50 transition-colors cursor-pointer ${selectedSpecKey === s.spec_key ? "bg-blue-50/30" : ""
                          }`}
                        onClick={() => setSelectedSpecKey(s.spec_key)}
                      >
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-900">{s.spec_name}</td>
                        <td className="py-2.5 px-2 text-center font-bold text-blue-700 bg-blue-50/30 border-x border-blue-50">
                          {s.tata_value}
                        </td>

                        {specCompetitorsList.map((comp) => (
                          <td key={comp.model_name} className="py-2.5 px-2 text-center text-slate-700 font-medium">
                            {s.competitor_values?.[comp.model_name] || "—"}
                          </td>
                        ))}

                        <td className="py-2.5 px-2 text-center font-semibold text-slate-600 bg-slate-50/50">
                          {s.segment_avg}
                        </td>

                        <td className="py-2.5 px-2 text-center">
                          <span
                            className={`inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${s.competitive_status === "lead"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : s.competitive_status === "gap"
                                ? "bg-rose-50 text-rose-700 border border-rose-200"
                                : "bg-slate-100 text-slate-600 border border-slate-200"
                              }`}
                          >
                            {s.delta_vs_peer}
                          </span>
                        </td>

                        <td className="py-2.5 px-2 text-center">
                          {(() => {
                            const isTataLeader = Boolean(
                              s.is_tata_leader ?? (
                                s.chart_bars?.some((b: any) => b.is_tata && b.model_name === s.leader_model) ||
                                activeSpecs?.competitors?.some((c: any) => c.company_name?.toUpperCase() === "TATA" && c.model_name === s.leader_model) ||
                                ["HARRIER", "SAFARI", "NEXON", "CURVV", "ALTROZ", "TIAGO", "TIGOR", "PUNCH"].includes(s.leader_model?.toUpperCase() || "")
                              )
                            );

                            return (
                              <div className="flex items-center justify-center">
                                <span
                                  className={`inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${isTataLeader
                                    ? "bg-blue-50/80 text-blue-900 border-blue-200"
                                    : "bg-amber-50 text-amber-900 border-amber-200"
                                    }`}
                                >
                                  <Award className={`w-3 h-3 ${isTataLeader ? "text-blue-600" : "text-amber-600"}`} />
                                  {s.leader_model} ({s.leader_val})
                                </span>
                              </div>
                            );
                          })()}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={specCompetitorsList.length + 4} className="py-8 text-center text-slate-400 italic">
                        No specifications matched your filters in {selectedSegment}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODE B: CONSUMER FEATURE TRENDS TAB */}
      {/* ============================================================== */}
      {subTab === "features" && selectedSegment && !selectedCategory && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-2xs text-center space-y-3">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto border border-blue-100 shadow-2xs">
            <Filter className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Select a Feature Category for {selectedSegment}
          </h3>
          <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
            Please choose a specific feature category from the <strong className="text-slate-700">Category</strong> dropdown above (such as Safety, Comfort & Convenience, ADAS, or Exterior) to analyze market diffusion trajectories and price democratization ladders.
          </p>
        </div>
      )}

      {subTab === "features" && loading && <Spinner message="Analyzing feature trends and adoption patterns..." />}

      {subTab === "features" && error && !loading && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-xl text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold">Unable to calculate trends</p>
            <p className="text-xs text-rose-600 mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {subTab === "features" && !loading && !error && selectedSegment && selectedCategory && data && (
        <>
          {/* 3. EXECUTIVE KPI CARDS (3 CARDS GRID) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-stretch">
            {/* Card 1: Top Strategic Megatrend */}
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
                  {/* First-Mover Leads with Interactive Hover Popover */}
                  <div
                    className="relative group bg-purple-50/80 rounded-lg p-1.5 flex-1 text-center border border-purple-100 hover:bg-purple-100/80 transition-colors cursor-pointer"
                    title={
                      data.kpi.tata_posture.leads.length > 0
                        ? `First-Mover Leads (${data.kpi.tata_posture.lead_count}):\n` +
                          data.kpi.tata_posture.leads.map((l) => `• ${l.feature}: Tata ${l.tata}% vs Peers ${l.comp}% (+${l.lead}%)`).join("\n")
                        : "No first-mover leads"
                    }
                  >
                    <span className="block text-xl font-black text-purple-700 leading-none mb-0.5">
                      {data.kpi.tata_posture.lead_count}
                    </span>
                    <span className="text-[10px] font-semibold text-purple-900 uppercase tracking-tight">First-Mover Leads</span>

                    {/* Popover on Hover (Light Theme matching site UI) */}
                    <div className="absolute left-0 top-full pt-1.5 hidden group-hover:flex flex-col z-50 pointer-events-auto">
                      <div className="w-[390px] max-h-72 overflow-y-auto bg-white text-slate-800 rounded-xl shadow-2xl p-2.5 border border-slate-200 text-xs text-left">
                        <div className="flex items-center justify-between border-b border-purple-100 pb-1.5 mb-2 bg-purple-50/70 p-2 rounded-t-lg -mx-2.5 -mt-2.5 sticky top-0 bg-white/95 backdrop-blur-xs z-10">
                          <span className="font-bold text-purple-900 text-[11px] uppercase tracking-wide">
                            First-Mover Leads ({data.kpi.tata_posture.lead_count} Features)
                          </span>
                          <span className="text-[10px] text-purple-700 font-semibold bg-purple-100/60 px-1.5 py-0.5 rounded">
                            Tata Advantage
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {data.kpi.tata_posture.leads.length > 0 ? (
                            data.kpi.tata_posture.leads.map((l, i) => (
                              <div key={i} className="flex flex-col gap-1 py-1.5 px-2 rounded-lg bg-slate-50/90 hover:bg-purple-50/40 border border-slate-200/70 transition-colors">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="font-bold text-slate-900 text-[11px] flex items-start gap-1 flex-1 min-w-0" title={l.feature}>
                                    <span className="text-slate-400 font-mono text-[10px] w-4 shrink-0 mt-0.5">{i + 1}.</span>
                                    <span className="leading-tight break-words">{l.feature}</span>
                                  </div>
                                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded shrink-0">
                                    +{l.lead}%
                                  </span>
                                </div>
                                <div className="flex flex-col gap-1 text-[10px] pl-5 mt-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-slate-400 font-medium">Tata:</span>
                                    <span className="font-semibold text-purple-900 bg-purple-50 border border-purple-200 px-1.5 py-0.5 rounded text-[10px] break-words">
                                      {l.tata_winner || "Tata"}
                                    </span>
                                    <span className="font-bold text-purple-950">({l.tata}%)</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap text-slate-500">
                                    <span className="text-slate-400 font-medium">Peers:</span>
                                    <span className="font-medium text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded text-[10px] break-words">
                                      {l.comp_winner ? `${l.comp_winner} (${l.comp}%)` : `${l.comp}%`}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            ))
                          ) : (
                            <span className="text-slate-400 italic text-center py-2 block text-[11px]">No first-mover leads</span>
                          )}
                        </div>
                        
                      </div>
                    </div>
                  </div>

                  {/* Opportunity Gaps with Interactive Hover Popover */}
                  <div
                    className="relative group bg-amber-50/80 rounded-lg p-1.5 flex-1 text-center border border-amber-100 hover:bg-amber-100/80 transition-colors cursor-pointer"
                    title={
                      data.kpi.tata_posture.gaps.length > 0
                        ? `Opportunity Gaps (${data.kpi.tata_posture.gap_count}):\n` +
                          data.kpi.tata_posture.gaps.map((g) => `• ${g.feature}: Peers ${g.comp}% (${g.comp_winner || "Competitor"}) vs Tata ${g.tata}% (-${g.gap}%)`).join("\n")
                        : "No opportunity gaps"
                    }
                  >
                    <span className="block text-xl font-black text-amber-700 leading-none mb-0.5">
                      {data.kpi.tata_posture.gap_count}
                    </span>
                    <span className="text-[10px] font-semibold text-amber-900 uppercase tracking-tight">Opportunity Gaps</span>

                    {/* Popover on Hover (Light Theme matching site UI) */}
                    <div className="absolute right-0 top-full pt-1.5 hidden group-hover:flex flex-col z-50 pointer-events-auto">
                      <div className="w-[390px] max-h-72 overflow-y-auto bg-white text-slate-800 rounded-xl shadow-2xl p-2.5 border border-slate-200 text-xs text-left">
                        <div className="flex items-center justify-between border-b border-amber-100 pb-1.5 mb-2 bg-amber-50/70 p-2 rounded-t-lg -mx-2.5 -mt-2.5 sticky top-0 bg-white/95 backdrop-blur-xs z-10">
                          <span className="font-bold text-amber-900 text-[11px] uppercase tracking-wide">
                            Opportunity Gaps ({data.kpi.tata_posture.gap_count} Features)
                          </span>
                          <span className="text-[10px] text-amber-700 font-semibold bg-amber-100/60 px-1.5 py-0.5 rounded">
                            Peers Lead vs Tata
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {data.kpi.tata_posture.gaps.length > 0 ? (
                            data.kpi.tata_posture.gaps.map((g, i) => (
                              <div key={i} className="flex flex-col gap-1 py-1.5 px-2 rounded-lg bg-slate-50/90 hover:bg-amber-50/40 border border-slate-200/70 transition-colors">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="font-bold text-slate-900 text-[11px] flex items-start gap-1 flex-1 min-w-0" title={g.feature}>
                                    <span className="text-slate-400 font-mono text-[10px] w-4 shrink-0 mt-0.5">{i + 1}.</span>
                                    <span className="leading-tight break-words">{g.feature}</span>
                                  </div>
                                  <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded shrink-0">
                                    -{g.gap}%
                                  </span>
                                </div>
                                <div className="flex flex-col gap-1 text-[10px] pl-5 mt-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-slate-400 font-medium">Competitor:</span>
                                    <span className="font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded text-[10px] break-words">
                                      {g.comp_winner || "Peers"}
                                    </span>
                                    <span className="font-bold text-amber-950">({g.comp}%)</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap text-slate-500">
                                    <span className="text-slate-400 font-medium">Tata:</span>
                                    <span className="font-medium text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded text-[10px] break-words">
                                      {g.tata_winner ? `${g.tata_winner} (${g.tata}%)` : `Not offered (${g.tata}%)`}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            ))
                          ) : (
                            <span className="text-slate-400 italic text-center py-2 block text-[11px]">No opportunity gaps</span>
                          )}
                        </div>
                      </div>
                    </div>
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
                  <LineChart data={formattedSCurveData} margin={{ top: 10, right: 25, left: 16, bottom: 0 }}>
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
                      width={52}
                      tickMargin={8}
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
                {formattedLadderData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={formattedLadderData} margin={{ top: 10, right: 20, left: 16, bottom: 15 }}>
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
                        width={54}
                        tickMargin={8}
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
                      <Bar dataKey="baseFloor" name="Initial Starting Price (₹L)" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={48} />
                      <Bar dataKey="currFloor" name="Current Starting Price (₹L)" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={48} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div role="status" className="flex h-full flex-col items-center justify-center gap-2 rounded-lg bg-slate-50 px-6 text-center">
                    <p className="text-sm font-semibold text-slate-700">No qualifying price comparison</p>
                    <p className="max-w-sm text-xs leading-5 text-slate-500">
                      {data.ladder_status?.reason === 'missing_prices'
                        ? 'Both initial and final entry prices are needed; comparable historical prices are unavailable in this selection.'
                        : data.ladder_status?.reason === 'no_price_reduction'
                          ? 'Available initial-to-final entry prices have not decreased. Other features may lack a historical price.'
                          : 'No feature meets the ladder criteria for this filter. Missing prices are not treated as zero.'}
                    </p>
                  </div>
                )}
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

              {/* Quadrant 4: Initial State or Phase Out */}
              <div className="rounded-xl border border-rose-200 bg-rose-50/30 p-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                    <ArrowDownRight className="w-4 h-4 text-rose-600" />
                    INITIAL STATE OR PHASE OUT
                  </span>
                  <span className="text-[10px] text-rose-600 font-medium">Early-stage adoption or phased out features</span>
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
                    <span className="text-xs text-slate-400 italic">No initial state or phased out features identified</span>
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
            <div className="overflow-x-hidden overflow-y-auto rounded-lg border border-slate-200 max-h-[500px] relative">
              <table className="w-full text-center border-collapse text-xs">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 z-20 text-slate-600 font-bold">
                  <tr>
                    <th
                      className="w-[19%] py-2.5 px-1.5 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("feature_name")}
                    >
                      Feature Name {tableSortField === "feature_name" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="w-[8.5%] py-2.5 px-1 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("rate_base")}
                    >
                      Initial Availability ({data.base_year || 2018}) {tableSortField === "rate_base" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="w-[8.5%] py-2.5 px-1 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("rate_2022")}
                    >
                      Mid Availability (2022) {tableSortField === "rate_2022" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="w-[9%] py-2.5 px-1 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("rate_curr")}
                    >
                      Current Production (2026) {tableSortField === "rate_curr" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="w-[8.5%] py-2.5 px-1 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("delta_p")}
                    >
                      Net Change (Δ) {tableSortField === "delta_p" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th className="w-[10.5%] py-2.5 px-1 text-center">Democratization</th>
                    <th
                      className="w-[8.5%] py-2.5 px-1 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("momentum_score")}
                    >
                      Momentum Engine {tableSortField === "momentum_score" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="w-[14.5%] py-2.5 px-1.5 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("quadrant")}
                    >
                      Lifecycle Phase {tableSortField === "quadrant" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                    <th
                      className="w-[13%] py-2.5 px-1.5 text-center cursor-pointer hover:bg-slate-100 transition-colors"
                      onClick={() => handleSort("floor_curr")}
                    >
                      Price Floor {tableSortField === "floor_curr" && (tableSortAsc ? "↑" : "↓")}
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredFeatures.length > 0 ? (
                    filteredFeatures.map((f) => (
                      <tr key={f.feature_name} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-1.5 text-center font-semibold text-slate-900">
                          <div className="flex flex-col items-center justify-center text-center">
                            <span>{f.feature_name}</span>
                            {f.spec_value && (
                              <span className="text-[10px] font-normal text-slate-500 mt-0.5">
                                {f.spec_value}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-1 text-center font-medium text-slate-700">{f.rate_base}%</td>
                        <td className="py-2.5 px-1 text-center font-medium text-slate-700">{f.rate_2022 || 0}%</td>
                        <td className="py-2.5 px-1 text-center font-bold text-slate-900 bg-blue-50/30">{f.rate_curr}%</td>
                        <td className="py-2.5 px-1 text-center font-bold">
                          <span
                            className={`inline-flex items-center justify-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] ${f.delta_p > 0
                              ? "bg-emerald-50 text-emerald-700"
                              : f.delta_p < 0
                                ? "bg-rose-50 text-rose-700"
                                : "text-slate-500"
                              }`}
                          >
                            {f.delta_p > 0 ? "+" : ""}
                            {f.delta_p}%
                          </span>
                        </td>
                        <td className="py-2.5 px-1 text-center">
                          {f.price_drop_pct && f.price_drop_pct > 0 ? (
                            <span className="inline-block text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded text-center">
                              -{f.price_drop_pct}% Barrier Drop
                            </span>
                          ) : (
                            <span className="text-slate-400 font-normal">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-1 text-center">
                          <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold border text-center ${getScoreBadgeColor(f.momentum_score)}`}>
                            {f.momentum_score}
                          </span>
                        </td>
                        <td className="py-2.5 px-1.5 text-center">
                          <div className="flex items-center justify-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border text-center ${getQuadrantBadgeColor(
                                f.quadrant,
                                f.quadrant_color
                              )}`}
                            >
                              {f.quadrant}
                            </span>
                          </div>
                        </td>

                        {/* Starting Price Floor (Last Column) */}
                        <td className="py-2.5 px-1.5 text-center">
                          {(() => {
                            const info = parseFloorWinner(f, activeSpecs?.tata_model || data?.segment_name);
                            if (!info.floor) {
                              return <span className="text-slate-400 font-normal">—</span>;
                            }

                            return (
                              <div className="flex items-center justify-center">
                                <div
                                  className={`inline-flex items-center justify-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold shadow-2xs ${!info.isTata
                                    ? "bg-amber-50 text-amber-900 border border-amber-200"
                                    : "bg-blue-50/80 text-blue-900 border border-blue-200"
                                    }`}
                                  title={
                                    !info.isTata
                                      ? info.tataFloor
                                        ? `Competitor price floor: ₹${info.floor.toFixed(2)}L (${info.label}) vs ${info.tataWinner || "Tata"}: ₹${info.tataFloor.toFixed(2)}L`
                                        : `Available in competitor at ₹${info.floor.toFixed(2)}L (${info.label}) — Not offered by Tata in this segment`
                                      : `Lowest entry price in segment offered by ${info.label} (₹${info.floor.toFixed(2)}L)`
                                  }
                                >
                                  <span className={`font-bold ${!info.isTata ? "text-amber-950" : "text-blue-950"}`}>
                                    ₹{info.floor.toFixed(2)}L
                                  </span>
                                  <span
                                    className={`text-[10px] font-semibold bg-white/90 px-1.5 py-0.5 rounded border ${!info.isTata ? "text-amber-800 border-amber-300" : "text-blue-700 border-blue-300"
                                      }`}
                                  >
                                    {info.label}
                                  </span>
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400 italic">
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

export default SegmentWiseProgression;
