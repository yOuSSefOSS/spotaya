import crypto from "node:crypto";
import { and, desc, eq, gte, ilike, inArray, isNull, lt, lte, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import {
  orderItems,
  orders,
  productVariants,
  promoCodes,
  type Order,
  type OrderItem,
  type OrderSource,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from "@/db/schema";
import type { Locale } from "@/i18n/config";
import type { CartItem, PricedCart } from "./cart-types";
import { CACHE_TAGS, loadPricingContext, revalidateCatalogTags } from "./catalog";
import { getPgConstraintName, getPgErrorCode } from "./db-errors";
import { normalizeEgyptianMobile } from "./format";
import { collectVariantDeductions, priceCart } from "./pricing";
import { SURPRISE_PICK_VARIANT_LABEL } from "./whatsapp-templates";

export type PlaceOrderInput = {
  items: CartItem[];
  promoCode?: string | null;
  freeGameProductId?: number | null;
  customerName: string;
  phone: string;
  altPhone?: string | null;
  email?: string | null;
  governorateCode: string;
  city: string;
  address: string;
  notes?: string | null;
  paymentMethod: PaymentMethod;
  locale: Locale;
  idempotencyKey?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  source?: OrderSource;
  adminNotes?: string | null;
  markConfirmed?: boolean;
};

export type PlaceOrderResult =
  | {
      ok: true;
      order: Order;
      items: OrderItem[];
      priced?: PricedCart;
      idempotentReplay?: boolean;
    }
  | {
      ok: false;
      reason:
        | "empty_cart"
        | "cart_issues"
        | "invalid_phone"
        | "invalid_governorate"
        | "promo_invalid"
        | "stock_conflict"
        | "idempotency_conflict"
        | "payment_method_disabled"
        | "email_required";
      priced?: PricedCart;
    };

export type OrderWithItems = Order & {
  items: OrderItem[];
};

/**
 * Strict allowed status transition graph to prevent invalid operational jumps
 * (e.g. shipping a cancelled order without reopening it, or double-restocking a returned order).
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ["confirmed", "shipped", "cancelled"],
  pending_whatsapp: ["confirmed", "cancelled"],
  awaiting_payment: ["confirmed", "cancelled"],
  confirmed: ["shipped", "delivered", "cancelled"],
  shipped: ["delivered", "returned", "cancelled"],
  delivered: ["returned"],
  cancelled: ["new", "pending_whatsapp", "awaiting_payment", "confirmed"],
  returned: [],
};

export function isAllowedStatusTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

/** Unambiguous uppercase alphanumeric alphabet (excludes 0/O and 1/I/L for phone readability). */
const ORDER_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function generateOrderNumber(now = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += ORDER_ALPHABET[crypto.randomInt(0, ORDER_ALPHABET.length)];
  }
  return `SPT-${yy}${mm}-${code}`;
}

function sortVariantEntries(counts: Map<number, number>): Array<[number, number]> {
  return [...counts.entries()].sort((a, b) => a[0] - b[0]);
}

async function findOrderByIdempotencyKey(key: string, db: DB): Promise<OrderWithItems | null> {
  const [existing] = await db
    .select()
    .from(orders)
    .where(eq(orders.idempotencyKey, key))
    .limit(1);
  if (!existing) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, existing.id));
  return { ...existing, items };
}

