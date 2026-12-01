import { after, NextResponse } from "next/server";
import { getStoreSettings } from "@/lib/catalog";
import { notifyNewOrder } from "@/lib/notifications";
import { placeOrder } from "@/lib/orders";
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from "@/lib/rate-limit";
import { checkoutSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit({
    key: `orders:create:${ip}`,
    limit: 10,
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

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const rawIdemKey = request.headers.get("idempotency-key")?.trim() || "";
  const idempotencyKey = /^[A-Za-z0-9._:-]{8,120}$/.test(rawIdemKey) ? rawIdemKey : null;

  try {
    const result = await placeOrder({
      ...parsed.data,
      idempotencyKey,
      source: "web",
    });

    if (!result.ok) {
      const statusMap = {
        empty_cart: 400,
        invalid_phone: 400,
        invalid_governorate: 400,
        promo_invalid: 409,
        cart_issues: 409,
        stock_conflict: 409,
        idempotency_conflict: 409,
        payment_method_disabled: 400,
        email_required: 400,
      } as const;

      return NextResponse.json(
        { error: result.reason, priced: result.priced ?? null },
        { status: statusMap[result.reason] },
      );
    }

    if (!result.idempotentReplay) {
      const settings = await getStoreSettings();
      after(async () => {
        await notifyNewOrder(result.order, result.items, settings);
      });
    }

    return NextResponse.json(
      {
        orderNumber: result.order.number,
        accessToken: result.order.accessToken,
        status: result.order.status,
        paymentMethod: result.order.paymentMethod,
        requiresWhatsappConfirmation: result.order.requiresWhatsappConfirmation,
        total: result.order.total,
      },
      { status: result.idempotentReplay ? 200 : 201 },
    );
  } catch (err) {
    console.error("[spotaya] Checkout order error:", err);
    return NextResponse.json(
      { error: "order_failed", message: "Could not complete your order. Please try again." },
      { status: 500 },
    );
  }
}
