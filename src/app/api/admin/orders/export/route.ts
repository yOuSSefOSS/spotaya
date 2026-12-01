import { NextResponse, type NextRequest } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { toCsv } from "@/lib/csv";
import { listOrdersForExport, type OrderWithItems } from "@/lib/orders";

function summarizeItems(o: OrderWithItems): string {
  return o.items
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
}

/** Computes net cash amount courier should collect on delivery (0 if prepaid, minus deposit if deposit_paid). */
function computeCodCollectionAmount(o: OrderWithItems): number {
  if (o.paymentStatus === "paid" || o.paymentStatus === "refunded") return 0;
  if (o.paymentStatus === "deposit_paid" && o.depositAmount && o.depositAmount > 0) {
    return Math.max(0, o.total - o.depositAmount);
  }
  return o.paymentMethod === "cod" ? o.total : 0;
}

export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const format = (sp.get("format") ?? "standard").toLowerCase();
  const rows = await listOrdersForExport({
    status: sp.get("status") ?? undefined,
    paymentMethod: sp.get("payment") ?? undefined,
    query: sp.get("q") ?? undefined,
  });

  const stamp = new Date().toISOString().slice(0, 10);
  let csv: string;
  let filename = `spotaya-orders-${stamp}.csv`;

  if (format === "bosta") {
    const headers = [
      "Customer Name",
      "Phone",
      "Secondary Phone",
      "City",
      "District / Area",
      "Address",
      "COD Amount",
      "Order Reference",
      "Package Description",
      "Allow To Open Package",
      "Notes",
    ];
    const csvRows = rows.map((o) => [
      o.customerName,
      o.phone,
      o.altPhone ?? "",
      o.governorateName,
      o.city,
      o.address,
      computeCodCollectionAmount(o),
      o.number,
      summarizeItems(o),
      "Yes",
      o.notes ?? "",
    ]);
    csv = toCsv(headers, csvRows);
    filename = `spotaya-bosta-${stamp}.csv`;
  } else if (format === "mylerz") {
    const headers = [
      "Reference Number",
      "Customer Name",
      "Mobile No",
      "Alt Mobile",
      "Governorate",
      "Zone / City",
      "Street Address",
      "COD Value",
      "Pieces",
      "Description",
      "Special Notes",
    ];
    const csvRows = rows.map((o) => {
      const pieces = Math.max(
        1,
        o.items.reduce((sum, item) => sum + item.quantity, 0),
      );
      return [
        o.number,
        o.customerName,
        o.phone,
        o.altPhone ?? "",
        o.governorateName,
        o.city,
        o.address,
        computeCodCollectionAmount(o),
        pieces,
        summarizeItems(o),
        o.notes ?? "",
      ];
    });
    csv = toCsv(headers, csvRows);
    filename = `spotaya-mylerz-${stamp}.csv`;
  } else {
    const headers = [
      "Order Number",
      "Date",
      "Source",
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
      "Net COD Due (EGP)",
      "InstaPay Ref",
      "Courier",
      "Tracking Number",
      "UTM Source",
      "UTM Medium",
      "UTM Campaign",
      "Admin Notes",
    ];

    const csvRows = rows.map((o) => [
      o.number,
      new Date(o.createdAt).toISOString(),
      o.source,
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
      summarizeItems(o),
      o.subtotal,
      o.autoDiscount,
      o.promoCode ?? "",
      o.promoDiscount,
      o.shippingFee,
      o.total,
      o.depositAmount ?? "",
      computeCodCollectionAmount(o),
      o.instapayReference ?? "",
      o.courierName ?? "",
      o.trackingNumber ?? "",
      o.utmSource ?? "",
      o.utmMedium ?? "",
      o.utmCampaign ?? "",
      o.adminNotes ?? "",
    ]);

    csv = toCsv(headers, csvRows);
  }

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
