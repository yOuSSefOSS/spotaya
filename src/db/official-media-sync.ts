import { eq } from "drizzle-orm";
import type { DB } from "./index";
import { bundles, products, productVariants } from "./schema";
import {
  findOfficialProductSpec,
  matchOfficialColorway,
  OFFICIAL_BUNDLE_IMAGES,
  OFFICIAL_PRODUCT_SPECS,
} from "@/lib/official-catalog-media";
import type { ProductWithVariants } from "@/lib/pricing";

export type OfficialMediaSyncSummary = {
  updatedProducts: number;
  addedVariants: number;
  updatedVariants: number;
  archivedLegacyVariants: number;
  updatedBundles: number;
};

/**
 * Counts how many official customer colorways/photos are not yet persisted in the live DB
 * so `/admin/products` can offer a clean 1-click sync button (and hide it once synced).
 */
export function countPendingOfficialMediaUpdates(input: {
  products: ProductWithVariants[];
  bundles: Array<{ slug: string; imageUrl: string | null }>;
}): number {
  let pending = 0;

  for (const spec of OFFICIAL_PRODUCT_SPECS) {
    const prod = input.products.find(
      (p) =>
        p.slug === spec.slug ||
        (spec.category === "chairs" && p.category === "chairs" && p.tier === spec.tier) ||
        (spec.category === "tables" && p.category === "tables"),
    );
    if (!prod) continue;

    if (!prod.imageUrl) pending += 1;
    if (spec.productGalleryUrls.length > 0 && (!prod.galleryUrls || prod.galleryUrls.length === 0)) {
      pending += 1;
    }

    for (const cw of spec.colorways) {
      const existing = prod.variants.find(
        (v) => matchOfficialColorway(spec, v, { matchCustomUploadsByName: true })?.key === cw.key,
      );
      if (!existing) {
        pending += 1;
      } else if (
        !existing.imageUrl ||
        !existing.active ||
        (cw.photos.length > 1 &&
          existing.imageUrl.startsWith("/images/products/") &&
          (!existing.galleryUrls || existing.galleryUrls.length === 0))
      ) {
        pending += 1;
      }
    }

    for (const legacyName of spec.legacyPlaceholderNames) {
      const legacy = prod.variants.find(
        (v) =>
          v.active &&
          !v.imageUrl &&
          v.name.trim().toLowerCase() === legacyName.toLowerCase() &&
          !matchOfficialColorway(spec, v),
      );
      if (legacy) pending += 1;
    }
  }

  for (const b of input.bundles) {
    if (!b.imageUrl && (b.slug === "squad-trunk-kit" || b.slug === "squad-trunk-kit-pro")) {
      pending += 1;
    }
  }

  return pending;
}

/**
 * Safely and idempotently syncs official customer product photos & colorways into an existing
 * Postgres database (e.g. live Supabase) without overwriting prices, names, descriptions,
 * stock counts on existing variants, or custom admin-uploaded images.
 */
