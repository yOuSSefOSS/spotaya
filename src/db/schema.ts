import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Money is stored as whole Egyptian pounds (integer EGP).
 * Percentage discounts are rounded to the nearest pound in the pricing engine.
 */

export type Season = "core" | "winter" | "summer";
export type Category = "chairs" | "tables" | "blankets" | "games" | "accessories";
export type ChairTier = "everyday" | "pro";
export type GameType = "box" | "single";
export type Pattern = "solid" | "leaf";

export type SpecRow = {
  labelEn: string;
  labelAr: string;
  valueEn: string;
  valueAr: string;
};

export type BundleSlot = {
  key: string;
  labelEn: string;
  labelAr: string;
  /** Products the shopper may pick for this slot (any active, in-stock variant). */
  productIds: number[];
};

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull(),
    /** Product names stay in English in both locales (client decision). */
    name: text("name").notNull(),
    category: text("category").$type<Category>().notNull(),
    tier: text("tier").$type<ChairTier>(),
    gameType: text("game_type").$type<GameType>(),
    price: integer("price").notNull(),
    compareAtPrice: integer("compare_at_price"),
    taglineEn: text("tagline_en").notNull().default(""),
    taglineAr: text("tagline_ar").notNull().default(""),
    descriptionEn: text("description_en").notNull().default(""),
    descriptionAr: text("description_ar").notNull().default(""),
    specs: jsonb("specs").$type<SpecRow[]>().notNull().default([]),
    seasons: jsonb("seasons").$type<Season[]>().notNull().default(["core"]),
    imageUrl: text("image_url"),
    /** Optional additional product gallery photos (shown in swipeable PDP gallery). */
    galleryUrls: jsonb("gallery_urls").$type<string[]>().notNull().default([]),
    /** Returns are accepted for chairs and tables only (client decision). */
    returnable: boolean("returnable").notNull().default(false),
    /** Gift-only items (e.g. trunk organizer) are never sold, only given away. */
    giftOnly: boolean("gift_only").notNull().default(false),
    active: boolean("active").notNull().default(true),
    featured: boolean("featured").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("products_slug_idx").on(t.slug), index("products_category_idx").on(t.category)],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** Colorway / option name, English (e.g. "Beige", "Leaf Print"). */
    name: text("name").notNull(),
    colorHex: text("color_hex").notNull().default("#C9B79C"),
    /** Secondary color used to draw patterned placeholders. */
    accentHex: text("accent_hex"),
    pattern: text("pattern").$type<Pattern>().notNull().default("solid"),
    sku: text("sku"),
    stock: integer("stock").notNull().default(0),
    imageUrl: text("image_url"),
    /** Optional additional photos for this specific colorway (shown in PDP swipeable gallery). */
    galleryUrls: jsonb("gallery_urls").$type<string[]>().notNull().default([]),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    index("variants_product_idx").on(t.productId),
    check("variants_stock_non_negative", sql`${t.stock} >= 0`),
  ],
);

export const bundles = pgTable(
  "bundles",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    taglineEn: text("tagline_en").notNull().default(""),
    taglineAr: text("tagline_ar").notNull().default(""),
    descriptionEn: text("description_en").notNull().default(""),
    descriptionAr: text("description_ar").notNull().default(""),
    price: integer("price").notNull(),
    slots: jsonb("slots").$type<BundleSlot[]>().notNull().default([]),
    /** Every bundle unlocks one free individual game; this flag additionally unlocks the trunk organizer. */
    unlocksTrunkOrganizer: boolean("unlocks_trunk_organizer").notNull().default(false),
    seasons: jsonb("seasons").$type<Season[]>().notNull().default(["core"]),
    imageUrl: text("image_url"),
    active: boolean("active").notNull().default(true),
    featured: boolean("featured").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("bundles_slug_idx").on(t.slug)],
);

export const promoCodes = pgTable(
  "promo_codes",
  {
    id: serial("id").primaryKey(),
    /** Stored upper-case. */
    code: text("code").notNull(),
    type: text("type").$type<"percent" | "fixed">().notNull(),
    value: integer("value").notNull(),
    minSubtotal: integer("min_subtotal").notNull().default(0),
    maxUses: integer("max_uses"),
    usedCount: integer("used_count").notNull().default(0),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("promo_code_idx").on(t.code),
    check("promo_used_count_non_negative", sql`${t.usedCount} >= 0`),
  ],
);

