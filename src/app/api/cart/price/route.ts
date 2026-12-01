import { NextResponse } from "next/server";
import { loadPricingContext } from "@/lib/catalog";
import { priceCart } from "@/lib/pricing";
import { priceCartSchema } from "@/lib/validation";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = priceCartSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid cart payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const ctx = await loadPricingContext({
    promoCode: parsed.data.promoCode,
    governorateCode: parsed.data.governorateCode,
  });

  const priced = priceCart(
    {
      items: parsed.data.items,
      promoCode: parsed.data.promoCode,
      freeGameProductId: parsed.data.freeGameProductId,
    },
    ctx,
  );

  return NextResponse.json(priced);
}
