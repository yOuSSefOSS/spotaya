import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getStoreSettings } from "@/lib/catalog";
import { storeSettingsSchema } from "@/lib/validation";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = await getStoreSettings();
  return NextResponse.json({ settings: data });
}

export async function PATCH(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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
  const [existing] = await db.select({ id: settings.id }).from(settings).where(eq(settings.id, 1)).limit(1);
  if (existing) {
    await db
      .update(settings)
      .set({ data: parsed.data, updatedAt: new Date() })
      .where(eq(settings.id, 1));
  } else {
    await db.insert(settings).values({ id: 1, data: parsed.data });
  }

  return NextResponse.json({ settings: parsed.data });
}
