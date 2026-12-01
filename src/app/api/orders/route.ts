import { NextResponse } from "next/server";
import { placeOrder } from "@/lib/orders";
import { checkoutSchema } from "@/lib/validation";

export async function POST(request: Request) {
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

  const result = await placeOrder(parsed.data);
  if (!result.ok) {
    const statusMap = {
      empty_cart: 400,
      invalid_phone: 400,
      invalid_governorate: 400,
      promo_invalid: 409,
      cart_issues: 409,
      stock_conflict: 409,
    } as const;

    return NextResponse.json(
      { error: result.reason, priced: result.priced ?? null },
      { status: statusMap[result.reason] },
    );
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
    { status: 201 },
  );
}
