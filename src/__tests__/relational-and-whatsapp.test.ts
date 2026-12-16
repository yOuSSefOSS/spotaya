import { describe, expect, it } from "vitest";
import type { Bundle, Governorate, OrderItem } from "@/db/schema";
import ar from "@/i18n/dictionaries/ar";
import en from "@/i18n/dictionaries/en";
import {
  deriveBundleVisualHints,
  deriveCatalogMeta,
  formatBundleContentsSummary,
  summarizeBundleIncludedProducts,
} from "@/lib/catalog-relations";
import { priceCart, type PricingContext, type ProductWithVariants } from "@/lib/pricing";
import { DEFAULT_SETTINGS } from "@/lib/settings-defaults";
import { storeSettingsSchema } from "@/lib/validation";
import { formatSvgLabelLines } from "@/components/ProductVisual";
import {
  buildOrderTemplateVars,
  buildSamplePreviewVars,
  getDefaultAdminWhatsAppPreset,
  isSurpriseGiftOrderItem,
  renderWhatsAppTemplate,
  selectAdminWhatsAppTemplate,
  SURPRISE_PICK_VARIANT_LABEL,
} from "@/lib/whatsapp-templates";

const now = new Date("2026-12-01T12:00:00Z");

const renamedProducts: ProductWithVariants[] = [
  {
    id: 1,
    slug: "lite-camp-chair",
    name: "Lite Camp Chair",
    category: "chairs",
    tier: "everyday",
    gameType: null,
    price: 480,
    compareAtPrice: null,
    taglineEn: "",
    taglineAr: "",
    descriptionEn: "",
    descriptionAr: "",
    specs: [],
    seasons: ["core"],
    imageUrl: null,
    galleryUrls: [],
    returnable: true,
    giftOnly: false,
    active: true,
    featured: true,
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
    variants: [
      { id: 11, productId: 1, name: "Sand", colorHex: "#D9C8A9", accentHex: null, pattern: "solid", sku: "LC-S", stock: 10, imageUrl: null, galleryUrls: [], active: true, sortOrder: 0 },
    ],
  },
  {
    id: 2,
    slug: "sultan-lounge-chair",
    name: "Sultan Lounge Chair",
    category: "chairs",
    tier: "pro",
    gameType: null,
    price: 920,
    compareAtPrice: null,
    taglineEn: "",
    taglineAr: "",
    descriptionEn: "",
    descriptionAr: "",
    specs: [],
    seasons: ["core"],
    imageUrl: null,
    galleryUrls: [],
    returnable: true,
    giftOnly: false,
    active: true,
    featured: true,
    sortOrder: 2,
    createdAt: now,
    updatedAt: now,
    variants: [
      { id: 12, productId: 2, name: "Forest", colorHex: "#2E4B36", accentHex: null, pattern: "solid", sku: "SL-F", stock: 8, imageUrl: null, galleryUrls: [], active: true, sortOrder: 0 },
    ],
  },
  {
    id: 3,
    slug: "cairo-talk-deck",
    name: "Cairo Talk Deck",
    category: "games",
    tier: null,
    gameType: "single",
    price: 175,
    compareAtPrice: null,
    taglineEn: "",
    taglineAr: "",
    descriptionEn: "",
    descriptionAr: "",
    specs: [],
    seasons: ["core"],
    imageUrl: null,
    galleryUrls: [],
    returnable: false,
    giftOnly: false,
    active: true,
    featured: false,
    sortOrder: 3,
    createdAt: now,
    updatedAt: now,
    variants: [
      { id: 13, productId: 3, name: "Standard", colorHex: "#C88A36", accentHex: null, pattern: "solid", sku: "CTD", stock: 15, imageUrl: null, galleryUrls: [], active: true, sortOrder: 0 },
    ],
  },
  {
    id: 4,
    slug: "custom-trunk-case",
    name: "Spotaya Trunk Case",
    category: "accessories",
    tier: null,
    gameType: null,
    price: 450,
    compareAtPrice: null,
    taglineEn: "",
    taglineAr: "",
    descriptionEn: "",
    descriptionAr: "",
    specs: [],
    seasons: ["core"],
    imageUrl: null,
    galleryUrls: [],
    returnable: false,
    giftOnly: true,
    active: true,
    featured: false,
    sortOrder: 4,
    createdAt: now,
    updatedAt: now,
    variants: [
      { id: 14, productId: 4, name: "Standard", colorHex: "#1F1F1F", accentHex: "#FCAC09", pattern: "solid", sku: "STC", stock: 6, imageUrl: null, galleryUrls: [], active: true, sortOrder: 0 },
    ],
  },
  {
    id: 5,
    slug: "cozy-sherpa-hoodie",
    name: "Cozy Sherpa Hoodie",
    category: "blankets",
    tier: null,
    gameType: null,
    price: 650,
    compareAtPrice: null,
    taglineEn: "",
    taglineAr: "",
    descriptionEn: "",
    descriptionAr: "",
    specs: [],
    seasons: ["winter"],
    imageUrl: null,
    galleryUrls: [],
    returnable: false,
    giftOnly: false,
    active: true,
    featured: false,
    sortOrder: 5,
    createdAt: now,
    updatedAt: now,
    variants: [
      { id: 15, productId: 5, name: "Navy", colorHex: "#22304A", accentHex: null, pattern: "solid", sku: "CSH", stock: 10, imageUrl: null, galleryUrls: [], active: true, sortOrder: 0 },
    ],
  },
];

