import { after, NextResponse, type NextRequest } from "next/server";
import { guardAdminMutation, isAdminAuthenticated } from "@/lib/admin-auth";
import { getStoreSettings } from "@/lib/catalog";
import { notifyNewOrder } from "@/lib/notifications";
import { listOrdersPaginated, placeOrder } from "@/lib/orders";
import { manualOrderSchema } from "@/lib/validation";

export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const page = Number(sp.get("page") ?? "1") || 1;
  const pageSize = Number(sp.get("pageSize") ?? "25") || 25;

  const result = await listOrdersPaginated({
    status: sp.get("status") ?? undefined,
    paymentMethod: sp.get("payment") ?? undefined,
    query: sp.get("q") ?? undefined,
    page,
    pageSize,
  });

  return NextResponse.json(result);
}

/** Manual Order Creation endpoint for Instagram DM, WhatsApp & phone orders. */
export async function POST(request: NextRequest) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = manualOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  try {
    const result = await placeOrder({
      ...parsed.data,
      source: parsed.data.source,
      adminNotes: parsed.data.adminNotes ?? null,
      markConfirmed: parsed.data.markConfirmed,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.reason, priced: result.priced ?? null },
        { status: result.reason === "stock_conflict" || result.reason === "cart_issues" ? 409 : 400 },
      );
    }

    const settings = await getStoreSettings();
    after(async () => {
      await notifyNewOrder(result.order, result.items, settings);
    });

    return NextResponse.json({ order: result.order, items: result.items }, { status: 201 });
  } catch (err) {
    console.error("[spotaya] Manual order error:", err);
    return NextResponse.json({ error: "Could not create manual order." }, { status: 500 });
  }
}
