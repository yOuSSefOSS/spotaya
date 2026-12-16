import { z } from "zod";
import { ORDER_SOURCES, ORDER_STATUSES, PAYMENT_STATUSES } from "@/db/schema";
import { DEFAULT_SETTINGS } from "./settings-defaults";

const safeExternalUrlSchema = z
  .string()
  .trim()
  .max(300)
  .refine(
    (v) => {
      if (v === "") return true;
      try {
        const u = new URL(v);
        return u.protocol === "http:" || u.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Must be a valid http:// or https:// URL" },
  );

const safeImageUrlCoreSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => {
      if (v.startsWith("/") && !v.startsWith("//")) return true;
      try {
        const u = new URL(v);
        return u.protocol === "http:" || u.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Image URL must be a relative /path or http(s):// URL" },
  );

const safeImageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v))
  .refine(
    (v) => {
      if (v === null || v === undefined) return true;
      return safeImageUrlCoreSchema.safeParse(v).success;
    },
    { message: "Image URL must be a relative /path or http(s):// URL" },
  );

const safeGalleryUrlsSchema = z.array(safeImageUrlCoreSchema).max(10);

const safeDateStringSchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || v === undefined || !Number.isNaN(Date.parse(v)), {
    message: "Invalid date value",
  });

const pixelIdSchema = z
  .string()
  .trim()
  .max(64)
  .regex(/^[A-Za-z0-9_-]*$/, "Invalid tracking ID format")
  .optional()
  .default("");

export const cartProductItemSchema = z.object({
  key: z.string().min(1).max(200),
  kind: z.literal("product"),
  productId: z.number().int().positive(),
  variantId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(50),
});

export const cartBundleSelectionSchema = z.object({
  slotKey: z.string().min(1).max(100),
  productId: z.number().int().positive(),
  variantId: z.number().int().positive(),
});

export const cartBundleItemSchema = z.object({
  key: z.string().min(1).max(400),
  kind: z.literal("bundle"),
  bundleId: z.number().int().positive(),
  selections: z.array(cartBundleSelectionSchema).min(1).max(20),
  quantity: z.number().int().min(1).max(20),
});

export const cartItemSchema = z.discriminatedUnion("kind", [
  cartProductItemSchema,
  cartBundleItemSchema,
]);

export const priceCartSchema = z.object({
  items: z.array(cartItemSchema).max(50),
  promoCode: z.string().max(40).nullable().optional(),
  freeGameProductId: z.number().int().positive().nullable().optional(),
  governorateCode: z.string().max(10).nullable().optional(),
});

export const checkoutSchema = z.object({
  items: z.array(cartItemSchema).min(1).max(50),
  promoCode: z.string().max(40).nullable().optional(),
  freeGameProductId: z.number().int().positive().nullable().optional(),
  customerName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(30),
  altPhone: z.string().trim().max(30).nullable().optional(),
  email: z
    .string()
    .trim()
    .max(160)
    .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Invalid email")
    .nullable()
    .optional(),
  governorateCode: z.string().trim().min(2).max(10),
  city: z.string().trim().min(2).max(120),
  address: z.string().trim().min(5).max(500),
  notes: z.string().trim().max(500).nullable().optional(),
  paymentMethod: z.enum(["cod", "instapay"]),
  locale: z.enum(["en", "ar"]).default("en"),
  utmSource: z.string().trim().max(120).nullable().optional(),
  utmMedium: z.string().trim().max(120).nullable().optional(),
  utmCampaign: z.string().trim().max(120).nullable().optional(),
});

export const manualOrderSchema = checkoutSchema.extend({
  source: z.enum(ORDER_SOURCES).default("manual"),
  adminNotes: z.string().trim().max(2000).nullable().optional(),
  markConfirmed: z.boolean().optional().default(false),
});

export const trackOrderSchema = z.object({
  number: z.string().trim().min(3).max(40),
  phone: z.string().trim().min(8).max(30),
});

export const adminOrderPatchSchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  depositAmount: z.number().int().min(0).max(1000000).nullable().optional(),
  instapayReference: z.string().trim().max(120).nullable().optional(),
  courierName: z.string().trim().max(80).nullable().optional(),
  trackingNumber: z.string().trim().max(120).nullable().optional(),
  adminNotes: z.string().trim().max(2000).nullable().optional(),
  restockReturned: z.boolean().optional(),
});

