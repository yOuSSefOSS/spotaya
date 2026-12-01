import { NextResponse, type NextRequest } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { toCsv } from "@/lib/csv";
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

  const headers = [
    "Order Number",
    "Date",
    "Status",
    "Payment Method",
    "Payment Status",
    "WhatsApp Confirm Required",
    "Customer Name",
    "Phone",
    "Alt Phone",
    "Email",
    "Governorate",
    "City",
    "Full Address",
    "Delivery Notes",
    "Items",
    "Subtotal (EGP)",
    "Auto Discount (EGP)",
    "Promo Code",
    "Promo Discount (EGP)",
    "Shipping (EGP)",
    "Total (EGP)",
    "Deposit (EGP)",
    "InstaPay Ref",
    "Admin Notes",
  ];

  const csvRows = rows.map((o) => {
    const itemsSummary = o.items
      .map((item) => {
        if (item.kind === "gift") {
          return `[GIFT] ${item.name}`;
        }
        if (item.kind === "bundle" && item.components?.length) {
          const detail = item.components.map((c) => `${c.slotLabel}: ${c.variantName}`).join("; ");
          return `${item.quantity}x ${item.name} (${detail})`;
        }
        return `${item.quantity}x ${item.name}${item.variantName ? ` - ${item.variantName}` : ""}`;
      })
      .join(" | ");

    return [
      o.number,
      new Date(o.createdAt).toISOString(),
      o.status,
      o.paymentMethod,
      o.paymentStatus,
      o.requiresWhatsappConfirmation ? "YES" : "NO",
      o.customerName,
      o.phone,
      o.altPhone ?? "",
      o.email ?? "",
      o.governorateName,
      o.city,
      o.address,
      o.notes ?? "",
      itemsSummary,
      o.subtotal,
      o.autoDiscount,
      o.promoCode ?? "",
      o.promoDiscount,
      o.shippingFee,
      o.total,
      o.depositAmount ?? "",
      o.instapayReference ?? "",
      o.adminNotes ?? "",
    ];
  });

  const csv = toCsv(headers, csvRows);
  const stamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="spotaya-orders-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