export const governorates = pgTable(
  "governorates",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    nameEn: text("name_en").notNull(),
    nameAr: text("name_ar").notNull(),
    /** Display grouping only (e.g. "Greater Cairo", "Delta"). */
    zone: text("zone").notNull(),
    fee: integer("fee").notNull(),
    etaEn: text("eta_en").notNull().default(""),
    etaAr: text("eta_ar").notNull().default(""),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [uniqueIndex("governorates_code_idx").on(t.code)],
);

export const ORDER_STATUSES = [
  "new", // COD at/below threshold: ready for the team to call & process
  "pending_whatsapp", // COD above threshold: customer must confirm on WhatsApp (team may ask for a deposit)
  "awaiting_payment", // InstaPay: waiting for transfer
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
] as const;
export const PAYMENT_STATUSES = ["unpaid", "deposit_requested", "deposit_paid", "paid", "refunded"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type PaymentMethod = "cod" | "instapay";

export const ORDER_SOURCES = ["web", "instagram", "whatsapp", "phone", "manual"] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    number: text("number").notNull(),
    /** Random secret used in the confirmation link so guests can view their order. */
    accessToken: text("access_token").notNull(),
    /** Optional client idempotency key to prevent duplicate checkout submissions. */
    idempotencyKey: text("idempotency_key"),
    status: text("status").$type<OrderStatus>().notNull(),
    paymentMethod: text("payment_method").$type<PaymentMethod>().notNull(),
    paymentStatus: text("payment_status").$type<PaymentStatus>().notNull().default("unpaid"),
    requiresWhatsappConfirmation: boolean("requires_whatsapp_confirmation").notNull().default(false),
    customerName: text("customer_name").notNull(),
    phone: text("phone").notNull(),
    altPhone: text("alt_phone"),
    email: text("email"),
    governorateCode: text("governorate_code").notNull(),
    governorateName: text("governorate_name").notNull(),
    city: text("city").notNull(),
    address: text("address").notNull(),
    notes: text("notes"),
    locale: text("locale").notNull().default("en"),
    subtotal: integer("subtotal").notNull(),
    autoDiscount: integer("auto_discount").notNull().default(0),
    /** Historical setting snapshots so later setting changes never rewrite old receipts. */
    autoDiscountPercentSnapshot: integer("auto_discount_percent_snapshot").notNull().default(10),
    autoDiscountThresholdSnapshot: integer("auto_discount_threshold_snapshot").notNull().default(700),
    codDirectMaxSnapshot: integer("cod_direct_max_snapshot").notNull().default(850),
    promoCode: text("promo_code"),
    promoDiscount: integer("promo_discount").notNull().default(0),
    shippingFee: integer("shipping_fee").notNull(),
    total: integer("total").notNull(),
    depositAmount: integer("deposit_amount"),
    instapayReference: text("instapay_reference"),
    courierName: text("courier_name"),
    trackingNumber: text("tracking_number"),
    source: text("source").$type<OrderSource>().notNull().default("web"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    adminNotes: text("admin_notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("orders_number_idx").on(t.number),
    uniqueIndex("orders_idempotency_idx").on(t.idempotencyKey),
    index("orders_phone_idx").on(t.phone),
    index("orders_status_idx").on(t.status),
    index("orders_created_idx").on(t.createdAt),
  ],
);

export type OrderItemComponent = {
  slotLabel: string;
  slotLabelAr?: string;
  productId: number;
  productName: string;
  variantId: number;
  variantName: string;
};

export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"product" | "bundle" | "gift">().notNull(),
    productId: integer("product_id"),
    variantId: integer("variant_id"),
    bundleId: integer("bundle_id"),
    name: text("name").notNull(),
    variantName: text("variant_name"),
    unitPrice: integer("unit_price").notNull(),
    quantity: integer("quantity").notNull(),
    lineTotal: integer("line_total").notNull(),
    components: jsonb("components").$type<OrderItemComponent[]>(),
    returnable: boolean("returnable").notNull().default(false),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

export type ThemeMode = "dark" | "light";

export type StoreSettings = {
  // Brand & Contact
  storeName: string;
  whatsappNumber: string; // international format without "+", e.g. 201xxxxxxxxx
  supportPhone: string;
  supportEmail: string;
  workingHoursEn: string;
  workingHoursAr: string;
  socialHandle: string;
  instagramUrl: string;
  tiktokUrl: string;
  facebookUrl: string;
  footerTaglineEn: string;
  footerTaglineAr: string;

  // Payments & Pricing Rules
  instapayHandle: string; // e.g. spotaya@instapay
  instapayAccountName: string;
  codEnabled: boolean;
  instapayEnabled: boolean;
  /** Cart subtotal strictly above this unlocks the automatic percentage discount. */
  autoDiscountThreshold: number;
  autoDiscountPercent: number;
  /** COD without WhatsApp confirmation is allowed only when subtotal <= this value. */
  codDirectMax: number;
  /** Subtotal >= this value unlocks free shipping (0 = disabled). */
  freeShippingThreshold: number;
  promoCodesEnabled: boolean;
  cartUpsellEnabled: boolean;
  lowStockBadgeThreshold: number;
  returnWindowDays: number;

  // Gifts (relational product link supported)
  freeGameEnabled: boolean;
  surpriseMeGiftEnabled: boolean;
  trunkOrganizerEnabled: boolean;
  /** Relational product ID for the flagship bundle bonus gift (null = auto-resolve giftOnly product). */
  trunkOrganizerProductId: number | null;

  // Storefront, Season & Hero Customization
  activeSeason: Season;
  showAnnouncementBar: boolean;
  announcementEn: string;
  announcementAr: string;
  announcementLink: string;
  heroEyebrowEn: string;
  heroEyebrowAr: string;
  heroTitleEn: string;
  heroTitleAr: string;
  heroSubtitleEn: string;
  heroSubtitleAr: string;
  heroCtaEn: string;
  heroCtaAr: string;
  showMarqueeTicker: boolean;
  /** Custom moving-strip items (EN); when empty, auto-generated from live store rules. */
  marqueeItemsEn: string[];
  /** Custom moving-strip items (AR); when empty, auto-generated from live store rules. */
  marqueeItemsAr: string[];
  showHowItWorks: boolean;
  showChairComparison: boolean;
  showDiscountBanner: boolean;
  showTrustStrip: boolean;
  showSocialStrip: boolean;
  storeNoticeEnabled: boolean;
  storeNoticeEn: string;
  storeNoticeAr: string;

  // Appearance & Mobile Scroll UX
  defaultTheme: ThemeMode;
  mobileBottomDockEnabled: boolean;
  scrollProgressBarEnabled: boolean;
  backToTopEnabled: boolean;
  whatsappFloatEnabled: boolean;
  clickSparkEnabled: boolean;
  showPlaceholderPhotoNote: boolean;

  // Checkout Options
  checkoutRequireEmail: boolean;
  checkoutShowAltPhone: boolean;
  checkoutShowNotes: boolean;
  checkoutBannerEn: string;
  checkoutBannerAr: string;

  // Customizable WhatsApp Message Templates (support {{order_number}}, {{items}}, {{total}}, etc.)
  whatsappAdminOrderAr: string;
  whatsappAdminOrderEn: string;
  whatsappAdminDepositAr: string;
  whatsappAdminDepositEn: string;
  whatsappAdminShippedAr: string;
  whatsappAdminShippedEn: string;
  whatsappCustomerCodConfirmAr: string;
  whatsappCustomerCodConfirmEn: string;
  whatsappCustomerInstapayAr: string;
  whatsappCustomerInstapayEn: string;
  whatsappSupportHelloAr: string;
  whatsappSupportHelloEn: string;
  whatsappReturnAr: string;
  whatsappReturnEn: string;

  // Analytics & Ad Pixels
  metaPixelId?: string;
  tiktokPixelId?: string;
  gaMeasurementId?: string;
};

export const settings = pgTable("settings", {
  id: integer("id").primaryKey(),
  data: jsonb("data").$type<StoreSettings>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Product = typeof products.$inferSelect;
export type ProductVariant = typeof productVariants.$inferSelect;
export type Bundle = typeof bundles.$inferSelect;
export type PromoCode = typeof promoCodes.$inferSelect;
export type Governorate = typeof governorates.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
