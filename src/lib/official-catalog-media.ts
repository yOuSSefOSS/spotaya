import type { Bundle, Category, ChairTier, Pattern, Product, ProductVariant } from "@/db/schema";

export type OfficialColorwaySpec = {
  key: string;
  name: string;
  colorHex: string;
  accentHex: string | null;
  pattern: Pattern;
  defaultStock: number;
  photos: readonly string[];
  /** Matches existing/admin-created variant names in EN or AR when imageUrl is unset. */
  matchName: RegExp;
  matchPattern?: Pattern;
};

export type OfficialProductMediaSpec = {
  slug: string;
  category: Category;
  tier: ChairTier | null;
  primaryImageUrl: string;
  productGalleryUrls: readonly string[];
  colorways: readonly OfficialColorwaySpec[];
  /** Untouched legacy placeholder color names (with null imageUrl) to archive during official sync. */
  legacyPlaceholderNames: readonly string[];
};

export const OFFICIAL_HERO_IMAGES = {
  desktop: "/images/hero-spot-desktop.webp",
  mobile: "/images/hero-spot-mobile.webp",
} as const;

export const OFFICIAL_BUNDLE_IMAGES = {
  squadClassic: "/images/products/bundle-squad-classic.webp",
  squadPro: "/images/products/bundle-squad-pro.webp",
} as const;

export const OFFICIAL_PRODUCT_SPECS: readonly OfficialProductMediaSpec[] = [
  {
    slug: "everyday-trunk-chair",
    category: "chairs",
    tier: "everyday",
    primaryImageUrl: "/images/products/everyday-black-1.webp",
    productGalleryUrls: [],
    legacyPlaceholderNames: ["Navy", "Forest Green"],
    colorways: [
      {
        key: "everyday-black",
        name: "Black",
        colorHex: "#1A1D20",
        accentHex: null,
        pattern: "solid",
        defaultStock: 40,
        photos: [
          "/images/products/everyday-black-1.webp",
          "/images/products/everyday-black-2.webp",
          "/images/products/everyday-black-3.webp",
          "/images/products/everyday-carry-bag.webp",
        ],
        matchName: /\b(black|charcoal|jet)\b|اسود|أسود/i,
      },
      {
        key: "everyday-beige",
        name: "Beige",
        colorHex: "#E5DDD0",
        accentHex: null,
        pattern: "solid",
        defaultStock: 40,
        photos: [
          "/images/products/everyday-beige-1.webp",
          "/images/products/everyday-carry-bag.webp",
        ],
        matchName: /\b(beige|cream|ivory|white|off[\s-]?white|sand)\b|بيج|كريم|أبيض|ابيض/i,
      },
      {
        key: "everyday-leaf",
        name: "Leaf Print",
        colorHex: "#1A2633",
        accentHex: "#3E6F49",
        pattern: "leaf",
        defaultStock: 35,
        photos: [
          "/images/products/everyday-leaf-1.webp",
          "/images/products/everyday-carry-bag.webp",
        ],
        matchName: /\b(leaf|floral|botanical|print)\b|مشجر|ورق/i,
        matchPattern: "leaf",
      },
    ],
  },
  {
    slug: "pro-trunk-chair",
    category: "chairs",
    tier: "pro",
    primaryImageUrl: "/images/products/pro-forest-green-1.webp",
    productGalleryUrls: [],
    legacyPlaceholderNames: ["Navy", "Leaf Print"],
    colorways: [
      {
        key: "pro-forest-green",
        name: "Forest Green",
        colorHex: "#1E513B",
        accentHex: null,
        pattern: "solid",
        defaultStock: 25,
        photos: [
          "/images/products/pro-forest-green-1.webp",
          "/images/products/pro-carry-bag.webp",
        ],
        matchName: /\b(forest|emerald|pine|dark[\s-]?green|green)\b|أخضر غامق|اخضر غامق|زيتي غامق/i,
      },
      {
        key: "pro-black",
        name: "Black",
        colorHex: "#1A1D20",
        accentHex: null,
        pattern: "solid",
        defaultStock: 25,
        photos: [
          "/images/products/pro-black-1.webp",
          "/images/products/pro-carry-bag.webp",
        ],
        matchName: /\b(black|charcoal|jet)\b|اسود|أسود/i,
      },
      {
        key: "pro-olive-green",
        name: "Olive Green",
        colorHex: "#7A8152",
        accentHex: null,
        pattern: "solid",
        defaultStock: 25,
        photos: [
          "/images/products/pro-olive-green-1.webp",
          "/images/products/pro-carry-bag.webp",
        ],
        matchName: /\b(olive|sage|army|moss)\b|زيتي|زيتوني/i,
      },
      {
        key: "pro-sand-beige",
        name: "Sand Beige",
        colorHex: "#C0A982",
        accentHex: null,
        pattern: "solid",
        defaultStock: 25,
        photos: [
          "/images/products/pro-sand-beige-1.webp",
          "/images/products/pro-carry-bag.webp",
        ],
        matchName: /\b(sand|beige|khaki|tan|camel)\b|بيج|رملي|كاكي/i,
      },
    ],
  },
  {
    slug: "fold-flat-trunk-table",
    category: "tables",
    tier: null,
    primaryImageUrl: "/images/products/table-sand-1.webp",
    productGalleryUrls: [
      "/images/products/table-sand-1.webp",
      "/images/products/table-sand-2.webp",
      "/images/products/table-sand-3.webp",
      "/images/products/table-sand-4.webp",
      "/images/products/table-sand-5.webp",
    ],
    legacyPlaceholderNames: [],
    colorways: [
      {
        key: "table-sand",
        name: "Sand Khaki",
        colorHex: "#A89B7A",
        accentHex: null,
        pattern: "solid",
        defaultStock: 30,
        photos: [
          "/images/products/table-sand-1.webp",
          "/images/products/table-sand-2.webp",
          "/images/products/table-sand-3.webp",
          "/images/products/table-sand-4.webp",
          "/images/products/table-sand-5.webp",
        ],
        matchName: /.+/i,
      },
    ],
  },
];

