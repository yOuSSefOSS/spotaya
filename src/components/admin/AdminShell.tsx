"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { CartIcon } from "@/components/CartIcon";
import { ThemeToggle } from "@/components/ThemeProvider";

const NAV_ITEMS: Array<{ href: string; label: string; exact?: boolean; icon: ReactNode }> = [
  {
    href: "/admin",
    label: "Overview",
    exact: true,
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </svg>
    ),
  },
  {
    href: "/admin/orders",
    label: "Orders",
    icon: <CartIcon size={16} strokeWidth={2} />,
  },
  {
    href: "/admin/products",
    label: "Products & Stock",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
        <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
      </svg>
    ),
  },
  {
    href: "/admin/bundles",
    label: "Bundles",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 12v10H4V12" />
        <path d="M2 7h20v5H2z" />
        <path d="M12 22V7" />
        <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7Z" />
        <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7Z" />
      </svg>
    ),
  },
  {
    href: "/admin/promos",
    label: "Promo Codes",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
        <path d="M13 5v2M13 17v2M13 11v2" />
      </svg>
    ),
  },
  {
    href: "/admin/shipping",
    label: "Shipping Zones",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
        <path d="M15 18H9" />
        <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
        <circle cx="17" cy="18" r="2" />
        <circle cx="7" cy="18" r="2" />
      </svg>
    ),
  },
  {
    href: "/admin/telegram",
    label: "Telegram Bot",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m22 2-7 20-4-9-9-4Z" />
        <path d="M22 2 11 13" />
      </svg>
    ),
  },
  {
    href: "/admin/settings",
    label: "Settings",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
      </svg>
    ),
  },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/admin";
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col lg:flex-row">
      {/* Sidebar — sticky full-height on desktop so Appearance toggle & navigation stay accessible */}
      <aside className="no-print w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-e border-line bg-surface flex flex-col lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <Link href="/admin" className="flex items-center gap-2.5 group">
            <Image
              src="/images/spotaya-logo-sm.png"
              alt="spotaya"
              width={420}
              height={120}
              className="h-8 w-auto transition-transform duration-200 group-hover:scale-[1.03]"
            />
            <span className="rounded-full border border-pine/30 bg-pine/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-pine-text">
              Admin
            </span>
          </Link>
          <div className="lg:hidden">
            <ThemeToggle compact />
          </div>
        </div>

        <nav className="flex lg:flex-col gap-1 overflow-x-auto p-3 flex-1">
          {NAV_ITEMS.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`group flex items-center gap-2.5 whitespace-nowrap rounded-2xl px-3.5 py-2.5 text-sm font-bold transition-all duration-200 ${
                  active
                    ? "bg-pine text-white shadow-md shadow-pine/25"
                    : "text-ink-muted hover:bg-canvas hover:text-ink hover:translate-x-0.5"
                }`}
              >
                <span className={active ? "text-ochre-bright" : "opacity-75 group-hover:opacity-100"}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:flex flex-col gap-2.5 border-t border-line p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-muted">Appearance</span>
            <ThemeToggle />
          </div>
          <Link
            href="/en"
            target="_blank"
            className="rounded-xl border border-line bg-canvas px-3.5 py-2 text-center text-xs font-bold text-ink hover:border-pine/50 hover:text-pine-text transition-colors"
          >
            Open Storefront ↗
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-xl px-3.5 py-2 text-xs font-bold text-ink-muted hover:bg-red-500/10 hover:text-red-500 transition-colors"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        <div className="no-print lg:hidden flex items-center justify-end gap-4 border-b border-line bg-surface px-4 py-2.5 text-xs">
          <Link href="/en" target="_blank" className="font-bold text-pine-text">
            Storefront ↗
          </Link>
          <button type="button" onClick={handleLogout} className="font-bold text-red-500">
            Sign out
          </button>
        </div>
        <main className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