export async function placeOrder(input: PlaceOrderInput, dbArg?: DB): Promise<PlaceOrderResult> {
  const normalizedPhone = normalizeEgyptianMobile(input.phone);
  if (!normalizedPhone) {
    return { ok: false, reason: "invalid_phone" };
  }

  const normalizedAltPhone = input.altPhone?.trim()
    ? normalizeEgyptianMobile(input.altPhone)
    : null;
  if (input.altPhone?.trim() && !normalizedAltPhone) {
    return { ok: false, reason: "invalid_phone" };
  }

  if (!input.items.length) {
    return { ok: false, reason: "empty_cart" };
  }

  const rawKey = input.idempotencyKey?.trim() || "";
  const cleanIdempotencyKey = /^[A-Za-z0-9._:-]{8,120}$/.test(rawKey) ? rawKey : null;
  const db = dbArg ?? (await getDb());

  if (cleanIdempotencyKey) {
    const existing = await findOrderByIdempotencyKey(cleanIdempotencyKey, db);
    if (existing) {
      // Never replay another customer's order/accessToken if phone does not match
      if (existing.phone !== normalizedPhone) {
        return { ok: false, reason: "idempotency_conflict" };
      }
      const { items, ...order } = existing;
      return { ok: true, order, items, idempotentReplay: true };
    }
  }

  const maxNumberRetries = 5;
  for (let attempt = 0; attempt < maxNumberRetries; attempt++) {
    try {
      const result = await db.transaction<PlaceOrderResult>(async (tx) => {
        const ctx = await loadPricingContext(
          {
            promoCode: input.promoCode,
            governorateCode: input.governorateCode,
          },
          tx,
        );

        if (!ctx.governorate || !ctx.governorate.active) {
          return { ok: false, reason: "invalid_governorate" };
        }

        if (
          (input.source ?? "web") === "web" &&
          ((input.paymentMethod === "cod" && ctx.settings.codEnabled === false) ||
            (input.paymentMethod === "instapay" && ctx.settings.instapayEnabled === false))
        ) {
          return { ok: false, reason: "payment_method_disabled" };
        }

        if (
          (input.source ?? "web") === "web" &&
          ctx.settings.checkoutRequireEmail &&
          !input.email?.trim()
        ) {
          return { ok: false, reason: "email_required" };
        }

        const priced = priceCart(
          {
            items: input.items,
            promoCode: input.promoCode,
            freeGameProductId: input.freeGameProductId,
          },
          ctx,
        );

        if (priced.lines.length === 0) {
          return { ok: false, reason: "empty_cart", priced };
        }

        if (priced.hasIssues) {
          return { ok: false, reason: "cart_issues", priced };
        }

        if (priced.subtotal <= 0) {
          return { ok: false, reason: "empty_cart", priced };
        }

        if (
          ctx.settings.promoCodesEnabled !== false &&
          input.promoCode?.trim() &&
          priced.promo.status !== "applied" &&
          priced.promo.status !== "not_better"
        ) {
          return { ok: false, reason: "promo_invalid", priced };
        }

        // Deduct variant stock in deterministic ascending variantId order to prevent Postgres deadlocks.
        const deductions = sortVariantEntries(collectVariantDeductions(priced));
        for (const [variantId, qty] of deductions) {
          const updated = await tx
            .update(productVariants)
            .set({ stock: sql`${productVariants.stock} - ${qty}` })
            .where(and(eq(productVariants.id, variantId), gte(productVariants.stock, qty)))
            .returning({ id: productVariants.id });

          if (updated.length === 0) {
            throw new OrderAbortError("stock_conflict", priced);
          }
        }

        // Atomically claim promo code usage if applied.
        let appliedPromoCode: string | null = null;
        if (priced.promo.status === "applied" && priced.promo.code && priced.promoDiscount > 0) {
          const promoUpdated = await tx
            .update(promoCodes)
            .set({ usedCount: sql`${promoCodes.usedCount} + 1` })
            .where(
              and(
                eq(promoCodes.code, priced.promo.code),
                eq(promoCodes.active, true),
                or(isNull(promoCodes.maxUses), lt(promoCodes.usedCount, promoCodes.maxUses)),
              ),
            )
            .returning({ code: promoCodes.code });

          if (promoUpdated.length === 0) {
            throw new OrderAbortError("promo_invalid", priced);
          }
          appliedPromoCode = promoUpdated[0].code;
        }

        const requiresWhatsappConfirmation =
          input.paymentMethod === "cod" && priced.requiresWhatsappForCod;

        const status: OrderStatus = input.markConfirmed
          ? "confirmed"
          : input.paymentMethod === "instapay"
            ? "awaiting_payment"
            : requiresWhatsappConfirmation
              ? "pending_whatsapp"
              : "new";

        const accessToken = crypto.randomBytes(24).toString("hex");
        const orderNumber = generateOrderNumber();

        const [createdOrder] = await tx
          .insert(orders)
          .values({
            number: orderNumber,
            accessToken,
            idempotencyKey: cleanIdempotencyKey,
            status,
            paymentMethod: input.paymentMethod,
            paymentStatus: "unpaid",
            requiresWhatsappConfirmation,
            customerName: input.customerName.trim(),
            phone: normalizedPhone,
            altPhone: normalizedAltPhone,
            email: input.email?.trim() || null,
            governorateCode: ctx.governorate.code,
            governorateName: input.locale === "ar" ? ctx.governorate.nameAr : ctx.governorate.nameEn,
            city: input.city.trim(),
            address: input.address.trim(),
            notes: input.notes?.trim() || null,
            locale: input.locale,
            subtotal: priced.subtotal,
            autoDiscount: priced.autoDiscount,
            autoDiscountPercentSnapshot: ctx.settings.autoDiscountPercent,
            autoDiscountThresholdSnapshot: ctx.settings.autoDiscountThreshold,
            codDirectMaxSnapshot: ctx.settings.codDirectMax,
            promoCode: appliedPromoCode,
            promoDiscount: priced.promoDiscount,
            shippingFee: priced.shippingFee ?? ctx.governorate.fee,
            total: priced.total,
            source: input.source ?? "web",
            utmSource: input.utmSource?.trim() || null,
            utmMedium: input.utmMedium?.trim() || null,
            utmCampaign: input.utmCampaign?.trim() || null,
            adminNotes: input.adminNotes?.trim() || null,
          })
          .returning();

        const itemValues: Array<typeof orderItems.$inferInsert> = [
          ...priced.lines.map((line) => ({
            orderId: createdOrder.id,
            kind: line.kind,
            productId: line.productId ?? null,
            variantId: line.variantId ?? null,
            bundleId: line.bundleId ?? null,
            name: line.name,
            variantName: line.variantName ?? null,
            unitPrice: line.unitPrice,
            quantity: line.quantity,
            lineTotal: line.lineTotal,
            components: line.components ?? null,
            returnable: line.returnable,
          })),
          ...priced.gifts.map((gift) => ({
            orderId: createdOrder.id,
            kind: "gift" as const,
            productId: gift.productId,
            variantId: gift.variantId,
            bundleId: null,
            name: gift.name,
            variantName: gift.autoAssigned ? SURPRISE_PICK_VARIANT_LABEL : gift.variantName,
            unitPrice: 0,
            quantity: 1,
            lineTotal: 0,
            components: null,
            returnable: false,
          })),
        ];

        const createdItems = await tx.insert(orderItems).values(itemValues).returning();

        return {
          ok: true,
          order: createdOrder,
          items: createdItems,
          priced,
        };
      });

      if (result.ok) {
        revalidateCatalogTags(CACHE_TAGS.products);
      }
      return result;
    } catch (err) {
      if (err instanceof OrderAbortError) {
        return { ok: false, reason: err.reason, priced: err.priced };
      }

      if (getPgErrorCode(err) === "23505") {
        const constraint = getPgConstraintName(err) ?? "";
        if (cleanIdempotencyKey && (constraint.includes("idempotency") || !constraint.includes("number"))) {
          const replay = await findOrderByIdempotencyKey(cleanIdempotencyKey, db);
          if (replay) {
            if (replay.phone !== normalizedPhone) {
              return { ok: false, reason: "idempotency_conflict" };
            }
            const { items, ...order } = replay;
            return { ok: true, order, items, idempotentReplay: true };
          }
        }
        // Order number collision -> retry with a fresh random code
        if (attempt < maxNumberRetries - 1) {
          continue;
        }
      }

      throw err;
    }
  }

  throw new Error("Could not generate a unique order number after multiple attempts.");
}

