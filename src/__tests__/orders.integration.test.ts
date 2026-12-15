import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPgliteHandle, type DB } from "@/db";
import {
  countLegacySeededArabicItems,
  LEGACY_ANNOUNCEMENT_AR,
  upgradeLegacyArabicCopy,
} from "@/db/arabic-copy-upgrade";
import { bundles, products, productVariants, promoCodes, settings } from "@/db/schema";
import { getAllProductsWithVariants, getBundles, getStoreSettings } from "@/lib/catalog";
import { SURPRISE_PICK_VARIANT_LABEL } from "@/lib/whatsapp-templates";
import {
  deleteOrderAdmin,
  getOrderById,
  getOrderByNumberAndToken,
  getOrderKpis,
  listOrdersPaginated,
  lookupOrderByNumberAndPhone,
  placeOrder,
  updateOrderAdmin,
} from "@/lib/orders";

describe("orders transactional integration (in-memory PGlite Postgres)", () => {
  let db: DB;
  let closeDb: (() => Promise<void>) | null = null;

  beforeAll(async () => {
    const handle = await createPgliteHandle("memory://", { seed: true });
    db = handle.db;
    closeDb = handle.close;
  });

  afterAll(async () => {
    if (closeDb) await closeDb();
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

  it("places a COD order at EGP 850 with 10% auto-discount AND direct COD (codDirectMax = 850)", async () => {
    const products = await getAllProductsWithVariants({ activeOnly: true }, db);
    const pro = products.find((p) => p.slug === "pro-trunk-chair")!;
    const forest = pro.variants.find((v) => v.name === "Forest Green")!;

    const res = await placeOrder(
      {
        items: [{ key: `p:${pro.id}:${forest.id}`, kind: "product", productId: pro.id, variantId: forest.id, quantity: 1 }],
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

    // 6-char unambiguous alphanumeric order number format
    expect(res.order.number).toMatch(/^SPT-\d{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
    expect(res.order.status).toBe("new");
    expect(res.order.requiresWhatsappConfirmation).toBe(false);
    expect(res.order.subtotal).toBe(850);
    expect(res.order.autoDiscount).toBe(85);
    expect(res.order.shippingFee).toBe(85);
    expect(res.order.total).toBe(850); // 850 - 85 + 85
    expect(res.order.autoDiscountThresholdSnapshot).toBe(700);
    expect(res.order.autoDiscountPercentSnapshot).toBe(10);
    expect(res.order.codDirectMaxSnapshot).toBe(850);
  });

  it("places a COD order strictly > 850 EGP with 10% auto-discount and status 'pending_whatsapp'", async () => {
    const products = await getAllProductsWithVariants({ activeOnly: true }, db);
    const everyday = products.find((p) => p.slug === "everyday-trunk-chair")!;
    const black = everyday.variants.find((v) => v.name === "Black")!;

    const res = await placeOrder(
      {
        items: [{ key: `p:${everyday.id}:${black.id}`, kind: "product", productId: everyday.id, variantId: black.id, quantity: 2 }],
        customerName: "Karim HighCOD",
        phone: "01199887766",
        governorateCode: "CAI",
        city: "New Cairo",
        address: "90th Street, Building 12",
        paymentMethod: "cod",
        locale: "en",
      },
      db,
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.order.status).toBe("pending_whatsapp");
    expect(res.order.requiresWhatsappConfirmation).toBe(true);
    expect(res.order.subtotal).toBe(900);
    expect(res.order.autoDiscount).toBe(90);
    expect(res.order.shippingFee).toBe(70);
    expect(res.order.total).toBe(880); // 900 - 90 + 70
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
    const leaf = everyday.variants.find((v) => v.pattern === "leaf")!;

    await db.update(productVariants).set({ stock: 0 }).where(eq(productVariants.id, leaf.id));

    const res = await placeOrder(
      {
        items: [{ key: `p:${everyday.id}:${leaf.id}`, kind: "product", productId: everyday.id, variantId: leaf.id, quantity: 1 }],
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
    await db.update(productVariants).set({ stock: leaf.stock }).where(eq(productVariants.id, leaf.id));
  });

  it("replays idempotent order submission without deducting stock twice", async () => {
    const products = await getAllProductsWithVariants({ activeOnly: true }, db);
    const table = products.find((p) => p.slug === "fold-flat-trunk-table")!;
    const variant = table.variants[0];
    const startStock = variant.stock;

    const payload = {
      items: [{ key: `p:${table.id}:${variant.id}`, kind: "product" as const, productId: table.id, variantId: variant.id, quantity: 1 }],
      customerName: "Nour Idempotent",
      phone: "01022223333",
      governorateCode: "CAI",
      city: "Dokki",
      address: "10 Tahrir St",
      paymentMethod: "cod" as const,
      locale: "en" as const,
      idempotencyKey: "idem-test-001",
    };

    const first = await placeOrder(payload, db);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.idempotentReplay).toBeFalsy();

    const second = await placeOrder(payload, db);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.idempotentReplay).toBe(true);
    expect(second.order.id).toBe(first.order.id);
    expect(second.order.number).toBe(first.order.number);

    // A different customer phone reusing the same Idempotency-Key must be rejected (never leak receipt/accessToken)
    const hijacked = await placeOrder(
      {
        ...payload,
        customerName: "Different Caller",
        phone: "01099998888",
      },
      db,
    );
    expect(hijacked.ok).toBe(false);
    if (!hijacked.ok) expect(hijacked.reason).toBe("idempotency_conflict");

    const [after] = await db.select().from(productVariants).where(eq(productVariants.id, variant.id));
    expect(after.stock).toBe(startStock - 1);
  });

  it("restores and re-claims promo usedCount & stock on cancel/un-cancel, and blocks invalid transitions", async () => {
    const products = await getAllProductsWithVariants({ activeOnly: true }, db);
    const everyday = products.find((p) => p.slug === "everyday-trunk-chair")!;
    const beige = everyday.variants.find((v) => v.name === "Beige")!;
    const startStock = beige.stock;

    await db.insert(promoCodes).values({
      code: "RECLAIM1",
      type: "fixed",
      value: 60,
      minSubtotal: 400,
      maxUses: 1,
    });

    const placed = await placeOrder(
      {
        items: [{ key: `p:${everyday.id}:${beige.id}`, kind: "product", productId: everyday.id, variantId: beige.id, quantity: 1 }],
        promoCode: "RECLAIM1",
        customerName: "Mona Promo",
        phone: "01033334444",
        governorateCode: "CAI",
        city: "Heliopolis",
        address: "44 Merghany St",
        paymentMethod: "cod",
        locale: "en",
      },
      db,
    );
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;

    const getUsed = async () =>
      (await db.select().from(promoCodes).where(eq(promoCodes.code, "RECLAIM1")))[0].usedCount;
    const getStock = async () =>
      (await db.select().from(productVariants).where(eq(productVariants.id, beige.id)))[0].stock;

    expect(await getUsed()).toBe(1);
    expect(await getStock()).toBe(startStock - 1);

    // Invalid direct jump new -> delivered is blocked
    const badJump = await updateOrderAdmin(placed.order.id, { status: "delivered" }, db);
    expect(badJump.ok).toBe(false);

    // Cancel restores stock + promo usedCount
    const cancelled = await updateOrderAdmin(placed.order.id, { status: "cancelled" }, db);
    expect(cancelled.ok).toBe(true);
    expect(await getUsed()).toBe(0);
    expect(await getStock()).toBe(startStock);

    // Un-cancel re-deducts stock + re-claims promo usedCount
    const reopened = await updateOrderAdmin(placed.order.id, { status: "confirmed" }, db);
    expect(reopened.ok).toBe(true);
    expect(await getUsed()).toBe(1);
    expect(await getStock()).toBe(startStock - 1);

    // Cancel again, let another order consume RECLAIM1, then reopening first order must fail cleanly
    await updateOrderAdmin(placed.order.id, { status: "cancelled" }, db);
    expect(await getUsed()).toBe(0);

    const competitor = await placeOrder(
      {
        items: [{ key: `p:${everyday.id}:${beige.id}`, kind: "product", productId: everyday.id, variantId: beige.id, quantity: 1 }],
        promoCode: "RECLAIM1",
        customerName: "Competitor",
        phone: "01044445555",
        governorateCode: "CAI",
        city: "Maadi",
        address: "1 Degla St",
        paymentMethod: "cod",
        locale: "en",
      },
      db,
    );
    expect(competitor.ok).toBe(true);
    expect(await getUsed()).toBe(1);

    const blockedReopen = await updateOrderAdmin(placed.order.id, { status: "confirmed" }, db);
    expect(blockedReopen.ok).toBe(false);
    // Stock and promo count stay consistent
    expect(await getUsed()).toBe(1);
    expect(await getStock()).toBe(startStock - 1);
  });

  it("supports optional restocking on returned orders and manual confirmed Instagram orders", async () => {
    const products = await getAllProductsWithVariants({ activeOnly: true }, db);
    const table = products.find((p) => p.slug === "fold-flat-trunk-table")!;
    const variant = table.variants[0];
    const beforeStock = variant.stock;

    const manual = await placeOrder(
      {
        items: [{ key: `p:${table.id}:${variant.id}`, kind: "product", productId: table.id, variantId: variant.id, quantity: 1 }],
        customerName: "IG Customer",
        phone: "01066667777",
        governorateCode: "CAI",
        city: "New Cairo",
        address: "5th Settlement",
        paymentMethod: "cod",
        locale: "ar",
        source: "instagram",
        markConfirmed: true,
        utmSource: "instagram",
        utmCampaign: "winter-drop",
      },
      db,
    );
    expect(manual.ok).toBe(true);
    if (!manual.ok) return;
    expect(manual.order.status).toBe("confirmed");
    expect(manual.order.source).toBe("instagram");
    expect(manual.order.utmCampaign).toBe("winter-drop");

    const ship = await updateOrderAdmin(
      manual.order.id,
      { status: "shipped", courierName: "Bosta", trackingNumber: "BST-9991" },
      db,
    );
    expect(ship.ok).toBe(true);
    const deliver = await updateOrderAdmin(manual.order.id, { status: "delivered" }, db);
    expect(deliver.ok).toBe(true);

    // Delivered -> confirmed must be blocked
    const invalidBack = await updateOrderAdmin(manual.order.id, { status: "confirmed" }, db);
    expect(invalidBack.ok).toBe(false);

    // Return WITH restockReturned = true restores stock
    const ret = await updateOrderAdmin(
      manual.order.id,
      { status: "returned", restockReturned: true },
      db,
    );
    expect(ret.ok).toBe(true);
    const [after] = await db.select().from(productVariants).where(eq(productVariants.id, variant.id));
    expect(after.stock).toBe(beforeStock);

    // Returned is terminal
    const afterTerminal = await updateOrderAdmin(manual.order.id, { status: "cancelled" }, db);
    expect(afterTerminal.ok).toBe(false);

    // SQL paginated query + search by tracking number + KPIs
    const foundByTracking = await listOrdersPaginated({ query: "BST-9991", page: 1, pageSize: 10 }, db);
    expect(foundByTracking.totalCount).toBe(1);
    expect(foundByTracking.orders[0].id).toBe(manual.order.id);

    const kpis = await getOrderKpis({}, db);
    expect(kpis.totalOrders).toBeGreaterThanOrEqual(5);
    expect(kpis.activeRevenue).toBeGreaterThan(0);
  });

  it("upgrades legacy codDirectMax = 700 to 850 during 0001_launch_hardening.sql migration", async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const client = new PGlite();
    try {
      const m0 = fs
        .readFileSync(path.join(process.cwd(), "drizzle", "0000_init.sql"), "utf8")
        .split("--> statement-breakpoint");
      for (const stmt of m0) {
        if (stmt.trim()) await client.exec(stmt);
      }

      await client.query(
        `INSERT INTO settings (id, data) VALUES (1, '{"codDirectMax":700,"autoDiscountThreshold":700}'::jsonb)`,
      );

      const m1 = fs
        .readFileSync(path.join(process.cwd(), "drizzle", "0001_launch_hardening.sql"), "utf8")
        .split("--> statement-breakpoint");
      for (const stmt of m1) {
        if (stmt.trim()) await client.exec(stmt);
      }

      const res = await client.query<{ data: { codDirectMax: number; autoDiscountThreshold: number } }>(
        `SELECT data FROM settings WHERE id = 1`,
      );
      expect(res.rows[0].data.codDirectMax).toBe(850);
      expect(res.rows[0].data.autoDiscountThreshold).toBe(700);
    } finally {
      await client.close();
    }
  });

  it("tags Surprise Me free game gifts as 'Surprise Pick' in DB and enforces payment method toggles", async () => {
    const [products, bundleList] = await Promise.all([
      getAllProductsWithVariants({ activeOnly: true, includeGiftOnly: true }, db),
      getBundles({ activeOnly: true }, db),
    ]);
    const everyday = products.find((p) => p.slug === "everyday-trunk-chair")!;
    const table = products.find((p) => p.slug === "fold-flat-trunk-table")!;
    const squadKit = bundleList.find((b) => b.slug === "squad-trunk-kit")!;

    const placed = await placeOrder(
      {
        items: [
          {
            key: "b:surprise",
            kind: "bundle",
            bundleId: squadKit.id,
            quantity: 1,
            selections: [
              { slotKey: "chair-1", productId: everyday.id, variantId: everyday.variants[0].id },
              { slotKey: "chair-2", productId: everyday.id, variantId: everyday.variants[0].id },
              { slotKey: "chair-3", productId: everyday.id, variantId: everyday.variants[1].id },
              { slotKey: "chair-4", productId: everyday.id, variantId: everyday.variants[1].id },
              { slotKey: "table", productId: table.id, variantId: table.variants[0].id },
            ],
          },
        ],
        freeGameProductId: null,
        customerName: "Salma Surprise",
        phone: "01077778888",
        governorateCode: "CAI",
        city: "Maadi",
        address: "7 Road 233",
        paymentMethod: "instapay",
        locale: "ar",
      },
      db,
    );

    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    const freeGameItem = placed.items.find(
      (i) => i.kind === "gift" && i.variantName === SURPRISE_PICK_VARIANT_LABEL,
    );
    expect(freeGameItem).toBeDefined();
    expect(freeGameItem?.variantId).toBeTruthy();

    // Disable COD in settings -> web COD checkout must be rejected with payment_method_disabled
    const currentSettings = await getStoreSettings(db);
    await db
      .update(settings)
      .set({ data: { ...currentSettings, codEnabled: false } })
      .where(eq(settings.id, 1));

    try {
      const blockedCod = await placeOrder(
        {
          items: [{ key: `p:${everyday.id}:${everyday.variants[0].id}`, kind: "product", productId: everyday.id, variantId: everyday.variants[0].id, quantity: 1 }],
          customerName: "Blocked COD",
          phone: "01088889999",
          governorateCode: "CAI",
          city: "Dokki",
          address: "20 Mossadak St",
          paymentMethod: "cod",
          locale: "en",
        },
        db,
      );
      expect(blockedCod.ok).toBe(false);
      if (!blockedCod.ok) expect(blockedCod.reason).toBe("payment_method_disabled");

      // Require email in settings -> web checkout without email must be rejected with email_required
      await db
        .update(settings)
        .set({ data: { ...currentSettings, checkoutRequireEmail: true } })
        .where(eq(settings.id, 1));

      const missingEmail = await placeOrder(
        {
          items: [{ key: `p:${everyday.id}:${everyday.variants[0].id}`, kind: "product", productId: everyday.id, variantId: everyday.variants[0].id, quantity: 1 }],
          customerName: "No Email",
          phone: "01088887777",
          governorateCode: "CAI",
          city: "Dokki",
          address: "20 Mossadak St",
          paymentMethod: "cod",
          locale: "en",
        },
        db,
      );
      expect(missingEmail.ok).toBe(false);
      if (!missingEmail.ok) expect(missingEmail.reason).toBe("email_required");

      const withEmail = await placeOrder(
        {
          items: [{ key: `p:${everyday.id}:${everyday.variants[0].id}`, kind: "product", productId: everyday.id, variantId: everyday.variants[0].id, quantity: 1 }],
          customerName: "Has Email",
          phone: "01088887777",
          email: "buyer@example.com",
          governorateCode: "CAI",
          city: "Dokki",
          address: "20 Mossadak St",
          paymentMethod: "cod",
          locale: "en",
        },
        db,
      );
      expect(withEmail.ok).toBe(true);
    } finally {
      await db.update(settings).set({ data: currentSettings }).where(eq(settings.id, 1));
    }
  });

  it("upgrades exact legacy seeded Arabic copy safely without overwriting custom edits", async () => {
    const [origProducts, origBundles, origSettings] = await Promise.all([
      db.select().from(products),
      db.select().from(bundles),
      getStoreSettings(db),
    ]);
    const talkCards = origProducts.find((p) => p.slug === "spot-talk-cards")!;
    const charades = origProducts.find((p) => p.slug === "charades-night")!;
    const cozyKit = origBundles.find((b) => b.slug === "winter-cozy-kit")!;

    try {
      // Simulate a live Supabase DB seeded from d34fb8f, plus one custom owner-edited tagline
      await db
        .update(products)
        .set({
          taglineAr: "أسئلة عميقة وروقان.",
          descriptionAr: "كروت أسئلة تخلي القعدة شغالة حتى بعد ما التسالي تخلص.",
        })
        .where(eq(products.id, talkCards.id));

      await db
        .update(products)
        .set({
          taglineAr: "وصف مخصص من صاحب البراند",
          descriptionAr: "كروت بانتومايم بطعم مصري لسهرات كلها ضحك.",
        })
        .where(eq(products.id, charades.id));

      await db
        .update(bundles)
        .set({ taglineAr: "2 بطانية هودي + علبة ألعاب كاملة." })
        .where(eq(bundles.id, cozyKit.id));

      await db
        .update(settings)
        .set({ data: { ...origSettings, announcementAr: LEGACY_ANNOUNCEMENT_AR } })
        .where(eq(settings.id, 1));

      const beforeCount = countLegacySeededArabicItems({
        products: await db.select().from(products),
        bundles: await db.select().from(bundles),
        announcementAr: (await getStoreSettings(db)).announcementAr,
      });
      expect(beforeCount).toBe(4);

      const summary = await upgradeLegacyArabicCopy(db);
      expect(summary).toEqual({
        updatedProducts: 2,
        updatedBundles: 1,
        updatedAnnouncement: true,
      });

      // Verify legacy strings upgraded AND custom owner tagline was preserved
      const [refreshedCharades] = await db.select().from(products).where(eq(products.id, charades.id));
      expect(refreshedCharades.taglineAr).toBe("وصف مخصص من صاحب البراند");
      expect(refreshedCharades.descriptionAr).not.toContain("بانتومايم");

      // Idempotent on second run
      const secondRun = await upgradeLegacyArabicCopy(db);
      expect(secondRun).toEqual({
        updatedProducts: 0,
        updatedBundles: 0,
        updatedAnnouncement: false,
      });
    } finally {
      await db
        .update(products)
        .set({ taglineAr: talkCards.taglineAr, descriptionAr: talkCards.descriptionAr })
        .where(eq(products.id, talkCards.id));
      await db
        .update(products)
        .set({ taglineAr: charades.taglineAr, descriptionAr: charades.descriptionAr })
        .where(eq(products.id, charades.id));
      await db
        .update(bundles)
        .set({ taglineAr: cozyKit.taglineAr })
        .where(eq(bundles.id, cozyKit.id));
      await db.update(settings).set({ data: origSettings }).where(eq(settings.id, 1));
    }
  });

  it("deletes orders transactionally, updating KPIs/revenue, restoring stock & promo usage without double-restoring cancelled orders", async () => {
    const products = await getAllProductsWithVariants({ activeOnly: true }, db);
    const everyday = products.find((p) => p.slug === "everyday-trunk-chair")!;
    const variant = everyday.variants[0];

    await db
      .insert(promoCodes)
      .values({
        code: "DELTEST50",
        type: "fixed",
        value: 50,
        minSubtotal: 400,
        maxUses: 5,
        usedCount: 0,
        active: true,
      })
      .onConflictDoNothing();

    const kpisBefore = await getOrderKpis({}, db);
    const stockBefore = (
      await db.select().from(productVariants).where(eq(productVariants.id, variant.id))
    )[0].stock;

    // 1. Place an active order with promo code -> verify KPIs, stock & promo change
    const placed1 = await placeOrder(
      {
        items: [{ key: "p:del1", kind: "product", productId: everyday.id, variantId: variant.id, quantity: 2 }],
        promoCode: "DELTEST50",
        customerName: "Delete Active Test",
        phone: "01055551111",
        governorateCode: "CAI",
        city: "Maadi",
        address: "10 Road 9",
        paymentMethod: "cod",
        locale: "en",
      },
      db,
    );
    expect(placed1.ok).toBe(true);
    if (!placed1.ok) return;

    const kpisDuring = await getOrderKpis({}, db);
    expect(kpisDuring.totalOrders).toBe(kpisBefore.totalOrders + 1);
    expect(kpisDuring.activeOrdersCount).toBe(kpisBefore.activeOrdersCount + 1);
    expect(kpisDuring.activeRevenue).toBe(kpisBefore.activeRevenue + placed1.order.total);
    expect(kpisDuring.pendingWhatsapp).toBe(kpisBefore.pendingWhatsapp + 1);

    const stockDuring = (
      await db.select().from(productVariants).where(eq(productVariants.id, variant.id))
    )[0].stock;
    expect(stockDuring).toBe(stockBefore - 2);

    // Delete active order -> KPIs, stock, and promo usage revert cleanly
    const del1 = await deleteOrderAdmin(placed1.order.id, undefined, db);
    expect(del1.ok).toBe(true);
    if (del1.ok) {
      expect(del1.restoredStock).toBe(true);
    }
    expect(await getOrderById(placed1.order.id, db)).toBeNull();

    const kpisAfter1 = await getOrderKpis({}, db);
    expect(kpisAfter1).toEqual(kpisBefore);
    const stockAfter1 = (
      await db.select().from(productVariants).where(eq(productVariants.id, variant.id))
    )[0].stock;
    expect(stockAfter1).toBe(stockBefore);
    const promoAfter1 = (
      await db.select().from(promoCodes).where(eq(promoCodes.code, "DELTEST50"))
    )[0];
    expect(promoAfter1.usedCount).toBe(0);

    // 2. Place a second order, cancel it first (which restores stock & promo), then delete it
    //    -> MUST NOT double-restore stock or double-decrement promo!
    const placed2 = await placeOrder(
      {
        items: [{ key: "p:del2", kind: "product", productId: everyday.id, variantId: variant.id, quantity: 1 }],
        promoCode: "DELTEST50",
        customerName: "Delete Cancelled Test",
        phone: "01055552222",
        governorateCode: "CAI",
        city: "Maadi",
        address: "11 Road 9",
        paymentMethod: "cod",
        locale: "en",
      },
      db,
    );
    expect(placed2.ok).toBe(true);
    if (!placed2.ok) return;

    const cancelled = await updateOrderAdmin(placed2.order.id, { status: "cancelled" }, db);
    expect(cancelled.ok).toBe(true);
    const stockAfterCancel = (
      await db.select().from(productVariants).where(eq(productVariants.id, variant.id))
    )[0].stock;
    expect(stockAfterCancel).toBe(stockBefore);

    const del2 = await deleteOrderAdmin(placed2.order.id, undefined, db);
    expect(del2.ok).toBe(true);
    if (del2.ok) {
      expect(del2.restoredStock).toBe(false);
      expect(del2.releasedPromo).toBe(false);
    }

    const stockAfterDel2 = (
      await db.select().from(productVariants).where(eq(productVariants.id, variant.id))
    )[0].stock;
    expect(stockAfterDel2).toBe(stockBefore);
    expect(await getOrderKpis({}, db)).toEqual(kpisBefore);

    // 3. Deleting a non-existent order returns notFound
    const missing = await deleteOrderAdmin(999999, undefined, db);
    expect(missing).toEqual({ ok: false, notFound: true, error: "Order not found" });
  });
});
