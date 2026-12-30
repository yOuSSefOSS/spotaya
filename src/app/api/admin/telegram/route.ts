import { NextResponse } from "next/server";
import { z } from "zod";
import { guardAdminMutation } from "@/lib/admin-auth";
import { broadcastTelegram, getAlertChatIds, getBotToken } from "@/lib/telegram";
import { setupTelegramBot } from "@/lib/telegram-bot";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("connect") }),
  z.object({ action: z.literal("test") }),
]);

export async function POST(request: Request) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (!getBotToken()) {
    return NextResponse.json({ error: "TELEGRAM_BOT_TOKEN is not set yet." }, { status: 400 });
  }

  try {
    switch (parsed.data.action) {
      case "connect": {
        const username = await setupTelegramBot();
        return NextResponse.json({ link: `https://t.me/${username}` });
      }
      case "test": {
        const chatIds = getAlertChatIds();
        const delivered = await broadcastTelegram(
          chatIds,
          "👋 This is a test from the store admin. New orders will show up here.",
        );
        return NextResponse.json({ delivered, total: chatIds.length });
      }
    }
  } catch (err) {
    console.error("[spotaya] Telegram admin action failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Telegram request failed." },
      { status: 502 },
    );
  }
}
