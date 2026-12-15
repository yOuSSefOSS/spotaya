import { cache } from "react";
import { asc, eq } from "drizzle-orm";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { getDb, type DBOrTx } from "@/db";
import {
  bundles,
  governorates,
  productVariants,
  products,
  promoCodes,
  settings,
  type Bundle,
  type Governorate,
  type PromoCode,
  type StoreSettings,
} from "@/db/schema";
import type { Locale } from "@/i18n/config";
import {
  enrichBundleWithOfficialMedia,
  enrichProductWithOfficialMedia,
} from "./official-catalog-media";
import type { PricingContext, ProductWithVariants } from "./pricing";
import { DEFAULT_SETTINGS } from "./settings-defaults";

export const CACHE_TAGS = {
  catalog: "catalog",
  products: "products",
  bundles: "bundles",
  settings: "settings",
  governorates: "governorates",
} as const;

export type CacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS];

function canUseNextCache(): boolean {
  return !process.env.VITEST && process.env.NODE_ENV !== "test";
}

/**
 * Safely invalidates Next.js cache tags immediately (`{ expire: 0 }`) and purges
 * the root layout path so Admin mutations (renames, pricing, settings) appear on
 * the very next request rather than serving stale-while-revalidate content.
 * No-ops gracefully in non-Next runtimes (e.g. Vitest or CLI scripts).
 */
export function revalidateCatalogTags(...tags: CacheTag[]): void {
  if (!canUseNextCache()) return;
  for (const tag of new Set(tags)) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Outside Next.js request context (e.g. standalone script / test)
    }
  }
  try {
    revalidatePath("/", "layout");
  } catch {
    // Outside Next.js request context
  }
}

async function queryStoreSettings(dbArg?: DBOrTx): Promise<StoreSettings> {
  const db = dbArg ?? (await getDb());
  const rows = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  if (rows.length === 0) return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...rows[0].data };
}

async function queryAllProductsWithVariants(
  opts?: { activeOnly?: boolean; includeGiftOnly?: boolean; enrichMedia?: boolean },
  dbArg?: DBOrTx,
): Promise<ProductWithVariants[]> {
  const db = dbArg ?? (await getDb());
  // Query sequentially rather than Promise.all so pooled connections never pipeline Simple Queries.
  const prodRows = await db.select().from(products).orderBy(asc(products.sortOrder), asc(products.id));
  const varRows = await db
    .select()
    .from(productVariants)
    .orderBy(asc(productVariants.sortOrder), asc(productVariants.id));

  const variantsByProduct = new Map<number, typeof varRows>();
  for (const v of varRows) {
    if (opts?.activeOnly && !v.active) continue;
    const normalized = {
      ...v,
      galleryUrls: Array.isArray(v.galleryUrls) ? v.galleryUrls : [],
    };
    const list = variantsByProduct.get(v.productId) ?? [];
    list.push(normalized);
    variantsByProduct.set(v.productId, list);
  }

  const shouldEnrich = opts?.enrichMedia !== false;
  return prodRows
    .filter((p) => {
      if (opts?.activeOnly && !p.active) return false;
      if (opts?.includeGiftOnly === false && p.giftOnly) return false;
      return true;
    })
    .map((p) => {
      const assembled: ProductWithVariants = {
        ...p,
        galleryUrls: Array.isArray(p.galleryUrls) ? p.galleryUrls : [],
        variants: variantsByProduct.get(p.id) ?? [],
      };
      return shouldEnrich ? enrichProductWithOfficialMedia(assembled) : assembled;
    });
}

