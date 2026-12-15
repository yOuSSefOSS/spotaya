import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPgliteHandle, type DB } from "@/db";
import {
  countPendingOfficialMediaUpdates,
  syncOfficialCatalogMedia,
} from "@/db/official-media-sync";
import { bundles, products, productVariants } from "@/db/schema";
import { getAllProductsWithVariants, getBundles } from "@/lib/catalog";
import { getUploadThumbUrl } from "@/lib/format";
import {
  enrichProductWithOfficialMedia,
  getVariantGalleryPhotos,
  OFFICIAL_BUNDLE_IMAGES,
  OFFICIAL_HERO_IMAGES,
  OFFICIAL_PRODUCT_SPECS,
} from "@/lib/official-catalog-media";
import { variantInputSchema, variantPatchSchema } from "@/lib/validation";

describe("official customer product media & color-isolated galleries", () => {
  it("resolves every official product/color photo set without leaking across colors", () => {
    const everyday = {
      slug: "everyday-trunk-chair",
      category: "chairs" as const,
      tier: "everyday" as const,
      imageUrl: "/images/products/everyday-black-1.webp",
      galleryUrls: [],
    };
    const blackGallery = getVariantGalleryPhotos(everyday, {
      name: "Black",
      pattern: "solid",
      imageUrl: "/images/products/everyday-black-1.webp",
    });
    const beigeGallery = getVariantGalleryPhotos(everyday, {
      name: "Beige",
      pattern: "solid",
      imageUrl: "/images/products/everyday-beige-1.webp",
    });
    const leafGallery = getVariantGalleryPhotos(everyday, {
      name: "Leaf Print",
      pattern: "leaf",
      imageUrl: "/images/products/everyday-leaf-1.webp",
    });

    // Multiple photos for Everyday Black (3 chair angles + carry bag)
    expect(blackGallery).toEqual([
      "/images/products/everyday-black-1.webp",
      "/images/products/everyday-black-2.webp",
      "/images/products/everyday-black-3.webp",
      "/images/products/everyday-carry-bag.webp",
    ]);

    // Strict color isolation: Beige & Leaf Print never show Black's extra angles
    expect(beigeGallery).toEqual([
      "/images/products/everyday-beige-1.webp",
      "/images/products/everyday-carry-bag.webp",
    ]);
    expect(leafGallery).toEqual([
      "/images/products/everyday-leaf-1.webp",
      "/images/products/everyday-carry-bag.webp",
    ]);

    // Pro chair distinguishes Olive Green vs Forest Green vs Black vs Sand Beige
    const pro = {
      slug: "pro-trunk-chair",
      category: "chairs" as const,
      tier: "pro" as const,
      imageUrl: null,
      galleryUrls: [],
    };
    expect(
      getVariantGalleryPhotos(pro, { name: "Olive Green", pattern: "solid", imageUrl: null }),
    ).toEqual([
      "/images/products/pro-olive-green-1.webp",
      "/images/products/pro-carry-bag.webp",
    ]);
    expect(
      getVariantGalleryPhotos(pro, { name: "Forest Green", pattern: "solid", imageUrl: null }),
    ).toEqual([
      "/images/products/pro-forest-green-1.webp",
      "/images/products/pro-carry-bag.webp",
    ]);
    expect(
      getVariantGalleryPhotos(pro, { name: "Sand Beige", pattern: "solid", imageUrl: null }),
    ).toEqual([
      "/images/products/pro-sand-beige-1.webp",
      "/images/products/pro-carry-bag.webp",
    ]);

    // Table gets all 5 studio setup/fold sequence photos
    const table = {
      slug: "fold-flat-trunk-table",
      category: "tables" as const,
      tier: null,
      imageUrl: null,
      galleryUrls: [],
    };
    expect(
      getVariantGalleryPhotos(table, { name: "Standard", pattern: "solid", imageUrl: null }),
    ).toHaveLength(5);

    // Custom admin-uploaded photo takes strict priority and is never replaced
    expect(
      getVariantGalleryPhotos(everyday, {
        name: "Black",
        pattern: "solid",
        imageUrl: "/api/uploads/1795998761490-ff89278a7b04.webp",
      }),
    ).toEqual(["/api/uploads/1795998761490-ff89278a7b04.webp"]);

    // Explicit multi-photo galleryUrls preserves exact admin order across custom + official URLs
    expect(
      getVariantGalleryPhotos(everyday, {
        name: "Black",
        pattern: "solid",
        imageUrl: "/api/uploads/1795998761490-a.webp",
        galleryUrls: [
          "/api/uploads/1795998761490-b.webp",
          "/images/products/everyday-black-2.webp",
          "/api/uploads/1795998761490-a.webp", // duplicate should dedupe
        ],
      }),
    ).toEqual([
      "/api/uploads/1795998761490-a.webp",
      "/api/uploads/1795998761490-b.webp",
      "/images/products/everyday-black-2.webp",
    ]);

    // Trimming an official colorway down to 1 photo via self-marker [mainUrl] stays strictly 1 photo
    expect(
      getVariantGalleryPhotos(everyday, {
        name: "Black",
        pattern: "solid",
        imageUrl: "/images/products/everyday-black-2.webp",
        galleryUrls: ["/images/products/everyday-black-2.webp"],
      }),
    ).toEqual(["/images/products/everyday-black-2.webp"]);

    // Official colorway with reordered explicit galleryUrls honors admin order instead of official default
    expect(
      getVariantGalleryPhotos(everyday, {
        name: "Black",
        pattern: "solid",
        imageUrl: "/images/products/everyday-black-3.webp",
        galleryUrls: ["/images/products/everyday-black-1.webp"],
      }),
    ).toEqual([
      "/images/products/everyday-black-3.webp",
      "/images/products/everyday-black-1.webp",
    ]);
  });

  it("validates variant galleryUrls in variantInputSchema and preserves undefined on partial PATCH", () => {
    const createDefault = variantInputSchema.parse({
      name: "Desert Sand",
      colorHex: "#D9C8A9",
      pattern: "solid",
      stock: 8,
    });
    expect(createDefault.galleryUrls).toEqual([]);

    const createMulti = variantInputSchema.parse({
      name: "Desert Sand",
      colorHex: "#D9C8A9",
      pattern: "solid",
      stock: 8,
      imageUrl: "/api/uploads/1795998761490-1.webp",
      galleryUrls: [
        "/api/uploads/1795998761490-2.webp",
        "https://cdn.example.com/sand-side.webp",
      ],
    });
    expect(createMulti.galleryUrls).toEqual([
      "/api/uploads/1795998761490-2.webp",
      "https://cdn.example.com/sand-side.webp",
    ]);

    // Partial stock PATCH must NOT overwrite galleryUrls with []
    const stockOnlyPatch = variantPatchSchema.parse({ stock: 12 });
    expect(stockOnlyPatch.galleryUrls).toBeUndefined();

    // Unsafe URLs and >10 photos are rejected
    expect(
      variantPatchSchema.safeParse({
        galleryUrls: ["javascript:alert(1)"],
      }).success,
    ).toBe(false);
    expect(
      variantPatchSchema.safeParse({
        galleryUrls: Array.from({ length: 11 }, (_, i) => `/api/uploads/1795998761490-${i}.webp`),
      }).success,
    ).toBe(false);
  });

  it("ensures every official WebP asset and paired thumbnail exists in public/images", () => {
    const publicDir = path.resolve(import.meta.dirname, "../../public");
    for (const heroUrl of Object.values(OFFICIAL_HERO_IMAGES)) {
      expect(fs.existsSync(path.join(publicDir, heroUrl)), `Missing ${heroUrl}`).toBe(true);
    }
    const allProductUrls = new Set<string>([
      ...Object.values(OFFICIAL_BUNDLE_IMAGES),
      ...OFFICIAL_PRODUCT_SPECS.flatMap((s) => [
        s.primaryImageUrl,
        ...s.productGalleryUrls,
        ...s.colorways.flatMap((c) => c.photos),
      ]),
    ]);
    for (const url of allProductUrls) {
      expect(fs.existsSync(path.join(publicDir, url)), `Missing ${url}`).toBe(true);
      const thumb = getUploadThumbUrl(url);
      expect(thumb, `Expected thumb URL for ${url}`).toBeTruthy();
      expect(fs.existsSync(path.join(publicDir, thumb!)), `Missing ${thumb}`).toBe(true);
    }
  });

  it("removes How It Works, hero subtitle, discount banner, and hero prices while using official hero background", () => {
    const homePagePath = path.resolve(import.meta.dirname, "../app/[locale]/page.tsx");
    const src = fs.readFileSync(homePagePath, "utf8");
    expect(src).not.toContain('id="how-it-works"');
    expect(src).not.toContain("dict.home.howTitle");
    expect(src).not.toContain("dict.home.discountTitle");
    expect(src).not.toContain("dict.hero.fromPrice");
    expect(src).not.toContain("heroSubtitle");
    expect(src).toContain("OFFICIAL_HERO_IMAGES.desktop");
    expect(src).toContain("OFFICIAL_HERO_IMAGES.mobile");
  });
});

