import { and, eq, ne } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { products, productVariants } from "@/db/schema";
import { guardAdminMutation } from "@/lib/admin-auth";
import { CACHE_TAGS, revalidateCatalogTags } from "@/lib/catalog";
import { sanitizeDbError } from "@/lib/db-errors";
import { deleteUploadedImage } from "@/lib/uploads";
import { variantPatchSchema } from "@/lib/validation";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/variants/[id]">) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const variantId = Number(id);
  if (!Number.isInteger(variantId) || variantId <= 0) {
    return NextResponse.json({ error: "Invalid variant ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = variantPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const updates = Object.fromEntries(
    Object.entries(parsed.data).filter(([, v]) => v !== undefined),
  ) as Partial<typeof productVariants.$inferInsert>;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No fields provided to update" }, { status: 400 });
  }

  const db = await getDb();
  try {
    const [existing] = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.id, variantId))
      .limit(1);
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // Guard: prevent disabling the last active variant of an active product
    if (updates.active === false && existing.active) {
      const [parent] = await db
        .select({ active: products.active })
        .from(products)
        .where(eq(products.id, existing.productId))
        .limit(1);

      if (parent?.active) {
        const otherActive = await db
          .select({ id: productVariants.id })
          .from(productVariants)
          .where(
            and(
              eq(productVariants.productId, existing.productId),
              eq(productVariants.active, true),
              ne(productVariants.id, variantId),
            ),
          )
          .limit(1);

        if (otherActive.length === 0) {
          return NextResponse.json(
            {
              error:
                "Cannot disable the last active colorway of an active product. Add another active colorway or archive the product first.",
            },
            { status: 409 },
          );
        }
      }
    }

    const [updated] = await db
      .update(productVariants)
      .set(updates)
      .where(eq(productVariants.id, variantId))
      .returning();

    // Clean up ONLY truly removed uploaded images (never delete a photo that was simply reordered between imageUrl and galleryUrls!)
    if (updates.imageUrl !== undefined || updates.galleryUrls !== undefined) {
      const nextSet = new Set<string>(
        [
          updated.imageUrl,
          ...(Array.isArray(updated.galleryUrls) ? updated.galleryUrls : []),
        ].filter((u): u is string => Boolean(u)),
      );
      const prevUrls = [
        existing.imageUrl,
        ...(Array.isArray(existing.galleryUrls) ? existing.galleryUrls : []),
      ].filter((u): u is string => Boolean(u));
      const removed = Array.from(new Set(prevUrls)).filter((u) => !nextSet.has(u));
      if (removed.length > 0) {
        await Promise.allSettled(removed.map((u) => deleteUploadedImage(u)));
      }
    }

    revalidateCatalogTags(CACHE_TAGS.products, CACHE_TAGS.catalog);
    return NextResponse.json({ variant: updated });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      fallbackMessage: "Could not update colorway variant.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/admin/variants/[id]">) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const variantId = Number(id);
  if (!Number.isInteger(variantId) || variantId <= 0) {
    return NextResponse.json({ error: "Invalid variant ID" }, { status: 400 });
  }

  const db = await getDb();
  try {
    const [existing] = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.id, variantId))
      .limit(1);
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // Guard: prevent deleting the last active variant of an active product
    if (existing.active) {
      const [parent] = await db
        .select({ active: products.active })
        .from(products)
        .where(eq(products.id, existing.productId))
        .limit(1);

      if (parent?.active) {
        const otherActive = await db
          .select({ id: productVariants.id })
          .from(productVariants)
          .where(
            and(
              eq(productVariants.productId, existing.productId),
              eq(productVariants.active, true),
              ne(productVariants.id, variantId),
            ),
          )
          .limit(1);

        if (otherActive.length === 0) {
          return NextResponse.json(
            {
              error:
                "Cannot delete the last active colorway of an active product. Archive the product or add another colorway first.",
            },
            { status: 409 },
          );
        }
      }
    }

    const [deleted] = await db
      .delete(productVariants)
      .where(eq(productVariants.id, variantId))
      .returning({ id: productVariants.id });

    if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const urlsToClean = [
      existing.imageUrl,
      ...(Array.isArray(existing.galleryUrls) ? existing.galleryUrls : []),
    ].filter((u): u is string => Boolean(u));
    if (urlsToClean.length > 0) {
      await Promise.allSettled(Array.from(new Set(urlsToClean)).map((u) => deleteUploadedImage(u)));
    }

    revalidateCatalogTags(CACHE_TAGS.products, CACHE_TAGS.catalog);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      fallbackMessage: "Could not delete colorway variant.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}