class OrderAbortError extends Error {
  constructor(
    public readonly reason: "promo_invalid" | "stock_conflict",
    public readonly priced?: PricedCart,
  ) {
    super(reason);
  }
}

export async function getOrderByNumberAndToken(
  number: string,
  token: string,
  dbArg?: DB,
): Promise<OrderWithItems | null> {
  const db = dbArg ?? (await getDb());
  const cleanNum = number.trim().toUpperCase();
  if (!cleanNum || !token) return null;

  const [order] = await db.select().from(orders).where(eq(orders.number, cleanNum)).limit(1);
  if (!order) return null;

  const a = Buffer.from(order.accessToken);
  const b = Buffer.from(token);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  return { ...order, items };
}

export async function lookupOrderByNumberAndPhone(
  number: string,
  phone: string,
  dbArg?: DB,
): Promise<OrderWithItems | null> {
  const normalizedPhone = normalizeEgyptianMobile(phone);
  const cleanNum = number.trim().toUpperCase();
  if (!normalizedPhone || !cleanNum) return null;

  const db = dbArg ?? (await getDb());
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.number, cleanNum), eq(orders.phone, normalizedPhone)))
    .limit(1);

  if (!order) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  return { ...order, items };
}

export async function getOrderById(id: number, dbArg?: DB): Promise<OrderWithItems | null> {
  const db = dbArg ?? (await getDb());
  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!order) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  return { ...order, items };
}

