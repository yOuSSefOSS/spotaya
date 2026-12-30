import crypto from "node:crypto";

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

export async function sendTelegramMessage(chatId: string, html: string): Promise<void> {
  const send = () =>
    callTelegram("sendMessage", {
      chat_id: chatId,
      text: html,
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

/** Derived from the bot token, so revoking the token in BotFather also invalidates it. */
export function getWebhookSecret(): string {
  const token = getBotToken();
  if (!token) throw new TelegramError("TELEGRAM_BOT_TOKEN is not set", 0);
  return crypto.createHmac("sha256", token).update("spotaya:webhook").digest("hex");
}

export function isValidWebhookSecret(candidate: string | null): boolean {
  if (!candidate || !getBotToken()) return false;
  const given = Buffer.from(candidate);
  const expected = Buffer.from(getWebhookSecret());
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/**
 * Chats that receive order alerts and may use the bot, from TELEGRAM_CHAT_ID (comma-separated).
 * Kept in the environment on purpose: the bot must never write to the store database.
 */
export function getAlertChatIds(): string[] {
  if (!getBotToken()) return [];
  const ids = (process.env.TELEGRAM_CHAT_ID ?? "").split(",").map((id) => id.trim());
  return [...new Set(ids.filter(Boolean))];
}