describe("idempotent official catalog media DB sync (legacy Supabase upgrade)", () => {
  let db: DB;
  let closeDb: (() => Promise<void>) | null = null;

  beforeAll(async () => {
    const handle = await createPgliteHandle("memory://", { seed: true });
    db = handle.db;
    closeDb = handle.close;
  });

  afterAll(async () => {
    if (closeDb) await closeDb();
  });

  it("upgrades a legacy placeholder-seeded database without overwriting prices, names, or stock", async () => {
    // Simulate an older live Supabase database with placeholder colorways, null images, and custom price/stock
    const [everyday] = await db
      .select()
      .from(products)
      .where(eq(products.slug, "everyday-trunk-chair"));
    const [pro] = await db
      .select()
      .from(products)
      .where(eq(products.slug, "pro-trunk-chair"));
    const [table] = await db
      .select()
      .from(products)
      .where(eq(products.slug, "fold-flat-trunk-table"));

    await db.update(products).set({ imageUrl: null, galleryUrls: [], price: 499 }).where(eq(products.id, everyday.id));
    await db.update(products).set({ imageUrl: null, galleryUrls: [] }).where(eq(products.id, pro.id));
    await db.update(products).set({ imageUrl: null, galleryUrls: [] }).where(eq(products.id, table.id));
    await db.update(bundles).set({ imageUrl: null });

    await db.delete(productVariants).where(eq(productVariants.productId, everyday.id));
    await db.insert(productVariants).values([
      { productId: everyday.id, name: "Beige", colorHex: "#D9C8A9", pattern: "solid", stock: 17, imageUrl: null, active: true, sortOrder: 0 },
      { productId: everyday.id, name: "Navy", colorHex: "#22304A", pattern: "solid", stock: 20, imageUrl: null, active: true, sortOrder: 1 },
      { productId: everyday.id, name: "Forest Green", colorHex: "#2E4B36", pattern: "solid", stock: 20, imageUrl: null, active: true, sortOrder: 2 },
    ]);

    const rawBefore = await getAllProductsWithVariants(
      { activeOnly: false, includeGiftOnly: true, enrichMedia: false },
      db,
    );
    const rawBundlesBefore = await getBundles({ activeOnly: false, enrichMedia: false }, db);
    expect(countPendingOfficialMediaUpdates({ products: rawBefore, bundles: rawBundlesBefore })).toBeGreaterThan(0);

    // Enriched storefront view already resolves Beige's photo before sync
    const enrichedBefore = enrichProductWithOfficialMedia(
      rawBefore.find((p) => p.slug === "everyday-trunk-chair")!,
    );
    expect(enrichedBefore.variants.find((v) => v.name === "Beige")?.imageUrl).toBe(
      "/images/products/everyday-beige-1.webp",
    );

    const firstSync = await syncOfficialCatalogMedia(db);
    expect(firstSync.addedVariants).toBeGreaterThanOrEqual(2); // Black & Leaf Print on Everyday
    expect(firstSync.archivedLegacyVariants).toBe(2); // Navy & Forest Green on Everyday
    expect(firstSync.updatedBundles).toBe(2);

    const rawAfter = await getAllProductsWithVariants(
      { activeOnly: false, includeGiftOnly: true, enrichMedia: false },
      db,
    );
    const rawBundlesAfter = await getBundles({ activeOnly: false, enrichMedia: false }, db);

    // Custom price & existing Beige stock preserved untouched
    const evAfter = rawAfter.find((p) => p.slug === "everyday-trunk-chair")!;
    expect(evAfter.price).toBe(499);
    expect(evAfter.variants.find((v) => v.name === "Beige")?.stock).toBe(17);
    expect(evAfter.variants.filter((v) => v.active).map((v) => v.name)).toEqual([
      "Black",
      "Beige",
      "Leaf Print",
    ]);
    // Official sync persists variant galleryUrls alongside imageUrl
    expect(evAfter.variants.find((v) => v.name === "Black")?.galleryUrls).toEqual([
      "/images/products/everyday-black-2.webp",
      "/images/products/everyday-black-3.webp",
      "/images/products/everyday-carry-bag.webp",
    ]);
    expect(evAfter.variants.find((v) => v.name === "Beige")?.galleryUrls).toEqual([
      "/images/products/everyday-carry-bag.webp",
    ]);

    // Pending count drops to 0 and second run is a pure no-op
    expect(countPendingOfficialMediaUpdates({ products: rawAfter, bundles: rawBundlesAfter })).toBe(0);
    const secondSync = await syncOfficialCatalogMedia(db);
    expect(secondSync).toEqual({
      updatedProducts: 0,
      addedVariants: 0,
      updatedVariants: 0,
      archivedLegacyVariants: 0,
      updatedBundles: 0,
    });

    // Custom admin-uploaded Supabase photos on existing colorways (even renamed e.g. "white")
    // must NOT trigger pending updates or duplicate colorways during sync
    const evBlack = evAfter.variants.find((v) => v.name === "Black")!;
    const evBeige = evAfter.variants.find((v) => v.name === "Beige")!;
    await db
      .update(productVariants)
      .set({
        imageUrl: "https://example.supabase.co/storage/v1/object/public/spotaya-uploads/1797322685522-f7ce35b2f5cb.webp",
        galleryUrls: [],
      })
      .where(eq(productVariants.id, evBlack.id));
    await db
      .update(productVariants)
      .set({
        name: "white",
        imageUrl: "https://example.supabase.co/storage/v1/object/public/spotaya-uploads/1797322602422-69ef9e6de6d0.webp",
        galleryUrls: [],
      })
      .where(eq(productVariants.id, evBeige.id));

    const customProducts = await getAllProductsWithVariants(
      { activeOnly: false, includeGiftOnly: true, enrichMedia: false },
      db,
    );
    expect(countPendingOfficialMediaUpdates({ products: customProducts, bundles: rawBundlesAfter })).toBe(0);
    const thirdSync = await syncOfficialCatalogMedia(db);
    expect(thirdSync.addedVariants).toBe(0);
    expect(thirdSync.updatedVariants).toBe(0);
  });
});
