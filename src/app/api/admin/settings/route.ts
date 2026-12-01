import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { guardAdminMutation, isAdminAuthenticated } from "@/lib/admin-auth";
import { CACHE_TAGS, getStoreSettings, revalidateCatalogTags } from "@/lib/catalog";
import { sanitizeDbError } from "@/lib/db-errors";
import { storeSettingsSchema } from "@/lib/validation";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = await getStoreSettings(undefined, { fresh: true });
  return NextResponse.json({ settings: data });
}

export async function PATCH(request: Request) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = storeSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const db = await getDb();
  try {
    const [existing] = await db.select({ id: settings.id }).from(settings).where(eq(settings.id, 1)).limit(1);
    if (existing) {
      await db
        .update(settings)
        .set({ data: parsed.data, updatedAt: new Date() })
        .where(eq(settings.id, 1));
    } else {
      await db.insert(settings).values({ id: 1, data: parsed.data });
    }

    revalidateCatalogTags(CACHE_TAGS.settings, CACHE_TAGS.catalog);
    return NextResponse.json({ settings: parsed.data });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      fallbackMessage: "Could not save store settings.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}