async function queryProductBySlug(
  slug: string,
  opts?: { activeOnly?: boolean; enrichMedia?: boolean },
  dbArg?: DBOrTx,
): Promise<ProductWithVariants | null> {
  const db = dbArg ?? (await getDb());
  const [prod] = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
  if (!prod) return null;
  if (opts?.activeOnly && !prod.active) return null;
  const vars = await db
    .select()
    .from(productVariants)
    .where(eq(productVariants.productId, prod.id))
    .orderBy(asc(productVariants.sortOrder), asc(productVariants.id));
  const normalizedVars = vars.map((v) => ({
    ...v,
    galleryUrls: Array.isArray(v.galleryUrls) ? v.galleryUrls : [],
  }));
  const assembled: ProductWithVariants = {
    ...prod,
    galleryUrls: Array.isArray(prod.galleryUrls) ? prod.galleryUrls : [],
    variants: opts?.activeOnly ? normalizedVars.filter((v) => v.active) : normalizedVars,
  };
  return opts?.enrichMedia !== false ? enrichProductWithOfficialMedia(assembled) : assembled;
}

async function queryBundles(
  opts?: { activeOnly?: boolean; enrichMedia?: boolean },
  dbArg?: DBOrTx,
): Promise<Bundle[]> {
  const db = dbArg ?? (await getDb());
  const rows = await db.select().from(bundles).orderBy(asc(bundles.sortOrder), asc(bundles.id));
  const filtered = opts?.activeOnly ? rows.filter((b) => b.active) : rows;
  return opts?.enrichMedia !== false ? filtered.map(enrichBundleWithOfficialMedia) : filtered;
}

async function queryBundleBySlug(
  slug: string,
  opts?: { activeOnly?: boolean; enrichMedia?: boolean },
  dbArg?: DBOrTx,
): Promise<Bundle | null> {
  const db = dbArg ?? (await getDb());
  const [row] = await db.select().from(bundles).where(eq(bundles.slug, slug)).limit(1);
  if (!row) return null;
  if (opts?.activeOnly && !row.active) return null;
  return opts?.enrichMedia !== false ? enrichBundleWithOfficialMedia(row) : row;
}

async function queryGovernorates(opts?: { activeOnly?: boolean }, dbArg?: DBOrTx): Promise<Governorate[]> {
  const db = dbArg ?? (await getDb());
  const rows = await db.select().from(governorates).orderBy(asc(governorates.sortOrder), asc(governorates.id));
  return opts?.activeOnly ? rows.filter((g) => g.active) : rows;
}

const cachedStoreSettings = unstable_cache(
  async () => queryStoreSettings(),
  ["spotaya-store-settings"],
  { tags: [CACHE_TAGS.settings, CACHE_TAGS.catalog], revalidate: 60 },
);

const cachedProducts = unstable_cache(
  async (activeOnly: boolean, includeGiftOnly: boolean) => {
    const rows = await queryAllProductsWithVariants({ activeOnly, includeGiftOnly });
    // Guard against cache poisoning: never cache an empty-variants snapshot when active products exist.
    if (rows.some((p) => p.active) && rows.every((p) => p.variants.length === 0)) {
      throw new Error("Skipped caching suspicious empty-variants catalog snapshot");
    }
    return rows;
  },
  ["spotaya-products-v2"],
  { tags: [CACHE_TAGS.products, CACHE_TAGS.catalog], revalidate: 60 },
);

const cachedProductBySlug = unstable_cache(
  async (slug: string, activeOnly: boolean) => queryProductBySlug(slug, { activeOnly }),
  ["spotaya-product-by-slug"],
  { tags: [CACHE_TAGS.products, CACHE_TAGS.catalog], revalidate: 60 },
);

const cachedBundles = unstable_cache(
  async (activeOnly: boolean) => queryBundles({ activeOnly }),
  ["spotaya-bundles"],
  { tags: [CACHE_TAGS.bundles, CACHE_TAGS.catalog], revalidate: 60 },
);

const cachedBundleBySlug = unstable_cache(
  async (slug: string, activeOnly: boolean) => queryBundleBySlug(slug, { activeOnly }),
  ["spotaya-bundle-by-slug"],
  { tags: [CACHE_TAGS.bundles, CACHE_TAGS.catalog], revalidate: 60 },
);

