import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { products, productVariants } from "@/db/schema";
import { guardAdminMutation } from "@/lib/admin-auth";
import { CACHE_TAGS, revalidateCatalogTags } from "@/lib/catalog";
import { sanitizeDbError } from "@/lib/db-errors";
import { variantInputSchema } from "@/lib/validation";

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/admin/products/[id]/variants">,
) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = variantInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const db = await getDb();
  try {
    const [prod] = await db.select({ id: products.id }).from(products).where(eq(products.id, productId)).limit(1);
    if (!prod) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const [created] = await db
      .insert(productVariants)
      .values({
        productId,
        name: parsed.data.name,
        colorHex: parsed.data.colorHex,
        accentHex: parsed.data.accentHex ?? null,
        pattern: parsed.data.pattern,
        sku: parsed.data.sku ?? null,
        stock: parsed.data.stock,
        imageUrl: parsed.data.imageUrl ?? null,
        galleryUrls: parsed.data.galleryUrls ?? [],
        active: parsed.data.active,
        sortOrder: parsed.data.sortOrder,
      })
      .returning();

    revalidateCatalogTags(CACHE_TAGS.products, CACHE_TAGS.catalog);
    return NextResponse.json({ variant: created }, { status: 201 });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      fallbackMessage: "Could not add colorway variant.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}
