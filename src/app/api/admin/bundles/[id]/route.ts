import { eq, inArray } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb, type DB } from "@/db";
import { bundles, products, type BundleSlot } from "@/db/schema";
import { guardAdminMutation } from "@/lib/admin-auth";
import { CACHE_TAGS, revalidateCatalogTags } from "@/lib/catalog";
import { sanitizeDbError } from "@/lib/db-errors";
import { deleteUploadedImage } from "@/lib/uploads";
import { bundlePatchSchema } from "@/lib/validation";

async function validateSlotProductIds(slots: BundleSlot[], db: DB): Promise<string | null> {
  const uniqueIds = Array.from(new Set(slots.flatMap((s) => s.productIds)));
  if (uniqueIds.length === 0) {
    return "Bundle slots must reference at least one valid product.";
  }

  const found = await db
    .select({ id: products.id, giftOnly: products.giftOnly })
    .from(products)
    .where(inArray(products.id, uniqueIds));

  const foundById = new Map(found.map((p) => [p.id, p]));
  for (const pid of uniqueIds) {
    const prod = foundById.get(pid);
    if (!prod) {
      return `Bundle slot references unknown product ID ${pid}.`;
    }
    if (prod.giftOnly) {
      return `Gift-only product ID ${pid} cannot be placed inside a paid bundle slot.`;
    }
  }
  return null;
}

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/bundles/[id]">) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    return NextResponse.json({ error: "Invalid bundle ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bundlePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const updates = Object.fromEntries(
    Object.entries(parsed.data).filter(([, v]) => v !== undefined),
  ) as Partial<typeof bundles.$inferInsert>;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No fields provided to update" }, { status: 400 });
  }

  const db = await getDb();

  if (parsed.data.slots) {
    const slotErr = await validateSlotProductIds(parsed.data.slots, db);
    if (slotErr) {
      return NextResponse.json({ error: slotErr }, { status: 400 });
    }
  }

  try {
    const [existing] = await db.select().from(bundles).where(eq(bundles.id, numId)).limit(1);
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const [updated] = await db
      .update(bundles)
      .set(updates)
      .where(eq(bundles.id, numId))
      .returning();

    if (updates.imageUrl !== undefined && existing.imageUrl && existing.imageUrl !== updated.imageUrl) {
      await deleteUploadedImage(existing.imageUrl);
    }

    revalidateCatalogTags(CACHE_TAGS.bundles, CACHE_TAGS.catalog);
    return NextResponse.json({ bundle: updated });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      uniqueMessage: "A bundle with this slug already exists.",
      fallbackMessage: "Could not update bundle.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/admin/bundles/[id]">) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    return NextResponse.json({ error: "Invalid bundle ID" }, { status: 400 });
  }

  const db = await getDb();
  try {
    const [existing] = await db.select().from(bundles).where(eq(bundles.id, numId)).limit(1);
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const [deleted] = await db.delete(bundles).where(eq(bundles.id, numId)).returning({ id: bundles.id });
    if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (existing.imageUrl) {
      await deleteUploadedImage(existing.imageUrl);
    }

    revalidateCatalogTags(CACHE_TAGS.bundles, CACHE_TAGS.catalog);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      fallbackMessage: "Could not delete bundle.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}