const cachedGovernorates = unstable_cache(
  async (activeOnly: boolean) => queryGovernorates({ activeOnly }),
  ["spotaya-governorates"],
  { tags: [CACHE_TAGS.governorates, CACHE_TAGS.catalog], revalidate: 60 },
);

const getStoreSettingsDeduped = cache(async () => {
  if (!canUseNextCache()) return queryStoreSettings();
  try {
    return await cachedStoreSettings();
  } catch {
    return queryStoreSettings();
  }
});

const getProductsDeduped = cache(async (activeOnly: boolean, includeGiftOnly: boolean) => {
  if (!canUseNextCache()) return queryAllProductsWithVariants({ activeOnly, includeGiftOnly });
  try {
    return await cachedProducts(activeOnly, includeGiftOnly);
  } catch {
    return queryAllProductsWithVariants({ activeOnly, includeGiftOnly });
  }
});

const getProductBySlugDeduped = cache(async (slug: string, activeOnly: boolean) => {
  if (!canUseNextCache()) return queryProductBySlug(slug, { activeOnly });
  try {
    return await cachedProductBySlug(slug, activeOnly);
  } catch {
    return queryProductBySlug(slug, { activeOnly });
  }
});

const getBundlesDeduped = cache(async (activeOnly: boolean) => {
  if (!canUseNextCache()) return queryBundles({ activeOnly });
  try {
    return await cachedBundles(activeOnly);
  } catch {
    return queryBundles({ activeOnly });
  }
});

const getBundleBySlugDeduped = cache(async (slug: string, activeOnly: boolean) => {
  if (!canUseNextCache()) return queryBundleBySlug(slug, { activeOnly });
  try {
    return await cachedBundleBySlug(slug, activeOnly);
  } catch {
    return queryBundleBySlug(slug, { activeOnly });
  }
});

const getGovernoratesDeduped = cache(async (activeOnly: boolean) => {
  if (!canUseNextCache()) return queryGovernorates({ activeOnly });
  try {
    return await cachedGovernorates(activeOnly);
  } catch {
    return queryGovernorates({ activeOnly });
  }
});

export async function getStoreSettings(dbArg?: DBOrTx, opts?: { fresh?: boolean }): Promise<StoreSettings> {
  if (dbArg || opts?.fresh) return queryStoreSettings(dbArg);
  return getStoreSettingsDeduped();
}

export async function getAllProductsWithVariants(
  opts?: { activeOnly?: boolean; includeGiftOnly?: boolean; fresh?: boolean; enrichMedia?: boolean },
  dbArg?: DBOrTx,
): Promise<ProductWithVariants[]> {
  const activeOnly = Boolean(opts?.activeOnly);
  const includeGiftOnly = opts?.includeGiftOnly !== false;
  const enrichMedia = opts?.enrichMedia !== false;
  if (dbArg || opts?.fresh || !enrichMedia) {
    return queryAllProductsWithVariants({ activeOnly, includeGiftOnly, enrichMedia }, dbArg);
  }
  return getProductsDeduped(activeOnly, includeGiftOnly);
}

export async function getProductBySlug(
  slug: string,
  opts?: { activeOnly?: boolean; fresh?: boolean; enrichMedia?: boolean },
  dbArg?: DBOrTx,
): Promise<ProductWithVariants | null> {
  const activeOnly = Boolean(opts?.activeOnly);
  const enrichMedia = opts?.enrichMedia !== false;
  if (dbArg || opts?.fresh || !enrichMedia) {
    return queryProductBySlug(slug, { activeOnly, enrichMedia }, dbArg);
  }
  return getProductBySlugDeduped(slug, activeOnly);
}

export async function getBundles(
  opts?: { activeOnly?: boolean; fresh?: boolean; enrichMedia?: boolean },
  dbArg?: DBOrTx,
): Promise<Bundle[]> {
  const activeOnly = Boolean(opts?.activeOnly);
  const enrichMedia = opts?.enrichMedia !== false;
  if (dbArg || opts?.fresh || !enrichMedia) {
    return queryBundles({ activeOnly, enrichMedia }, dbArg);
  }
  return getBundlesDeduped(activeOnly);
}

