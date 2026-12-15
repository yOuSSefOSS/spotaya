import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { bundles, products, productVariants } from "@/db/schema";
import { guardAdminMutation } from "@/lib/admin-auth";
import { CACHE_TAGS, revalidateCatalogTags } from "@/lib/catalog";
import { sanitizeDbError } from "@/lib/db-errors";
import { deleteUploadedImage } from "@/lib/uploads";
import { productPatchSchema } from "@/lib/validation";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/products/[id]">) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = productPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const updates = Object.fromEntries(
    Object.entries(parsed.data).filter(([, v]) => v !== undefined),
  ) as Partial<typeof products.$inferInsert>;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No fields provided to update" }, { status: 400 });
  }

  const db = await getDb();

  try {
    const [existing] = await db.select().from(products).where(eq(products.id, numId)).limit(1);
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const [updated] = await db
      .update(products)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(products.id, numId))
      .returning();

    // Best-effort cleanup of replaced main photo or removed gallery photos
    if (updates.imageUrl !== undefined && existing.imageUrl && existing.imageUrl !== updated.imageUrl) {
      await deleteUploadedImage(existing.imageUrl);
    }
    if (updates.galleryUrls !== undefined && Array.isArray(existing.galleryUrls)) {
      const nextSet = new Set(updated.galleryUrls ?? []);
      const removed = existing.galleryUrls.filter((u) => !nextSet.has(u));
      await Promise.allSettled(removed.map((u) => deleteUploadedImage(u)));
    }

    revalidateCatalogTags(CACHE_TAGS.products, CACHE_TAGS.bundles, CACHE_TAGS.catalog);
    return NextResponse.json({ product: updated });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      uniqueMessage: "A product with this slug already exists.",
      fallbackMessage: "Could not update product.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/admin/products/[id]">) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
  }

  const db = await getDb();

  try {
    const [existing] = await db.select().from(products).where(eq(products.id, numId)).limit(1);
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // Guard: block deleting a product still referenced by any bundle's slots
    const allBundles = await db.select({ id: bundles.id, name: bundles.name, slots: bundles.slots }).from(bundles);
    const referencingBundles = allBundles.filter((b) =>
      b.slots.some((slot) => slot.productIds.includes(numId)),
    );
    if (referencingBundles.length > 0) {
      const names = referencingBundles.map((b) => b.name).join(", ");
      return NextResponse.json(
        {
          error: `Cannot delete product: referenced by bundle(s): ${names}. Archive it or remove it from those bundles first.`,
        },
        { status: 409 },
      );
    }

    const existingVars = await db
      .select({ imageUrl: productVariants.imageUrl, galleryUrls: productVariants.galleryUrls })
      .from(productVariants)
      .where(eq(productVariants.productId, numId));

    const [deleted] = await db
      .delete(products)
      .where(eq(products.id, numId))
      .returning({ id: products.id });

    if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // Best-effort cleanup of product & variant uploaded images
    const urlsToClean = [
      existing.imageUrl,
      ...(Array.isArray(existing.galleryUrls) ? existing.galleryUrls : []),
      ...existingVars.flatMap((v) => [
        v.imageUrl,
        ...(Array.isArray(v.galleryUrls) ? v.galleryUrls : []),
      ]),
    ];
    await Promise.allSettled(urlsToClean.map((u) => deleteUploadedImage(u)));

    revalidateCatalogTags(CACHE_TAGS.products, CACHE_TAGS.catalog);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      fallbackMessage: "Could not delete product.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}
