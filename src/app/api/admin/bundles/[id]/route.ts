import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { bundles } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { bundlePatchSchema } from "@/lib/validation";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/bundles/[id]">) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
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
  try {
    const [updated] = await db
      .update(bundles)
      .set(updates)
      .where(eq(bundles.id, numId))
      .returning();
    if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ bundle: updated });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Could not update bundle";
    return NextResponse.json({ error: msg }, { status: 409 });
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/admin/bundles/[id]">) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    return NextResponse.json({ error: "Invalid bundle ID" }, { status: 400 });
  }

  const db = await getDb();
  const [deleted] = await db.delete(bundles).where(eq(bundles.id, numId)).returning({ id: bundles.id });
  if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
