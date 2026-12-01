import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { promoCodes } from "@/db/schema";
import { guardAdminMutation, isAdminAuthenticated } from "@/lib/admin-auth";
import { sanitizeDbError } from "@/lib/db-errors";
import { promoInputSchema } from "@/lib/validation";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = await getDb();
  const rows = await db.select().from(promoCodes).orderBy(desc(promoCodes.createdAt), desc(promoCodes.id));
  return NextResponse.json({ promos: rows });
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

  const parsed = promoInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const db = await getDb();
  try {
    const [created] = await db
      .insert(promoCodes)
      .values({
        code: parsed.data.code,
        type: parsed.data.type,
        value: parsed.data.value,
        minSubtotal: parsed.data.minSubtotal,
        maxUses: parsed.data.maxUses ?? null,
        startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
        endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
        active: parsed.data.active,
      })
      .returning();
    return NextResponse.json({ promo: created }, { status: 201 });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      uniqueMessage: "A promo code with this code already exists.",
      fallbackMessage: "Could not create promo code.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}