export type OrderFilterParams = {
  status?: string;
  paymentMethod?: string;
  query?: string;
  from?: Date;
  to?: Date;
  page?: number;
  pageSize?: number;
};

function buildOrderWhere(filters?: OrderFilterParams): SQL | undefined {
  const conditions: SQL[] = [];

  if (filters?.status && filters.status !== "all") {
    conditions.push(eq(orders.status, filters.status as OrderStatus));
  }
  if (filters?.paymentMethod && filters.paymentMethod !== "all") {
    conditions.push(eq(orders.paymentMethod, filters.paymentMethod as PaymentMethod));
  }
  if (filters?.from) {
    conditions.push(gte(orders.createdAt, filters.from));
  }
  if (filters?.to) {
    conditions.push(lte(orders.createdAt, filters.to));
  }

  const q = filters?.query?.trim();
  if (q) {
    const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    const normalizedPhone = normalizeEgyptianMobile(q);
    const searchClauses: SQL[] = [
      ilike(orders.number, pattern),
      ilike(orders.customerName, pattern),
      ilike(orders.phone, pattern),
      ilike(orders.governorateName, pattern),
      ilike(orders.city, pattern),
      ilike(orders.trackingNumber, pattern),
    ];
    if (normalizedPhone) {
      searchClauses.push(eq(orders.phone, normalizedPhone));
    }
    const combined = or(...searchClauses);
    if (combined) conditions.push(combined);
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

export type PaginatedOrdersResult = {
  orders: OrderWithItems[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

/**
 * SQL-filtered and paginated order listing.
 * Loads `order_items` strictly for the returned page via `IN (...)` instead of scanning the full table.
 */
export async function listOrdersPaginated(
  filters?: OrderFilterParams,
  dbArg?: DB,
): Promise<PaginatedOrdersResult> {
  const db = dbArg ?? (await getDb());
  const where = buildOrderWhere(filters);
  const page = Math.max(1, Math.floor(filters?.page ?? 1));
  const pageSize = Math.max(1, Math.min(200, Math.floor(filters?.pageSize ?? 25)));
  const offset = (page - 1) * pageSize;

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(orders)
    .where(where);
  const totalCount = Number(countRow?.count ?? 0);

  const pageOrders = await db
    .select()
    .from(orders)
    .where(where)
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(pageSize)
    .offset(offset);

  if (pageOrders.length === 0) {
    return {
      orders: [],
      totalCount,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    };
  }

  const orderIds = pageOrders.map((o) => o.id);
  const matchingItems = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds));

  const itemsByOrder = new Map<number, OrderItem[]>();
  for (const item of matchingItems) {
    const list = itemsByOrder.get(item.orderId) ?? [];
    list.push(item);
    itemsByOrder.set(item.orderId, list);
  }

  return {
    orders: pageOrders.map((o) => ({
      ...o,
      items: itemsByOrder.get(o.id) ?? [],
    })),
    totalCount,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
  };
}

/** Convenience wrapper for exports & bounded lists using SQL WHERE + `IN (...)` item fetch. */
export async function listOrders(
  filters?: OrderFilterParams & { limit?: number },
  dbArg?: DB,
): Promise<OrderWithItems[]> {
  const res = await listOrdersPaginated(
    {
      ...filters,
      page: 1,
      pageSize: Math.min(200, filters?.limit ?? 200),
    },
    dbArg,
  );
  return res.orders;
}

/** Streams/loads up to `maxRows` orders for CSV export using SQL WHERE without scanning unrelated rows. */
export async function listOrdersForExport(
  filters?: OrderFilterParams,
  maxRows = 2000,
  dbArg?: DB,
): Promise<OrderWithItems[]> {
  const db = dbArg ?? (await getDb());
  const where = buildOrderWhere(filters);

  const matchingOrders = await db
    .select()
    .from(orders)
    .where(where)
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(maxRows);

  if (matchingOrders.length === 0) return [];

  const orderIds = matchingOrders.map((o) => o.id);
  const matchingItems = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, orderIds));

  const itemsByOrder = new Map<number, OrderItem[]>();
  for (const item of matchingItems) {
    const list = itemsByOrder.get(item.orderId) ?? [];
    list.push(item);
    itemsByOrder.set(item.orderId, list);
  }

  return matchingOrders.map((o) => ({
    ...o,
    items: itemsByOrder.get(o.id) ?? [],
  }));
}

