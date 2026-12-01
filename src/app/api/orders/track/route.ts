import { NextResponse } from "next/server";
import { getStoreSettings } from "@/lib/catalog";
import { lookupOrderByNumberAndPhone } from "@/lib/orders";
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from "@/lib/rate-limit";
import { trackOrderSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit({
    key: `orders:track:${ip}`,
    limit: 20,
    windowSeconds: 600,
  });
  if (!rl.ok) {
    return rateLimitExceededResponse(rl.resetAfterSeconds);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = trackOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const order = await lookupOrderByNumberAndPhone(parsed.data.number, parsed.data.phone);
  if (!order) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const storeSettings = await getStoreSettings();

  // Never expose accessToken or internal adminNotes via track endpoint.
  return NextResponse.json({
    order: {
      number: order.number,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      requiresWhatsappConfirmation: order.requiresWhatsappConfirmation,
      customerName: order.customerName,
      governorateName: order.governorateName,
      city: order.city,
      address: order.address,
      subtotal: order.subtotal,
      autoDiscount: order.autoDiscount,
      autoDiscountPercentSnapshot: order.autoDiscountPercentSnapshot,
      autoDiscountThresholdSnapshot: order.autoDiscountThresholdSnapshot,
      codDirectMaxSnapshot: order.codDirectMaxSnapshot,
      promoCode: order.promoCode,
      promoDiscount: order.promoDiscount,
      shippingFee: order.shippingFee,
      total: order.total,
      depositAmount: order.depositAmount,
      courierName: order.courierName,
      trackingNumber: order.trackingNumber,
      createdAt: order.createdAt,
      items: order.items,
    },
    settings: {
      whatsappNumber: storeSettings.whatsappNumber,
      instapayHandle: storeSettings.instapayHandle,
      instapayAccountName: storeSettings.instapayAccountName,
      codDirectMax: order.codDirectMaxSnapshot,
    },
  });
}
