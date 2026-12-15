import Link from "next/link";
import { redirect } from "next/navigation";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAllProductsWithVariants, getStoreSettings } from "@/lib/catalog";
import { cairoDateBoundaryToIso, formatDate, formatMoney, toCairoDateInput } from "@/lib/format";
import { getOrderKpis, listOrders } from "@/lib/orders";

type DateRangeKey = "today" | "7d" | "30d" | "all";

const RANGES: Array<{ key: DateRangeKey; label: string }> = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "all", label: "All time" },
];

function computeFromDate(range: DateRangeKey): Date | undefined {
  const now = new Date();
  if (range === "today") {
    const cairoToday = toCairoDateInput(now);
    const startIso = cairoToday ? cairoDateBoundaryToIso(cairoToday, "start") : null;
    return startIso ? new Date(startIso) : new Date(now.getTime() - 24 * 60 * 60 * 1000);
  }
  if (range === "7d") {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  }
  if (range === "30d") {
    return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }
  return undefined;
}

export default async function AdminOverviewPage(props: PageProps<"/admin">) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const sp = await props.searchParams;
  const rawRange = typeof sp.range === "string" ? sp.range : "all";
  const range: DateRangeKey = (["today", "7d", "30d", "all"] as const).includes(
    rawRange as DateRangeKey,
  )
    ? (rawRange as DateRangeKey)
    : "all";
  const from = computeFromDate(range);

  const [kpis, recentOrders, products, settings] = await Promise.all([
    getOrderKpis({ from }),
    listOrders({ limit: 8, from }),
    getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true, fresh: true }),
    getStoreSettings(undefined, { fresh: true }),
  ]);

  // Exclude inactive products from low-stock alerts
  const lowStockLimit = settings.lowStockBadgeThreshold ?? 5;
  const lowStock =
    lowStockLimit > 0
      ? products
          .filter((p) => p.active)
          .flatMap((p) =>
            p.variants
              .filter((v) => v.active && v.stock <= lowStockLimit)
              .map((v) => ({ productName: p.name, variantName: v.name, stock: v.stock, id: v.id })),
          )
      : [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
            Store Overview
          </h1>
          <p className="text-sm text-ink-muted mt-0.5">
            Active season: <strong className="uppercase text-pine-text">{settings.activeSeason}</strong>{" "}
            · Auto-discount: {settings.autoDiscountPercent}% over EGP {settings.autoDiscountThreshold}{" "}
            · Direct COD max: EGP {settings.codDirectMax}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/orders/new"
            className="glare-btn rounded-full bg-ochre px-5 py-2.5 text-xs font-extrabold text-[#0b130f] shadow-md shadow-ochre/20 hover:bg-ochre-hover"
          >
            + Manual Order
          </Link>
          <a
            href="/api/admin/orders/export"
            download="spotaya-orders.csv"
            className="glare-btn rounded-full bg-pine px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark"
          >
            Export Orders CSV
          </a>
        </div>
      </div>

      {/* Date-Range KPI Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {RANGES.map((r) => (
          <Link
            key={r.key}
            href={r.key === "all" ? "/admin" : `/admin?range=${r.key}`}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
              range === r.key
                ? "bg-pine text-white shadow-sm shadow-pine/25"
                : "border border-line bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            {r.label}
          </Link>
        ))}
      </div>

      {/* KPI Cards (computed directly via SQL aggregates) */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-3">
        <SpotlightCard className="rounded-3xl p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">Total Orders</p>
          <p className="text-3xl font-extrabold text-ink mt-1.5">{kpis.totalOrders}</p>
          <p className="text-[11px] text-ink-muted mt-1">{kpis.deliveredOrders} delivered</p>
        </SpotlightCard>

        <Link href="/admin/orders?status=pending_whatsapp" className="block">
          <SpotlightCard accent="amber" className="rounded-3xl p-5 h-full">
            <p className="text-xs font-bold uppercase tracking-wider text-ochre-dark">
              Pending WhatsApp
            </p>
            <p className="text-3xl font-extrabold text-ink mt-1.5">{kpis.pendingWhatsapp}</p>
            <p className="text-[11px] text-ink-muted mt-1">COD &gt; EGP {settings.codDirectMax}</p>
          </SpotlightCard>
        </Link>

        <Link href="/admin/orders?status=awaiting_payment" className="block">
          <SpotlightCard accent="emerald" className="rounded-3xl p-5 h-full">
            <p className="text-xs font-bold uppercase tracking-wider text-pine-text">
              Awaiting InstaPay
            </p>
            <p className="text-3xl font-extrabold text-ink mt-1.5">{kpis.awaitingInstapay}</p>
            <p className="text-[11px] text-ink-muted mt-1">Verify screenshot</p>
          </SpotlightCard>
        </Link>

        <SpotlightCard accent="amber" className="rounded-3xl p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Active Revenue
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-ink mt-1.5">
            {formatMoney(kpis.activeRevenue, "en")}
          </p>
          <p className="text-[11px] text-ink-muted mt-1">Excludes cancelled & returned</p>
        </SpotlightCard>

        <SpotlightCard accent="emerald" className="rounded-3xl p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Average Order Value
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-ink mt-1.5">
            {formatMoney(kpis.averageOrderValue, "en")}
          </p>
          <p className="text-[11px] text-ink-muted mt-1">{kpis.activeOrdersCount} active orders</p>
        </SpotlightCard>

        <SpotlightCard className="rounded-3xl p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Low Stock Alerts
          </p>
          <p className="text-3xl font-extrabold text-ink mt-1.5">{lowStock.length}</p>
          <p className="text-[11px] text-ink-muted mt-1">Active variants ≤ {lowStockLimit} units</p>
        </SpotlightCard>
      </div>

      {/* Low Stock Alert */}
      {lowStock.length > 0 && (
        <div className="rounded-3xl border border-ochre/45 bg-ochre/12 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-ochre-dark">Low Stock Alerts (≤ {lowStockLimit} units)</h2>
            <Link href="/admin/products" className="text-xs font-bold text-ochre-dark underline">
              Manage Stock
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {lowStock.map((item) => (
              <span
                key={item.id}
                className="rounded-full bg-surface px-3 py-1 text-xs font-bold text-ink border border-ochre/35"
              >
                {item.productName} ({item.variantName}): {item.stock} left
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Recent Orders */}
      <section className="surface-card rounded-3xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <h2 className="text-base font-extrabold text-ink">Recent Orders</h2>
          <Link href="/admin/orders" className="text-xs font-bold text-pine-text hover:underline">
            View all →
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <div className="p-10 text-center text-sm text-ink-muted">
            No orders in this range yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-canvas-deep/60 text-xs uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-3 text-start">Order</th>
                  <th className="px-4 py-3 text-start">Customer</th>
                  <th className="px-4 py-3 text-start">Payment</th>
                  <th className="px-4 py-3 text-start">Status</th>
                  <th className="px-4 py-3 text-end">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-canvas/70 transition-colors">
                    <td className="px-4 py-3 font-bold">
                      <Link href={`/admin/orders/${order.id}`} className="text-pine-text hover:underline">
                        {order.number}
                      </Link>
                      <p className="text-[11px] font-normal text-ink-muted">
                        {formatDate(order.createdAt, "en")}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-ink">{order.customerName}</p>
                      <p className="text-xs text-ink-muted">
                        {order.phone} · {order.governorateName}
                      </p>
                    </td>
                    <td className="px-4 py-3 uppercase text-xs font-bold text-ink-muted">
                      {order.paymentMethod}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full border border-line bg-canvas px-2.5 py-1 text-xs font-bold text-ink">
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-end font-extrabold text-ink">
                      {formatMoney(order.total, "en")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
