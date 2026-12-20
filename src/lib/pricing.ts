import type {
  Bundle,
  Governorate,
  OrderItemComponent,
  Product,
  ProductVariant,
  PromoCode,
  StoreSettings,
} from "@/db/schema";
import type {
  CartItem,
  FreeGameOption,
  PricedCart,
  PricedGift,
  PricedLine,
  PromoEvaluation,
} from "./cart-types";
import { deriveBundleVisualHints, resolveOrganizerProduct } from "./catalog-relations";

export type ProductWithVariants = Product & {
  variants: ProductVariant[];
};

export type PricingContext = {
  products: ProductWithVariants[];
  bundles: Bundle[];
  settings: StoreSettings;
  promo?: PromoCode | null;
  governorate?: Governorate | null;
  now?: Date;
};

export type PricingInput = {
  items: CartItem[];
  promoCode?: string | null;
  freeGameProductId?: number | null;
};

/**
 * Pure, server-authoritative pricing & eligibility engine.
 *
 * Business rules encoded here (client decisions):
 * - Automatic discount: strictly `productSubtotal > settings.autoDiscountThreshold` (700 EGP) -> 10% off
 *   individual products only. Bundles carry their own per-bundle pricing/discount set in `/admin/bundles`
 *   and never receive the automatic storewide discount on top.
 * - Promo codes do not stack with the automatic discount; whichever gives a strictly larger discount wins.
 * - Any valid bundle unlocks 1 free individual party game (if enabled & in stock).
 * - A bundle with `unlocksTrunkOrganizer: true` (Squad Trunk Kit / Pro: 4 chairs + 1 table) also unlocks
 *   the free gift-only Trunk Organizer Box (if enabled & in stock).
 * - COD without WhatsApp confirmation is allowed only when `subtotal <= settings.codDirectMax` (default 850 EGP).
 * - Variant stock is validated in aggregate across individual items, bundle components, and unlocked gifts.
 */
