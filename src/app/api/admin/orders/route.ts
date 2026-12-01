import { NextResponse, type NextRequest } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { listOrders } from "@/lib/orders";

export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const rows = await listOrders({
    status: sp.get("status") ?? undefined,
    paymentMethod: sp.get("payment") ?? undefined,
    query: sp.get("q") ?? undefined,
  });

  return NextResponse.json({ orders: rows });
}
