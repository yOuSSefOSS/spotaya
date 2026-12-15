import Link from "next/link";
import { redirect } from "next/navigation";
import { DeleteOrderButton } from "@/components/admin/DeleteOrderButton";
import { ORDER_STATUSES } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getStoreSettings } from "@/lib/catalog";
import { formatDate, formatMoney, whatsappLink } from "@/lib/format";
import { listOrdersPaginated } from "@/lib/orders";
import { getSiteUrl } from "@/lib/site";
import {
  buildOrderTemplateVars,
  getDefaultAdminWhatsAppPreset,
  renderWhatsAppTemplate,
  selectAdminWhatsAppTemplate,
} from "@/lib/whatsapp-templates";

export default async function AdminOrdersPage(props: PageProps<"/admin/orders">) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const sp = await props.searchParams;
  const status = typeof sp.status === "string" ? sp.status : "all";
  const payment = typeof sp.payment === "string" ? sp.payment : "all";
  const q = typeof sp.q === "string" ? sp.q : "";
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : "1") || 1);

  const [result, settings] = await Promise.all([
    listOrdersPaginated({
      status,
      paymentMethod: payment,
      query: q,
      page,
      pageSize: 25,
    }),
    getStoreSettings(undefined, { fresh: true }),
  ]);
  const siteUrl = getSiteUrl();

  const makeParams = (extra?: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    if (status !== "all") p.set("status", status);
    if (payment !== "all") p.set("payment", payment);
    if (q) p.set("q", q);
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        if (v) p.set(k, v);
      }
    }
    const qs = p.toString();
    return qs ? `?${qs}` : "";
  };

  const standardExportHref = `/api/admin/orders/export${makeParams()}`;
  const bostaExportHref = `/api/admin/orders/export${makeParams({ format: "bosta" })}`;
  const mylerzExportHref = `/api/admin/orders/export${makeParams({ format: "mylerz" })}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Orders ({result.totalCount})</h1>
          <p className="text-xs text-ink-muted">
            Manage confirmations, deposits, InstaPay transfers, manual DM orders & Egypt courier exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/orders/new"
            className="glare-btn rounded-full bg-ochre px-4 py-2 text-xs font-extrabold text-[#0b130f] shadow-md shadow-ochre/20 hover:bg-ochre-hover"
          >
            + Manual Order
          </Link>
          <a
            href={standardExportHref}
            className="rounded-full bg-pine px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-pine-dark transition-colors"
          >
            CSV
          </a>
          <a
            href={bostaExportHref}
            className="rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink hover:border-pine/50 hover:text-pine-text transition-colors"
          >
            Bosta CSV
          </a>
          <a
            href={mylerzExportHref}
            className="rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink hover:border-pine/50 hover:text-pine-text transition-colors"
          >
            Mylerz CSV
          </a>
        </div>
      </div>

      {/* Filters */}
      <form className="surface-card rounded-3xl p-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search order #, name, phone, city, tracking…"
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
        {result.orders.length === 0 ? (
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
                  <th className="px-4 py-3 text-end">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.orders.map((order) => {
                  const orderLocale = order.locale === "ar" ? "ar" : "en";
                  const receiptUrl = `${siteUrl}/${orderLocale}/orders/${encodeURIComponent(order.number)}?token=${encodeURIComponent(order.accessToken)}`;
                  const tpl = selectAdminWhatsAppTemplate(
                    getDefaultAdminWhatsAppPreset(order),
                    settings,
                    orderLocale,
                  );
                  const waMsg = renderWhatsAppTemplate(
                    tpl,
                    buildOrderTemplateVars(order, settings, orderLocale, {
                      receiptUrl,
                      hideSurpriseGameName: true,
                    }),
                  );
                  const waHref = whatsappLink(`20${order.phone.replace(/^0/, "")}`, waMsg);
                  return (
                    <tr key={order.id} className="hover:bg-canvas/70 transition-colors">
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="font-bold text-pine-text hover:underline"
                        >
                          {order.number}
                        </Link>
                        <p className="text-[11px] text-ink-muted">
                          {formatDate(order.createdAt, "en")}
                          {order.source !== "web" ? ` · ${order.source.toUpperCase()}` : ""}
                        </p>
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
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noreferrer"
                            title="Send default WhatsApp order message"
                            className="inline-flex items-center rounded-full bg-[#167D42]/15 border border-[#167D42]/35 px-3 py-1 text-[11px] font-bold text-[#167D42] dark:text-[#4ade80] hover:bg-[#167D42] hover:text-white transition-colors"
                          >
                            WhatsApp ↗
                          </a>
                          <DeleteOrderButton
                            orderId={order.id}
                            orderNumber={order.number}
                            status={order.status}
                            hasPromo={Boolean(order.promoCode)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Controls */}
        {result.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line bg-canvas/50 px-5 py-3.5 text-xs">
            <span className="font-semibold text-ink-muted">
              Page {result.page} of {result.totalPages} ({result.totalCount} total)
            </span>
            <div className="flex items-center gap-2">
              {result.page > 1 && (
                <Link
                  href={`/admin/orders${makeParams({ page: String(result.page - 1) })}`}
                  className="rounded-full border border-line bg-surface px-3.5 py-1.5 font-bold text-ink hover:border-pine/50"
                >
                  ← Previous
                </Link>
              )}
              {result.page < result.totalPages && (
                <Link
                  href={`/admin/orders${makeParams({ page: String(result.page + 1) })}`}
                  className="rounded-full border border-line bg-surface px-3.5 py-1.5 font-bold text-ink hover:border-pine/50"
                >
                  Next →
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
