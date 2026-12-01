import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type DB } from "@/db";
import { productVariants, promoCodes } from "@/db/schema";
import { getAllProductsWithVariants, getBundles } from "@/lib/catalog";
import {
  getOrderByNumberAndToken,
  lookupOrderByNumberAndPhone,
  placeOrder,
  updateOrderAdmin,
} from "@/lib/orders";

describe("orders transactional integration (in-memory PGlite Postgres)", () => {
  let db: DB;

  beforeAll(async () => {
    db = await createPgliteDb("memory://", { seed: true });
  });

  it("places a direct COD order <= 700 EGP with status 'new' and decrements stock", async () => {
    const products = await getAllProductsWithVariants({ activeOnly: true }, db);
    const everyday = products.find((p) => p.slug === "everyday-trunk-chair")!;
    const beige = everyday.variants.find((v) => v.name === "Beige")!;
    const startStock = beige.stock;

    const res = await placeOrder(
      {
        items: [{ key: `p:${everyday.id}:${beige.id}`, kind: "product", productId: everyday.id, variantId: beige.id, quantity: 1 }],
        customerName: "Youssef Tester",
        phone: "+20 101 234 5678",
        governorateCode: "CAI",
        city: "Maadi",
        address: "12 Road 9, Apt 4",
        paymentMethod: "cod",
        locale: "en",
      },
      db,
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.order.status).toBe("new");
    expect(res.order.requiresWhatsappConfirmation).toBe(false);
    expect(res.order.phone).toBe("01012345678");
    expect(res.order.subtotal).toBe(450);
    expect(res.order.autoDiscount).toBe(0);
    expect(res.order.shippingFee).toBe(70);
    expect(res.order.total).toBe(520);

    const [afterVar] = await db.select().from(productVariants).where(eq(productVariants.id, beige.id));
    expect(afterVar.stock).toBe(startStock - 1);

    // Guest lookup with Arabic-Indic digits succeeds; wrong phone fails
    const tracked = await lookupOrderByNumberAndPhone(res.order.number, "٠١٠١٢٣٤٥٦٧٨", db);
    expect(tracked?.number).toBe(res.order.number);
    const wrongPhone = await lookupOrderByNumberAndPhone(res.order.number, "01099999999", db);
    expect(wrongPhone).toBeNull();

    // Token lookup enforces exact token
    const viaToken = await getOrderByNumberAndToken(res.order.number, res.order.accessToken, db);
    expect(viaToken?.id).toBe(res.order.id);
    const badToken = await getOrderByNumberAndToken(res.order.number, "wrong-token", db);
    expect(badToken).toBeNull();
  });

  it("places a COD order > 700 EGP with 10% auto-discount and status 'pending_whatsapp'", async () => {
    const products = await getAllProductsWithVariants({ activeOnly: true }, db);
    const pro = products.find((p) => p.slug === "pro-trunk-chair")!;
    const leaf = pro.variants.find((v) => v.pattern === "leaf")!;

    const res = await placeOrder(
      {
        items: [{ key: `p:${pro.id}:${leaf.id}`, kind: "product", productId: pro.id, variantId: leaf.id, quantity: 1 }],
        customerName: "Salma Pro",
        phone: "01122334455",
        governorateCode: "ALX",
        city: "Smouha",
        address: "55 Victor Emmanuel St",
        paymentMethod: "cod",
        locale: "ar",
      },
      db,
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.order.status).toBe("pending_whatsapp");
    expect(res.order.requiresWhatsappConfirmation).toBe(true);
    expect(res.order.subtotal).toBe(850);
    expect(res.order.autoDiscount).toBe(85);
    expect(res.order.shippingFee).toBe(85);
    expect(res.order.total).toBe(850); // 850 - 85 + 85
  });

  it("places an InstaPay Squad Trunk Kit order, deducts all bundle + gift stocks, and restores them on cancel", async () => {
    const [products, bundleList] = await Promise.all([
      getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true }, db),
      getBundles({ activeOnly: true }, db),
    ]);
    const everyday = products.find((p) => p.slug === "everyday-trunk-chair")!;
    const table = products.find((p) => p.slug === "fold-flat-trunk-table")!;
    const game = products.find((p) => p.slug === "most-likely-to")!;
    const organizer = products.find((p) => p.slug === "trunk-organizer-box")!;
    const squadKit = bundleList.find((b) => b.slug === "squad-trunk-kit")!;

    const chairBeige = everyday.variants[0];
    const chairNavy = everyday.variants[1];
    const tableVar = table.variants[0];
    const gameVar = game.variants[0];
    const orgVar = organizer.variants[0];

    const res = await placeOrder(
      {
        items: [
          {
            key: "b:squad",
            kind: "bundle",
            bundleId: squadKit.id,
            quantity: 1,
            selections: [
              { slotKey: "chair-1", productId: everyday.id, variantId: chairBeige.id },
              { slotKey: "chair-2", productId: everyday.id, variantId: chairBeige.id },
              { slotKey: "chair-3", productId: everyday.id, variantId: chairNavy.id },
              { slotKey: "chair-4", productId: everyday.id, variantId: chairNavy.id },
              { slotKey: "table", productId: table.id, variantId: tableVar.id },
            ],
          },
        ],
        freeGameProductId: game.id,
        customerName: "Omar Squad",
        phone: "01234567890",
        governorateCode: "GIZ",
        city: "Sheikh Zayed",
        address: "Beverly Hills Compound, Villa 10",
        paymentMethod: "instapay",
        locale: "en",
      },
      db,
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.order.status).toBe("awaiting_payment");
    expect(res.order.requiresWhatsappConfirmation).toBe(false);
    expect(res.items.filter((i) => i.kind === "gift")).toHaveLength(2);
    expect(res.items.some((i) => i.kind === "gift" && i.productId === game.id)).toBe(true);
    expect(res.items.some((i) => i.kind === "gift" && i.productId === organizer.id)).toBe(true);

    const stockOf = async (vid: number) =>
      (await db.select().from(productVariants).where(eq(productVariants.id, vid)))[0].stock;

    expect(await stockOf(chairBeige.id)).toBe(chairBeige.stock - 2);
    expect(await stockOf(chairNavy.id)).toBe(chairNavy.stock - 2);
    expect(await stockOf(tableVar.id)).toBe(tableVar.stock - 1);
    expect(await stockOf(gameVar.id)).toBe(gameVar.stock - 1);
    expect(await stockOf(orgVar.id)).toBe(orgVar.stock - 1);

    // Cancel order from Admin -> all 5 variant stocks must be restored cleanly!
    const cancelled = await updateOrderAdmin(res.order.id, { status: "cancelled" }, db);
    expect(cancelled.ok).toBe(true);

    expect(await stockOf(chairBeige.id)).toBe(chairBeige.stock);
    expect(await stockOf(chairNavy.id)).toBe(chairNavy.stock);
    expect(await stockOf(tableVar.id)).toBe(tableVar.stock);
    expect(await stockOf(gameVar.id)).toBe(gameVar.stock);
    expect(await stockOf(orgVar.id)).toBe(orgVar.stock);
  });

  it("rejects inactive Upper Egypt governorates and enforces promo maxUses", async () => {
    const products = await getAllProductsWithVariants({ activeOnly: true }, db);
    const everyday = products.find((p) => p.slug === "everyday-trunk-chair")!;
    const beige = everyday.variants[0];

    const badGov = await placeOrder(
      {
        items: [{ key: `p:${everyday.id}:${beige.id}`, kind: "product", productId: everyday.id, variantId: beige.id, quantity: 1 }],
        customerName: "Ali",
        phone: "01555555555",
        governorateCode: "LUX",
        city: "Luxor",
        address: "Corniche St 1",
        paymentMethod: "cod",
        locale: "en",
      },
      db,
    );
    expect(badGov.ok).toBe(false);
    if (!badGov.ok) expect(badGov.reason).toBe("invalid_governorate");

    // Create a single-use promo code
    await db.insert(promoCodes).values({
      code: "ONCE100",
      type: "fixed",
      value: 100,
      minSubtotal: 400,
      maxUses: 1,
    });

    const first = await placeOrder(
      {
        items: [{ key: `p:${everyday.id}:${beige.id}`, kind: "product", productId: everyday.id, variantId: beige.id, quantity: 1 }],
        promoCode: "ONCE100",
        customerName: "First",
        phone: "01011112222",
        governorateCode: "CAI",
        city: "Nasr City",
        address: "Abbas El Akkad 20",
        paymentMethod: "cod",
        locale: "en",
      },
      db,
    );
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.order.promoCode).toBe("ONCE100");
      expect(first.order.promoDiscount).toBe(100);
    }

    const second = await placeOrder(
      {
        items: [{ key: `p:${everyday.id}:${beige.id}`, kind: "product", productId: everyday.id, variantId: beige.id, quantity: 1 }],
        promoCode: "ONCE100",
        customerName: "Second",
        phone: "01011112222",
        governorateCode: "CAI",
        city: "Nasr City",
        address: "Abbas El Akkad 20",
        paymentMethod: "cod",
        locale: "en",
      },
      db,
    );
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.reason).toBe("promo_invalid");
  });

  it("returns cart_issues (not empty_cart) when the sole cart item is out of stock", async () => {
    const products = await getAllProductsWithVariants({ activeOnly: true }, db);
    const everyday = products.find((p) => p.slug === "everyday-trunk-chair")!;
    const forest = everyday.variants.find((v) => v.name === "Forest Green")!;

    await db.update(productVariants).set({ stock: 0 }).where(eq(productVariants.id, forest.id));

    const res = await placeOrder(
      {
        items: [{ key: `p:${everyday.id}:${forest.id}`, kind: "product", productId: everyday.id, variantId: forest.id, quantity: 1 }],
        customerName: "Late Buyer",
        phone: "01055556666",
        governorateCode: "CAI",
        city: "Zamalek",
        address: "15 Brazil Street",
        paymentMethod: "cod",
        locale: "en",
      },
      db,
    );

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("cart_issues");
      expect(res.priced?.lines[0]?.issue?.code).toBe("out_of_stock");
    }

    // Restore stock for cleanliness
    await db.update(productVariants).set({ stock: forest.stock }).where(eq(productVariants.id, forest.id));
  });
});
