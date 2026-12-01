import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { productVariants, products } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAllProductsWithVariants } from "@/lib/catalog";
import { productInputSchema } from "@/lib/validation";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true });
  return NextResponse.json({ products: rows });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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
            active: v.active,
            sortOrder: v.sortOrder ?? i,
          })),
        )
        .returning();

      return { ...prod, variants: insertedVariants };
    });

    return NextResponse.json({ product: created }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Could not create product";
    return NextResponse.json({ error: msg }, { status: 409 });
  }
}