const renamedBundles: Bundle[] = [
  {
    id: 20,
    slug: "shilla-pack",
    name: "Shilla Pack",
    taglineEn: "",
    taglineAr: "",
    descriptionEn: "",
    descriptionAr: "",
    price: 1800,
    slots: [
      { key: "c1", labelEn: "Seat 1", labelAr: "كرسي 1", productIds: [1] },
      { key: "c2", labelEn: "Seat 2", labelAr: "كرسي 2", productIds: [1] },
      { key: "c3", labelEn: "Seat 3", labelAr: "كرسي 3", productIds: [2] },
    ],
    unlocksTrunkOrganizer: true,
    seasons: ["core"],
    imageUrl: null,
    active: true,
    featured: true,
    sortOrder: 1,
    createdAt: now,
  },
  {
    id: 21,
    slug: "renamed-cozy-bundle",
    name: "Night Warmth Pack",
    taglineEn: "",
    taglineAr: "",
    descriptionEn: "",
    descriptionAr: "",
    price: 1200,
    slots: [
      { key: "b1", labelEn: "Blanket 1", labelAr: "بطانية 1", productIds: [5] },
      { key: "b2", labelEn: "Blanket 2", labelAr: "بطانية 2", productIds: [5] },
    ],
    unlocksTrunkOrganizer: false,
    seasons: ["winter"],
    imageUrl: null,
    active: true,
    featured: true,
    sortOrder: 2,
    createdAt: now,
  },
];

const cairo: Governorate = {
  id: 1,
  code: "CAI",
  nameEn: "Cairo",
  nameAr: "القاهرة",
  zone: "Greater Cairo",
  fee: 70,
  etaEn: "2–3 days",
  etaAr: "2–3 أيام",
  active: true,
  sortOrder: 0,
};

