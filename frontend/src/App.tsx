import { useState } from "react";
import { SiTata } from "react-icons/si";
import { BsFillFuelPumpFill } from "react-icons/bs";
import { FaChargingStation } from "react-icons/fa6";
import FeatureTrendAnalysis from "./components/FeatureTrendAnalysis";

function App() {
  const [vehicleType, setVehicleType] = useState<string>("ICE");

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* FULL WIDTH TATA MOTORS HEADER */}
      <header className="w-full relative overflow-hidden bg-gradient-to-r from-blue-900 via-blue-800 to-blue-950 px-4 sm:px-6 lg:px-8 xl:px-10 py-3.5 shadow-lg">
        <div className="w-full mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SiTata className="text-4xl md:text-5xl text-white" />
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight m-0">
                TATA MOTORS
              </h1>
              <p className="text-blue-200 text-xs md:text-sm m-0">
                Competitive Intelligence & Automotive Feature Trend Platform
              </p>
            </div>
          </div>

          {/* VEHICLE TYPE TOGGLE (ICE vs EV) */}
          <div className="bg-blue-950/60 p-1 rounded-xl flex items-center gap-1 border border-blue-700/50 shadow-inner">
            <button
              onClick={() => setVehicleType("ICE")}
              className={`px-4 py-2 rounded-lg font-bold text-xs md:text-sm transition-all duration-300 flex items-center gap-2 cursor-pointer ${
                vehicleType === "ICE"
                  ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-500/30"
                  : "text-blue-200 hover:bg-blue-800/40 hover:text-white"
              }`}
            >
              <BsFillFuelPumpFill className="text-sm md:text-base" />
              ICE (Petrol/Diesel/CNG)
            </button>
            <button
              onClick={() => setVehicleType("EV")}
              className={`px-4 py-2 rounded-lg font-bold text-xs md:text-sm transition-all duration-300 flex items-center gap-2 cursor-pointer ${
                vehicleType === "EV"
                  ? "bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-md shadow-emerald-500/30"
                  : "text-blue-200 hover:bg-blue-800/40 hover:text-white"
              }`}
            >
              <FaChargingStation className="text-sm md:text-base" />
              EV (Electric)
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT CONTAINER - FEATURE TREND ANALYSIS */}
      <main className="flex-1 w-full mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 pt-2 pb-6">
        <FeatureTrendAnalysis vehicleType={vehicleType} />
      </main>

      {/* FOOTER */}
      {/* <footer className="w-full bg-white border-t border-slate-200 py-3 px-6 text-center text-xs text-slate-500 mt-auto">
        Tata Motors Passenger Vehicles • Competitive Intelligence Platform • Confidential & Proprietary
      </footer> */}
    </div>
  );
}

export default App;