export function priceCart(input: PricingInput, ctx: PricingContext): PricedCart {
  const now = ctx.now ?? new Date();
  const productById = new Map<number, ProductWithVariants>();
  const variantById = new Map<number, { product: ProductWithVariants; variant: ProductVariant }>();

  for (const product of ctx.products) {
    productById.set(product.id, product);
    for (const variant of product.variants) {
      variantById.set(variant.id, { product, variant });
    }
  }

  const bundleById = new Map<number, Bundle>();
  for (const bundle of ctx.bundles) {
    bundleById.set(bundle.id, bundle);
  }

  // Track cumulative variant demand so duplicate variants across products + bundles can't oversell.
  const variantDemand = new Map<number, number>();
  const addDemand = (variantId: number, qty: number) => {
    variantDemand.set(variantId, (variantDemand.get(variantId) ?? 0) + qty);
  };

  const lines: PricedLine[] = [];
  let subtotal = 0;
  let productSubtotal = 0;
  let hasAnyBundle = false;
  let hasOrganizerBundle = false;
  let itemCount = 0;

  for (const item of input.items) {
    const quantity = Math.max(1, Math.min(50, Math.floor(item.quantity || 0)));

    if (item.kind === "product") {
      const product = productById.get(item.productId);
      const foundVariant = variantById.get(item.variantId);
      const variant = foundVariant && foundVariant.product.id === item.productId ? foundVariant.variant : undefined;

      if (!product || !product.active || product.giftOnly || !variant || !variant.active) {
        lines.push({
          key: item.key,
          kind: "product",
          productId: item.productId,
          variantId: item.variantId,
          slug: product?.slug ?? "",
          name: product?.name ?? "Unavailable item",
          category: product?.category,
          tier: product?.tier,
          gameType: product?.gameType,
          variantName: variant?.name,
          colorHex: variant?.colorHex,
          accentHex: variant?.accentHex,
          pattern: variant?.pattern,
          imageUrl: variant?.imageUrl ?? product?.imageUrl ?? null,
          unitPrice: product?.price ?? 0,
          quantity,
          lineTotal: 0,
          returnable: product?.returnable ?? false,
          issue: { code: "unavailable" },
        });
        continue;
      }

      const priorDemand = variantDemand.get(variant.id) ?? 0;
      const totalNeeded = priorDemand + quantity;
      let issue: PricedLine["issue"];

      if (variant.stock <= 0) {
        issue = { code: "out_of_stock", available: 0 };
      } else if (totalNeeded > variant.stock) {
        issue = { code: "insufficient_stock", available: Math.max(0, variant.stock - priorDemand) };
      } else {
        addDemand(variant.id, quantity);
      }

      const lineTotal = product.price * quantity;
      if (!issue) {
        subtotal += lineTotal;
        productSubtotal += lineTotal;
        itemCount += quantity;
      }

      lines.push({
        key: item.key,
        kind: "product",
        productId: product.id,
        variantId: variant.id,
        slug: product.slug,
        name: product.name,
        category: product.category,
        tier: product.tier,
        gameType: product.gameType,
        variantName: variant.name,
        colorHex: variant.colorHex,
        accentHex: variant.accentHex,
        pattern: variant.pattern,
        imageUrl: variant.imageUrl ?? product.imageUrl ?? null,
        unitPrice: product.price,
        quantity,
        lineTotal: issue ? 0 : lineTotal,
        returnable: product.returnable,
        issue,
      });
      continue;
    }

    // Bundle line
    const bundle = bundleById.get(item.bundleId);
    if (!bundle || !bundle.active) {
      lines.push({
        key: item.key,
        kind: "bundle",
        bundleId: item.bundleId,
        slug: bundle?.slug ?? "",
        name: bundle?.name ?? "Unavailable bundle",
        imageUrl: bundle?.imageUrl ?? null,
        unitPrice: bundle?.price ?? 0,
        quantity,
        lineTotal: 0,
        returnable: false,
        unlocksTrunkOrganizer: false,
        issue: { code: "unavailable" },
      });
      continue;
    }

    const selectionBySlot = new Map(item.selections.map((s) => [s.slotKey, s]));
    const components: OrderItemComponent[] = [];
    const perBundleVariantCounts = new Map<number, number>();
    let invalidSelection = false;
    let anyReturnable = false;

    if (bundle.slots.length === 0) {
      invalidSelection = true;
    }

    for (const slot of bundle.slots) {
      const sel = selectionBySlot.get(slot.key);
      if (!sel || !slot.productIds.includes(sel.productId)) {
        invalidSelection = true;
        break;
      }
      const found = variantById.get(sel.variantId);
      if (
        !found ||
        found.product.id !== sel.productId ||
        !found.product.active ||
        found.product.giftOnly ||
        !found.variant.active
      ) {
        invalidSelection = true;
        break;
      }
      if (found.product.returnable) {
        anyReturnable = true;
      }
      perBundleVariantCounts.set(found.variant.id, (perBundleVariantCounts.get(found.variant.id) ?? 0) + 1);
      components.push({
        slotLabel: slot.labelEn,
        slotLabelAr: slot.labelAr || slot.labelEn,
        productId: found.product.id,
        productName: found.product.name,
        variantId: found.variant.id,
        variantName: found.variant.name,
      });
    }

    let issue: PricedLine["issue"];
    if (invalidSelection) {
      issue = { code: "invalid_selection" };
    } else {
      let maxBundlesPossible = Infinity;
      let anyZeroStock = false;

      for (const [vid, countPerBundle] of perBundleVariantCounts.entries()) {
        const stock = variantById.get(vid)?.variant.stock ?? 0;
        const remaining = Math.max(0, stock - (variantDemand.get(vid) ?? 0));
        if (remaining < countPerBundle) {
          if (stock <= 0) anyZeroStock = true;
          maxBundlesPossible = Math.min(maxBundlesPossible, Math.floor(remaining / countPerBundle));
        } else {
          maxBundlesPossible = Math.min(maxBundlesPossible, Math.floor(remaining / countPerBundle));
        }
      }

      if (maxBundlesPossible < quantity) {
        if (anyZeroStock || maxBundlesPossible <= 0) {
          issue = { code: "out_of_stock", available: 0 };
        } else {
          issue = { code: "insufficient_stock", available: maxBundlesPossible };
        }
      } else {
        for (const [vid, countPerBundle] of perBundleVariantCounts.entries()) {
          addDemand(vid, countPerBundle * quantity);
        }
      }
    }

    const lineTotal = bundle.price * quantity;
    if (!issue) {
      subtotal += lineTotal;
      itemCount += quantity;
      hasAnyBundle = true;
      if (bundle.unlocksTrunkOrganizer) {
        hasOrganizerBundle = true;
      }
    }

    const bundleVisual = deriveBundleVisualHints(bundle, ctx.products);

    lines.push({
      key: item.key,
      kind: "bundle",
      bundleId: bundle.id,
      slug: bundle.slug,
      name: bundle.name,
      imageUrl: bundle.imageUrl ?? null,
      unitPrice: bundle.price,
      quantity,
      lineTotal: issue ? 0 : lineTotal,
      returnable: anyReturnable,
      unlocksTrunkOrganizer: bundle.unlocksTrunkOrganizer,
      bundleVisualKind: bundleVisual.visualKind,
      bundleIsPro: bundleVisual.isPro,
      bundleGameBoxName: bundleVisual.gameBoxName,
      components,
      issue,
    });
  }

  // Automatic discount applies ONLY to individual products (strictly productSubtotal > threshold).
  // Bundles use their own per-bundle discount configured in `/admin/bundles` and never auto-discount in cart.
  const { autoDiscountThreshold, autoDiscountPercent, codDirectMax } = ctx.settings;
  const autoRaw =
    autoDiscountPercent > 0 && productSubtotal > autoDiscountThreshold
      ? Math.round((productSubtotal * autoDiscountPercent) / 100)
      : 0;
  const amountToAutoDiscount =
    autoDiscountPercent > 0 && productSubtotal > 0 && productSubtotal <= autoDiscountThreshold
      ? autoDiscountThreshold + 1 - productSubtotal
      : autoDiscountPercent > 0 && productSubtotal === 0 && !hasAnyBundle
        ? autoDiscountThreshold + 1
        : 0;

  // Promo evaluation (non-stacking: best discount wins; skipped when promo codes are disabled)
  const promoEnabled = ctx.settings.promoCodesEnabled !== false;
  const rawCode = promoEnabled ? input.promoCode?.trim().toUpperCase() || null : null;
  let promoEval: PromoEvaluation = { code: null, status: "none", discount: 0 };
  let autoDiscount = autoRaw;
  let promoDiscount = 0;

  if (rawCode) {
    const promo = ctx.promo && ctx.promo.code.toUpperCase() === rawCode ? ctx.promo : null;
    if (!promo) {
      promoEval = { code: rawCode, status: "not_found", discount: 0 };
    } else if (!promo.active) {
      promoEval = { code: promo.code, status: "inactive", discount: 0 };
    } else if (promo.startsAt && now < new Date(promo.startsAt)) {
      promoEval = { code: promo.code, status: "not_started", discount: 0 };
    } else if (promo.endsAt && now > new Date(promo.endsAt)) {
      promoEval = { code: promo.code, status: "expired", discount: 0 };
    } else if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
      promoEval = { code: promo.code, status: "used_up", discount: 0 };
    } else if (subtotal < promo.minSubtotal) {
      promoEval = {
        code: promo.code,
        status: "min_subtotal",
        discount: 0,
        minSubtotal: promo.minSubtotal,
      };
    } else {
      const candidateDiscount =
        promo.type === "percent"
          ? Math.round((subtotal * promo.value) / 100)
          : Math.min(promo.value, subtotal);

      if (candidateDiscount > autoRaw) {
        autoDiscount = 0;
        promoDiscount = candidateDiscount;
        promoEval = { code: promo.code, status: "applied", discount: candidateDiscount };
      } else if (autoRaw > 0) {
        promoEval = { code: promo.code, status: "not_better", discount: 0 };
      } else {
        promoDiscount = candidateDiscount;
        promoEval = { code: promo.code, status: "applied", discount: candidateDiscount };
      }
    }
  }

  // Available free individual party games (accounting for remaining stock after paid cart items)
  const availableFreeGames: FreeGameOption[] = [];
  for (const product of ctx.products) {
    if (!product.active || product.giftOnly || product.category !== "games" || product.gameType !== "single") {
      continue;
    }
    const variant = product.variants.find((v) => v.active && v.stock - (variantDemand.get(v.id) ?? 0) >= 1);
    if (!variant) continue;
    availableFreeGames.push({
      productId: product.id,
      variantId: variant.id,
      slug: product.slug,
      name: product.name,
      taglineEn: product.taglineEn,
      taglineAr: product.taglineAr,
      price: product.price,
      colorHex: variant.colorHex,
      stock: variant.stock - (variantDemand.get(variant.id) ?? 0),
    });
  }

  // Unlocked free gifts
  const gifts: PricedGift[] = [];
  const freeGameUnlocked = ctx.settings.freeGameEnabled && hasAnyBundle;
  const trunkOrganizerUnlocked = ctx.settings.trunkOrganizerEnabled && hasOrganizerBundle;
  let selectedFreeGameId: number | null = null;
  let trunkOrganizerOutOfStock = false;

  if (freeGameUnlocked && availableFreeGames.length > 0) {
    const requested = input.freeGameProductId
      ? availableFreeGames.find((g) => g.productId === input.freeGameProductId)
      : undefined;
    const chosen = requested ?? availableFreeGames[0];
    const gameProduct = productById.get(chosen.productId)!;
    const gameVariant = gameProduct.variants.find((v) => v.id === chosen.variantId)!;
    const surpriseAllowed = ctx.settings.surpriseMeGiftEnabled !== false;
    const isAutoAssigned = !requested && surpriseAllowed;

    selectedFreeGameId = requested ? requested.productId : isAutoAssigned ? null : chosen.productId;
    addDemand(gameVariant.id, 1);

    gifts.push({
      giftKind: "free_game",
      productId: gameProduct.id,
      variantId: gameVariant.id,
      slug: gameProduct.slug,
      name: gameProduct.name,
      variantName: gameVariant.name,
      worth: gameProduct.price,
      colorHex: gameVariant.colorHex,
      accentHex: gameVariant.accentHex,
      pattern: gameVariant.pattern,
      imageUrl: gameVariant.imageUrl ?? gameProduct.imageUrl ?? null,
      autoAssigned: isAutoAssigned,
    });
  }

  if (trunkOrganizerUnlocked) {
    const organizer = resolveOrganizerProduct(ctx.products, ctx.settings);

    const orgVariant = organizer?.variants.find(
      (v) => v.active && v.stock - (variantDemand.get(v.id) ?? 0) >= 1,
    );

    if (organizer && orgVariant) {
      addDemand(orgVariant.id, 1);
      gifts.push({
        giftKind: "trunk_organizer",
        productId: organizer.id,
        variantId: orgVariant.id,
        slug: organizer.slug,
        name: organizer.name,
        variantName: orgVariant.name,
        worth: organizer.price,
        colorHex: orgVariant.colorHex,
        accentHex: orgVariant.accentHex,
        pattern: orgVariant.pattern,
        imageUrl: orgVariant.imageUrl ?? organizer.imageUrl ?? null,
      });
    } else {
      trunkOrganizerOutOfStock = true;
    }
  }

  const activeGov = ctx.governorate && ctx.governorate.active ? ctx.governorate : null;
  const freeShippingThreshold = Math.max(0, ctx.settings.freeShippingThreshold ?? 0);
  const freeShippingApplied =
    freeShippingThreshold > 0 && subtotal >= freeShippingThreshold && subtotal > 0;
  const shippingFee = activeGov ? (freeShippingApplied ? 0 : activeGov.fee) : null;
  const discountedSubtotal = Math.max(0, subtotal - autoDiscount - promoDiscount);
  const total = discountedSubtotal + (shippingFee ?? 0);
  const requiresWhatsappForCod = subtotal > codDirectMax;
  const hasIssues = lines.some((l) => Boolean(l.issue));

  return {
    lines,
    gifts,
    availableFreeGames,
    selectedFreeGameId,
    hasAnyBundle,
    hasOrganizerBundle,
    freeGameUnlocked,
    trunkOrganizerUnlocked,
    trunkOrganizerOutOfStock,
    subtotal,
    autoDiscount,
    autoDiscountThreshold,
    autoDiscountPercent,
    amountToAutoDiscount,
    promo: promoEval,
    promoDiscount,
    shippingFee,
    freeShippingApplied,
    freeShippingThreshold,
    governorate: activeGov
      ? {
          code: activeGov.code,
          nameEn: activeGov.nameEn,
          nameAr: activeGov.nameAr,
          fee: activeGov.fee,
          etaEn: activeGov.etaEn,
          etaAr: activeGov.etaAr,
        }
      : null,
    total,
    codDirectMax,
    requiresWhatsappForCod,
    hasIssues,
    itemCount,
  };
}

/** Compute total variant units required by a priced cart (paid lines + unlocked free gifts). */
export function collectVariantDeductions(priced: PricedCart): Map<number, number> {
  const counts = new Map<number, number>();
  const inc = (variantId: number, qty: number) => {
    counts.set(variantId, (counts.get(variantId) ?? 0) + qty);
  };

  for (const line of priced.lines) {
    if (line.issue) continue;
    if (line.kind === "product" && line.variantId) {
      inc(line.variantId, line.quantity);
    } else if (line.kind === "bundle" && line.components) {
      for (const comp of line.components) {
        inc(comp.variantId, line.quantity);
      }
    }
  }

  for (const gift of priced.gifts) {
    inc(gift.variantId, 1);
  }

  return counts;
}
