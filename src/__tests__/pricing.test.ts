import { describe, expect, it } from "vitest";
import type { Bundle, Governorate, PromoCode } from "@/db/schema";
import { priceCart, type PricingContext, type ProductWithVariants } from "@/lib/pricing";
import { DEFAULT_SETTINGS } from "@/lib/settings-defaults";

const now = new Date("2026-11-29T12:00:00Z");

const baseProducts: ProductWithVariants[] = [
  {
    id: 1,
    slug: "everyday-trunk-chair",
    name: "Everyday Trunk Chair",
    category: "chairs",
    tier: "everyday",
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
    returnable: true,
    giftOnly: false,
    active: true,
    featured: true,
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
    variants: [
      { id: 101, productId: 1, name: "Beige", colorHex: "#D9C8A9", accentHex: null, pattern: "solid", sku: "E-B", stock: 5, imageUrl: null, galleryUrls: [], active: true, sortOrder: 0 },
      { id: 102, productId: 1, name: "Navy", colorHex: "#22304A", accentHex: null, pattern: "solid", sku: "E-N", stock: 5, imageUrl: null, galleryUrls: [], active: true, sortOrder: 1 },
    ],
  },
  {
    id: 2,
    slug: "fold-flat-trunk-table",
    name: "Fold-Flat Trunk Table",
    category: "tables",
    tier: null,
    gameType: null,
    price: 250,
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
    featured: false,
    sortOrder: 2,
    createdAt: now,
    updatedAt: now,
    variants: [
      { id: 201, productId: 2, name: "Standard", colorHex: "#BFA27A", accentHex: null, pattern: "solid", sku: "T-S", stock: 10, imageUrl: null, galleryUrls: [], active: true, sortOrder: 0 },
    ],
  },
  {
    id: 3,
    slug: "spot-talk-cards",
    name: "Spot Talk Cards",
    category: "games",
    tier: null,
    gameType: "single",
    price: 150,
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
      { id: 301, productId: 3, name: "Standard", colorHex: "#C88A36", accentHex: null, pattern: "solid", sku: "G-1", stock: 10, imageUrl: null, galleryUrls: [], active: true, sortOrder: 0 },
    ],
  },
  {
    id: 4,
    slug: "charades-night",
    name: "Charades Night",
    category: "games",
    tier: null,
    gameType: "single",
    price: 150,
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
    sortOrder: 4,
    createdAt: now,
    updatedAt: now,
    variants: [
      { id: 401, productId: 4, name: "Standard", colorHex: "#7A3E2B", accentHex: null, pattern: "solid", sku: "G-2", stock: 10, imageUrl: null, galleryUrls: [], active: true, sortOrder: 0 },
    ],
  },
  {
    id: 5,
    slug: "trunk-organizer-box",
    name: "Trunk Organizer Box",
    category: "accessories",
    tier: null,
    gameType: null,
    price: 400,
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
    sortOrder: 5,
    createdAt: now,
    updatedAt: now,
    variants: [
      { id: 501, productId: 5, name: "Standard", colorHex: "#1F1F1F", accentHex: "#FCAC09", pattern: "solid", sku: "ORG", stock: 3, imageUrl: null, galleryUrls: [], active: true, sortOrder: 0 },
    ],
  },
];

