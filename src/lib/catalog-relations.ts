import type { Bundle, Category, StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import type { ProductWithVariants } from "./pricing";

export type CatalogMeta = {
  everydayChairName: string;
  everydayChairShortName: string;
  proChairName: string;
  proChairShortName: string;
  organizerProductId: number | null;
  organizerProductName: string;
  organizerBundleSlug: string | null;
  organizerBundleName: string;
  freeGameNames: string[];
};

/**
 * Extracts a crisp short display label from a chair name for tight pills/nav
 * (e.g. "Everyday Trunk Chair" -> "Everyday", "Pro Trunk Chair" -> "Pro",
 * while custom renamed chairs like "Desert Lounge Chair" -> "Desert Lounge").
 */
export function deriveShortChairName(name: string, fallback: string): string {
  const cleaned = name.trim();
  if (!cleaned) return fallback;
  const stripped = cleaned
    .replace(/\b(trunk\s+)?chair\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return stripped || cleaned;
}

/**
 * Resolves the relational bonus-gift product (Trunk Organizer Box by default)
 * prioritizing an explicit `settings.trunkOrganizerProductId`, then legacy slug, then first active `giftOnly`.
 */
export function resolveOrganizerProduct(
  products: ProductWithVariants[],
  settings?: Pick<StoreSettings, "trunkOrganizerProductId">,
): ProductWithVariants | null {
  if (settings?.trunkOrganizerProductId) {
    const byId = products.find((p) => p.id === settings.trunkOrganizerProductId && p.active);
    if (byId) return byId;
  }
  return (
    products.find((p) => p.active && p.giftOnly && p.slug === "trunk-organizer-box") ??
    products.find((p) => p.active && p.giftOnly) ??
    products.find((p) => p.giftOnly) ??
    null
  );
}

/**
 * Derives live relational labels from Postgres products + bundles so renaming ANY product
 * (chairs, cards, games, organizer, bundles) immediately propagates everywhere across the app.
 */
export function deriveCatalogMeta(
  products: ProductWithVariants[],
  bundles: Bundle[],
  settings?: Pick<StoreSettings, "trunkOrganizerProductId">,
): CatalogMeta {
  const activeChairs = products.filter((p) => p.active && !p.giftOnly && p.category === "chairs");
  const everydayChair =
    activeChairs.find((p) => p.tier === "everyday") ?? activeChairs[0] ?? null;
  const proChair =
    activeChairs.find((p) => p.tier === "pro") ??
    activeChairs.find((p) => p.id !== everydayChair?.id) ??
    null;

  const organizerProduct = resolveOrganizerProduct(products, settings);
  const activeBundles = bundles.filter((b) => b.active);
  const organizerBundle =
    activeBundles.find((b) => b.unlocksTrunkOrganizer) ??
    bundles.find((b) => b.unlocksTrunkOrganizer) ??
    activeBundles[0] ??
    null;

  const freeGameNames = products
    .filter((p) => p.active && !p.giftOnly && p.category === "games" && p.gameType === "single")
    .map((p) => p.name);

  const everydayChairName = everydayChair?.name ?? "Everyday Trunk Chair";
  const proChairName = proChair?.name ?? "Pro Trunk Chair";

  return {
    everydayChairName,
    everydayChairShortName: deriveShortChairName(everydayChairName, "Everyday"),
    proChairName,
    proChairShortName: deriveShortChairName(proChairName, "Pro"),
    organizerProductId: organizerProduct?.id ?? null,
    organizerProductName: organizerProduct?.name ?? "Trunk Organizer Box",
    organizerBundleSlug: organizerBundle?.slug ?? null,
    organizerBundleName: organizerBundle?.name ?? "Squad Trunk Kit",
    freeGameNames,
  };
}

export type BundleIncludedGroup = {
  productId: number;
  name: string;
  category: Category;
  count: number;
};

/**
 * Dynamically groups a bundle's slots into live product counts from the products table
 * (e.g. `[{ name: "Everyday Trunk Chair", count: 4 }, { name: "Fold-Flat Trunk Table", count: 1 }]`).
 */
export function summarizeBundleIncludedProducts(
  bundle: Bundle,
  products: ProductWithVariants[],
): BundleIncludedGroup[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const grouped = new Map<number, BundleIncludedGroup>();

  for (const slot of bundle.slots) {
    const firstProd = slot.productIds.map((pid) => byId.get(pid)).find(Boolean);
    if (!firstProd) continue;
    const existing = grouped.get(firstProd.id);
    if (existing) {
      existing.count += 1;
    } else {
      grouped.set(firstProd.id, {
        productId: firstProd.id,
        name: firstProd.name,
        category: firstProd.category,
        count: 1,
      });
    }
  }

  return Array.from(grouped.values());
}

/**
 * Formats a concise human-readable breakdown of a bundle's relational products
 * (e.g. "4× Everyday Trunk Chair + 1× Fold-Flat Trunk Table").
 */
export function formatBundleContentsSummary(
  bundle: Bundle,
  products: ProductWithVariants[],
  locale: Locale,
): string {
  const groups = summarizeBundleIncludedProducts(bundle, products);
  if (groups.length === 0) return "";
  const joiner = locale === "ar" ? " + " : " + ";
  return groups.map((g) => `${g.count}× ${g.name}`).join(joiner);
}

/**
 * Derives visual hints for `ProductVisual` from the bundle's actual relational slots
 * instead of relying on hardcoded slug keywords.
 */
export function deriveBundleVisualHints(
  bundle: Bundle,
  products: ProductWithVariants[],
): {
  visualKind: "chairs_table" | "cozy_kit";
  isPro: boolean;
  gameBoxName?: string;
} {
  const byId = new Map(products.map((p) => [p.id, p]));
  const slotProducts = bundle.slots
    .map((slot) => slot.productIds.map((pid) => byId.get(pid)).find(Boolean))
    .filter((p): p is ProductWithVariants => Boolean(p));

  const hasChairs = slotProducts.some((p) => p.category === "chairs");
  const hasBlankets = slotProducts.some((p) => p.category === "blankets");
  const isPro = slotProducts.some((p) => p.category === "chairs" && p.tier === "pro");
  const gameBox = slotProducts.find((p) => p.category === "games");

  return {
    visualKind: !hasChairs && hasBlankets ? "cozy_kit" : "chairs_table",
    isPro,
    gameBoxName: gameBox?.name,
  };
}
