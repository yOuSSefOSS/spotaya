import crypto from "node:crypto";
import { and, desc, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import {
  orderItems,
  orders,
  productVariants,
  promoCodes,
  type Order,
  type OrderItem,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from "@/db/schema";
import type { Locale } from "@/i18n/config";
import type { CartItem, PricedCart } from "./cart-types";
import { loadPricingContext } from "./catalog";
import { normalizeEgyptianMobile } from "./format";
import { collectVariantDeductions, priceCart } from "./pricing";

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
};

export type PlaceOrderResult =
  | {
      ok: true;
      order: Order;
      items: OrderItem[];
      priced: PricedCart;
    }
  | {
      ok: false;
      reason: "empty_cart" | "cart_issues" | "invalid_phone" | "invalid_governorate" | "promo_invalid" | "stock_conflict";
      priced?: PricedCart;
    };

export type OrderWithItems = Order & {
  items: OrderItem[];
};

function generateOrderNumber(now = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const rand = crypto.randomInt(1000, 10000);
  return `SPT-${yy}${mm}-${rand}`;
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

  const db = dbArg ?? (await getDb());

  return db.transaction<PlaceOrderResult>(async (tx) => {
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

    // If user explicitly sent a promo code that failed validation (not "none" and not "not_better"), reject so client updates cleanly.
    if (
      input.promoCode?.trim() &&
      priced.promo.status !== "applied" &&
      priced.promo.status !== "not_better"
    ) {
      return { ok: false, reason: "promo_invalid", priced };
    }

    // Atomically deduct variant stock for every paid line, bundle component, and unlocked free gift.
    const deductions = collectVariantDeductions(priced);
    for (const [variantId, qty] of deductions.entries()) {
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
        // Trigger transaction rollback by throwing? No — return gracefully? Wait: in Drizzle, returning inside
        // transaction commits earlier stock updates! So throw a sentinel error and catch outside transaction!
        throw new OrderAbortError("promo_invalid", priced);
      }
      appliedPromoCode = promoUpdated[0].code;
    }

    const requiresWhatsappConfirmation =
      input.paymentMethod === "cod" && priced.requiresWhatsappForCod;

    const status: OrderStatus =
      input.paymentMethod === "instapay"
        ? "awaiting_payment"
        : requiresWhatsappConfirmation
          ? "pending_whatsapp"
          : "new";

    const accessToken = crypto.randomBytes(24).toString("hex");

    // Pick a collision-free order number.
    let orderNumber = generateOrderNumber();
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(eq(orders.number, orderNumber))
        .limit(1);
      if (existing.length === 0) break;
      orderNumber = generateOrderNumber();
    }

    const [createdOrder] = await tx
      .insert(orders)
      .values({
        number: orderNumber,
        accessToken,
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
        promoCode: appliedPromoCode,
        promoDiscount: priced.promoDiscount,
        shippingFee: priced.shippingFee ?? ctx.governorate.fee,
        total: priced.total,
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
        variantName: gift.variantName,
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
  }).catch((err) => {
    if (err instanceof OrderAbortError) {
      return { ok: false as const, reason: err.reason, priced: err.priced };
    }
    throw err;
  });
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

export async function listOrders(
  filters?: { status?: string; paymentMethod?: string; query?: string },
  dbArg?: DB,
): Promise<OrderWithItems[]> {
  const db = dbArg ?? (await getDb());
  const allOrders = await db.select().from(orders).orderBy(desc(orders.createdAt), desc(orders.id));
  const allItems = await db.select().from(orderItems);
  const itemsByOrder = new Map<number, OrderItem[]>();
  for (const item of allItems) {
    const list = itemsByOrder.get(item.orderId) ?? [];
    list.push(item);
    itemsByOrder.set(item.orderId, list);
  }

  const q = filters?.query?.trim().toLowerCase() ?? "";
  return allOrders
    .filter((o) => {
      if (filters?.status && filters.status !== "all" && o.status !== filters.status) return false;
      if (filters?.paymentMethod && filters.paymentMethod !== "all" && o.paymentMethod !== filters.paymentMethod) {
        return false;
      }
      if (q) {
        const hay = `${o.number} ${o.customerName} ${o.phone} ${o.governorateName} ${o.city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((o) => ({
      ...o,
      items: itemsByOrder.get(o.id) ?? [],
    }));
}

export type AdminOrderPatch = {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  depositAmount?: number | null;
  instapayReference?: string | null;
  adminNotes?: string | null;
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
 * Updates an order from the admin panel.
 * Automatically restores variant stock when transitioning into `cancelled` from a non-cancelled state,
 * and re-deducts stock when un-cancelling (if sufficient stock exists).
 */
export async function updateOrderAdmin(
  id: number,
  patch: AdminOrderPatch,
  dbArg?: DB,
): Promise<{ ok: true; order: OrderWithItems } | { ok: false; error: string }> {
  const db = dbArg ?? (await getDb());

  return db
    .transaction(async (tx) => {
      const [existing] = await tx.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!existing) return { ok: false as const, error: "Order not found" };

    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id));
    const nextStatus = patch.status ?? existing.status;

    // Handle stock adjustment on cancel / un-cancel transitions.
    if (existing.status !== "cancelled" && nextStatus === "cancelled") {
      const counts = collectOrderVariantCounts(items);
      for (const [variantId, qty] of counts.entries()) {
        await tx
          .update(productVariants)
          .set({ stock: sql`${productVariants.stock} + ${qty}` })
          .where(eq(productVariants.id, variantId));
      }
    } else if (existing.status === "cancelled" && nextStatus !== "cancelled") {
      const counts = collectOrderVariantCounts(items);
      for (const [variantId, qty] of counts.entries()) {
        const updated = await tx
          .update(productVariants)
          .set({ stock: sql`${productVariants.stock} - ${qty}` })
          .where(and(eq(productVariants.id, variantId), gte(productVariants.stock, qty)))
          .returning({ id: productVariants.id });
        if (updated.length === 0) {
          throw new Error("Insufficient stock to reopen cancelled order.");
        }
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
        adminNotes: patch.adminNotes !== undefined ? patch.adminNotes : existing.adminNotes,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, id))
      .returning();

    return { ok: true as const, order: { ...updated, items } };
  }).catch((err: unknown) => {
    const msg = err instanceof Error ? err.message : "Failed to update order";
    return { ok: false as const, error: msg };
  });
}