const baseBundles: Bundle[] = [
  {
    id: 10,
    slug: "squad-trunk-kit",
    name: "Squad Trunk Kit",
    taglineEn: "",
    taglineAr: "",
    descriptionEn: "",
    descriptionAr: "",
    price: 2150,
    slots: [
      { key: "chair-1", labelEn: "Chair 1", labelAr: "كرسي 1", productIds: [1] },
      { key: "chair-2", labelEn: "Chair 2", labelAr: "كرسي 2", productIds: [1] },
      { key: "chair-3", labelEn: "Chair 3", labelAr: "كرسي 3", productIds: [1] },
      { key: "chair-4", labelEn: "Chair 4", labelAr: "كرسي 4", productIds: [1] },
      { key: "table", labelEn: "Table", labelAr: "ترابيزة", productIds: [2] },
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
    id: 11,
    slug: "winter-cozy-kit",
    name: "Winter Cozy Kit",
    taglineEn: "",
    taglineAr: "",
    descriptionEn: "",
    descriptionAr: "",
    price: 690,
    slots: [
      { key: "chair-1", labelEn: "Chair 1", labelAr: "كرسي 1", productIds: [1] },
      { key: "table", labelEn: "Table", labelAr: "ترابيزة", productIds: [2] },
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

const luxorInactive: Governorate = {
  ...cairo,
  id: 2,
  code: "LUX",
  nameEn: "Luxor",
  nameAr: "الأقصر",
  zone: "Upper Egypt",
  fee: 140,
  active: false,
};

function makeCtx(overrides?: Partial<PricingContext>): PricingContext {
  return {
    products: baseProducts,
    bundles: baseBundles,
    settings: DEFAULT_SETTINGS,
    governorate: cairo,
    now,
    ...overrides,
  };
}

describe("priceCart — automatic discount & COD WhatsApp boundary", () => {
  it("does NOT apply 10% auto-discount or require COD WhatsApp at exactly EGP 700", () => {
    // 450 chair + 250 table = exactly 700
    const priced = priceCart(
      {
        items: [
          { key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 1 },
          { key: "p:2:201", kind: "product", productId: 2, variantId: 201, quantity: 1 },
        ],
      },
      makeCtx(),
    );

    expect(priced.subtotal).toBe(700);
    expect(priced.autoDiscount).toBe(0);
    expect(priced.amountToAutoDiscount).toBe(1);
    expect(priced.requiresWhatsappForCod).toBe(false);
    expect(priced.shippingFee).toBe(70);
    expect(priced.total).toBe(770);
  });

  it("applies 10% auto-discount at EGP 850 while keeping direct COD (codDirectMax = 850)", () => {
    // 450 chair + 250 table + 150 game = exactly 850
    const priced = priceCart(
      {
        items: [
          { key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 1 },
          { key: "p:2:201", kind: "product", productId: 2, variantId: 201, quantity: 1 },
          { key: "p:3:301", kind: "product", productId: 3, variantId: 301, quantity: 1 },
        ],
      },
      makeCtx(),
    );

    expect(priced.subtotal).toBe(850);
    expect(priced.autoDiscount).toBe(85);
    expect(priced.amountToAutoDiscount).toBe(0);
    expect(priced.requiresWhatsappForCod).toBe(false);
    expect(priced.total).toBe(835); // 850 - 85 + 70
  });

  it("applies 10% auto-discount and requires COD WhatsApp strictly above EGP 850", () => {
    // 2 × 450 = 900 -> 10% = 90 off -> 810 + 70 shipping = 880
    const priced = priceCart(
      {
        items: [{ key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 2 }],
      },
      makeCtx(),
    );

    expect(priced.subtotal).toBe(900);
    expect(priced.autoDiscount).toBe(90);
    expect(priced.amountToAutoDiscount).toBe(0);
    expect(priced.requiresWhatsappForCod).toBe(true);
    expect(priced.total).toBe(880);
  });
});

describe("priceCart — promo code non-stacking & validation", () => {
  const fixed50: PromoCode = {
    id: 1,
    code: "WELCOME50",
    type: "fixed",
    value: 50,
    minSubtotal: 400,
    maxUses: 10,
    usedCount: 0,
    startsAt: null,
    endsAt: null,
    active: true,
    createdAt: now,
  };

  it("applies promo code when below auto-discount threshold", () => {
    const priced = priceCart(
      {
        items: [{ key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 1 }],
        promoCode: "welcome50",
      },
      makeCtx({ promo: fixed50 }),
    );
    expect(priced.subtotal).toBe(450);
    expect(priced.autoDiscount).toBe(0);
    expect(priced.promoDiscount).toBe(50);
    expect(priced.promo.status).toBe("applied");
    expect(priced.total).toBe(470); // 450 - 50 + 70
  });

  it("keeps automatic 10% discount when promo saves less (not_better)", () => {
    const priced = priceCart(
      {
        items: [{ key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 2 }],
        promoCode: "WELCOME50",
      },
      makeCtx({ promo: fixed50 }),
    );
    expect(priced.autoDiscount).toBe(90);
    expect(priced.promoDiscount).toBe(0);
    expect(priced.promo.status).toBe("not_better");
  });

  it("replaces automatic 10% discount when promo saves strictly more", () => {
    const vip20: PromoCode = { ...fixed50, code: "VIP20", type: "percent", value: 20 };
    const priced = priceCart(
      {
        items: [{ key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 2 }],
        promoCode: "VIP20",
      },
      makeCtx({ promo: vip20 }),
    );
    expect(priced.autoDiscount).toBe(0);
    expect(priced.promoDiscount).toBe(180);
    expect(priced.promo.status).toBe("applied");
    expect(priced.total).toBe(790); // 900 - 180 + 70
  });

  it("rejects expired, used-up, and below-minSubtotal promo codes", () => {
    const expired = priceCart(
      {
        items: [{ key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 1 }],
        promoCode: "OLD",
      },
      makeCtx({ promo: { ...fixed50, code: "OLD", endsAt: new Date("2026-01-01T00:00:00Z") } }),
    );
    expect(expired.promo.status).toBe("expired");

    const usedUp = priceCart(
      {
        items: [{ key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 1 }],
        promoCode: "MAXED",
      },
      makeCtx({ promo: { ...fixed50, code: "MAXED", maxUses: 5, usedCount: 5 } }),
    );
    expect(usedUp.promo.status).toBe("used_up");

    const tooLow = priceCart(
      {
        items: [{ key: "p:2:201", kind: "product", productId: 2, variantId: 201, quantity: 1 }],
        promoCode: "WELCOME50",
      },
      makeCtx({ promo: fixed50 }),
    );
    expect(tooLow.promo.status).toBe("min_subtotal");
  });
});

describe("priceCart — bundle-gated free gifts & aggregate stock", () => {
  it("never unlocks free gifts for individual items even at high subtotal", () => {
    const priced = priceCart(
      {
        items: [{ key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 4 }],
      },
      makeCtx(),
    );
    expect(priced.subtotal).toBe(1800);
    expect(priced.freeGameUnlocked).toBe(false);
    expect(priced.trunkOrganizerUnlocked).toBe(false);
    expect(priced.gifts).toHaveLength(0);
  });

  it("unlocks only free party game (respecting shopper choice) for non-organizer bundle", () => {
    const priced = priceCart(
      {
        items: [
          {
            key: "b:11",
            kind: "bundle",
            bundleId: 11,
            quantity: 1,
            selections: [
              { slotKey: "chair-1", productId: 1, variantId: 101 },
              { slotKey: "table", productId: 2, variantId: 201 },
            ],
          },
        ],
        freeGameProductId: 4,
      },
      makeCtx(),
    );
    expect(priced.freeGameUnlocked).toBe(true);
    expect(priced.trunkOrganizerUnlocked).toBe(false);
    expect(priced.gifts).toHaveLength(1);
    expect(priced.gifts[0].giftKind).toBe("free_game");
    expect(priced.gifts[0].productId).toBe(4);
    expect(priced.gifts[0].autoAssigned).toBe(false);
    expect(priced.lines[0].components?.[0]?.slotLabelAr).toBe("كرسي 1");
  });

  it("unlocks BOTH free party game and free trunk organizer box for Squad Trunk Kit", () => {
    const priced = priceCart(
      {
        items: [
          {
            key: "b:10",
            kind: "bundle",
            bundleId: 10,
            quantity: 1,
            selections: [
              { slotKey: "chair-1", productId: 1, variantId: 101 },
              { slotKey: "chair-2", productId: 1, variantId: 101 },
              { slotKey: "chair-3", productId: 1, variantId: 102 },
              { slotKey: "chair-4", productId: 1, variantId: 102 },
              { slotKey: "table", productId: 2, variantId: 201 },
            ],
          },
        ],
      },
      makeCtx(),
    );
    expect(priced.freeGameUnlocked).toBe(true);
    expect(priced.trunkOrganizerUnlocked).toBe(true);
    expect(priced.gifts.map((g) => g.giftKind)).toEqual(["free_game", "trunk_organizer"]);
  });

  it("catches aggregate stock exhaustion across individual items + bundle slots", () => {
    // Beige variant (101) has stock = 5. Requesting 3 individual + 3 inside bundle = 6 > 5!
    const priced = priceCart(
      {
        items: [
          { key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 3 },
          {
            key: "b:10",
            kind: "bundle",
            bundleId: 10,
            quantity: 1,
            selections: [
              { slotKey: "chair-1", productId: 1, variantId: 101 },
              { slotKey: "chair-2", productId: 1, variantId: 101 },
              { slotKey: "chair-3", productId: 1, variantId: 101 },
              { slotKey: "chair-4", productId: 1, variantId: 102 },
              { slotKey: "table", productId: 2, variantId: 201 },
            ],
          },
        ],
      },
      makeCtx(),
    );

    expect(priced.hasIssues).toBe(true);
    expect(priced.lines[0].issue).toBeUndefined();
    expect(priced.lines[1].issue?.code).toBe("out_of_stock");
  });

  it("blocks purchasing gift-only products directly and ignores inactive governorates", () => {
    const priced = priceCart(
      {
        items: [{ key: "p:5:501", kind: "product", productId: 5, variantId: 501, quantity: 1 }],
      },
      makeCtx({ governorate: luxorInactive }),
    );
    expect(priced.hasIssues).toBe(true);
    expect(priced.lines[0].issue?.code).toBe("unavailable");
    expect(priced.shippingFee).toBeNull();
  });
});

describe("priceCart — bundles exempt from storewide auto-discount (products unaffected)", () => {
  const squadBundleItem = {
    key: "b:10",
    kind: "bundle" as const,
    bundleId: 10,
    quantity: 1,
    selections: [
      { slotKey: "chair-1", productId: 1, variantId: 101 },
      { slotKey: "chair-2", productId: 1, variantId: 101 },
      { slotKey: "chair-3", productId: 1, variantId: 102 },
      { slotKey: "chair-4", productId: 1, variantId: 102 },
      { slotKey: "table", productId: 2, variantId: 201 },
    ],
  };

  it("does NOT apply storewide auto-discount on a bundle-only cart above EGP 700", () => {
    const priced = priceCart({ items: [squadBundleItem] }, makeCtx());

    expect(priced.subtotal).toBe(2150);
    expect(priced.autoDiscount).toBe(0);
    expect(priced.amountToAutoDiscount).toBe(0);
    expect(priced.shippingFee).toBe(70);
    expect(priced.total).toBe(2220); // 2150 + 70, exact bundle price with zero auto-discount
  });

  it("in a mixed cart, applies storewide auto-discount ONLY to individual products above threshold", () => {
    // Bundle (2150) + 1 chair (450 <= 700): no auto-discount, needs 251 more in products
    const belowThreshold = priceCart(
      {
        items: [
          squadBundleItem,
          { key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 1 },
        ],
      },
      makeCtx(),
    );
    expect(belowThreshold.subtotal).toBe(2600);
    expect(belowThreshold.autoDiscount).toBe(0);
    expect(belowThreshold.amountToAutoDiscount).toBe(251);
    expect(belowThreshold.total).toBe(2670);

    // Bundle (2150) + 2 chairs (900 > 700): 10% applies ONLY to the 900 EGP products (= 90), NOT to the 2150 bundle
    const aboveThreshold = priceCart(
      {
        items: [
          squadBundleItem,
          { key: "p:1:101", kind: "product", productId: 1, variantId: 101, quantity: 2 },
        ],
      },
      makeCtx(),
    );
    expect(aboveThreshold.subtotal).toBe(3050);
    expect(aboveThreshold.autoDiscount).toBe(90);
    expect(aboveThreshold.amountToAutoDiscount).toBe(0);
    expect(aboveThreshold.total).toBe(3030); // 3050 - 90 + 70
  });

  it("allows promo codes to apply cleanly on a bundle-only cart since autoDiscount is 0", () => {
    const bundlePromo: PromoCode = {
      id: 99,
      code: "BUNDLE150",
      type: "fixed",
      value: 150,
      minSubtotal: 500,
      maxUses: 10,
      usedCount: 0,
      startsAt: null,
      endsAt: null,
      active: true,
      createdAt: now,
    };
    const priced = priceCart(
      { items: [squadBundleItem], promoCode: "BUNDLE150" },
      makeCtx({ promo: bundlePromo }),
    );
    expect(priced.autoDiscount).toBe(0);
    expect(priced.promoDiscount).toBe(150);
    expect(priced.promo.status).toBe("applied");
    expect(priced.total).toBe(2070); // 2150 - 150 + 70
  });
});