describe("relational catalog derivation & pricing settings", () => {
  it("propagates renamed chairs, games, organizer & bundles dynamically with zero hardcoded slugs", () => {
    const meta = deriveCatalogMeta(renamedProducts, renamedBundles, {
      trunkOrganizerProductId: 4,
    });

    expect(meta.everydayChairName).toBe("Lite Camp Chair");
    expect(meta.everydayChairShortName).toBe("Lite Camp");
    expect(meta.proChairName).toBe("Sultan Lounge Chair");
    expect(meta.proChairShortName).toBe("Sultan Lounge");
    expect(meta.organizerProductId).toBe(4);
    expect(meta.organizerProductName).toBe("Spotaya Trunk Case");
    expect(meta.organizerBundleName).toBe("Shilla Pack");
    expect(meta.freeGameNames).toEqual(["Cairo Talk Deck"]);

    const grouped = summarizeBundleIncludedProducts(renamedBundles[0], renamedProducts);
    expect(grouped).toEqual([
      { productId: 1, name: "Lite Camp Chair", category: "chairs", count: 2 },
      { productId: 2, name: "Sultan Lounge Chair", category: "chairs", count: 1 },
    ]);
    expect(formatBundleContentsSummary(renamedBundles[0], renamedProducts, "en")).toBe(
      "2× Lite Camp Chair + 1× Sultan Lounge Chair",
    );

    // Visual hints derive from relational slot categories even when slug doesn't contain "winter" or "pro"
    expect(deriveBundleVisualHints(renamedBundles[0], renamedProducts)).toMatchObject({
      visualKind: "chairs_table",
      isPro: true,
    });
    expect(deriveBundleVisualHints(renamedBundles[1], renamedProducts)).toMatchObject({
      visualKind: "cozy_kit",
      isPro: false,
    });
  });

  it("respects relational trunkOrganizerProductId, surpriseMeGiftEnabled, freeShippingThreshold & promoCodesEnabled", () => {
    const baseCtx: PricingContext = {
      products: renamedProducts,
      bundles: renamedBundles,
      settings: {
        ...DEFAULT_SETTINGS,
        trunkOrganizerProductId: 4,
        freeShippingThreshold: 1500,
        surpriseMeGiftEnabled: true,
      },
      governorate: cairo,
      now,
    };

    const priced = priceCart(
      {
        items: [
          {
            key: "b:20",
            kind: "bundle",
            bundleId: 20,
            quantity: 1,
            selections: [
              { slotKey: "c1", productId: 1, variantId: 11 },
              { slotKey: "c2", productId: 1, variantId: 11 },
              { slotKey: "c3", productId: 2, variantId: 12 },
            ],
          },
        ],
        freeGameProductId: null, // Surprise me!
      },
      baseCtx,
    );

    expect(priced.freeShippingApplied).toBe(true);
    expect(priced.shippingFee).toBe(0);
    expect(priced.selectedFreeGameId).toBeNull();
    expect(priced.gifts).toHaveLength(2);
    expect(priced.gifts[0]).toMatchObject({
      giftKind: "free_game",
      name: "Cairo Talk Deck",
      autoAssigned: true,
    });
    expect(priced.gifts[1]).toMatchObject({
      giftKind: "trunk_organizer",
      productId: 4,
      name: "Spotaya Trunk Case",
    });

    // When surpriseMeGiftEnabled is false, autoAssigned is false and game is explicitly assigned
    const noSurprise = priceCart(
      {
        items: [
          {
            key: "b:20",
            kind: "bundle",
            bundleId: 20,
            quantity: 1,
            selections: [
              { slotKey: "c1", productId: 1, variantId: 11 },
              { slotKey: "c2", productId: 1, variantId: 11 },
              { slotKey: "c3", productId: 2, variantId: 12 },
            ],
          },
        ],
        freeGameProductId: null,
      },
      {
        ...baseCtx,
        settings: { ...baseCtx.settings, surpriseMeGiftEnabled: false },
      },
    );
    expect(noSurprise.gifts[0].autoAssigned).toBe(false);
    expect(noSurprise.selectedFreeGameId).toBe(3);

    // Below freeShippingThreshold keeps normal shipping fee
    const belowFreeShip = priceCart(
      {
        items: [{ key: "p:1:11", kind: "product", productId: 1, variantId: 11, quantity: 1 }],
        promoCode: "WELCOME50",
      },
      {
        ...baseCtx,
        settings: { ...baseCtx.settings, promoCodesEnabled: false },
      },
    );
    expect(belowFreeShip.freeShippingApplied).toBe(false);
    expect(belowFreeShip.shippingFee).toBe(70);
    expect(belowFreeShip.promo.status).toBe("none");
  });
});