const ALL_OFFICIAL_COLORWAY_URLS = new Set<string>(
  OFFICIAL_PRODUCT_SPECS.flatMap((spec) => spec.colorways.flatMap((c) => c.photos)),
);

const OFFICIAL_COLORWAY_BY_PRIMARY_URL = new Map<string, OfficialColorwaySpec>();
for (const spec of OFFICIAL_PRODUCT_SPECS) {
  for (const colorway of spec.colorways) {
    OFFICIAL_COLORWAY_BY_PRIMARY_URL.set(colorway.photos[0], colorway);
  }
}

export function findOfficialProductSpec(product: {
  slug: string;
  category: Category;
  tier?: ChairTier | null;
}): OfficialProductMediaSpec | null {
  const bySlug = OFFICIAL_PRODUCT_SPECS.find((s) => s.slug === product.slug);
  if (bySlug) return bySlug;
  if (product.category === "chairs" && product.tier) {
    return OFFICIAL_PRODUCT_SPECS.find((s) => s.category === "chairs" && s.tier === product.tier) ?? null;
  }
  if (product.category === "tables") {
    return OFFICIAL_PRODUCT_SPECS.find((s) => s.category === "tables") ?? null;
  }
  return null;
}

export function matchOfficialColorway(
  spec: OfficialProductMediaSpec,
  variant: Pick<ProductVariant, "name" | "pattern" | "imageUrl">,
  opts?: { matchCustomUploadsByName?: boolean },
): OfficialColorwaySpec | null {
  if (variant.imageUrl) {
    const byUrl = OFFICIAL_COLORWAY_BY_PRIMARY_URL.get(variant.imageUrl);
    if (byUrl && spec.colorways.some((c) => c.key === byUrl.key)) {
      return byUrl;
    }
    // If admin uploaded a custom non-official image for this variant, do not overwrite or misclassify it
    // unless caller explicitly wants name/pattern matching (e.g. official sync deduplication).
    if (!opts?.matchCustomUploadsByName && !variant.imageUrl.startsWith("/images/products/")) {
      return null;
    }
  }

  // Match olive BEFORE generic green so "Olive Green" never collides with "Forest Green"
  const ordered = [...spec.colorways].sort((a, b) => {
    const aOlive = a.key.includes("olive") ? -1 : 0;
    const bOlive = b.key.includes("olive") ? -1 : 0;
    return aOlive - bOlive;
  });

  for (const cw of ordered) {
    if (cw.matchPattern && variant.pattern === cw.matchPattern) return cw;
    if (cw.matchName.test(variant.name)) return cw;
  }
  return null;
}

/**
 * Resolves the exact ordered gallery photos for a specific (product, variant) colorway.
 * - First honors explicit per-colorway `variant.galleryUrls` saved via `/admin/products`
 *   (strictly preserving admin order & deletions, never re-injecting removed angles).
 * - Falls back cleanly to official studio photos when a colorway has not been customized yet.
 * - Guarantees strict color isolation: switching from Black to Beige shows ONLY Beige's photos.
 */
