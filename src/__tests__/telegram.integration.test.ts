import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteHandle, type DB } from "@/db";
import * as schema from "@/db/schema";
import { settings, type Order } from "@/db/schema";
import { getAllProductsWithVariants, getStoreSettings } from "@/lib/catalog";
import { notifyNewOrder } from "@/lib/notifications";
import { getOrderById, placeOrder, updateOrderAdmin } from "@/lib/orders";
import {
  createLinkCode,
  getAlertChatIds,
  getWebhookSecret,
  isValidLinkCode,
  isValidWebhookSecret,
  linkChat,
  listLinkedChats,
  unlinkChat,
} from "@/lib/telegram";
import { handleTelegramUpdate, setupTelegramBot } from "@/lib/telegram-bot";

type Call = { method: string; body: Record<string, unknown> };

describe("telegram bot", () => {
  let db: DB;
  let close: () => Promise<void>;
  let calls: Call[];
  let respond: (call: Call) => Response;

  const say = (id: number, text: string) =>
    handleTelegramUpdate({ message: { text, chat: { id, first_name: "Mona" } } }, db);
  const sent = () => calls.filter((c) => c.method === "sendMessage");
  const lastText = () => String(sent().at(-1)?.body.text);

  async function order(customerName: string, quantity = 1): Promise<Order> {
    const products = await getAllProductsWithVariants({ activeOnly: true }, db);
    const chair = products.find((p) => p.slug === "everyday-trunk-chair")!;
    const variant = chair.variants.find((v) => v.stock >= quantity)!;
    const res = await placeOrder(
      {
        items: [{ key: "a", kind: "product", productId: chair.id, variantId: variant.id, quantity }],
        customerName,
        phone: "01012345678",
        governorateCode: "CAI",
        city: "Maadi",
        address: "12 Road 9",
        paymentMethod: "cod",
        locale: "en",
      },
      db,
    );
    if (!res.ok) throw new Error(res.reason);
    return res.order;
  }

  beforeAll(async () => {
    const handle = await createPgliteHandle("memory://", { seed: true });
    db = handle.db;
    close = handle.close;
  });
  afterAll(() => close());

  beforeEach(() => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:test");
    vi.stubEnv("TELEGRAM_CHAT_ID", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.example");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    calls = [];
    respond = ({ method }) =>
      Response.json({ ok: true, result: method === "getMe" ? { username: "test_bot" } : true });
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const call = { method: url.split("/").at(-1)!, body: JSON.parse(String(init.body)) };
      calls.push(call);
      return respond(call);
    });
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    for (const chat of await listLinkedChats(db)) await unlinkChat(chat.id, db);
  });

  it("accepts only fresh, untampered link codes and the exact webhook secret", () => {
    const code = createLinkCode();
    expect(code).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    expect(isValidLinkCode(code)).toBe(true);
    expect(isValidLinkCode(code, Date.now() + 25 * 60 * 60 * 1000)).toBe(false);
    expect(isValidLinkCode(`z${code}`)).toBe(false);
    expect(isValidLinkCode("nope")).toBe(false);

    expect(isValidWebhookSecret(getWebhookSecret())).toBe(true);
    expect(isValidWebhookSecret("wrong")).toBe(false);
    expect(isValidWebhookSecret(null)).toBe(false);
    const secret = getWebhookSecret();
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    expect(isValidWebhookSecret(secret)).toBe(false);
  });

  it("never gives order data to a chat that is not linked", async () => {
    await order("Secret Customer");
    for (const text of ["/today", "/latest", "/pending", "/start", "/start bad_code"]) await say(1, text);
    expect(sent()).toHaveLength(2); // only the two /start replies
    expect(JSON.stringify(sent())).not.toContain("Secret Customer");
    expect(await listLinkedChats(db)).toEqual([]);
  });

  it("links with a valid code, keeps store settings intact, and unlinks with /stop", async () => {
    const before = await getStoreSettings(db);
    await say(7, `/start ${createLinkCode()}`);
    await say(7, `/start ${createLinkCode()}`);
    expect((await listLinkedChats(db)).map((c) => [c.id, c.name])).toEqual([["7", "Mona"]]);
    expect(await getStoreSettings(db)).toEqual(before);
    const [storeRow] = await db.select().from(settings).where(eq(settings.id, 1));
    expect(storeRow.data).not.toHaveProperty("telegramChats");

    await say(7, "/stop");
    expect(await listLinkedChats(db)).toEqual([]);
  });

  it("connects a group, follows it to its new ID, and changes nothing else in the database", async () => {
    await order("Existing Customer");
    const snapshot = async () => ({
      products: await db.select().from(schema.products).orderBy(schema.products.id),
      variants: await db.select().from(schema.productVariants).orderBy(schema.productVariants.id),
      bundles: await db.select().from(schema.bundles).orderBy(schema.bundles.id),
      promoCodes: await db.select().from(schema.promoCodes).orderBy(schema.promoCodes.id),
      governorates: await db.select().from(schema.governorates).orderBy(schema.governorates.id),
      orders: await db.select().from(schema.orders).orderBy(schema.orders.id),
      orderItems: await db.select().from(schema.orderItems).orderBy(schema.orderItems.id),
      storeSettings: await db.select().from(settings).where(eq(settings.id, 1)),
    });
    const before = await snapshot();
    expect(before.orders.length).toBeGreaterThan(0);

    const group = (message: object, id = -500) =>
      handleTelegramUpdate({ message: { chat: { id, title: "Spotaya team" }, ...message } }, db);
    await group({ text: `/start@spotaya_tracker_bot ${createLinkCode()}` });
    expect((await listLinkedChats(db)).map((c) => [c.id, c.name])).toEqual([["-500", "Spotaya team"]]);
    await group({ migrate_to_chat_id: -100500 });
    expect(await getAlertChatIds(db)).toEqual(["-100500"]);
    await group({ migrate_to_chat_id: -7 }, -999); // a group that was never connected
    expect(await getAlertChatIds(db)).toEqual(["-100500"]);
    for (const text of ["/today", "/week", "/month", "/latest", "/pending", "/stop"]) {
      await group({ text }, -100500);
    }
    expect(await listLinkedChats(db)).toEqual([]);
    expect(await snapshot()).toEqual(before);
  });

  it("reports sales without cancelled orders, plus latest and pending lists", async () => {
    await linkChat("7", "Mona", db);
    await order("Big <b>Buyer</b>", 1);
    const cancelled = await order("Changed Mind", 1);
    await say(7, "/today");
    const before = lastText();
    await updateOrderAdmin(cancelled.id, { status: "cancelled" }, db);
    await say(7, "/today@spotaya_tracker_bot");
    const after = lastText();
    const sales = (text: string) => Number(/المبيعات: <b>([\d,]+) ج\.م/.exec(text)![1].replace(",", ""));
    expect(sales(before) - sales(after)).toBe(cancelled.total);
    expect(after).toContain("Everyday Trunk Chair");

    await say(7, "/latest");
    expect(lastText()).toContain("Big &lt;b&gt;Buyer&lt;/b&gt;");
    expect(lastText()).toContain("https://shop.example/admin/orders/");
    await say(7, "/pending");
    expect(lastText()).not.toContain("Changed Mind");
  });

  it("alerts every chat, even when one has blocked the bot", async () => {
    vi.stubEnv("TELEGRAM_CHAT_ID", "8, 9");
    expect(await getAlertChatIds(db)).toEqual(["8", "9"]);
    respond = ({ body }) =>
      body.chat_id === "8"
        ? Response.json({ ok: false, description: "Forbidden: bot was blocked" }, { status: 403 })
        : Response.json({ ok: true, result: true });

    // notifyNewOrder reads linked chats through getDb(): keep that database in memory too.
    vi.stubEnv("PGLITE_DIR", "memory://");
    const placed = await order("Alert Me");
    const full = (await getOrderById(placed.id, db))!;
    await notifyNewOrder(placed, full.items, await getStoreSettings(db));
    expect(sent().map((c) => c.body.chat_id).sort()).toEqual(["8", "9"]);
    expect(lastText()).toContain(placed.number);
    expect(lastText()).toContain("Alert Me");
    // Arabic wording, with every non-empty line marked right-to-left.
    expect(lastText()).toContain("أوردر جديد");
    expect(lastText().replace(/href="[^"]*"/g, "")).not.toMatch(/Total|Items|Shipping/);
    expect(lastText().split("\n").filter(Boolean).every((l) => l.startsWith("\u200F"))).toBe(true);
  });

  it("retries once when Telegram is briefly down", async () => {
    await linkChat("7", "Mona", db);
    let attempts = 0;
    respond = () =>
      ++attempts === 1
        ? Response.json({ ok: false }, { status: 502 })
        : Response.json({ ok: true, result: true });
    await say(7, "/help");
    expect(attempts).toBe(2);
  });

  it("registers the webhook with its secret, and refuses a non-https site", async () => {
    expect(await setupTelegramBot()).toBe("test_bot");
    expect(calls.find((c) => c.method === "setWebhook")?.body).toMatchObject({
      url: "https://shop.example/api/telegram/webhook",
      secret_token: getWebhookSecret(),
    });
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    await expect(setupTelegramBot()).rejects.toThrow("https");
  });
});
