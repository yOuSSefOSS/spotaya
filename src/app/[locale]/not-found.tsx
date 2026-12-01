"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getDictionary } from "@/i18n";

export default function LocaleNotFound() {
  const pathname = usePathname() || "/en";
  const locale = pathname === "/ar" || pathname.startsWith("/ar/") ? "ar" : "en";
  const dict = getDictionary(locale);

  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center space-y-5">
      <span className="inline-flex items-center gap-2 rounded-full border border-ochre/30 bg-ochre/10 px-3.5 py-1 text-xs font-extrabold uppercase tracking-widest text-ochre-dark">
        <span className="h-1.5 w-1.5 rounded-full bg-ochre animate-pulse" />
        404
      </span>
      <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-ink">
        {dict.notFound.title}
      </h1>
      <p className="text-sm text-ink-muted leading-relaxed">{dict.notFound.body}</p>
      <div className="pt-2">
        <Link
          href={`/${locale}`}
          className="glare-btn inline-flex items-center justify-center rounded-full bg-ochre px-7 py-3 text-sm font-extrabold text-[#0b130f] shadow-lg shadow-ochre/20 hover:bg-ochre-hover"
        >
          {dict.notFound.cta}
        </Link>
      </div>
    </div>
  );
}
