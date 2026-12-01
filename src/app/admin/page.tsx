import Link from "next/link";
import { redirect } from "next/navigation";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAllProductsWithVariants, getStoreSettings } from "@/lib/catalog";
import { formatDate, formatMoney } from "@/lib/format";
import { listOrders } from "@/lib/orders";

export default async function AdminOverviewPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const [orders, products, settings] = await Promise.all([
    listOrders(),
    getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true }),
    getStoreSettings(),
  ]);

  const pendingWhatsapp = orders.filter((o) => o.status === "pending_whatsapp").length;
  const awaitingInstapay = orders.filter((o) => o.status === "awaiting_payment").length;
  const activeRevenue = orders
    .filter((o) => o.status !== "cancelled" && o.status !== "returned")
    .reduce((sum, o) => sum + o.total, 0);

  const lowStock = products.flatMap((p) =>
    p.variants
      .filter((v) => v.active && v.stock <= 5)
      .map((v) => ({ productName: p.name, variantName: v.name, stock: v.stock, id: v.id })),
  );

  const recentOrders = orders.slice(0, 8);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
            Store Overview
          </h1>
          <p className="text-sm text-ink-muted mt-0.5">
            Active season: <strong className="uppercase text-pine-text">{settings.activeSeason}</strong> · Auto-discount: {settings.autoDiscountPercent}% over EGP {settings.autoDiscountThreshold}
          </p>
        </div>
        <Link
          href="/api/admin/orders/export"
          className="glare-btn rounded-full bg-pine px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark"
        >
          Export Orders CSV
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SpotlightCard className="rounded-3xl p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">Total Orders</p>
          <p className="text-3xl font-extrabold text-ink mt-1.5">{orders.length}</p>
        </SpotlightCard>

        <Link href="/admin/orders?status=pending_whatsapp" className="block">
          <SpotlightCard accent="amber" className="rounded-3xl p-5 h-full">
            <p className="text-xs font-bold uppercase tracking-wider text-ochre-dark">
              Pending WhatsApp
            </p>
            <p className="text-3xl font-extrabold text-ink mt-1.5">{pendingWhatsapp}</p>
          </SpotlightCard>
        </Link>

        <Link href="/admin/orders?status=awaiting_payment" className="block">
          <SpotlightCard accent="emerald" className="rounded-3xl p-5 h-full">
            <p className="text-xs font-bold uppercase tracking-wider text-pine-text">
              Awaiting InstaPay
            </p>
            <p className="text-3xl font-extrabold text-ink mt-1.5">{awaitingInstapay}</p>
          </SpotlightCard>
        </Link>

        <SpotlightCard accent="amber" className="rounded-3xl p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Active Revenue
          </p>
          <p className="text-3xl font-extrabold text-ink mt-1.5">{formatMoney(activeRevenue, "en")}</p>
        </SpotlightCard>
      </div>

      {/* Low Stock Alert */}
      {lowStock.length > 0 && (
        <div className="rounded-3xl border border-ochre/45 bg-ochre/12 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-ochre-dark">Low Stock Alerts (≤ 5 units)</h2>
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
            No orders yet. Once customers check out, they&apos;ll appear here.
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