export async function syncOfficialCatalogMedia(db: DB): Promise<OfficialMediaSyncSummary> {
  const summary: OfficialMediaSyncSummary = {
    updatedProducts: 0,
    addedVariants: 0,
    updatedVariants: 0,
    archivedLegacyVariants: 0,
    updatedBundles: 0,
  };

  await db.transaction(async (tx) => {
    const allProducts = await tx.select().from(products);
    const allVariants = await tx.select().from(productVariants);

    for (const prod of allProducts) {
      const spec = findOfficialProductSpec(prod);
      if (!spec) continue;

      const prodVars = allVariants.filter((v) => v.productId === prod.id);
      let prodChanged = false;
      const nextProdImage = prod.imageUrl ?? spec.primaryImageUrl;
      const nextProdGallery =
        Array.isArray(prod.galleryUrls) && prod.galleryUrls.length > 0
          ? prod.galleryUrls
          : [...spec.productGalleryUrls];

      if (
        nextProdImage !== prod.imageUrl ||
        JSON.stringify(nextProdGallery) !== JSON.stringify(prod.galleryUrls ?? [])
      ) {
        await tx
          .update(products)
          .set({
            imageUrl: nextProdImage,
            galleryUrls: nextProdGallery,
            updatedAt: new Date(),
          })
          .where(eq(products.id, prod.id));
        prodChanged = true;
      }
      if (prodChanged) summary.updatedProducts += 1;

      const matchedVariantIds = new Set<number>();

      for (let i = 0; i < spec.colorways.length; i += 1) {
        const cw = spec.colorways[i];
        const existing = prodVars.find(
          (v) =>
            !matchedVariantIds.has(v.id) &&
            matchOfficialColorway(spec, v, { matchCustomUploadsByName: true })?.key === cw.key,
        );

        if (existing) {
          matchedVariantIds.add(existing.id);
          const existingGallery = Array.isArray(existing.galleryUrls) ? existing.galleryUrls : [];
          const nextImage = existing.imageUrl ?? cw.photos[0];
          const nextGallery =
            existingGallery.length > 0
              ? existingGallery
              : nextImage.startsWith("/images/products/")
                ? cw.photos.slice(1)
                : [];
          const nextName =
            spec.category === "tables" && existing.name.trim().toLowerCase() === "standard"
              ? cw.name
              : existing.name;
          const nextHex =
            existing.imageUrl === null ? cw.colorHex : existing.colorHex;
          const nextAccent =
            existing.imageUrl === null ? cw.accentHex : existing.accentHex;
          const nextPattern =
            existing.imageUrl === null ? cw.pattern : existing.pattern;

          if (
            nextImage !== existing.imageUrl ||
            JSON.stringify(nextGallery) !== JSON.stringify(existingGallery) ||
            nextName !== existing.name ||
            nextHex !== existing.colorHex ||
            nextAccent !== existing.accentHex ||
            nextPattern !== existing.pattern ||
            !existing.active ||
            existing.sortOrder !== i
          ) {
            await tx
              .update(productVariants)
              .set({
                name: nextName,
                colorHex: nextHex,
                accentHex: nextAccent,
                pattern: nextPattern,
                imageUrl: nextImage,
                galleryUrls: nextGallery,
                active: true,
                sortOrder: i,
              })
              .where(eq(productVariants.id, existing.id));
            summary.updatedVariants += 1;
          }
        } else {
          const skuBase = prod.slug.toUpperCase().slice(0, 12);
          const skuColor = cw.name.toUpperCase().replace(/[^A-Z0-9]+/g, "");
          await tx.insert(productVariants).values({
            productId: prod.id,
            name: cw.name,
            colorHex: cw.colorHex,
            accentHex: cw.accentHex,
            pattern: cw.pattern,
            sku: `${skuBase}-${skuColor}`,
            stock: cw.defaultStock,
            imageUrl: cw.photos[0],
            galleryUrls: cw.photos.slice(1),
            active: true,
            sortOrder: i,
          });
          summary.addedVariants += 1;
        }
      }

      // Soft-archive untouched legacy placeholder variants (no uploaded photo) so old orders stay intact
      for (const v of prodVars) {
        if (matchedVariantIds.has(v.id)) continue;
        const isLegacyName = spec.legacyPlaceholderNames.some(
          (n) => n.toLowerCase() === v.name.trim().toLowerCase(),
        );
        if (isLegacyName && v.active && !v.imageUrl) {
          await tx
            .update(productVariants)
            .set({ active: false })
            .where(eq(productVariants.id, v.id));
          summary.archivedLegacyVariants += 1;
        }
      }
    }

    const allBundles = await tx.select().from(bundles);
    for (const b of allBundles) {
      if (b.imageUrl) continue;
      const officialUrl =
        b.slug === "squad-trunk-kit-pro"
          ? OFFICIAL_BUNDLE_IMAGES.squadPro
          : b.slug === "squad-trunk-kit"
            ? OFFICIAL_BUNDLE_IMAGES.squadClassic
            : null;
      if (officialUrl) {
        await tx.update(bundles).set({ imageUrl: officialUrl }).where(eq(bundles.id, b.id));
        summary.updatedBundles += 1;
      }
    }
  });

  return summary;
}