export type OrderKpis = {
  totalOrders: number;
  pendingWhatsapp: number;
  awaitingInstapay: number;
  deliveredOrders: number;
  activeOrdersCount: number;
  activeRevenue: number;
  averageOrderValue: number;
};

/** Computes overview KPIs directly via SQL aggregates (zero full-table memory hydration). */
export async function getOrderKpis(
  opts?: { from?: Date; to?: Date },
  dbArg?: DB,
): Promise<OrderKpis> {
  const db = dbArg ?? (await getDb());
  const where = buildOrderWhere({ from: opts?.from, to: opts?.to });

  const [row] = await db
    .select({
      totalOrders: sql<number>`count(*)::int`,
      pendingWhatsapp: sql<number>`count(*) filter (where ${orders.status} = 'pending_whatsapp')::int`,
      awaitingInstapay: sql<number>`count(*) filter (where ${orders.status} = 'awaiting_payment')::int`,
      deliveredOrders: sql<number>`count(*) filter (where ${orders.status} = 'delivered')::int`,
      activeOrdersCount: sql<number>`count(*) filter (where ${orders.status} not in ('cancelled', 'returned'))::int`,
      activeRevenue: sql<number>`coalesce(sum(${orders.total}) filter (where ${orders.status} not in ('cancelled', 'returned')), 0)::int`,
    })
    .from(orders)
    .where(where);

  const activeOrdersCount = Number(row?.activeOrdersCount ?? 0);
  const activeRevenue = Number(row?.activeRevenue ?? 0);

  return {
    totalOrders: Number(row?.totalOrders ?? 0),
    pendingWhatsapp: Number(row?.pendingWhatsapp ?? 0),
    awaitingInstapay: Number(row?.awaitingInstapay ?? 0),
    deliveredOrders: Number(row?.deliveredOrders ?? 0),
    activeOrdersCount,
    activeRevenue,
    averageOrderValue: activeOrdersCount > 0 ? Math.round(activeRevenue / activeOrdersCount) : 0,
  };
}

export type TopSeller = { name: string; quantity: number };

/** Best-selling products and bundles by units, ignoring free gifts and cancelled/returned orders. */
export async function getTopSellers(
  opts?: { from?: Date; limit?: number },
  dbArg?: DB,
): Promise<TopSeller[]> {
  const db = dbArg ?? (await getDb());
  const quantity = sql<number>`sum(${orderItems.quantity})::int`;
  const rows = await db
    .select({ name: orderItems.name, quantity })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(
      and(
        ne(orderItems.kind, "gift"),
        notInArray(orders.status, ["cancelled", "returned"]),
        opts?.from ? gte(orders.createdAt, opts.from) : undefined,
      ),
    )
    .groupBy(orderItems.name)
    .orderBy(desc(quantity), orderItems.name)
    .limit(opts?.limit ?? 3);
  return rows.map((row) => ({ name: row.name, quantity: Number(row.quantity) }));
}

