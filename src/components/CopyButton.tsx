"use client";

import { useState } from "react";

export function CopyButton({
  text,
  label = "Copy",
  copiedLabel = "Copied ✓",
}: {
  text: string;
  label?: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`rounded-full border px-3.5 py-1 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-95 shrink-0 ${
        copied
          ? "border-pine bg-pine text-white shadow-sm shadow-pine/30"
          : "border-line bg-surface text-ink hover:border-pine/60 hover:text-pine-text"
      }`}
    >
      {copied ? copiedLabel : label}
    </button>
  );
}
