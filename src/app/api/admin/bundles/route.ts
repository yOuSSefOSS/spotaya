import { inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, type DB } from "@/db";
import { bundles, products, type BundleSlot } from "@/db/schema";
import { guardAdminMutation, isAdminAuthenticated } from "@/lib/admin-auth";
import { CACHE_TAGS, getBundles, revalidateCatalogTags } from "@/lib/catalog";
import { sanitizeDbError } from "@/lib/db-errors";
import { bundleInputSchema } from "@/lib/validation";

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

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await getBundles({ activeOnly: false, fresh: true });
  return NextResponse.json({ bundles: rows });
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

  const parsed = bundleInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const db = await getDb();
  const slotErr = await validateSlotProductIds(parsed.data.slots, db);
  if (slotErr) {
    return NextResponse.json({ error: slotErr }, { status: 400 });
  }

  try {
    const [created] = await db
      .insert(bundles)
      .values({
        ...parsed.data,
        imageUrl: parsed.data.imageUrl || null,
      })
      .returning();

    revalidateCatalogTags(CACHE_TAGS.bundles, CACHE_TAGS.catalog);
    return NextResponse.json({ bundle: created }, { status: 201 });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      uniqueMessage: "A bundle with this slug already exists.",
      fallbackMessage: "Could not create bundle.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}