export type AdminOrderPatch = {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  depositAmount?: number | null;
  instapayReference?: string | null;
  courierName?: string | null;
  trackingNumber?: string | null;
  adminNotes?: string | null;
  restockReturned?: boolean;
};

function collectOrderVariantCounts(items: OrderItem[]): Map<number, number> {
  const counts = new Map<number, number>();
  const inc = (variantId: number, qty: number) => {
    counts.set(variantId, (counts.get(variantId) ?? 0) + qty);
  };
  for (const item of items) {
    if ((item.kind === "product" || item.kind === "gift") && item.variantId) {
      inc(item.variantId, item.quantity);
    } else if (item.kind === "bundle" && item.components) {
      for (const comp of item.components) {
        inc(comp.variantId, item.quantity);
      }
    }
  }
  return counts;
}

/**
 * Updates an order from the admin panel with row-level locking (`.for("update")`),
 * strict transition validation, deadlock-safe sorted stock updates, promo usage restore/re-claim,
 * and optional restocking on `"returned"`.
 */
export async function updateOrderAdmin(
  id: number,
  patch: AdminOrderPatch,
  dbArg?: DB,
): Promise<{ ok: true; order: OrderWithItems } | { ok: false; error: string }> {
  const db = dbArg ?? (await getDb());

  const res = await db
    .transaction(async (tx) => {
      // Lock the order row so concurrent admin updates cannot double-restore or double-deduct stock.
      const [existing] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .for("update")
        .limit(1);
      if (!existing) return { ok: false as const, error: "Order not found" };

      const nextStatus = patch.status ?? existing.status;
      if (!isAllowedStatusTransition(existing.status, nextStatus)) {
        return {
          ok: false as const,
          error: `Invalid status transition from "${existing.status}" to "${nextStatus}".`,
        };
      }

      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id));
      const sortedCounts = sortVariantEntries(collectOrderVariantCounts(items));

      // Cancel: restore variant stock + release promo code usage
      if (existing.status !== "cancelled" && nextStatus === "cancelled") {
        for (const [variantId, qty] of sortedCounts) {
          await tx
            .update(productVariants)
            .set({ stock: sql`${productVariants.stock} + ${qty}` })
            .where(eq(productVariants.id, variantId));
        }

        if (existing.promoCode) {
          await tx
            .update(promoCodes)
            .set({ usedCount: sql`GREATEST(0, ${promoCodes.usedCount} - 1)` })
            .where(eq(promoCodes.code, existing.promoCode));
        }
      }
      // Un-cancel: re-deduct stock + re-claim promo code usage (if promo still exists)
      else if (existing.status === "cancelled" && nextStatus !== "cancelled") {
        for (const [variantId, qty] of sortedCounts) {
          const updated = await tx
            .update(productVariants)
            .set({ stock: sql`${productVariants.stock} - ${qty}` })
            .where(and(eq(productVariants.id, variantId), gte(productVariants.stock, qty)))
            .returning({ id: productVariants.id });
          if (updated.length === 0) {
            throw new AdminUpdateError("Insufficient stock to reopen cancelled order.");
          }
        }

        if (existing.promoCode) {
          const [promoRow] = await tx
            .select({ id: promoCodes.id })
            .from(promoCodes)
            .where(eq(promoCodes.code, existing.promoCode))
            .limit(1);

          if (promoRow) {
            const reclaimed = await tx
              .update(promoCodes)
              .set({ usedCount: sql`${promoCodes.usedCount} + 1` })
              .where(
                and(
                  eq(promoCodes.id, promoRow.id),
                  or(isNull(promoCodes.maxUses), lt(promoCodes.usedCount, promoCodes.maxUses)),
                ),
              )
              .returning({ id: promoCodes.id });

            if (reclaimed.length === 0) {
              throw new AdminUpdateError("Promo code usage limit reached — cannot reopen order.");
            }
          }
        }
      }
      // Returned: optional restock back into variant inventory
      else if (existing.status !== "returned" && nextStatus === "returned" && patch.restockReturned) {
        for (const [variantId, qty] of sortedCounts) {
          await tx
            .update(productVariants)
            .set({ stock: sql`${productVariants.stock} + ${qty}` })
            .where(eq(productVariants.id, variantId));
        }
      }

      const [updated] = await tx
        .update(orders)
        .set({
          status: nextStatus,
          paymentStatus: patch.paymentStatus ?? existing.paymentStatus,
          depositAmount: patch.depositAmount !== undefined ? patch.depositAmount : existing.depositAmount,
          instapayReference:
            patch.instapayReference !== undefined ? patch.instapayReference : existing.instapayReference,
          courierName: patch.courierName !== undefined ? patch.courierName : existing.courierName,
          trackingNumber:
            patch.trackingNumber !== undefined ? patch.trackingNumber : existing.trackingNumber,
          adminNotes: patch.adminNotes !== undefined ? patch.adminNotes : existing.adminNotes,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();

      return { ok: true as const, order: { ...updated, items } };
    })
    .catch((err: unknown) => {
      if (err instanceof AdminUpdateError) {
        return { ok: false as const, error: err.message };
      }
      console.error("[spotaya] Failed to update order:", err);
      return { ok: false as const, error: "Could not update order. Please try again." };
    });

  if (res.ok) {
    revalidateCatalogTags(CACHE_TAGS.products);
  }
  return res;
}

