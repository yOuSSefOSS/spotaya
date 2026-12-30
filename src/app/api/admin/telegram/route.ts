import { NextResponse } from "next/server";
import { z } from "zod";
import { guardAdminMutation } from "@/lib/admin-auth";
import {
  broadcastTelegram,
  createLinkCode,
  getAlertChatIds,
  getBotToken,
  listLinkedChats,
  unlinkChat,
} from "@/lib/telegram";
import { setupTelegramBot } from "@/lib/telegram-bot";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("connect") }),
  z.object({ action: z.literal("test") }),
  z.object({ action: z.literal("remove"), chatId: z.string().min(1).max(40) }),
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
        const code = createLinkCode();
        return NextResponse.json({
          groupLink: `https://t.me/${username}?startgroup=${code}`,
          chatLink: `https://t.me/${username}?start=${code}`,
        });
      }
      case "test": {
        const chatIds = await getAlertChatIds();
        const delivered = await broadcastTelegram(
          chatIds,
          "👋 This is a test from the store admin. New orders will show up here.",
        );
        return NextResponse.json({ delivered, total: chatIds.length });
      }
      case "remove":
        await unlinkChat(parsed.data.chatId);
        return NextResponse.json({ chats: await listLinkedChats() });
    }
  } catch (err) {
    console.error("[spotaya] Telegram admin action failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Telegram request failed." },
      { status: 502 },
    );
  }
}
