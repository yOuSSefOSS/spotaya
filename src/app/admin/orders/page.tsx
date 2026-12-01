import Link from "next/link";
import { redirect } from "next/navigation";
import { ORDER_STATUSES } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { formatDate, formatMoney } from "@/lib/format";
import { listOrders } from "@/lib/orders";

export default async function AdminOrdersPage(props: PageProps<"/admin/orders">) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const sp = await props.searchParams;
  const status = typeof sp.status === "string" ? sp.status : "all";
  const payment = typeof sp.payment === "string" ? sp.payment : "all";
  const q = typeof sp.q === "string" ? sp.q : "";

  const orders = await listOrders({ status, paymentMethod: payment, query: q });

  const exportParams = new URLSearchParams();
  if (status !== "all") exportParams.set("status", status);
  if (payment !== "all") exportParams.set("payment", payment);
  if (q) exportParams.set("q", q);
  const exportHref = `/api/admin/orders/export${exportParams.toString() ? `?${exportParams.toString()}` : ""}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Orders ({orders.length})</h1>
          <p className="text-xs text-ink-muted">
            Manage confirmations, deposits, InstaPay transfers, and courier exports.
          </p>
        </div>
        <a
          href={exportHref}
          className="glare-btn rounded-full bg-pine px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark"
        >
          Export Filtered CSV
        </a>
      </div>

      {/* Filters */}
      <form className="surface-card rounded-3xl p-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search order #, name, phone, city…"
          className="flex-1 min-w-[200px] rounded-xl border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-pine focus:bg-surface focus:outline-none"
        />

        <select
          name="status"
          defaultValue={status}
          className="rounded-xl border border-line px-3 py-2 text-sm text-ink bg-canvas focus:border-pine focus:outline-none"
        >
          <option value="all">All statuses</option>
          {ORDER_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          name="payment"
          defaultValue={payment}
          className="rounded-xl border border-line px-3 py-2 text-sm text-ink bg-canvas focus:border-pine focus:outline-none"
        >
          <option value="all">All payments</option>
          <option value="cod">COD</option>
          <option value="instapay">InstaPay</option>
        </select>

        <button
          type="submit"
          className="glare-btn rounded-full bg-ink px-5 py-2 text-xs font-bold text-ink-inv hover:bg-pine hover:text-white"
        >
          Filter
        </button>
      </form>

      {/* Table */}
      <div className="surface-card rounded-3xl overflow-hidden">
        {orders.length === 0 ? (
          <div className="p-12 text-center text-sm text-ink-muted">No matching orders found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-canvas-deep/60 text-xs uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-3 text-start">Order</th>
                  <th className="px-4 py-3 text-start">Customer</th>
                  <th className="px-4 py-3 text-start">Governorate</th>
                  <th className="px-4 py-3 text-start">Items</th>
                  <th className="px-4 py-3 text-start">Payment</th>
                  <th className="px-4 py-3 text-start">Status</th>
                  <th className="px-4 py-3 text-end">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-canvas/70 transition-colors">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="font-bold text-pine-text hover:underline"
                      >
                        {order.number}
                      </Link>
                      <p className="text-[11px] text-ink-muted">{formatDate(order.createdAt, "en")}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-ink">{order.customerName}</p>
                      <p className="text-xs text-ink-muted">{order.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink">
                      {order.governorateName}
                      <p className="text-ink-muted">{order.city}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-muted">
                      {order.items.length} line(s)
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-extrabold uppercase text-ink">{order.paymentMethod}</span>
                      <p className="text-ink-muted">{order.paymentStatus}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                          order.status === "pending_whatsapp"
                            ? "border border-ochre/35 bg-ochre/15 text-ochre-dark"
                            : order.status === "awaiting_payment"
                              ? "border border-sky-500/35 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                              : order.status === "cancelled" || order.status === "returned"
                                ? "border border-red-500/35 bg-red-500/15 text-red-600 dark:text-red-300"
                                : "border border-pine/30 bg-pine/15 text-pine-text"
                        }`}
                      >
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
      </div>
    </div>
  );
}