export type DeleteOrderResult =
  | {
      ok: true;
      deletedOrderId: number;
      deletedOrderNumber: string;
      restoredStock: boolean;
      releasedPromo: boolean;
    }
  | { ok: false; notFound?: boolean; error: string };

/**
 * Permanently deletes an order inside a row-locked transaction so every admin KPI
 * (total orders, active revenue, AOV, pending WhatsApp, awaiting InstaPay, delivered count,
 * low-stock alerts), variant inventory, and promo usage count update immediately.
 */
export async function deleteOrderAdmin(
  id: number,
  opts?: { restoreStock?: boolean },
  dbArg?: DB,
): Promise<DeleteOrderResult> {
  const db = dbArg ?? (await getDb());

  const res: DeleteOrderResult = await db
    .transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .for("update")
        .limit(1);
      if (!existing) {
        return { ok: false as const, notFound: true, error: "Order not found" };
      }

      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id));
      const sortedCounts = sortVariantEntries(collectOrderVariantCounts(items));

      // Never double-restore cancelled orders; default to restoring active/delivered orders,
      // and only restore returned orders when explicitly requested.
      const shouldRestoreStock =
        existing.status === "cancelled"
          ? false
          : existing.status === "returned"
            ? opts?.restoreStock === true
            : opts?.restoreStock !== false;

      if (shouldRestoreStock) {
        for (const [variantId, qty] of sortedCounts) {
          await tx
            .update(productVariants)
            .set({ stock: sql`${productVariants.stock} + ${qty}` })
            .where(eq(productVariants.id, variantId));
        }
      }

      let releasedPromo = false;
      if (existing.promoCode && existing.status !== "cancelled") {
        const updatedPromo = await tx
          .update(promoCodes)
          .set({ usedCount: sql`GREATEST(0, ${promoCodes.usedCount} - 1)` })
          .where(eq(promoCodes.code, existing.promoCode))
          .returning({ id: promoCodes.id });
        releasedPromo = updatedPromo.length > 0;
      }

      await tx.delete(orders).where(eq(orders.id, id));

      return {
        ok: true as const,
        deletedOrderId: existing.id,
        deletedOrderNumber: existing.number,
        restoredStock: shouldRestoreStock && sortedCounts.length > 0,
        releasedPromo,
      };
    })
    .catch((err: unknown) => {
      console.error("[spotaya] Failed to delete order:", err);
      return { ok: false as const, error: "Could not delete order. Please try again." };
    });

  if (res.ok) {
    revalidateCatalogTags(CACHE_TAGS.products, CACHE_TAGS.catalog);
  }
  return res;
}

class AdminUpdateError extends Error {}
