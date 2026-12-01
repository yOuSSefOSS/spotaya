import type { OrderItem, OrderStatus, PaymentMethod, PaymentStatus, StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { formatMoney } from "./format";

export const SURPRISE_PICK_VARIANT_LABEL = "Surprise Pick";

export type WhatsAppTemplateCommand = {
  key: string;
  token: string;
  label: string;
  description: string;
  category: "order" | "customer" | "items" | "payment" | "shipping";
};

export const WHATSAPP_TEMPLATE_COMMANDS: readonly WhatsAppTemplateCommand[] = [
  { key: "order_number", token: "{{order_number}}", label: "Order #", description: "Order reference (e.g. SPT-2612-K7M4P9)", category: "order" },
  { key: "store_name", token: "{{store_name}}", label: "Store Name", description: "Your store display name", category: "order" },
  { key: "order_status", token: "{{order_status}}", label: "Order Status", description: "Localized status", category: "order" },
  { key: "receipt_url", token: "{{receipt_url}}", label: "Receipt Link", description: "Direct order receipt URL", category: "order" },

  { key: "customer_name", token: "{{customer_name}}", label: "Customer Name", description: "Customer full name", category: "customer" },
  { key: "customer_first_name", token: "{{customer_first_name}}", label: "First Name", description: "Customer first name only", category: "customer" },
  { key: "customer_phone", token: "{{customer_phone}}", label: "Phone", description: "Customer mobile number", category: "customer" },
  { key: "alt_phone", token: "{{alt_phone}}", label: "Alt Phone", description: "Backup phone if provided", category: "customer" },
  { key: "governorate", token: "{{governorate}}", label: "Governorate", description: "Delivery governorate", category: "customer" },
  { key: "city", token: "{{city}}", label: "City / Area", description: "Delivery city or district", category: "customer" },
  { key: "address", token: "{{address}}", label: "Street Address", description: "Street / building details", category: "customer" },
  { key: "full_address", token: "{{full_address}}", label: "Full Address", description: "Address + city + governorate", category: "customer" },
  { key: "notes", token: "{{notes}}", label: "Notes", description: "Customer delivery notes", category: "customer" },

  { key: "items", token: "{{items}}", label: "Items List", description: "Paid items & bundle choices", category: "items" },
  { key: "gifts", token: "{{gifts}}", label: "Free Gifts", description: "Unlocked free gifts list", category: "items" },
  { key: "items_and_gifts", token: "{{items_and_gifts}}", label: "Items + Gifts", description: "Complete order items & free gifts", category: "items" },
  { key: "items_count", token: "{{items_count}}", label: "Items Count", description: "Total item units", category: "items" },

  { key: "subtotal", token: "{{subtotal}}", label: "Subtotal", description: "Items subtotal before shipping", category: "payment" },
  { key: "discount", token: "{{discount}}", label: "Discount", description: "Total auto + promo discount", category: "payment" },
  { key: "promo_code", token: "{{promo_code}}", label: "Promo Code", description: "Applied promo code if any", category: "payment" },
  { key: "shipping", token: "{{shipping}}", label: "Shipping Fee", description: "Delivery fee", category: "payment" },
  { key: "total", token: "{{total}}", label: "Total", description: "Final payable total", category: "payment" },
  { key: "payment_method", token: "{{payment_method}}", label: "Payment Method", description: "COD or InstaPay", category: "payment" },
  { key: "payment_status", token: "{{payment_status}}", label: "Payment Status", description: "Unpaid / deposit / paid", category: "payment" },
  { key: "deposit", token: "{{deposit}}", label: "Deposit", description: "Deposit amount (falls back to total)", category: "payment" },
  { key: "remaining_cod", token: "{{remaining_cod}}", label: "Remaining COD", description: "Cash due to courier", category: "payment" },
  { key: "instapay_handle", token: "{{instapay_handle}}", label: "InstaPay Handle", description: "Your InstaPay address", category: "payment" },
  { key: "instapay_name", token: "{{instapay_name}}", label: "InstaPay Name", description: "Your InstaPay account name", category: "payment" },

  { key: "courier", token: "{{courier}}", label: "Courier", description: "Shipping company (e.g. Bosta)", category: "shipping" },
  { key: "tracking_number", token: "{{tracking_number}}", label: "Tracking #", description: "AWB / shipment number", category: "shipping" },
] as const;

export type OrderTemplateSource = {
  number: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  customerName: string;
  phone?: string;
  altPhone?: string | null;
  governorateName: string;
  city: string;
  address: string;
  notes?: string | null;
  subtotal: number;
  autoDiscount: number;
  promoCode?: string | null;
  promoDiscount: number;
  shippingFee: number;
  total: number;
  depositAmount?: number | null;
  courierName?: string | null;
  trackingNumber?: string | null;
  items: OrderItem[];
};

export function isSurpriseGiftOrderItem(item: Pick<OrderItem, "kind" | "variantName">): boolean {
  return item.kind === "gift" && item.variantName === SURPRISE_PICK_VARIANT_LABEL;
}

export function formatOrderItemsForMessage(
  items: OrderItem[],
  locale: Locale,
  opts?: { hideSurpriseGameName?: boolean },
): { itemsText: string; giftsText: string; combinedText: string } {
  const isAr = locale === "ar";
  const paidLines: string[] = [];
  const giftLines: string[] = [];

  for (const item of items) {
    if (item.kind === "gift") {
      const displayName =
        opts?.hideSurpriseGameName && isSurpriseGiftOrderItem(item)
          ? isAr
            ? "لعبة مفاجأة من اختيارنا"
            : "Mystery Party Game (team's pick)"
          : item.name;
      giftLines.push(`🎁 ${isAr ? "هدية:" : "Free gift:"} ${displayName}`);
      continue;
    }

    if (item.kind === "bundle" && item.components?.length) {
      const detail = item.components
        .map((c) => {
          const slot = isAr && c.slotLabelAr ? c.slotLabelAr : c.slotLabel;
          return `${slot}: ${c.productName} (${c.variantName})`;
        })
        .join(" · ");
      paidLines.push(`• ${item.quantity}× ${item.name} — ${detail}`);
      continue;
    }

    const variant = item.variantName ? ` (${item.variantName})` : "";
    paidLines.push(`• ${item.quantity}× ${item.name}${variant}`);
  }

  const itemsText = paidLines.join("\n");
  const giftsText = giftLines.join("\n");
  const combinedText = [itemsText, giftsText].filter(Boolean).join("\n");

  return { itemsText, giftsText, combinedText };
}

export function buildOrderTemplateVars(
  order: OrderTemplateSource,
  settings: Pick<StoreSettings, "storeName" | "instapayHandle" | "instapayAccountName">,
  locale: Locale,
  opts?: { receiptUrl?: string; hideSurpriseGameName?: boolean },
): Record<string, string> {
  const dict = getDictionary(locale);
  const { itemsText, giftsText, combinedText } = formatOrderItemsForMessage(order.items, locale, {
    hideSurpriseGameName: opts?.hideSurpriseGameName,
  });

  const totalDiscount = (order.autoDiscount ?? 0) + (order.promoDiscount ?? 0);
  const depositPaid =
    order.paymentStatus === "deposit_paid" && order.depositAmount && order.depositAmount > 0
      ? order.depositAmount
      : 0;
  const remainingCodAmount =
    order.paymentMethod === "instapay" ||
    order.paymentStatus === "paid" ||
    order.paymentStatus === "refunded"
      ? 0
      : Math.max(0, order.total - depositPaid);

  const itemsCount = order.items
    .filter((i) => i.kind !== "gift")
    .reduce((sum, i) => sum + i.quantity, 0);

  const fullAddress = [order.address, order.city, order.governorateName]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join(locale === "ar" ? "، " : ", ");

  const depositStr =
    order.depositAmount && order.depositAmount > 0
      ? formatMoney(order.depositAmount, locale)
      : formatMoney(order.total, locale);

  const customerFirstName = order.customerName.trim().split(/\s+/)[0] || order.customerName;

  const remainingCodText =
    remainingCodAmount > 0
      ? formatMoney(remainingCodAmount, locale)
      : order.paymentStatus === "paid"
        ? locale === "ar"
          ? "مدفوع بالكامل (0 ج.م)"
          : "Paid (EGP 0)"
        : order.paymentStatus === "refunded"
          ? locale === "ar"
            ? "تم استرجاع المبلغ (0 ج.م)"
            : "Refunded (EGP 0)"
          : locale === "ar"
            ? "0 ج.م (تحويل InstaPay)"
            : "EGP 0 (InstaPay transfer)";

  return {
    order_number: order.number,
    store_name: settings.storeName || "spotaya",
    order_status: dict.order.statuses[order.status] ?? order.status,
    receipt_url: opts?.receiptUrl ?? "",
    customer_name: order.customerName,
    customer_first_name: customerFirstName,
    customer_phone: order.phone ?? "",
    alt_phone: order.altPhone ?? "",
    governorate: order.governorateName,
    city: order.city,
    address: order.address,
    full_address: fullAddress,
    notes: order.notes ?? "",
    items: itemsText,
    gifts: giftsText,
    items_and_gifts: combinedText,
    items_count: String(itemsCount),
    subtotal: formatMoney(order.subtotal, locale),
    discount: totalDiscount > 0 ? formatMoney(totalDiscount, locale) : formatMoney(0, locale),
    promo_code: order.promoCode ?? "",
    shipping: order.shippingFee === 0 ? dict.common.free : formatMoney(order.shippingFee, locale),
    total: formatMoney(order.total, locale),
    payment_method:
      order.paymentMethod === "instapay" ? dict.checkout.instapay : dict.checkout.cod,
    payment_status: dict.order.paymentStatuses[order.paymentStatus] ?? order.paymentStatus,
    deposit: depositStr,
    remaining_cod: remainingCodText,
    instapay_handle: settings.instapayHandle,
    instapay_name: settings.instapayAccountName,
    courier: order.courierName?.trim() || (locale === "ar" ? "شركة الشحن" : "Courier"),
    tracking_number: order.trackingNumber?.trim() || "—",
  };
}

export type AdminWhatsAppPreset = "confirm" | "deposit" | "shipped";

export function getDefaultAdminWhatsAppPreset(
  order: Pick<OrderTemplateSource, "status" | "paymentStatus">,
): AdminWhatsAppPreset {
  if (order.status === "shipped") return "shipped";
  if (order.status === "awaiting_payment" || order.paymentStatus === "deposit_requested") {
    return "deposit";
  }
  return "confirm";
}

export function selectAdminWhatsAppTemplate(
  preset: AdminWhatsAppPreset,
  settings: Pick<
    StoreSettings,
    | "whatsappAdminOrderAr"
    | "whatsappAdminOrderEn"
    | "whatsappAdminDepositAr"
    | "whatsappAdminDepositEn"
    | "whatsappAdminShippedAr"
    | "whatsappAdminShippedEn"
  >,
  locale: Locale,
): string {
  if (preset === "shipped") {
    return locale === "ar" ? settings.whatsappAdminShippedAr : settings.whatsappAdminShippedEn;
  }
  if (preset === "deposit") {
    return locale === "ar" ? settings.whatsappAdminDepositAr : settings.whatsappAdminDepositEn;
  }
  return locale === "ar" ? settings.whatsappAdminOrderAr : settings.whatsappAdminOrderEn;
}

/**
 * Replaces both `{{command}}` and `{command}` placeholders (case-insensitive)
 * and collapses accidental 3+ consecutive blank lines for tidy WhatsApp readability.
 */
export function renderWhatsAppTemplate(
  template: string,
  vars: Record<string, string | number | null | undefined>,
): string {
  const normalizedVars = new Map<string, string>();
  for (const [k, v] of Object.entries(vars)) {
    normalizedVars.set(k.toLowerCase(), v === null || v === undefined ? "" : String(v));
  }

  const replaced = template.replace(/\{\{?\s*([a-zA-Z0-9_]+)\s*\}?\}/g, (match, rawKey: string) => {
    const val = normalizedVars.get(rawKey.toLowerCase());
    return val !== undefined ? val : match;
  });

  // Tidy repeated blank lines (keep intentional single empty lines between sections)
  return replaced.replace(/\n{3,}/g, "\n\n").trim();
}

export function buildSamplePreviewVars(
  settings: Pick<StoreSettings, "storeName" | "instapayHandle" | "instapayAccountName">,
  locale: Locale,
  sampleNames?: {
    bundleName?: string;
    chairName?: string;
    tableName?: string;
    gameName?: string;
    organizerName?: string;
  },
): Record<string, string> {
  const isAr = locale === "ar";
  const bundleName = sampleNames?.bundleName || "Squad Trunk Kit";
  const chairName = sampleNames?.chairName || "Everyday Trunk Chair";
  const tableName = sampleNames?.tableName || "Fold-Flat Trunk Table";
  const gameName = sampleNames?.gameName || "Spot Talk Cards";
  const organizerName = sampleNames?.organizerName || "Trunk Organizer Box";

  const sampleItems: OrderItem[] = [
    {
      id: 1,
      orderId: 1,
      kind: "bundle",
      productId: null,
      variantId: null,
      bundleId: 1,
      name: bundleName,
      variantName: null,
      unitPrice: 2150,
      quantity: 1,
      lineTotal: 2150,
      components: [
        { slotLabel: "Chair 1", slotLabelAr: "كرسي 1", productId: 1, productName: chairName, variantId: 1, variantName: "Beige" },
        { slotLabel: "Chair 2", slotLabelAr: "كرسي 2", productId: 1, productName: chairName, variantId: 2, variantName: "Navy" },
        { slotLabel: "Table", slotLabelAr: "ترابيزة", productId: 2, productName: tableName, variantId: 3, variantName: "Standard" },
      ],
      returnable: true,
    },
    {
      id: 2,
      orderId: 1,
      kind: "gift",
      productId: 3,
      variantId: 4,
      bundleId: null,
      name: gameName,
      variantName: "Standard",
      unitPrice: 0,
      quantity: 1,
      lineTotal: 0,
      components: null,
      returnable: false,
    },
    {
      id: 3,
      orderId: 1,
      kind: "gift",
      productId: 4,
      variantId: 5,
      bundleId: null,
      name: organizerName,
      variantName: "Standard",
      unitPrice: 0,
      quantity: 1,
      lineTotal: 0,
      components: null,
      returnable: false,
    },
  ];

  return buildOrderTemplateVars(
    {
      number: "SPT-2612-K7M4P9",
      status: "pending_whatsapp",
      paymentMethod: "cod",
      paymentStatus: "deposit_requested",
      customerName: isAr ? "أحمد طارق" : "Ahmed Tarek",
      phone: "01012345678",
      altPhone: "01198765432",
      governorateName: isAr ? "القاهرة" : "Cairo",
      city: isAr ? "المعادي" : "Maadi",
      address: isAr ? "12 شارع 9، عمارة 4" : "12 Road 9, Bldg 4",
      notes: isAr ? "كلمني قبل ما توصل بنص ساعة" : "Call 30 mins before arrival",
      subtotal: 2150,
      autoDiscount: 215,
      promoCode: null,
      promoDiscount: 0,
      shippingFee: 70,
      total: 2005,
      depositAmount: 300,
      courierName: "Bosta",
      trackingNumber: "BST-884129",
      items: sampleItems,
    },
    settings,
    locale,
    { receiptUrl: `https://spotaya.eg/${locale}/orders/SPT-2612-K7M4P9` },
  );
}
