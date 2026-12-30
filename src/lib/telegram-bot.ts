import type { DB } from "@/db";
import type { OrderStatus } from "@/db/schema";
import { computeFromDate, type DateRangeKey } from "./date-ranges";
import { formatDate, formatMoney } from "./format";
import { getOrderKpis, getTopSellers, listOrdersPaginated, type OrderWithItems } from "./orders";
import { getSiteUrl } from "./site";
import {
  callTelegram,
  escapeHtml,
  getAlertChatIds,
  getWebhookSecret,
  sendTelegramMessage,
} from "./telegram";

const COMMANDS = [
  { command: "today", description: "Today's orders and sales" },
  { command: "week", description: "Last 7 days" },
  { command: "month", description: "Last 30 days" },
  { command: "latest", description: "The 5 latest orders" },
  { command: "pending", description: "Orders waiting for you" },
];

const HELP = [
  "I'll message you here whenever a new order comes in. You can also ask me for:",
  ...COMMANDS.map((c) => `/${c.command} - ${c.description}`),
].join("\n");

const STATUS_LABELS: Record<OrderStatus, string> = {
  new: "New",
  pending_whatsapp: "Needs WhatsApp confirmation",
  awaiting_payment: "Awaiting InstaPay",
  confirmed: "Confirmed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};

const PENDING_STATUSES: OrderStatus[] = ["new", "pending_whatsapp", "awaiting_payment"];

export type TelegramUpdate = {
  message?: {
    text?: string;
    chat: { id: number };
  };
};

async function buildStats(title: string, range: DateRangeKey, db?: DB): Promise<string> {
  const from = computeFromDate(range);
  const kpis = await getOrderKpis({ from }, db);
  if (kpis.totalOrders === 0) return `📊 <b>${title}</b>\nNo orders yet.`;
  const top = await getTopSellers({ from }, db);

  return [
    `📊 <b>${title}</b>`,
    `Orders: <b>${kpis.totalOrders}</b> (${kpis.deliveredOrders} delivered)`,
    `Sales: <b>${formatMoney(kpis.activeRevenue, "en")}</b>`,
    `Average order: ${formatMoney(kpis.averageOrderValue, "en")}`,
    `Needs WhatsApp confirmation: ${kpis.pendingWhatsapp}`,
    `Awaiting InstaPay: ${kpis.awaitingInstapay}`,
    ...(top.length > 0
      ? ["", "<b>Best sellers</b>", ...top.map((t) => `${t.quantity}× ${escapeHtml(t.name)}`)]
      : []),
    "",
    "<i>Sales include shipping and leave out cancelled and returned orders.</i>",
  ].join("\n");
}

function formatOrderLine(order: OrderWithItems): string {
  const url = `${getSiteUrl()}/admin/orders/${order.id}`;
  return [
    `<a href="${escapeHtml(url)}">${escapeHtml(order.number)}</a> · <b>${formatMoney(order.total, "en")}</b>`,
    `${escapeHtml(order.customerName)}, ${escapeHtml(order.governorateName)} · ${formatDate(order.createdAt, "en")}`,
    STATUS_LABELS[order.status],
  ].join("\n");
}

async function buildLatest(db?: DB): Promise<string> {
  const { orders } = await listOrdersPaginated({ pageSize: 5 }, db);
  if (orders.length === 0) return "No orders yet.";
  return ["🧾 <b>Latest orders</b>", ...orders.map(formatOrderLine)].join("\n\n");
}

async function buildPending(db?: DB): Promise<string> {
  const limit = 5;
  const sections: string[] = [];
  for (const status of PENDING_STATUSES) {
    const { orders, totalCount } = await listOrdersPaginated({ status, pageSize: limit }, db);
    if (totalCount === 0) continue;
    sections.push(`⏳ <b>${STATUS_LABELS[status]}: ${totalCount}</b>`, ...orders.map(formatOrderLine));
    if (totalCount > limit) sections.push(`…and ${totalCount - limit} more in the admin.`);
  }
  return sections.length > 0 ? sections.join("\n\n") : "✅ Nothing is waiting for you.";
}

/** Handles one incoming bot message. Order data is only ever sent to chats listed in TELEGRAM_CHAT_ID. */
export async function handleTelegramUpdate(update: TelegramUpdate, db?: DB): Promise<void> {
  const message = update.message;
  const text = message?.text?.trim();
  if (!message || !text?.startsWith("/")) return;

  const chatId = String(message.chat.id);
  const [rawCommand] = text.split(/\s+/);
  // In groups Telegram sends "/today@botname".
  const command = rawCommand.slice(1).split("@")[0].toLowerCase();

  if (!getAlertChatIds().includes(chatId)) {
    if (command === "start") {
      await sendTelegramMessage(
        chatId,
        `This bot is private. To get order alerts here, send this chat ID to the store admin:\n<code>${chatId}</code>`,
      );
    }
    return;
  }

  switch (command) {
    case "today":
      return sendTelegramMessage(chatId, await buildStats("Today", "today", db));
    case "week":
      return sendTelegramMessage(chatId, await buildStats("Last 7 days", "7d", db));
    case "month":
      return sendTelegramMessage(chatId, await buildStats("Last 30 days", "30d", db));
    case "latest":
      return sendTelegramMessage(chatId, await buildLatest(db));
    case "pending":
      return sendTelegramMessage(chatId, await buildPending(db));
    default:
      return sendTelegramMessage(chatId, HELP);
  }
}

/** Points the bot at this site and publishes its command menu. Returns the bot's username. */
export async function setupTelegramBot(): Promise<string> {
  const siteUrl = getSiteUrl();
  if (!siteUrl.startsWith("https://")) {
    throw new Error("Telegram needs a public https address, so connect the bot from the live site.");
  }
  const me = await callTelegram<{ username: string }>("getMe");
  await callTelegram("setWebhook", {
    url: `${siteUrl}/api/telegram/webhook`,
    secret_token: getWebhookSecret(),
    allowed_updates: ["message"],
  });
  await callTelegram("setMyCommands", { commands: COMMANDS });
  return me.username;
}
