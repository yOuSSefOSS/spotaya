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
      className={`min-h-[44px] rounded-full border px-4 py-1.5 text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-95 shrink-0 ${
        copied
          ? "border-pine bg-pine text-white shadow-sm shadow-pine/30"
          : "border-line bg-surface text-ink hover:border-pine/60 hover:text-pine-text"
      }`}
    >
      {copied ? copiedLabel : label}
    </button>
  );
}

/** Copies the current browser receipt URL (including `?token=...`) cleanly on client click. */
export function CopyReceiptLinkButton({
  label = "Copy receipt link",
  copiedLabel = "Receipt link copied ✓",
}: {
  label?: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-bold transition-all active:scale-95 ${
        copied
          ? "border-pine bg-pine text-white shadow-sm shadow-pine/25"
          : "border-line bg-canvas text-ink hover:border-pine/60 hover:text-pine-text"
      }`}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" strokeLinecap="round" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" strokeLinecap="round" />
      </svg>
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}
