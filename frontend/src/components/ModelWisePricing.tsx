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
  GitBranch
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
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
  variant_count: number;
  base_variant: string;
  base_price: number;
  mid_variant: string;
  mid_price: number;
  top_variant: string;
  top_price: number;
  avg_price: number;
  price_spread: number;
  delta_vs_tata_base: number;
  delta_vs_tata_top: number;
  delta_vs_tata_avg: number;
  tata_posture_base: "lead" | "gap" | "parity";
}

interface ModelPriceData {
  model_name: string;
  company: string;
  vehicle_type: string;
  segment_name: string;
  generational_timeline: GenTimelinePoint[];
  variant_ladder: VariantLadderItem[];
  total_unfiltered_variants: number;
  competitor_benchmarks: CompetitorBenchmark[];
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
  Petrol: "#3b82f6",
  Diesel: "#ef4444",
  CNG: "#10b981",
  EV: "#059669"
};

const ModelWisePricing: React.FC<Props> = ({ vehicleType = "ICE" }) => {
  const [models, setModels] = useState<PriceModelMeta[]>([]);
  const [modelsLoading, setModelsLoading] = useState<boolean>(true);
  const [selectedModel, setSelectedModel] = useState<string>("");
  const [fuelFilter, setFuelFilter] = useState<string>("All");
  const [transFilter, setTransFilter] = useState<string>("All");

  const [data, setData] = useState<ModelPriceData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"timeline" | "ladder" | "benchmarking" | "valuemap">("timeline");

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
          setModels(res.data.models);
          if (res.data.models.length > 0) {
            const hasExisting = res.data.models.some((m: PriceModelMeta) => m.model_name === selectedModel);
            if (!selectedModel || !hasExisting) {
              const defaultModel = res.data.models.find((m: PriceModelMeta) => m.model_name.toUpperCase() === "NEXON")
                || res.data.models[0];
              setSelectedModel(defaultModel.model_name);
            }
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

  // Filtered variant ladder for search
  const filteredVariants = useMemo(() => {
    if (!data?.variant_ladder) return [];
    if (!searchQuery.trim()) return data.variant_ladder;
    const q = searchQuery.toLowerCase().trim();
    return data.variant_ladder.filter(
      (v) =>
        v.variant_name.toLowerCase().includes(q) ||
        v.fuel.toLowerCase().includes(q) ||
        v.transmission.toLowerCase().includes(q) ||
        v.variant_tag.toLowerCase().includes(q)
    );
  }, [data?.variant_ladder, searchQuery]);

  return (
    <div className="space-y-4">
      {/* 1. SELECTION BAR */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3 flex-1 min-w-0">
          {/* Dropdown 1: Tata Model */}
          <div className="w-full sm:w-[220px] md:w-[240px] flex-shrink-0">
            <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
              <Car className="text-[14px] text-blue-600" />
              Select Tata Model
            </label>
            <select
              className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 disabled:opacity-60"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              disabled={modelsLoading}
            >
              {modelsLoading ? (
                <option>Loading models...</option>
              ) : models.length === 0 ? (
                <option>No models available</option>
              ) : (
                models.map((m) => (
                  <option key={m.model_name} value={m.model_name}>
                    Tata {m.model_name} (₹{m.min_price}L - ₹{m.max_price}L)
                  </option>
                ))
              )}
            </select>
          </div>

          {/* VEHICLE TYPE CONTEXTUAL FILTERS */}
          {vehicleType === "EV" ? (
            /* EV Context: Single Powertrain and Direct Drive Transmission Badges */
            <div className="flex flex-wrap items-end gap-2.5 pb-0.5">
              <div className="w-full sm:w-auto">
                <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
                  <Zap className="text-[14px] text-emerald-600" />
                  Powertrain
                </label>
                <div className="flex items-center gap-1.5 px-3 py-[7px] bg-emerald-50 border border-emerald-200 rounded-[8px] text-emerald-800 text-[13px] font-bold">
                  <span>Electric (100% Zero-Emission)</span>
                </div>
              </div>
              <div className="w-full sm:w-auto">
                <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
                  <GitBranch className="text-[14px] text-blue-600" />
                  Transmission
                </label>
                <div className="flex items-center gap-1.5 px-3 py-[7px] bg-blue-50 border border-blue-200 rounded-[8px] text-blue-800 text-[13px] font-bold">
                  <span>Single-Speed Direct Drive</span>
                </div>
              </div>
            </div>
          ) : (
            /* ICE Context: Dynamic Fuel and Transmission Dropdowns */
            <>
              {/* Dropdown 2: Fuel Type Filter */}
              <div className="w-full sm:w-[170px] flex-shrink-0">
                <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
                  <Fuel className="text-[14px] text-blue-600" />
                  Fuel Filter
                </label>
                <select
                  className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500"
                  value={fuelFilter}
                  onChange={(e) => setFuelFilter(e.target.value)}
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
              <div className="w-full sm:w-[180px] flex-shrink-0">
                <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
                  <GitBranch className="text-[14px] text-blue-600" />
                  Transmission
                </label>
                <select
                  className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500"
                  value={transFilter}
                  onChange={(e) => setTransFilter(e.target.value)}
                >
                  <option value="All">All Transmissions</option>
                  {(!data?.available_transmissions || data.available_transmissions.includes("Manual")) && (
                    <option value="Manual">Manual (MT)</option>
                  )}
                  {(!data?.available_transmissions || data.available_transmissions.some((t) => t !== "Manual")) && (
                    <option value="Automatic">All Automatics</option>
                  )}
                  {(!data?.available_transmissions || data.available_transmissions.includes("AMT")) && (
                    <option value="AMT">AMT (Automated Manual)</option>
                  )}
                  {(!data?.available_transmissions || data.available_transmissions.includes("AT")) && (
                    <option value="AT">AT (Torque Converter)</option>
                  )}
                  {(!data?.available_transmissions || data.available_transmissions.includes("DCT/DCA")) && (
                    <option value="DCT/DCA">Dual Clutch (DCA/DCT)</option>
                  )}
                  {(!data?.available_transmissions || data.available_transmissions.includes("CVT")) && (
                    <option value="CVT">CVT</option>
                  )}
                </select>
              </div>
            </>
          )}
        </div>

        {/* View Mode Pill Switcher */}
        <div className="w-full sm:w-auto flex-shrink-0 sm:ml-auto">
          <label className="hidden sm:block text-[12px] font-semibold text-transparent mb-1 select-none pointer-events-none">
            View Tabs
          </label>
          <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 gap-1 flex-wrap">
            <button
              onClick={() => setActiveTab("timeline")}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === "timeline" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Price Evolution
            </button>
            <button
              onClick={() => setActiveTab("ladder")}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === "ladder" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Variant Ladder
            </button>
            <button
              onClick={() => setActiveTab("benchmarking")}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === "benchmarking" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Competitor Benchmark
            </button>
            <button
              onClick={() => setActiveTab("valuemap")}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === "valuemap" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Feature-Value Map
            </button>
          </div>
        </div>
      </div>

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
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Showroom Entry
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-blue-900">
                  ₹{data.kpis.current_base_price.toFixed(2)}L
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5">Base Trim Ex-Showroom</span>
            </div>

            {/* KPI 2: Flagship Ceiling */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Flagship Ceiling
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-purple-900">
                  ₹{data.kpis.current_top_price.toFixed(2)}L
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5">Top-Spec Variant</span>
            </div>

            {/* KPI 3: Price Spread */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Price Band Width
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-slate-900">
                  ₹{data.kpis.price_band_width.toFixed(2)}L
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5">Trim Span Coverage</span>
            </div>

            {/* KPI 4: Peer Advantage */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Base Advantage
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span
                  className={`text-lg font-extrabold ${
                    data.kpis.base_price_advantage > 0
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
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {data.kpis.base_price_advantage > 0 ? "Lower than peer avg" : "Above peer avg"}
              </span>
            </div>

            {/* KPI 5: Total Trim Variants */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Variant Fleet
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-slate-900">{data.kpis.total_variants}</span>
                <span className="text-xs text-slate-500 font-normal">
                  {data.total_unfiltered_variants && data.total_unfiltered_variants !== data.kpis.total_variants
                    ? `of ${data.total_unfiltered_variants} Trims`
                    : "Trims"}
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {transFilter !== "All" ? `${transFilter} Trims` : fuelFilter !== "All" ? `${fuelFilter} Trims` : `${data.kpis.generations_tracked} Generations`}
              </span>
            </div>

            {/* KPI 6: Best Value Variant */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Best Value Trim
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-emerald-700">
                  {data.kpis.best_value_score}
                </span>
                <span className="text-xs text-slate-500 font-normal">
                  Feat/Lakh
                </span>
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

          {/* TAB 1: GENERATIONAL PRICE EVOLUTION */}
          {activeTab === "timeline" && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                      <TrendingUp className="w-4 h-4 text-blue-600" />
                      <span>Tata {data.model_name} — Generational Price Band Expansion</span>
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
                      Progression of base entry floor, model average, and flagship ceiling across historical generations.
                    </p>
                  </div>

                  {data.inflation_analysis && (
                    <div className="bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-lg text-right">
                      <span className="text-[11px] font-bold text-blue-900 block">
                        Inflation Adjusted Base Drift: {data.inflation_analysis.real_base_change_pct > 0 ? "+" : ""}
                        {data.inflation_analysis.real_base_change_pct}%
                      </span>
                      <span className="text-[10px] text-blue-700 block">
                        Nominal: {data.inflation_analysis.nominal_base_change_pct > 0 ? "+" : ""}
                        {data.inflation_analysis.nominal_base_change_pct}% over {data.inflation_analysis.years_elapsed} yrs
                      </span>
                    </div>
                  )}
                </div>

                {/* Composed Chart */}
                <div className="h-[300px] w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={data.generational_timeline}
                      margin={{ top: 10, right: 30, left: 20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis
                        dataKey="gen_label"
                        tick={{ fill: "#64748b", fontSize: 11, fontWeight: 600 }}
                        axisLine={{ stroke: "#cbd5e1" }}
                        padding={{ left: 40, right: 40 }}
                      />
                      <YAxis
                        unit="L"
                        domain={["auto", "auto"]}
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
                      />
                      <Line
                        type="monotone"
                        dataKey="avg_price"
                        name="Fleet Average"
                        stroke="#f59e0b"
                        strokeWidth={2.5}
                        strokeDasharray="4 4"
                        dot={{ r: 4, fill: "#f59e0b" }}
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
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                {/* Generational Breakdown Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:flex lg:flex-row gap-2 pt-2 border-t border-slate-100">
                  {data.generational_timeline.map((gen, idx) => (
                    <div
                      key={gen.gen_label}
                      className={`flex-1 min-w-0 p-2.5 rounded-lg border text-xs ${
                        gen.is_current ? "bg-blue-50/50 border-blue-200" : "bg-slate-50/60 border-slate-200"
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
            </div>
          )}

          {/* TAB 2: VARIANT PRICE LADDER */}
          {activeTab === "ladder" && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-blue-600" />
                    Tata {data.model_name} — Showroom Variant Ladder ({filteredVariants.length} Trims)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Comprehensive hierarchy of current variants sorted by ex-showroom price with powertrain badges and feature density.
                  </p>
                </div>

                {/* Search */}
                <div className="relative min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search trim name, fuel..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Variant Table */}
              <div className="overflow-auto rounded-lg border border-slate-200 max-h-[500px]">
                <table className="w-full text-center border-collapse text-xs">
                  <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-600 font-bold z-10">
                    <tr>
                      <th className="py-2.5 px-3 text-left">Variant Trim Name</th>
                      <th className="py-2.5 px-2">Powertrain</th>
                      <th className="py-2.5 px-2">Transmission</th>
                      <th className="py-2.5 px-2">Badge / Tag</th>
                      <th className="py-2.5 px-2">Feature Count</th>
                      <th className="py-2.5 px-2">Value Density</th>
                      <th className="py-2.5 px-3 text-right">Ex-Showroom Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredVariants.length > 0 ? (
                      filteredVariants.map((v) => (
                        <tr key={v.variant_id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2 px-3 text-left font-semibold text-slate-900">{v.variant_name}</td>
                          <td className="py-2 px-2">
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                              style={{ backgroundColor: FUEL_COLORS[v.fuel] || "#64748b" }}
                            >
                              {v.fuel}
                            </span>
                          </td>
                          <td className="py-2 px-2 font-medium text-slate-700">{v.transmission}</td>
                          <td className="py-2 px-2">
                            {v.variant_tag && v.variant_tag !== "Not Available" && v.variant_tag !== "Standard" ? (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                {v.variant_tag}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px]">—</span>
                            )}
                          </td>
                          <td className="py-2 px-2 font-semibold text-slate-800">{v.feature_count} features</td>
                          <td className="py-2 px-2">
                            <span className="inline-block px-1.5 py-0.5 rounded font-bold text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {v.value_score} feat/L
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-extrabold text-blue-900">
                            ₹{v.price_lakhs.toFixed(2)} Lakh
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-8 text-slate-400 text-center">
                          No variants matching the filter criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: COMPETITOR HEAD-TO-HEAD BENCHMARKING */}
          {activeTab === "benchmarking" && (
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
                    {/* Tata Reference Row */}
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

                    {/* Competitor Rows */}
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
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                delta > 0.3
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

                    {/* Peer Average Summary Row */}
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
          )}

          {/* TAB 4: FEATURE-VALUE MAP */}
          {activeTab === "valuemap" && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  Tata {data.model_name} — Price vs Feature Count Density Analysis
                </h3>
                <p className="text-xs text-slate-500">
                  Value efficiency metric: Feature Count per Lakh across showroom variants. Higher score represents greater consumer value proposition.
                </p>
              </div>

              {/* Bar Chart: Value Scores by Variant */}
              <div className="h-[320px] w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.variant_ladder.slice(0, 16)}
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
                    <Bar dataKey="value_score" fill="#3b82f6" radius={[4, 4, 0, 0]}>
                      {data.variant_ladder.slice(0, 16).map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.value_score >= 15 ? "#059669" : entry.value_score >= 12 ? "#2563eb" : "#9333ea"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="flex items-center justify-center gap-6 text-xs pt-1 border-t border-slate-100">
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
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ModelWisePricing;
