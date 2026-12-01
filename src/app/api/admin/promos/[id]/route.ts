import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { promoCodes } from "@/db/schema";
import { guardAdminMutation } from "@/lib/admin-auth";
import { sanitizeDbError } from "@/lib/db-errors";
import { promoPatchSchema } from "@/lib/validation";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/promos/[id]">) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    return NextResponse.json({ error: "Invalid promo ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = promoPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  if (Object.values(parsed.data).every((v) => v === undefined)) {
    return NextResponse.json({ error: "No fields provided to update" }, { status: 400 });
  }

  const db = await getDb();
  const [existing] = await db.select().from(promoCodes).where(eq(promoCodes.id, numId)).limit(1);
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const nextType = parsed.data.type ?? existing.type;
  const nextValue = parsed.data.value ?? existing.value;
  if (nextType === "percent" && nextValue > 100) {
    return NextResponse.json({ error: "Percent discount cannot exceed 100%" }, { status: 400 });
  }

  const nextStartsAt =
    parsed.data.startsAt !== undefined
      ? parsed.data.startsAt
        ? new Date(parsed.data.startsAt)
        : null
      : existing.startsAt;
  const nextEndsAt =
    parsed.data.endsAt !== undefined
      ? parsed.data.endsAt
        ? new Date(parsed.data.endsAt)
        : null
      : existing.endsAt;

  if (nextStartsAt && nextEndsAt && nextStartsAt.getTime() >= nextEndsAt.getTime()) {
    return NextResponse.json({ error: "End date must be after start date" }, { status: 400 });
  }

  try {
    const [updated] = await db
      .update(promoCodes)
      .set({
        code: parsed.data.code ?? existing.code,
        type: nextType,
        value: nextValue,
        minSubtotal: parsed.data.minSubtotal ?? existing.minSubtotal,
        maxUses: parsed.data.maxUses !== undefined ? parsed.data.maxUses : existing.maxUses,
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
        active: parsed.data.active ?? existing.active,
      })
      .where(eq(promoCodes.id, numId))
      .returning();

    return NextResponse.json({ promo: updated });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      uniqueMessage: "A promo code with this code already exists.",
      fallbackMessage: "Could not update promo code.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/admin/promos/[id]">) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    return NextResponse.json({ error: "Invalid promo ID" }, { status: 400 });
  }

  const db = await getDb();
  try {
    const [deleted] = await db
      .delete(promoCodes)
      .where(eq(promoCodes.id, numId))
      .returning({ id: promoCodes.id });
    if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const { status, message } = sanitizeDbError(err, {
      fallbackMessage: "Could not delete promo code.",
    });
    return NextResponse.json({ error: message }, { status });
  }
}
