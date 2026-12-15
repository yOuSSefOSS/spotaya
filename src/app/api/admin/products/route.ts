import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { productVariants, products } from "@/db/schema";
import { guardAdminMutation, isAdminAuthenticated } from "@/lib/admin-auth";
import { CACHE_TAGS, getAllProductsWithVariants, revalidateCatalogTags } from "@/lib/catalog";
import { sanitizeDbError } from "@/lib/db-errors";
import { productInputSchema } from "@/lib/validation";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await getAllProductsWithVariants({
    activeOnly: false,
    includeGiftOnly: true,
    fresh: true,
  });
  return NextResponse.json({ products: rows });
}

export async function POST(request: Request) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = productInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const { variants, ...data } = parsed.data;
  const db = await getDb();

  try {
    const created = await db.transaction(async (tx) => {
      const [prod] = await tx
        .insert(products)
        .values({
          ...data,
          tier: data.tier ?? null,
          gameType: data.gameType ?? null,
          compareAtPrice: data.compareAtPrice ?? null,
          imageUrl: data.imageUrl || null,
          galleryUrls: data.galleryUrls ?? [],
        })
        .returning();

      const variantList =
        variants && variants.length > 0
          ? variants
          : [
              {
                name: "Standard",
                colorHex: "#D9C8A9",
                accentHex: null,
                pattern: "solid" as const,
                sku: null,
                stock: 10,
                imageUrl: null,
                galleryUrls: [] as string[],
                active: true,
                sortOrder: 0,
              },
            ];

      const insertedVariants = await tx
        .insert(productVariants)
        .values(
          variantList.map((v, i) => ({
            productId: prod.id,
            name: v.name,
            colorHex: v.colorHex,
            accentHex: v.accentHex ?? null,
            pattern: v.pattern,
            sku: v.sku || null,
            stock: v.stock,
            imageUrl: v.imageUrl || null,
            galleryUrls: v.galleryUrls ?? [],
            active: v.active,
            sortOrder: v.sortOrder ?? i,
          })),
        )
        .returning();

      return { ...prod, variants: insertedVariants };
    });

    revalidateCatalogTags(CACHE_TAGS.products, CACHE_TAGS.catalog);
    return NextResponse.json({ product: created }, { status: 201 });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      uniqueMessage: "A product with this slug already exists.",
      fallbackMessage: "Could not create product.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}
