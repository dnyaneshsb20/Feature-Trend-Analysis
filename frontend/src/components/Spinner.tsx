import React from "react";

// Minimal spinner component for loading states
export const Spinner: React.FC<{ message?: string }> = ({ message = "Loading..." }) => (
  <div className="flex flex-col items-center justify-center p-[40px_10px] gap-3">
    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-500 mb-2" />
    <p className="text-gray-600 text-[14px] font-medium text-center">{message}</p>
  </div>
);

export default Spinner;