export const specRowSchema = z.object({
  labelEn: z.string().trim().min(1).max(100),
  labelAr: z.string().trim().max(100).default(""),
  valueEn: z.string().trim().min(1).max(200),
  valueAr: z.string().trim().max(200).default(""),
});

export const variantInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  accentHex: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullable()
    .optional(),
  pattern: z.enum(["solid", "leaf"]).default("solid"),
  sku: z
    .string()
    .trim()
    .max(60)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v)),
  stock: z.number().int().min(0).max(100000),
  imageUrl: safeImageUrlSchema,
  galleryUrls: safeGalleryUrlsSchema.default([]),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(999).default(0),
});

/** Explicit PATCH schema with NO defaults so omitted fields never clobber existing columns. */
export const variantPatchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  accentHex: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullable()
    .optional(),
  pattern: z.enum(["solid", "leaf"]).optional(),
  sku: z
    .string()
    .trim()
    .max(60)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v)),
  stock: z.number().int().min(0).max(100000).optional(),
  imageUrl: safeImageUrlSchema,
  galleryUrls: safeGalleryUrlsSchema.optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
});

export const productInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(140),
  category: z.enum(["chairs", "tables", "blankets", "games", "accessories"]),
  tier: z.enum(["everyday", "pro"]).nullable().optional(),
  gameType: z.enum(["box", "single"]).nullable().optional(),
  price: z.number().int().min(0).max(1000000),
  compareAtPrice: z.number().int().min(0).max(1000000).nullable().optional(),
  taglineEn: z.string().trim().max(240).default(""),
  taglineAr: z.string().trim().max(240).default(""),
  descriptionEn: z.string().trim().max(2000).default(""),
  descriptionAr: z.string().trim().max(2000).default(""),
  specs: z.array(specRowSchema).max(20).default([]),
  seasons: z.array(z.enum(["core", "winter", "summer"])).min(1).default(["core"]),
  imageUrl: safeImageUrlSchema,
  galleryUrls: safeGalleryUrlsSchema.default([]),
  returnable: z.boolean().default(false),
  giftOnly: z.boolean().default(false),
  active: z.boolean().default(true),
  featured: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(999).default(0),
  variants: z.array(variantInputSchema).optional(),
});

/** Explicit PATCH schema with NO defaults so omitted fields never overwrite existing product data. */
export const productPatchSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  name: z.string().trim().min(2).max(140).optional(),
  category: z.enum(["chairs", "tables", "blankets", "games", "accessories"]).optional(),
  tier: z.enum(["everyday", "pro"]).nullable().optional(),
  gameType: z.enum(["box", "single"]).nullable().optional(),
  price: z.number().int().min(0).max(1000000).optional(),
  compareAtPrice: z.number().int().min(0).max(1000000).nullable().optional(),
  taglineEn: z.string().trim().max(240).optional(),
  taglineAr: z.string().trim().max(240).optional(),
  descriptionEn: z.string().trim().max(2000).optional(),
  descriptionAr: z.string().trim().max(2000).optional(),
  specs: z.array(specRowSchema).max(20).optional(),
  seasons: z.array(z.enum(["core", "winter", "summer"])).min(1).optional(),
  imageUrl: safeImageUrlSchema,
  galleryUrls: safeGalleryUrlsSchema.optional(),
  returnable: z.boolean().optional(),
  giftOnly: z.boolean().optional(),
  active: z.boolean().optional(),
  featured: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
});

export const bundleSlotSchema = z.object({
  key: z.string().trim().min(1).max(60),
  labelEn: z.string().trim().min(1).max(100),
  labelAr: z.string().trim().max(100).default(""),
  productIds: z.array(z.number().int().positive()).min(1),
});

const uniqueSlotKeys = (slots: Array<{ key: string }>) =>
  new Set(slots.map((s) => s.key)).size === slots.length;

export const bundleInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(140),
  taglineEn: z.string().trim().max(240).default(""),
  taglineAr: z.string().trim().max(240).default(""),
  descriptionEn: z.string().trim().max(2000).default(""),
  descriptionAr: z.string().trim().max(2000).default(""),
  price: z.number().int().min(0).max(1000000),
  slots: z.array(bundleSlotSchema).min(1).max(20).refine(uniqueSlotKeys, {
    message: "Bundle slot keys must be unique",
  }),
  unlocksTrunkOrganizer: z.boolean().default(false),
  seasons: z.array(z.enum(["core", "winter", "summer"])).min(1).default(["core"]),
  imageUrl: safeImageUrlSchema,
  active: z.boolean().default(true),
  featured: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(999).default(0),
});

