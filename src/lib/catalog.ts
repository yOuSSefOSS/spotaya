import { asc, eq } from "drizzle-orm";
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
import { DEFAULT_SETTINGS } from "./settings-defaults";
import type { PricingContext, ProductWithVariants } from "./pricing";

export async function getStoreSettings(dbArg?: DBOrTx): Promise<StoreSettings> {
  const db = dbArg ?? (await getDb());
  const rows = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  if (rows.length === 0) return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...rows[0].data };
}

export async function getAllProductsWithVariants(
  opts?: { activeOnly?: boolean; includeGiftOnly?: boolean },
  dbArg?: DBOrTx,
): Promise<ProductWithVariants[]> {
  const db = dbArg ?? (await getDb());
  const [prodRows, varRows] = await Promise.all([
    db.select().from(products).orderBy(asc(products.sortOrder), asc(products.id)),
    db.select().from(productVariants).orderBy(asc(productVariants.sortOrder), asc(productVariants.id)),
  ]);

  const variantsByProduct = new Map<number, typeof varRows>();
  for (const v of varRows) {
    if (opts?.activeOnly && !v.active) continue;
    const list = variantsByProduct.get(v.productId) ?? [];
    list.push(v);
    variantsByProduct.set(v.productId, list);
  }

  return prodRows
    .filter((p) => {
      if (opts?.activeOnly && !p.active) return false;
      if (opts?.includeGiftOnly === false && p.giftOnly) return false;
      return true;
    })
    .map((p) => ({
      ...p,
      variants: variantsByProduct.get(p.id) ?? [],
    }));
}

export async function getProductBySlug(
  slug: string,
  opts?: { activeOnly?: boolean },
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
  return {
    ...prod,
    variants: opts?.activeOnly ? vars.filter((v) => v.active) : vars,
  };
}

export async function getBundles(opts?: { activeOnly?: boolean }, dbArg?: DBOrTx): Promise<Bundle[]> {
  const db = dbArg ?? (await getDb());
  const rows = await db.select().from(bundles).orderBy(asc(bundles.sortOrder), asc(bundles.id));
  return opts?.activeOnly ? rows.filter((b) => b.active) : rows;
}

export async function getBundleBySlug(
  slug: string,
  opts?: { activeOnly?: boolean },
  dbArg?: DBOrTx,
): Promise<Bundle | null> {
  const db = dbArg ?? (await getDb());
  const [row] = await db.select().from(bundles).where(eq(bundles.slug, slug)).limit(1);
  if (!row) return null;
  if (opts?.activeOnly && !row.active) return null;
  return row;
}

export async function getGovernorates(opts?: { activeOnly?: boolean }, dbArg?: DBOrTx): Promise<Governorate[]> {
  const db = dbArg ?? (await getDb());
  const rows = await db.select().from(governorates).orderBy(asc(governorates.sortOrder), asc(governorates.id));
  return opts?.activeOnly ? rows.filter((g) => g.active) : rows;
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

export async function loadPricingContext(
  opts: { promoCode?: string | null; governorateCode?: string | null },
  dbArg?: DBOrTx,
): Promise<PricingContext> {
  const db = dbArg ?? (await getDb());
  const [allProducts, allBundles, storeSettings, promo, governorate] = await Promise.all([
    getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true }, db),
    getBundles({ activeOnly: false }, db),
    getStoreSettings(db),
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
