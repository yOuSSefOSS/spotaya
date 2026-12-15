import { NextResponse, type NextRequest } from "next/server";
import { guardAdminMutation, isAdminAuthenticated } from "@/lib/admin-auth";
import { deleteOrderAdmin, getOrderById, updateOrderAdmin } from "@/lib/orders";
import { adminOrderPatchSchema } from "@/lib/validation";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/admin/orders/[id]">) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
  }
  const order = await getOrderById(numId);
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ order });
}

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/orders/[id]">) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = adminOrderPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const result = await updateOrderAdmin(numId, parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ order: result.order });
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/admin/orders/[id]">) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
  }

  const restoreParam = request.nextUrl.searchParams.get("restoreStock");
  const restoreStock =
    restoreParam === "0" || restoreParam === "false"
      ? false
      : restoreParam === "1" || restoreParam === "true"
        ? true
        : undefined;

  const result = await deleteOrderAdmin(numId, { restoreStock });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.notFound ? 404 : 500 });
  }

  return NextResponse.json({
    ok: true,
    deletedOrderId: result.deletedOrderId,
    deletedOrderNumber: result.deletedOrderNumber,
    restoredStock: result.restoredStock,
    releasedPromo: result.releasedPromo,
  });
}
