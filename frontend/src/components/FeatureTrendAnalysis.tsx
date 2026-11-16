import React, { useState } from "react";
import { TrendingUp, Car, Layers } from "lucide-react";
import ModelWiseProgression from "./ModelWiseProgression";
import SegmentWiseProgression from "./SegmentWiseProgression";

interface Props {
  vehicleType?: string;
}

const FeatureTrendAnalysis: React.FC<Props> = ({ vehicleType = "ICE" }) => {
  // Mode Selection: 'model' is primary, 'segment' is secondary
  const [viewMode, setViewMode] = useState<"model" | "segment">("model");

  return (
    <div className="max-w-[1440px] mx-auto px-4 py-4 animate-fadeIn">
      {/* 1. TOP TITLE & MODE TOGGLE */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b-2 border-blue-600 bg-white p-3 rounded-xl shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
            <TrendingUp className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <h2 className="text-lg md:text-xl text-slate-800 font-bold m-0 tracking-tight">Feature Trend Analysis</h2>
            <p className="text-xs text-slate-500 m-0">Cross-generational adoption trajectories and head-to-head competitor benchmarking</p>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            onClick={() => setViewMode("model")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              viewMode === "model"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Car className="w-4 h-4" />
            Model Wise Progression
          </button>
          <button
            onClick={() => setViewMode("segment")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              viewMode === "segment"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Layers className="w-4 h-4" />
            Segment Wise Progression
          </button>
        </div>
      </div>

      {viewMode === "model" ? (
        <ModelWiseProgression vehicleType={vehicleType} />
      ) : (
        <SegmentWiseProgression vehicleType={vehicleType} />
      )}
    </div>
  );
};

export default FeatureTrendAnalysis;
