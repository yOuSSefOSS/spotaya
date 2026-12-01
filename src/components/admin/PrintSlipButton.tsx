"use client";

export function PrintSlipButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="glare-btn rounded-full bg-pine px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark"
    >
      Print / Save PDF
    </button>
  );
}