export function getVariantGalleryPhotos(
  product: Pick<Product, "slug" | "category" | "tier" | "imageUrl" | "galleryUrls">,
  variant:
    | (Pick<ProductVariant, "name" | "pattern" | "imageUrl"> & { galleryUrls?: string[] | null })
    | null
    | undefined,
): string[] {
  const photos: string[] = [];
  const pushUnique = (url: string | null | undefined) => {
    const clean = url?.trim();
    if (clean && !photos.includes(clean)) photos.push(clean);
  };

  const explicitVariantGallery = Array.isArray(variant?.galleryUrls)
    ? variant.galleryUrls
        .filter((u): u is string => typeof u === "string")
        .map((u) => u.trim())
        .filter(Boolean)
    : [];

  if (explicitVariantGallery.length > 0) {
    // Explicit admin-curated per-color gallery takes strict precedence
    pushUnique(variant?.imageUrl);
    for (const url of explicitVariantGallery) pushUnique(url);
  } else {
    const spec = findOfficialProductSpec(product);
    const matchedColorway = spec && variant ? matchOfficialColorway(spec, variant) : null;

    if (variant?.imageUrl && !variant.imageUrl.startsWith("/images/products/")) {
      // Custom admin-uploaded single photo for this variant
      pushUnique(variant.imageUrl);
    } else if (matchedColorway) {
      for (const url of matchedColorway.photos) pushUnique(url);
    } else if (variant?.imageUrl) {
      pushUnique(variant.imageUrl);
    }
  }

  // Append custom product-level gallery photos without leaking other official colorways
  const productGallery = Array.isArray(product.galleryUrls) ? product.galleryUrls : [];
  if (photos.length === 0) {
    pushUnique(product.imageUrl);
    for (const url of productGallery) pushUnique(url);
  } else {
    for (const url of productGallery) {
      if (!ALL_OFFICIAL_COLORWAY_URLS.has(url)) {
        pushUnique(url);
      }
    }
  }

  return photos;
}

/**
 * Resolves the primary thumbnail/card image for a specific (product, variant) colorway.
 * Respects any DB-stored custom imageUrl first, then falls back cleanly to official studio photos.
 */
export function resolveVariantPrimaryImage(
  product: Pick<Product, "slug" | "category" | "tier" | "imageUrl" | "galleryUrls">,
  variant: Pick<ProductVariant, "name" | "pattern" | "imageUrl"> | null | undefined,
): string | null {
  if (variant?.imageUrl) return variant.imageUrl;
  const spec = findOfficialProductSpec(product);
  if (spec && variant) {
    const matched = matchOfficialColorway(spec, variant);
    if (matched) return matched.photos[0] ?? null;
  }
  return product.imageUrl ?? null;
}

/**
 * Enriches loaded products & variants with official studio photos when DB imageUrl is null
 * so existing live deployments display real photos immediately with zero downtime.
 */
export function enrichProductWithOfficialMedia<
  T extends Pick<Product, "slug" | "category" | "tier" | "imageUrl" | "galleryUrls"> & {
    variants: ProductVariant[];
  },
>(product: T): T {
  const spec = findOfficialProductSpec(product);
  if (!spec) return product;

  const enrichedVariants = product.variants.map((v) => {
    const existingGallery = Array.isArray(v.galleryUrls) ? v.galleryUrls : [];
    const matched = matchOfficialColorway(spec, v);
    if (v.imageUrl && existingGallery.length > 0) {
      return { ...v, galleryUrls: existingGallery };
    }
    if (!v.imageUrl && matched) {
      return {
        ...v,
        imageUrl: matched.photos[0] ?? v.imageUrl,
        galleryUrls: existingGallery.length > 0 ? existingGallery : matched.photos.slice(1),
      };
    }
    if (v.imageUrl && v.imageUrl.startsWith("/images/products/") && existingGallery.length === 0 && matched) {
      return {
        ...v,
        galleryUrls: matched.photos.slice(1),
      };
    }
    return { ...v, galleryUrls: existingGallery };
  });

  const firstVariantImage = enrichedVariants.find((v) => v.active && v.imageUrl)?.imageUrl ?? null;
  const enrichedProductImage = product.imageUrl ?? firstVariantImage ?? spec.primaryImageUrl;
  const enrichedProductGallery =
    Array.isArray(product.galleryUrls) && product.galleryUrls.length > 0
      ? product.galleryUrls
      : [...spec.productGalleryUrls];

  return {
    ...product,
    imageUrl: enrichedProductImage,
    galleryUrls: enrichedProductGallery,
    variants: enrichedVariants,
  };
}

/**
 * Resolves official lifestyle photography for flagship squad bundles when DB imageUrl is null.
 */
export function enrichBundleWithOfficialMedia(bundle: Bundle): Bundle {
  if (bundle.imageUrl) return bundle;
  if (bundle.slug === "squad-trunk-kit-pro") {
    return { ...bundle, imageUrl: OFFICIAL_BUNDLE_IMAGES.squadPro };
  }
  if (bundle.slug === "squad-trunk-kit") {
    return { ...bundle, imageUrl: OFFICIAL_BUNDLE_IMAGES.squadClassic };
  }
  return bundle;
}
