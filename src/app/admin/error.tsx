"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[spotaya-admin] Route error:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-md py-16 text-center space-y-4">
      <h1 className="text-2xl font-extrabold text-ink">Something went wrong</h1>
      <p className="text-sm text-ink-muted">
        An error occurred while loading this admin view. Try again or return to the overview.
      </p>
      <div className="flex justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={reset}
          className="glare-btn rounded-full bg-pine px-6 py-2.5 text-sm font-bold text-white"
        >
          Retry
        </button>
        <Link
          href="/admin"
          className="rounded-full border border-line bg-surface px-6 py-2.5 text-sm font-bold text-ink"
        >
          Overview
        </Link>
      </div>
    </div>
  );
}
