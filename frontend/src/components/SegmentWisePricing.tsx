import React, { useState, useEffect, useMemo } from "react";
import {
  Layers,
  IndianRupee,
  TrendingUp,
  SlidersHorizontal,
  Search,
  Car,
  AlertCircle,
  HelpCircle,
  Clock,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Zap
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
  is_tata: boolean;
  base_price: number;
  top_price: number;
  avg_price: number;
  price_spread: number;
  variant_count: number;
  base_variant: string | null;
  top_variant: string | null;
  avg_features: number;
  value_density_score: number;
  value_rank?: number;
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

interface UpcomingDisruption {
  model_name: string;
  company_name: string;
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
  brand_positioning: ModelPositioning[];
  historical_price_bands: HistoricalBand[];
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
  };
}

const SegmentWisePricing: React.FC<Props> = ({ vehicleType = "ICE" }) => {
  const [segments, setSegments] = useState<PriceSegmentMeta[]>([]);
  const [segmentsLoading, setSegmentsLoading] = useState<boolean>(true);
  const [selectedSegment, setSelectedSegment] = useState<string>("");

  const [data, setData] = useState<SegmentPriceData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"positioning" | "historical" | "table" | "upcoming">("positioning");
  const [searchQuery, setSearchQuery] = useState<string>("");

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
          if (res.data.segments.length > 0) {
            const hasExisting = res.data.segments.some((s: PriceSegmentMeta) => s.segment_name === selectedSegment);
            if (!selectedSegment || !hasExisting) {
              const defaultSeg = res.data.segments.find((s: PriceSegmentMeta) => s.segment_name.toLowerCase().includes("compact suv"))
                || res.data.segments[0];
              setSelectedSegment(defaultSeg.segment_name);
            }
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

  // 2. Fetch segment price data
  useEffect(() => {
    if (!selectedSegment) return;

    const fetchData = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await cachedPost(`${BASE_URL}/price-trends/segment-data`, {
          segment: selectedSegment,
          vehicle_type: vehicleType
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
  }, [selectedSegment, vehicleType]);

  // Filter models for search
  const filteredModels = useMemo(() => {
    if (!data?.brand_positioning) return [];
    if (!searchQuery.trim()) return data.brand_positioning;
    const q = searchQuery.toLowerCase().trim();
    return data.brand_positioning.filter(
      (m) =>
        m.model_name.toLowerCase().includes(q) ||
        m.company_name.toLowerCase().includes(q)
    );
  }, [data?.brand_positioning, searchQuery]);

  return (
    <div className="space-y-4">
      {/* 1. SELECTION BAR */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3 flex-1 min-w-0">
          <div className="w-full sm:w-[240px] md:w-[260px] flex-shrink-0">
            <label className="flex items-center gap-1 text-[12px] font-semibold text-[#555] mb-1 uppercase tracking-[0.5px]">
              <Layers className="text-[14px] text-blue-600" />
              Select Segment
            </label>
            <select
              className="w-full p-[7px_10px] text-[13px] border border-[#e0e0e0] rounded-[8px] bg-white cursor-pointer transition-all duration-300 hover:border-blue-500 focus:outline-none focus:border-blue-500 disabled:opacity-60"
              value={selectedSegment}
              onChange={(e) => setSelectedSegment(e.target.value)}
              disabled={segmentsLoading}
            >
              {segmentsLoading ? (
                <option>Loading segments...</option>
              ) : segments.length === 0 ? (
                <option>No segments available</option>
              ) : (
                segments.map((s) => (
                  <option key={s.segment_name} value={s.segment_name}>
                    {s.segment_name} ({s.model_count} Models | ₹{s.min_price}L - ₹{s.max_price}L)
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* View Mode Pill Switcher */}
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
            <button
              onClick={() => setActiveTab("upcoming")}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === "upcoming" ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Upcoming Disruption Radar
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
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Segment Entry Floor
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-blue-900">
                  ₹{data.kpis.segment_min_price.toFixed(2)}L
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5 truncate" title={data.kpis.entry_floor_leader || ""}>
                {data.kpis.entry_floor_leader || "Lowest entry trim"}
              </span>
            </div>

            {/* KPI 2: Premium Ceiling */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Segment Price Ceiling
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-purple-900">
                  ₹{data.kpis.segment_max_price.toFixed(2)}L
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5 truncate" title={data.kpis.premium_ceiling_leader || ""}>
                {data.kpis.premium_ceiling_leader || "Highest flagship"}
              </span>
            </div>

            {/* KPI 3: Segment Span Width */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Segment Spread
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-slate-900">
                  ₹{data.kpis.segment_spread.toFixed(2)}L
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5">Total price breadth</span>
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
              <span className="text-[10px] text-slate-500 block mt-0.5">{data.kpis.total_variants} Total Trims</span>
            </div>

            {/* KPI 5: Tata Fleet Share */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Tata Variant Share
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-blue-900">
                  {data.kpis.tata_variant_share_pct}%
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {data.kpis.tata_models_count} Tata Model{data.kpis.tata_models_count > 1 ? "s" : ""}
              </span>
            </div>

            {/* KPI 6: Upcoming Disruptions */}
            <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Upcoming Launches
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-lg font-extrabold text-amber-700">
                  {data.kpis.upcoming_models_count}
                </span>
                <span className="text-xs text-slate-500 font-normal">Radar</span>
              </div>
              <span className="text-[10px] text-amber-800 font-semibold block mt-0.5">Tracked on Pipeline</span>
            </div>
          </div>

          {/* 3. TAB CONTENT */}

          {/* TAB 1: BRAND POSITIONING SPECTRUM */}
          {activeTab === "positioning" && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-blue-600" />
                  {data.segment_name} — Brand Price Positioning Spectrum
                </h3>
                <p className="text-xs text-slate-500">
                  Horizontal price span of competing models from entry base to flagship trim. Tata models highlighted in blue.
                </p>
              </div>

              {/* Visual Range Chart */}
              <div className="space-y-3 pt-2">
                {data.brand_positioning.map((m) => {
                  const segMin = data.kpis.segment_min_price;
                  const segMax = data.kpis.segment_max_price;
                  const totalRange = segMax - segMin || 1;

                  const leftPct = Math.max(0, Math.min(100, ((m.base_price - segMin) / totalRange) * 100));
                  const widthPct = Math.max(3, Math.min(100 - leftPct, ((m.top_price - m.base_price) / totalRange) * 100));

                  return (
                    <div
                      key={m.model_name}
                      className={`p-2.5 rounded-lg border transition-all ${
                        m.is_tata ? "bg-blue-50/70 border-blue-300" : "bg-slate-50/60 border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${m.is_tata ? "text-blue-900" : "text-slate-900"}`}>
                            {m.company_name} {m.model_name}
                          </span>
                          {m.is_tata && (
                            <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.2 rounded font-bold">
                              TATA OEM
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500">({m.variant_count} Trims)</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-extrabold text-blue-950">
                            ₹{m.base_price.toFixed(2)}L → ₹{m.top_price.toFixed(2)}L
                          </span>
                          <span className="text-[11px] text-slate-500 font-medium">Spread: ₹{m.price_spread.toFixed(2)}L</span>
                        </div>
                      </div>

                      {/* Spectrum Bar Container */}
                      <div className="h-4 bg-slate-200/80 rounded-full relative overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all flex items-center justify-center text-[10px] font-bold text-white shadow-xs ${
                            m.is_tata ? "bg-gradient-to-r from-blue-700 to-blue-500" : "bg-gradient-to-r from-slate-600 to-slate-400"
                          }`}
                          style={{
                            marginLeft: `${leftPct}%`,
                            width: `${widthPct}%`
                          }}
                        >
                          {widthPct > 15 && `₹${m.base_price}L - ₹${m.top_price}L`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Axis Label */}
              <div className="flex justify-between text-[11px] font-bold text-slate-500 px-1 pt-1 border-t border-slate-200">
                <span>Entry: ₹{data.kpis.segment_min_price.toFixed(2)} Lakh</span>
                <span>Midpoint: ₹{((data.kpis.segment_min_price + data.kpis.segment_max_price) / 2).toFixed(2)} Lakh</span>
                <span>Ceiling: ₹{data.kpis.segment_max_price.toFixed(2)} Lakh</span>
              </div>
            </div>
          )}

          {/* TAB 2: HISTORICAL SEGMENT EVOLUTION */}
          {activeTab === "historical" && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                  {data.segment_name} — Historical Price Band Expansion
                </h3>
                <p className="text-xs text-slate-500">
                  Tracking the macroeconomic upward drift and premiumization of the {data.segment_name} segment across generations.
                </p>
              </div>

              {/* Composed Chart */}
              <div className="h-[300px] w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={data.historical_price_bands}
                    margin={{ top: 10, right: 30, left: 20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="period"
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
                        name === "min_price"
                          ? "Segment Entry Floor"
                          : name === "avg_price"
                          ? "Segment Average"
                          : name === "max_price"
                          ? "Segment Flagship Ceiling"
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
                    />
                    <Line
                      type="monotone"
                      dataKey="avg_price"
                      name="Segment Average"
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                      strokeDasharray="4 4"
                      dot={{ r: 4, fill: "#f59e0b" }}
                    />
                    <Area
                      type="monotone"
                      dataKey="min_price"
                      name="Segment Floor"
                      fill="#2563eb"
                      fillOpacity={0.2}
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: "#2563eb" }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              {/* Data Table */}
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
                              Live
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2 font-bold text-blue-900">₹{row.min_price}L</td>
                        <td className="py-2 px-2 text-slate-700 font-semibold">₹{row.avg_price}L</td>
                        <td className="py-2 px-2 font-bold text-purple-900">₹{row.max_price}L</td>
                        <td className="py-2 px-2 text-slate-600 font-medium">₹{row.spread}L</td>
                        <td className="py-2 px-2 text-slate-600">{row.models_count}</td>
                        <td className="py-2 px-2 text-slate-600">{row.variants_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: COMPETITIVE PRICE TABLE */}
          {activeTab === "table" && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                    {data.segment_name} — Detailed Competitor Price & Value Density Table
                  </h3>
                  <p className="text-xs text-slate-500">
                    Comprehensive comparison of all active models in the {data.segment_name} category.
                  </p>
                </div>

                <div className="relative min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search model, brand..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-center border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <tr>
                      <th className="py-2.5 px-3 text-left">Model Name</th>
                      <th className="py-2.5 px-2">Brand OEM</th>
                      <th className="py-2.5 px-2">Entry Base</th>
                      <th className="py-2.5 px-2">Flagship Top</th>
                      <th className="py-2.5 px-2">Fleet Average</th>
                      <th className="py-2.5 px-2">Price Spread</th>
                      <th className="py-2.5 px-2">Variants</th>
                      <th className="py-2.5 px-2">Avg Features</th>
                      <th className="py-2.5 px-2">Value Density</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredModels.map((m) => (
                      <tr
                        key={m.model_name}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          m.is_tata ? "bg-blue-50/40 font-semibold" : ""
                        }`}
                      >
                        <td className="py-2 px-3 text-left font-bold text-slate-900 flex items-center gap-1.5">
                          {m.model_name}
                          {m.is_tata && (
                            <span className="bg-blue-600 text-white text-[10px] px-1.5 py-0.2 rounded font-bold">
                              TATA
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-slate-600">{m.company_name}</td>
                        <td className="py-2 px-2 font-bold text-blue-900">₹{m.base_price.toFixed(2)}L</td>
                        <td className="py-2 px-2 font-bold text-purple-900">₹{m.top_price.toFixed(2)}L</td>
                        <td className="py-2 px-2 font-semibold text-slate-700">₹{m.avg_price.toFixed(2)}L</td>
                        <td className="py-2 px-2 text-slate-600 font-medium">₹{m.price_spread.toFixed(2)}L</td>
                        <td className="py-2 px-2 text-slate-600">{m.variant_count}</td>
                        <td className="py-2 px-2 font-medium text-slate-700">{m.avg_features}</td>
                        <td className="py-2 px-2">
                          <span className="inline-block px-1.5 py-0.5 rounded font-bold text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {m.value_density_score} feat/L
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: UPCOMING DISRUPTION RADAR */}
          {activeTab === "upcoming" && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-600" />
                  {data.segment_name} — Upcoming Market Disruption Radar ({data.upcoming_disruptions.length} Vehicles)
                </h3>
                <p className="text-xs text-slate-500">
                  Anticipated competitor launches, estimated pricing brackets, and direct Tata rival targets in the pipeline.
                </p>
              </div>

              {data.upcoming_disruptions.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-1">
                  {data.upcoming_disruptions.map((u, idx) => (
                    <div
                      key={`${u.model_name}-${idx}`}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 hover:border-blue-400 transition-all space-y-2 shadow-2xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-xs text-slate-900">{u.model_name}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          {u.status}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-600 space-y-1">
                        <div>
                          <span className="text-slate-400">OEM:</span>{" "}
                          <strong className="text-slate-800">{u.company_name}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Est. Price:</span>{" "}
                          <span className="font-bold text-blue-900">
                            {u.expected_price_raw || (u.expected_min ? `₹${u.expected_min}L - ₹${u.expected_max}L` : "TBD")}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Expected Launch:</span>{" "}
                          <span className="font-medium text-slate-800">{u.expected_launch || "TBD"}</span>
                        </div>
                        {u.tata_rival && (
                          <div className="pt-1 border-t border-slate-200 text-blue-900 font-semibold">
                            Target Rival: {u.tata_rival}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center text-slate-400 text-xs">
                  No upcoming launches currently tracked for the {data.segment_name} segment.
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default SegmentWisePricing;