describe("WhatsApp template interpolation & order details commands", () => {
  const sampleItems: OrderItem[] = [
    {
      id: 1,
      orderId: 99,
      kind: "bundle",
      productId: null,
      variantId: null,
      bundleId: 20,
      name: "Shilla Pack",
      variantName: null,
      unitPrice: 1800,
      quantity: 1,
      lineTotal: 1800,
      components: [
        { slotLabel: "Seat 1", slotLabelAr: "كرسي 1", productId: 1, productName: "Lite Camp Chair", variantId: 11, variantName: "Sand" },
      ],
      returnable: true,
    },
    {
      id: 2,
      orderId: 99,
      kind: "gift",
      productId: 3,
      variantId: 13,
      bundleId: null,
      name: "Cairo Talk Deck",
      variantName: SURPRISE_PICK_VARIANT_LABEL,
      unitPrice: 0,
      quantity: 1,
      lineTotal: 0,
      components: null,
      returnable: false,
    },
  ];

  it("renders all order detail commands and hides Surprise Pick game name for customers", () => {
    expect(isSurpriseGiftOrderItem(sampleItems[1])).toBe(true);

    const vars = buildOrderTemplateVars(
      {
        number: "SPT-2612-XYZ234",
        status: "pending_whatsapp",
        paymentMethod: "cod",
        paymentStatus: "deposit_requested",
        customerName: "Youssef",
        phone: "01012345678",
        governorateName: "Cairo",
        city: "Maadi",
        address: "12 Road 9",
        subtotal: 1800,
        autoDiscount: 180,
        promoDiscount: 0,
        shippingFee: 70,
        total: 1690,
        depositAmount: 300,
        courierName: "Bosta",
        trackingNumber: "BST-555",
        items: sampleItems,
      },
      DEFAULT_SETTINGS,
      "en",
      { receiptUrl: "https://spotaya.eg/en/orders/SPT-2612-XYZ234", hideSurpriseGameName: true },
    );

    const rendered = renderWhatsAppTemplate(
      "Hi {{customer_name}}! Order {{order_number}}\n{{items_and_gifts}}\nTotal: {{total}} | Deposit: {{deposit}} | Address: {{full_address}} | Courier: {courier} ({{tracking_number}})",
      vars,
    );

    expect(rendered).toContain("Hi Youssef! Order SPT-2612-XYZ234");
    expect(rendered).toContain("Shilla Pack");
    expect(rendered).toContain("Lite Camp Chair (Sand)");
    expect(rendered).toContain("Mystery Party Game (team's pick)");
    expect(rendered).not.toContain("Cairo Talk Deck");
    expect(rendered).toContain("EGP 1,690");
    expect(rendered).toContain("EGP 300");
    expect(rendered).toContain("12 Road 9, Maadi, Cairo");
    expect(rendered).toContain("Courier: Bosta (BST-555)");
  });

  it("renders live Arabic preview with custom renamed catalog products", () => {
    const sampleVars = buildSamplePreviewVars(DEFAULT_SETTINGS, "ar", {
      bundleName: "Shilla Pack",
      chairName: "Lite Camp Chair",
      gameName: "Cairo Talk Deck",
      organizerName: "Spotaya Trunk Case",
    });

    const msg = renderWhatsAppTemplate(DEFAULT_SETTINGS.whatsappAdminOrderAr, sampleVars);
    expect(msg).toContain("SPT-2612-K7M4P9");
    expect(msg).toContain("Shilla Pack");
    expect(msg).toContain("Lite Camp Chair");
    expect(msg).toContain("Spotaya Trunk Case");
    expect(msg).not.toContain("{{");
  });
});

