"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { getDictionary } from "@/i18n";

export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const pathname = usePathname() || "/en";
  const locale = pathname === "/ar" || pathname.startsWith("/ar/") ? "ar" : "en";
  const dict = getDictionary(locale);

  useEffect(() => {
    console.error("[spotaya] Route error:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-md px-4 py-20 sm:py-24 text-center space-y-5">
      <span className="inline-flex items-center gap-2 rounded-full border border-ochre/35 bg-ochre/12 px-3.5 py-1 text-xs font-extrabold uppercase tracking-widest text-ochre-dark">
        <span className="h-1.5 w-1.5 rounded-full bg-ochre" />
        spotaya
      </span>
      <h1 className="text-3xl font-extrabold tracking-tight text-ink">{dict.error.title}</h1>
      <p className="text-sm text-ink-muted leading-relaxed">{dict.error.body}</p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={reset}
          className="glare-btn min-h-[46px] rounded-full bg-ochre px-7 py-3 text-sm font-extrabold text-[#0b130f] shadow-lg shadow-ochre/20 hover:bg-ochre-hover"
        >
          {dict.error.retry}
        </button>
        <Link
          href={`/${locale}`}
          className="inline-flex min-h-[46px] items-center rounded-full border border-line bg-surface px-6 py-3 text-sm font-bold text-ink hover:border-pine/50"
        >
          {dict.error.home}
        </Link>
      </div>
    </div>
  );
}
