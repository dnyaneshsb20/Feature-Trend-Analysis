import React, { useState } from "react";
import { TrendingUp, IndianRupee, Car, Layers } from "lucide-react";
import ModelWiseProgression from "./ModelWiseProgression";
import SegmentWiseProgression from "./SegmentWiseProgression";
import ModelWisePricing from "./ModelWisePricing";
import SegmentWisePricing from "./SegmentWisePricing";

interface Props {
  vehicleType?: string;
}

const FeatureTrendAnalysis: React.FC<Props> = ({ vehicleType = "ICE" }) => {
  // Top-Level Module Selection: 'features' vs 'pricing' (defaulted to features)
  const [analysisModule, setAnalysisModule] = useState<"features" | "pricing">("features");
  // Sub-Level Mode Selection: 'model' vs 'segment'
  const [viewMode, setViewMode] = useState<"model" | "segment">("model");

  return (
    <div className="w-full mx-auto pt-1.5 pb-4 animate-fadeIn">
      {/* 1. PRIMARY ANALYSIS MODULE TOGGLE */}
      {/* <div className="w-full bg-slate-100 p-1.5 rounded-xl border border-slate-200 mb-3.5 flex gap-1.5 shadow-2xs">
        <button
          onClick={() => setAnalysisModule("features")}
          className={`w-full py-2.5 px-4 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${analysisModule === "features"
            ? "bg-blue-600 text-white shadow-xs"
            : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
            }`}
        >
          <TrendingUp className="w-4 h-4" />
          Feature Trend Analysis
        </button>
        <button
          onClick={() => setAnalysisModule("pricing")}
          className={`w-full py-2.5 px-4 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${analysisModule === "pricing"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
            }`}
        >
          <IndianRupee className="w-4 h-4" />
          Price Trend Analysis
        </button>
      </div> */}

      {/* 2. SUB-HEADER CARD (TITLE, DESCRIPTION & VIEW MODE TOGGLE) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4 pb-3 border-b-2 border-blue-600 bg-white p-3 rounded-xl shadow-xs">
        {/* Module Title & Icon */}
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
            {analysisModule === "features" ? (
              <TrendingUp className="w-5 h-5 text-blue-600" />
            ) : (
              <IndianRupee className="w-5 h-5 text-blue-600" />
            )}
          </div>
          <div>
            <h2 className="text-lg md:text-xl text-slate-800 font-bold m-0 tracking-tight">
              {analysisModule === "features" ? "Feature Trend Analysis" : "Price Trend Analysis"}
            </h2>
            <p className="text-xs text-slate-500 m-0">
              {analysisModule === "features"
                ? viewMode === "model"
                  ? "Cross-generational adoption trajectories and head-to-head competitor benchmarking"
                  : "Macro segment penetration, adoption diffusion curves, and historical feature milestones"
                : viewMode === "model"
                  ? "Generational price trajectories, showroom variant ladders, and competitive pricing intelligence"
                  : "Macro segment price bands, brand positioning spectrum, and market benchmarking"}
            </p>
          </div>
        </div>

        {/* Action Controls: Sub-View Mode Toggle (Model Wise vs Segment Wise) */}
        {/* <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 self-start lg:self-auto">
          <button
            onClick={() => setViewMode("model")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${viewMode === "model"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
              }`}
          >
            <Car className="w-3.5 h-3.5" />
            Model Wise
          </button>
          Segment Wise commented out for now per requirement
          <button
            onClick={() => setViewMode("segment")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              viewMode === "segment"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Segment Wise
          </button>
         
        </div> */}
      </div>

      {/* 2. DYNAMIC MODULE CONTENT */}
      {/* Model Wise Feature Progression (Segment Wise and Price Trends commented out per requirement) */}
      <ModelWiseProgression vehicleType={vehicleType} />
      {/*
      {analysisModule === "features" ? (
        viewMode === "model" ? (
          <ModelWiseProgression vehicleType={vehicleType} />
        ) : (
          <SegmentWiseProgression vehicleType={vehicleType} />
        )
      ) : (
        viewMode === "model" ? (
          <ModelWisePricing vehicleType={vehicleType} />
        ) : (
          <SegmentWisePricing vehicleType={vehicleType} />
        )
      )}
      */}
    </div>
  );
};

export default FeatureTrendAnalysis;