describe("extended StoreSettings schema safety & i18n parity", () => {
  it("enforces at least one payment method and blocks unsafe announcementLink / facebookUrl", () => {
    const valid = storeSettingsSchema.safeParse({
      ...DEFAULT_SETTINGS,
      announcementLink: "/bundles",
      facebookUrl: "https://facebook.com/spotaya",
    });
    expect(valid.success).toBe(true);

    const bothDisabled = storeSettingsSchema.safeParse({
      ...DEFAULT_SETTINGS,
      codEnabled: false,
      instapayEnabled: false,
    });
    expect(bothDisabled.success).toBe(false);

    const badFb = storeSettingsSchema.safeParse({
      ...DEFAULT_SETTINGS,
      facebookUrl: "javascript:alert(1)",
    });
    expect(badFb.success).toBe(false);

    const badLink = storeSettingsSchema.safeParse({
      ...DEFAULT_SETTINGS,
      announcementLink: "//evil.example/phish",
    });
    expect(badLink.success).toBe(false);
  });

  it("keeps AR and EN dictionaries completely relational with zero hardcoded Squad Trunk Kit strings", () => {
    expect(ar.home.bundlesBody).toContain("{bundle}");
    expect(ar.home.bundlesBody).toContain("{organizer}");
    expect(ar.gifts.organizerLocked).toContain("{bundle}");
    expect(ar.gifts.organizerLocked).toContain("{organizer}");
    expect(ar.gifts.surpriseGiftLabel).toBeTruthy();
    expect(en.gifts.surpriseGiftLabel).toBeTruthy();
    expect(ar.common.free).toBe("مجاني");
    expect(ar.gifts.freeBadge).toBe("هدية");
    expect(JSON.stringify(ar)).not.toContain("اتفتحلك");
    expect(JSON.stringify(ar)).not.toContain("Squad Trunk Kit");
    expect(JSON.stringify(en)).not.toContain("Squad Trunk Kit");
  });

  it("formats SVG card & game box artwork lines without dropping trailing words", () => {
    expect(formatSvgLabelLines("Spot Night Game Box", 14)).toEqual(["SPOT NIGHT", "GAME BOX"]);
    expect(formatSvgLabelLines("Most Likely To", 10)).toEqual(["MOST", "LIKELY TO"]);
    expect(formatSvgLabelLines("Two Truths & a Lie", 10)).toEqual(["TWO TRUTHS", "& A LIE"]);
    expect(formatSvgLabelLines("Cairo Talk Cards", 10)).toEqual(["CAIRO TALK", "CARDS"]);
    expect(formatSvgLabelLines("Sahel Night Box", 14)).toEqual(["SAHEL NIGHT", "BOX"]);
    const longLines = formatSvgLabelLines("Super Duper Long Cairo Night Card Game", 10);
    expect(longLines).toHaveLength(2);
    expect(longLines[1].endsWith("…")).toBe(true);
  });

  it("distinguishes unpaid InstaPay, refunded, paid, and partial-deposit COD in {{remaining_cod}} and admin presets", () => {
    const baseOrder = {
      number: "SPT-2612-PAY123",
      status: "awaiting_payment" as const,
      paymentMethod: "instapay" as const,
      paymentStatus: "unpaid" as const,
      customerName: "Nour",
      governorateName: "Cairo",
      city: "Maadi",
      address: "10 St 9",
      subtotal: 1200,
      autoDiscount: 120,
      promoDiscount: 0,
      shippingFee: 0,
      total: 1080,
      depositAmount: null,
      items: [],
    };

    const unpaidInstapayEn = buildOrderTemplateVars(baseOrder, DEFAULT_SETTINGS, "en");
    expect(unpaidInstapayEn.remaining_cod).toBe("EGP 0 (InstaPay transfer)");
    expect(unpaidInstapayEn.shipping).toBe("Free");
    const unpaidInstapayAr = buildOrderTemplateVars(baseOrder, DEFAULT_SETTINGS, "ar");
    expect(unpaidInstapayAr.remaining_cod).toBe("0 ج.م (تحويل InstaPay)");
    expect(unpaidInstapayAr.shipping).toBe("مجاني");

    const paidEn = buildOrderTemplateVars({ ...baseOrder, paymentStatus: "paid" }, DEFAULT_SETTINGS, "en");
    expect(paidEn.remaining_cod).toBe("Paid (EGP 0)");

    const refundedEn = buildOrderTemplateVars({ ...baseOrder, paymentStatus: "refunded" }, DEFAULT_SETTINGS, "en");
    expect(refundedEn.remaining_cod).toBe("Refunded (EGP 0)");

    const depositPaidCod = buildOrderTemplateVars(
      { ...baseOrder, paymentMethod: "cod", paymentStatus: "deposit_paid", depositAmount: 300 },
      DEFAULT_SETTINGS,
      "en",
    );
    expect(depositPaidCod.remaining_cod).toBe("EGP 780");

    expect(getDefaultAdminWhatsAppPreset({ status: "shipped", paymentStatus: "unpaid" })).toBe("shipped");
    expect(getDefaultAdminWhatsAppPreset({ status: "awaiting_payment", paymentStatus: "unpaid" })).toBe("deposit");
    expect(getDefaultAdminWhatsAppPreset({ status: "pending_whatsapp", paymentStatus: "deposit_requested" })).toBe("deposit");
    expect(getDefaultAdminWhatsAppPreset({ status: "pending_whatsapp", paymentStatus: "unpaid" })).toBe("confirm");
    expect(selectAdminWhatsAppTemplate("shipped", DEFAULT_SETTINGS, "en")).toBe(
      DEFAULT_SETTINGS.whatsappAdminShippedEn,
    );
  });

  it("validates, trims, and filters blank custom marquee strip items in StoreSettings", () => {
    const parsed = storeSettingsSchema.parse({
      ...DEFAULT_SETTINGS,
      marqueeItemsEn: ["  FAST DELIVERY  ", "", "   ", "CASH ON DELIVERY"],
      marqueeItemsAr: ["  توصيل سريع ", ""],
    });
    expect(parsed.marqueeItemsEn).toEqual(["FAST DELIVERY", "CASH ON DELIVERY"]);
    expect(parsed.marqueeItemsAr).toEqual(["توصيل سريع"]);

    const defaults = storeSettingsSchema.parse({
      ...DEFAULT_SETTINGS,
      marqueeItemsEn: undefined,
      marqueeItemsAr: undefined,
    });
    expect(defaults.marqueeItemsEn).toEqual([]);
    expect(defaults.marqueeItemsAr).toEqual([]);

    const tooMany = storeSettingsSchema.safeParse({
      ...DEFAULT_SETTINGS,
      marqueeItemsEn: Array.from({ length: 21 }, (_, i) => `Item ${i}`),
    });
    expect(tooMany.success).toBe(false);
  });
});