/** Explicit PATCH schema with NO defaults so omitted fields never wipe bundle metadata or flags. */
export const bundlePatchSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  name: z.string().trim().min(2).max(140).optional(),
  taglineEn: z.string().trim().max(240).optional(),
  taglineAr: z.string().trim().max(240).optional(),
  descriptionEn: z.string().trim().max(2000).optional(),
  descriptionAr: z.string().trim().max(2000).optional(),
  price: z.number().int().min(0).max(1000000).optional(),
  slots: z
    .array(bundleSlotSchema)
    .min(1)
    .max(20)
    .refine(uniqueSlotKeys, { message: "Bundle slot keys must be unique" })
    .optional(),
  unlocksTrunkOrganizer: z.boolean().optional(),
  seasons: z.array(z.enum(["core", "winter", "summer"])).min(1).optional(),
  imageUrl: safeImageUrlSchema,
  active: z.boolean().optional(),
  featured: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
});

export const promoInputSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2)
      .max(40)
      .regex(/^[A-Z0-9_-]+$/),
    type: z.enum(["percent", "fixed"]),
    value: z.number().int().min(1).max(100000),
    minSubtotal: z.number().int().min(0).max(1000000).default(0),
    maxUses: z.number().int().min(1).max(1000000).nullable().optional(),
    startsAt: safeDateStringSchema,
    endsAt: safeDateStringSchema,
    active: z.boolean().default(true),
  })
  .refine((d) => d.type !== "percent" || d.value <= 100, {
    message: "Percent discount cannot exceed 100%",
    path: ["value"],
  })
  .refine(
    (d) => !d.startsAt || !d.endsAt || Date.parse(d.startsAt) < Date.parse(d.endsAt),
    {
      message: "End date must be after start date",
      path: ["endsAt"],
    },
  );

export const promoPatchSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2)
      .max(40)
      .regex(/^[A-Z0-9_-]+$/)
      .optional(),
    type: z.enum(["percent", "fixed"]).optional(),
    value: z.number().int().min(1).max(100000).optional(),
    minSubtotal: z.number().int().min(0).max(1000000).optional(),
    maxUses: z.number().int().min(1).max(1000000).nullable().optional(),
    startsAt: safeDateStringSchema,
    endsAt: safeDateStringSchema,
    active: z.boolean().optional(),
  })
  .refine((d) => d.type !== "percent" || d.value === undefined || d.value <= 100, {
    message: "Percent discount cannot exceed 100%",
    path: ["value"],
  })
  .refine(
    (d) => !d.startsAt || !d.endsAt || Date.parse(d.startsAt) < Date.parse(d.endsAt),
    {
      message: "End date must be after start date",
      path: ["endsAt"],
    },
  );

export const governorateUpdateSchema = z.object({
  id: z.number().int().positive(),
  fee: z.number().int().min(0).max(10000),
  etaEn: z.string().trim().max(80),
  etaAr: z.string().trim().max(80),
  active: z.boolean(),
});

