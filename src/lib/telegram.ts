import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, type DB, type DBOrTx } from "@/db";
import { settings, type StoreSettings } from "@/db/schema";

/**
 * Linked Telegram chats live in their own row of the `settings` table (the store settings are row 1),
 * so saving store settings can never overwrite them and no migration is needed. This row is the only
 * thing the bot ever writes: products, orders and store settings are read-only to it.
 */
const TELEGRAM_SETTINGS_ID = 2;
const LINK_CODE_TTL_MS = 24 * 60 * 60 * 1000;

export type TelegramChat = { id: string; name: string; linkedAt: string };

export class TelegramError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getBotToken(): string | null {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() || null;
}

export async function callTelegram<T>(method: string, body: Record<string, unknown> = {}): Promise<T> {
  const token = getBotToken();
  if (!token) throw new TelegramError("TELEGRAM_BOT_TOKEN is not set", 0);

  let res: Response;
  try {
    res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // Never rethrow the original error: it can contain the URL, which includes the bot token.
    throw new TelegramError(`Could not reach Telegram (${method})`, 0);
  }

  const data = (await res.json().catch(() => null)) as
    | { ok: boolean; result?: T; description?: string }
    | null;
  if (!res.ok || !data?.ok) {
    throw new TelegramError(data?.description || `Telegram ${method} failed`, res.status);
  }
  return data.result as T;
}

/** The bot writes in Arabic: a right-to-left mark keeps lines that start with a Latin name or number aligned. */
function rtl(html: string): string {
  return html.replace(/^(?=.)/gm, "\u200F");
}

export async function sendTelegramMessage(chatId: string, html: string): Promise<void> {
  const send = () =>
    callTelegram("sendMessage", {
      chat_id: chatId,
      text: rtl(html),
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
    });
  try {
    await send();
  } catch (err) {
    // A 4xx (blocked bot, bad request) will not succeed on retry; network errors and 5xx might.
    if (err instanceof TelegramError && err.status >= 400 && err.status < 500) throw err;
    await send();
  }
}

/** Sends to every chat independently, so one blocked chat never stops the others. Returns the number delivered. */
export async function broadcastTelegram(chatIds: string[], html: string): Promise<number> {
  const results = await Promise.allSettled(chatIds.map((id) => sendTelegramMessage(id, html)));
  for (const result of results) {
    if (result.status === "rejected") {
      console.warn("[spotaya] Telegram message failed:", result.reason);
    }
  }
  return results.filter((r) => r.status === "fulfilled").length;
}

/* ---------------------------------- Secrets ---------------------------------- */

/** Both secrets derive from the bot token, so revoking it in BotFather also invalidates them. */
function deriveSecret(purpose: string): string {
  const token = getBotToken();
  if (!token) throw new TelegramError("TELEGRAM_BOT_TOKEN is not set", 0);
  return crypto.createHmac("sha256", token).update(`spotaya:${purpose}`).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export function getWebhookSecret(): string {
  return deriveSecret("webhook");
}

export function isValidWebhookSecret(candidate: string | null): boolean {
  return Boolean(candidate && getBotToken() && safeEqual(candidate, getWebhookSecret()));
}

/** Code for `t.me/<bot>?startgroup=<code>` and `?start=<code>` links. Telegram allows up to 64 characters of A-Z a-z 0-9 _ -. */
export function createLinkCode(now = Date.now()): string {
  const expires = Math.floor((now + LINK_CODE_TTL_MS) / 1000).toString(36);
  return `${expires}_${deriveSecret(`link:${expires}`).slice(0, 40)}`;
}

export function isValidLinkCode(code: string, now = Date.now()): boolean {
  const [expires, signature, ...rest] = code.split("_");
  if (!expires || !signature || rest.length > 0) return false;
  if (!safeEqual(signature, deriveSecret(`link:${expires}`).slice(0, 40))) return false;
  return parseInt(expires, 36) * 1000 > now;
}

/* -------------------------------- Linked chats -------------------------------- */

type TelegramRow = { telegramChats?: TelegramChat[] };

async function readChats(db: DBOrTx, lock = false): Promise<TelegramChat[]> {
  const query = db.select().from(settings).where(eq(settings.id, TELEGRAM_SETTINGS_ID)).limit(1);
  const [row] = lock ? await query.for("update") : await query;
  return (row?.data as TelegramRow | undefined)?.telegramChats ?? [];
}

export async function listLinkedChats(dbArg?: DB): Promise<TelegramChat[]> {
  return readChats(dbArg ?? (await getDb()));
}

async function updateChats(change: (chats: TelegramChat[]) => TelegramChat[], dbArg?: DB): Promise<void> {
  const db = dbArg ?? (await getDb());
  await db.transaction(async (tx) => {
    const toData = (telegramChats: TelegramChat[]) =>
      ({ telegramChats }) satisfies TelegramRow as unknown as StoreSettings;
    // Make sure the row exists so that the lock below serializes concurrent changes.
    await tx
      .insert(settings)
      .values({ id: TELEGRAM_SETTINGS_ID, data: toData([]) })
      .onConflictDoNothing();
    const next = change(await readChats(tx, true));
    await tx
      .update(settings)
      .set({ data: toData(next), updatedAt: new Date() })
      .where(eq(settings.id, TELEGRAM_SETTINGS_ID));
  });
}

export async function linkChat(id: string, name: string, dbArg?: DB): Promise<void> {
  await updateChats(
    (chats) => [...chats.filter((c) => c.id !== id), { id, name, linkedAt: new Date().toISOString() }],
    dbArg,
  );
}

/** Telegram gives a group a new ID when it becomes a supergroup; keep the alerts going there. */
export async function moveLinkedChat(oldId: string, newId: string, dbArg?: DB): Promise<void> {
  if (!(await listLinkedChats(dbArg)).some((c) => c.id === oldId)) return;
  await updateChats(
    (chats) => chats.filter((c) => c.id !== newId).map((c) => (c.id === oldId ? { ...c, id: newId } : c)),
    dbArg,
  );
}

export async function unlinkChat(id: string, dbArg?: DB): Promise<void> {
  await updateChats((chats) => chats.filter((c) => c.id !== id), dbArg);
}

function getEnvChatIds(): string[] {
  return (process.env.TELEGRAM_CHAT_ID ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

/** Every chat that receives order alerts and may use the bot: linked chats plus TELEGRAM_CHAT_ID. */
export async function getAlertChatIds(dbArg?: DB): Promise<string[]> {
  if (!getBotToken()) return [];
  const envIds = getEnvChatIds();
  try {
    const linked = await listLinkedChats(dbArg);
    return [...new Set([...envIds, ...linked.map((c) => c.id)])];
  } catch (err) {
    console.warn("[spotaya] Could not load linked Telegram chats:", err);
    return envIds;
  }
}
