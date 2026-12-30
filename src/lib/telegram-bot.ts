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
  isValidLinkCode,
  linkChat,
  moveLinkedChat,
  sendTelegramMessage,
  unlinkChat,
} from "./telegram";

const COMMANDS = [
  { command: "today", description: "أوردرات ومبيعات النهارده" },
  { command: "week", description: "آخر 7 أيام" },
  { command: "month", description: "آخر 30 يوم" },
  { command: "latest", description: "آخر 5 أوردرات" },
  { command: "pending", description: "الأوردرات اللي مستنياك" },
  { command: "stop", description: "وقّف الإشعارات هنا" },
];

const HELP = [
  "هبعتلك هنا أول ما ييجي أوردر جديد. وتقدر كمان تطلب مني:",
  ...COMMANDS.map((c) => `${c.description}: /${c.command}`),
].join("\n");

const STATUS_LABELS: Record<OrderStatus, string> = {
  new: "جديد",
  pending_whatsapp: "محتاج تأكيد على واتساب",
  awaiting_payment: "مستني تحويل InstaPay",
  confirmed: "متأكد",
  shipped: "اتشحن",
  delivered: "اتسلّم",
  cancelled: "اتلغى",
  returned: "مرتجع",
};

const PENDING_STATUSES: OrderStatus[] = ["new", "pending_whatsapp", "awaiting_payment"];

export type TelegramUpdate = {
  message?: {
    text?: string;
    /** Sent once in the old group when Telegram turns it into a supergroup with a new ID. */
    migrate_to_chat_id?: number;
    chat: { id: number; type?: string; title?: string; first_name?: string; last_name?: string; username?: string };
  };
};

async function buildStats(title: string, range: DateRangeKey, db?: DB): Promise<string> {
  const from = computeFromDate(range);
  const kpis = await getOrderKpis({ from }, db);
  if (kpis.totalOrders === 0) return `📊 <b>${title}</b>\nلسه مفيش أوردرات.`;
  const top = await getTopSellers({ from }, db);

  return [
    `📊 <b>${title}</b>`,
    `عدد الأوردرات: <b>${kpis.totalOrders}</b> (اتسلّم منهم ${kpis.deliveredOrders})`,
    `المبيعات: <b>${formatMoney(kpis.activeRevenue, "ar")}</b>`,
    `متوسط الأوردر: ${formatMoney(kpis.averageOrderValue, "ar")}`,
    `محتاج تأكيد على واتساب: ${kpis.pendingWhatsapp}`,
    `مستني تحويل InstaPay: ${kpis.awaitingInstapay}`,
    ...(top.length > 0
      ? ["", "<b>الأكتر مبيعًا</b>", ...top.map((t) => `${t.quantity}× ${escapeHtml(t.name)}`)]
      : []),
    "",
    "<i>المبيعات شاملة الشحن، ومن غير الأوردرات الملغية والمرتجعة.</i>",
  ].join("\n");
}

function formatOrderLine(order: OrderWithItems): string {
  const url = `${getSiteUrl()}/admin/orders/${order.id}`;
  return [
    `<a href="${escapeHtml(url)}">${escapeHtml(order.number)}</a> · <b>${formatMoney(order.total, "ar")}</b>`,
    `${escapeHtml(order.customerName)}، ${escapeHtml(order.governorateName)} · ${formatDate(order.createdAt, "ar")}`,
    STATUS_LABELS[order.status],
  ].join("\n");
}

async function buildLatest(db?: DB): Promise<string> {
  const { orders } = await listOrdersPaginated({ pageSize: 5 }, db);
  if (orders.length === 0) return "لسه مفيش أوردرات.";
  return ["🧾 <b>آخر الأوردرات</b>", ...orders.map(formatOrderLine)].join("\n\n");
}

async function buildPending(db?: DB): Promise<string> {
  const limit = 5;
  const sections: string[] = [];
  for (const status of PENDING_STATUSES) {
    const { orders, totalCount } = await listOrdersPaginated({ status, pageSize: limit }, db);
    if (totalCount === 0) continue;
    sections.push(`⏳ <b>${STATUS_LABELS[status]}: ${totalCount}</b>`, ...orders.map(formatOrderLine));
    if (totalCount > limit) sections.push(`ولسه ${totalCount - limit} كمان في لوحة التحكم.`);
  }
  return sections.length > 0 ? sections.join("\n\n") : "✅ مفيش أوردرات مستنياك.";
}

/** Handles one incoming bot message. Order data is only ever sent to chats that were linked by an admin. */
export async function handleTelegramUpdate(update: TelegramUpdate, db?: DB): Promise<void> {
  const message = update.message;
  if (message?.migrate_to_chat_id) {
    await moveLinkedChat(String(message.chat.id), String(message.migrate_to_chat_id), db);
    return;
  }
  const text = message?.text?.trim();
  if (!message || !text?.startsWith("/")) return;

  const chatId = String(message.chat.id);
  const [rawCommand, argument = ""] = text.split(/\s+/);
  // In groups Telegram sends "/today@botname".
  const command = rawCommand.slice(1).split("@")[0].toLowerCase();

  if (command === "start" && argument && isValidLinkCode(argument)) {
    const { title, first_name, last_name, username } = message.chat;
    const name = title || [first_name, last_name].filter(Boolean).join(" ") || username || "Telegram chat";
    await linkChat(chatId, name.slice(0, 80), db);
    await sendTelegramMessage(chatId, `✅ <b>تم التوصيل.</b>\n${HELP}`);
    return;
  }

  const allowed = (await getAlertChatIds(db)).includes(chatId);
  if (!allowed) {
    if (command === "start") {
      await sendTelegramMessage(
        chatId,
        "البوت ده خاص. افتحه من لينك التوصيل اللي في لوحة تحكم المتجر. اللينك بيشتغل 24 ساعة، فلو قديم اطلب واحد جديد.",
      );
    }
    return;
  }

  switch (command) {
    case "today":
      return sendTelegramMessage(chatId, await buildStats("النهارده", "today", db));
    case "week":
      return sendTelegramMessage(chatId, await buildStats("آخر 7 أيام", "7d", db));
    case "month":
      return sendTelegramMessage(chatId, await buildStats("آخر 30 يوم", "30d", db));
    case "latest":
      return sendTelegramMessage(chatId, await buildLatest(db));
    case "pending":
      return sendTelegramMessage(chatId, await buildPending(db));
    case "stop":
      await unlinkChat(chatId, db);
      return sendTelegramMessage(
        chatId,
        "وقّفت الإشعارات هنا. عشان ترجّعها، افتح لينك توصيل جديد من لوحة تحكم المتجر.",
      );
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