const safeRelativeOrExternalUrlSchema = z
  .string()
  .trim()
  .max(300)
  .refine(
    (v) => {
      if (v === "") return true;
      if (v.startsWith("/") && !v.startsWith("//")) return true;
      try {
        const u = new URL(v);
        return u.protocol === "http:" || u.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Must be a relative /path or http(s):// URL" },
  );

const optionalEmailSchema = z
  .string()
  .trim()
  .max(160)
  .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Invalid email");

const whatsappTemplateSchema = z.string().trim().max(2500);

export const storeSettingsSchema = z
  .object({
    // Brand & Contact
    storeName: z.string().trim().min(1).max(60).optional().default(DEFAULT_SETTINGS.storeName),
    whatsappNumber: z.string().trim().min(6).max(20),
    supportPhone: z.string().trim().max(30).optional().default(DEFAULT_SETTINGS.supportPhone),
    supportEmail: optionalEmailSchema.optional().default(DEFAULT_SETTINGS.supportEmail),
    workingHoursEn: z.string().trim().max(120).optional().default(DEFAULT_SETTINGS.workingHoursEn),
    workingHoursAr: z.string().trim().max(120).optional().default(DEFAULT_SETTINGS.workingHoursAr),
    socialHandle: z.string().trim().max(60).optional().default(DEFAULT_SETTINGS.socialHandle),
    instagramUrl: safeExternalUrlSchema,
    tiktokUrl: safeExternalUrlSchema,
    facebookUrl: safeExternalUrlSchema.optional().default(DEFAULT_SETTINGS.facebookUrl),
    footerTaglineEn: z.string().trim().max(200).optional().default(DEFAULT_SETTINGS.footerTaglineEn),
    footerTaglineAr: z.string().trim().max(200).optional().default(DEFAULT_SETTINGS.footerTaglineAr),

    // Payments & Pricing Rules
    instapayHandle: z.string().trim().min(2).max(120),
    instapayAccountName: z.string().trim().min(1).max(120),
    codEnabled: z.boolean().optional().default(DEFAULT_SETTINGS.codEnabled),
    instapayEnabled: z.boolean().optional().default(DEFAULT_SETTINGS.instapayEnabled),
    autoDiscountThreshold: z.number().int().min(0).max(1000000),
    autoDiscountPercent: z.number().int().min(0).max(90),
    codDirectMax: z.number().int().min(0).max(1000000),
    freeShippingThreshold: z
      .number()
      .int()
      .min(0)
      .max(1000000)
      .optional()
      .default(DEFAULT_SETTINGS.freeShippingThreshold),
    promoCodesEnabled: z.boolean().optional().default(DEFAULT_SETTINGS.promoCodesEnabled),
    cartUpsellEnabled: z.boolean().optional().default(DEFAULT_SETTINGS.cartUpsellEnabled),
    lowStockBadgeThreshold: z
      .number()
      .int()
      .min(0)
      .max(100)
      .optional()
      .default(DEFAULT_SETTINGS.lowStockBadgeThreshold),
    returnWindowDays: z.number().int().min(1).max(90),

    // Gifts
    freeGameEnabled: z.boolean(),
    surpriseMeGiftEnabled: z.boolean().optional().default(DEFAULT_SETTINGS.surpriseMeGiftEnabled),
    trunkOrganizerEnabled: z.boolean(),
    trunkOrganizerProductId: z
      .number()
      .int()
      .positive()
      .nullable()
      .optional()
      .default(DEFAULT_SETTINGS.trunkOrganizerProductId),

    // Storefront, Season & Hero Customization
    activeSeason: z.enum(["core", "winter", "summer"]),
    showAnnouncementBar: z.boolean().optional().default(DEFAULT_SETTINGS.showAnnouncementBar),
    announcementEn: z.string().trim().max(240),
    announcementAr: z.string().trim().max(240),
    announcementLink: safeRelativeOrExternalUrlSchema
      .optional()
      .default(DEFAULT_SETTINGS.announcementLink),
    heroEyebrowEn: z.string().trim().max(120).optional().default(DEFAULT_SETTINGS.heroEyebrowEn),
    heroEyebrowAr: z.string().trim().max(120).optional().default(DEFAULT_SETTINGS.heroEyebrowAr),
    heroTitleEn: z.string().trim().max(140).optional().default(DEFAULT_SETTINGS.heroTitleEn),
    heroTitleAr: z.string().trim().max(140).optional().default(DEFAULT_SETTINGS.heroTitleAr),
    heroSubtitleEn: z.string().trim().max(400).optional().default(DEFAULT_SETTINGS.heroSubtitleEn),
    heroSubtitleAr: z.string().trim().max(400).optional().default(DEFAULT_SETTINGS.heroSubtitleAr),
    heroCtaEn: z.string().trim().max(60).optional().default(DEFAULT_SETTINGS.heroCtaEn),
    heroCtaAr: z.string().trim().max(60).optional().default(DEFAULT_SETTINGS.heroCtaAr),
    showMarqueeTicker: z.boolean().optional().default(DEFAULT_SETTINGS.showMarqueeTicker),
    marqueeItemsEn: z
      .array(z.string().trim().max(160))
      .max(20)
      .transform((arr) => arr.filter((s) => s.length > 0))
      .optional()
      .default(DEFAULT_SETTINGS.marqueeItemsEn),
    marqueeItemsAr: z
      .array(z.string().trim().max(160))
      .max(20)
      .transform((arr) => arr.filter((s) => s.length > 0))
      .optional()
      .default(DEFAULT_SETTINGS.marqueeItemsAr),
    showHowItWorks: z.boolean().optional().default(DEFAULT_SETTINGS.showHowItWorks),
    showChairComparison: z.boolean().optional().default(DEFAULT_SETTINGS.showChairComparison),
    showDiscountBanner: z.boolean().optional().default(DEFAULT_SETTINGS.showDiscountBanner),
    showTrustStrip: z.boolean().optional().default(DEFAULT_SETTINGS.showTrustStrip),
    showSocialStrip: z.boolean().optional().default(DEFAULT_SETTINGS.showSocialStrip),
    storeNoticeEnabled: z.boolean().optional().default(DEFAULT_SETTINGS.storeNoticeEnabled),
    storeNoticeEn: z.string().trim().max(300).optional().default(DEFAULT_SETTINGS.storeNoticeEn),
    storeNoticeAr: z.string().trim().max(300).optional().default(DEFAULT_SETTINGS.storeNoticeAr),

    // Appearance & Mobile Scroll UX
    defaultTheme: z.enum(["dark", "light"]).optional().default(DEFAULT_SETTINGS.defaultTheme),
    mobileBottomDockEnabled: z
      .boolean()
      .optional()
      .default(DEFAULT_SETTINGS.mobileBottomDockEnabled),
    scrollProgressBarEnabled: z
      .boolean()
      .optional()
      .default(DEFAULT_SETTINGS.scrollProgressBarEnabled),
    backToTopEnabled: z.boolean().optional().default(DEFAULT_SETTINGS.backToTopEnabled),
    whatsappFloatEnabled: z.boolean().optional().default(DEFAULT_SETTINGS.whatsappFloatEnabled),
    clickSparkEnabled: z.boolean().optional().default(DEFAULT_SETTINGS.clickSparkEnabled),
    showPlaceholderPhotoNote: z
      .boolean()
      .optional()
      .default(DEFAULT_SETTINGS.showPlaceholderPhotoNote),

    // Checkout Options
    checkoutRequireEmail: z.boolean().optional().default(DEFAULT_SETTINGS.checkoutRequireEmail),
    checkoutShowAltPhone: z.boolean().optional().default(DEFAULT_SETTINGS.checkoutShowAltPhone),
    checkoutShowNotes: z.boolean().optional().default(DEFAULT_SETTINGS.checkoutShowNotes),
    checkoutBannerEn: z.string().trim().max(300).optional().default(DEFAULT_SETTINGS.checkoutBannerEn),
    checkoutBannerAr: z.string().trim().max(300).optional().default(DEFAULT_SETTINGS.checkoutBannerAr),

    // WhatsApp Message Templates
    whatsappAdminOrderAr: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappAdminOrderAr),
    whatsappAdminOrderEn: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappAdminOrderEn),
    whatsappAdminDepositAr: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappAdminDepositAr),
    whatsappAdminDepositEn: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappAdminDepositEn),
    whatsappAdminShippedAr: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappAdminShippedAr),
    whatsappAdminShippedEn: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappAdminShippedEn),
    whatsappCustomerCodConfirmAr: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappCustomerCodConfirmAr),
    whatsappCustomerCodConfirmEn: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappCustomerCodConfirmEn),
    whatsappCustomerInstapayAr: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappCustomerInstapayAr),
    whatsappCustomerInstapayEn: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappCustomerInstapayEn),
    whatsappSupportHelloAr: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappSupportHelloAr),
    whatsappSupportHelloEn: whatsappTemplateSchema
      .optional()
      .default(DEFAULT_SETTINGS.whatsappSupportHelloEn),
    whatsappReturnAr: whatsappTemplateSchema.optional().default(DEFAULT_SETTINGS.whatsappReturnAr),
    whatsappReturnEn: whatsappTemplateSchema.optional().default(DEFAULT_SETTINGS.whatsappReturnEn),

    // Analytics & Ad Pixels
    metaPixelId: pixelIdSchema,
    tiktokPixelId: pixelIdSchema,
    gaMeasurementId: pixelIdSchema,
  })
  .refine((d) => d.codEnabled || d.instapayEnabled, {
    message: "At least one payment method (Cash on Delivery or InstaPay) must remain enabled.",
    path: ["codEnabled"],
  });