export async function getBundleBySlug(
  slug: string,
  opts?: { activeOnly?: boolean; fresh?: boolean },
  dbArg?: DBOrTx,
): Promise<Bundle | null> {
  const activeOnly = Boolean(opts?.activeOnly);
  if (dbArg || opts?.fresh) {
    return queryBundleBySlug(slug, { activeOnly }, dbArg);
  }
  return getBundleBySlugDeduped(slug, activeOnly);
}

export async function getGovernorates(
  opts?: { activeOnly?: boolean; fresh?: boolean },
  dbArg?: DBOrTx,
): Promise<Governorate[]> {
  const activeOnly = Boolean(opts?.activeOnly);
  if (dbArg || opts?.fresh) {
    return queryGovernorates({ activeOnly }, dbArg);
  }
  return getGovernoratesDeduped(activeOnly);
}

export async function getGovernorateByCode(code: string, dbArg?: DBOrTx): Promise<Governorate | null> {
  const db = dbArg ?? (await getDb());
  const [row] = await db.select().from(governorates).where(eq(governorates.code, code.toUpperCase())).limit(1);
  return row ?? null;
}

export async function getPromoByCode(code: string, dbArg?: DBOrTx): Promise<PromoCode | null> {
  const db = dbArg ?? (await getDb());
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const [row] = await db.select().from(promoCodes).where(eq(promoCodes.code, normalized)).limit(1);
  return row ?? null;
}

/**
 * Always queries live uncached Postgres state for server-authoritative pricing, stock checks, and checkout.
 */
export async function loadPricingContext(
  opts: { promoCode?: string | null; governorateCode?: string | null },
  dbArg?: DBOrTx,
): Promise<PricingContext> {
  const db = dbArg ?? (await getDb());
  const [allProducts, allBundles, storeSettings, promo, governorate] = await Promise.all([
    queryAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true }, db),
    queryBundles({ activeOnly: false }, db),
    queryStoreSettings(db),
    opts.promoCode ? getPromoByCode(opts.promoCode, db) : Promise.resolve(null),
    opts.governorateCode ? getGovernorateByCode(opts.governorateCode, db) : Promise.resolve(null),
  ]);

  return {
    products: allProducts,
    bundles: allBundles,
    settings: storeSettings,
    promo,
    governorate,
  };
}

/** Calculate total individual price of a bundle's slots (using first allowed product in each slot). */
export function computeBundleSeparateTotal(bundle: Bundle, productList: ProductWithVariants[]): number {
  const byId = new Map(productList.map((p) => [p.id, p]));
  let total = 0;
  for (const slot of bundle.slots) {
    const first = slot.productIds.map((pid) => byId.get(pid)).find(Boolean);
    if (first) total += first.price;
  }
  return total;
}

/**
 * Derives live shipping coverage text from active governorates in Postgres
 * so expanding beyond North Egypt in `/admin/shipping` automatically updates storefront copy.
 */
export function getShippingCoverageCopy(
  activeGovernorates: Governorate[],
  locale: Locale,
): { trustText: string; marqueeText: string } {
  const activeZones = new Set(activeGovernorates.filter((g) => g.active).map((g) => g.zone));
  const coversAllEgypt = activeZones.has("Upper Egypt") || activeZones.has("Sinai & Red Sea");

  if (coversAllEgypt) {
    return locale === "ar"
      ? { trustText: "توصيل لكل محافظات مصر", marqueeText: "توصيل لكل محافظات مصر" }
      : { trustText: "Delivery across Egypt", marqueeText: "DELIVERING ACROSS EGYPT" };
  }

  return locale === "ar"
    ? { trustText: "توصيل لمحافظات شمال مصر", marqueeText: "توصيل لمحافظات شمال مصر" }
    : { trustText: "Delivery across North Egypt", marqueeText: "DELIVERING ACROSS NORTH EGYPT" };
}
