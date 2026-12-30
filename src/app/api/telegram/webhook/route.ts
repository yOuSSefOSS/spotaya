import { NextResponse } from "next/server";
import { isValidWebhookSecret } from "@/lib/telegram";
import { handleTelegramUpdate, type TelegramUpdate } from "@/lib/telegram-bot";

/** Receives messages sent to the bot. Only Telegram knows the secret set in `setupTelegramBot()`. */
export async function POST(request: Request) {
  if (!isValidWebhookSecret(request.headers.get("x-telegram-bot-api-secret-token"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    await handleTelegramUpdate((await request.json()) as TelegramUpdate);
  } catch (err) {
    // Still answer 200: Telegram would otherwise resend the same message over and over.
    console.error("[spotaya] Telegram update failed:", err);
  }
  return NextResponse.json({ ok: true });
}
