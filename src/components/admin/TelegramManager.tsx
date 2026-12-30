"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDate } from "@/lib/format";
import type { TelegramChat } from "@/lib/telegram";

type Links = { groupLink: string; chatLink: string };
type ActionResult = Partial<Links> & { delivered?: number; total?: number; error?: string };

const PRIMARY_BUTTON =
  "glare-btn rounded-full bg-pine px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark disabled:opacity-60";
const SECONDARY_BUTTON =
  "rounded-full border border-line bg-canvas px-4 py-2 text-xs font-bold text-ink hover:border-pine disabled:opacity-60";

export function TelegramManager({ configured, chats }: { configured: boolean; chats: TelegramChat[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState<Links | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async (body: Record<string, string>): Promise<ActionResult | null> => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as ActionResult;
      if (!res.ok) {
        setFeedback({ ok: false, text: data.error || "Something went wrong. Please try again." });
        return null;
      }
      return data;
    } catch {
      setFeedback({ ok: false, text: "Could not reach the server. Please try again." });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const connect = async () => {
    const data = await run({ action: "connect" });
    if (data?.groupLink && data.chatLink) setLinks({ groupLink: data.groupLink, chatLink: data.chatLink });
  };

  const sendTest = async () => {
    const data = await run({ action: "test" });
    if (!data) return;
    const { delivered = 0, total = 0 } = data;
    setFeedback(
      total === 0
        ? { ok: false, text: "No groups or chats are connected yet." }
        : { ok: delivered === total, text: `Test delivered to ${delivered} of ${total}.` },
    );
  };

  const remove = async (chatId: string) => {
    if (await run({ action: "remove", chatId })) router.refresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">Telegram Bot</h1>
        <p className="text-sm text-ink-muted mt-0.5">
          Get a message for every new order, and ask the bot for today&apos;s sales.
        </p>
      </div>

      {feedback && (
        <p
          role="status"
          className={`rounded-2xl border px-4 py-3 text-sm font-bold ${
            feedback.ok
              ? "border-pine/40 bg-pine/10 text-pine-text"
              : "border-red-500/40 bg-red-500/10 text-red-500"
          }`}
        >
          {feedback.text}
        </p>
      )}

      {!configured ? (
        <section className="surface-card rounded-3xl p-5 text-sm text-ink">
          The bot token is missing. Add <code>TELEGRAM_BOT_TOKEN</code> in Vercel for Production, then redeploy
          the site.
        </section>
      ) : (
        <>
          <section className="surface-card rounded-3xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-ink">Connect Telegram</h2>
              <p className="text-sm text-ink-muted mt-1">
                Add the bot to a group and it starts sending new orders there. Everyone in the group will see
                customer names, phones and addresses, so use a group with only your team.
              </p>
            </div>
            {links ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <a href={links.groupLink} target="_blank" rel="noreferrer" className={PRIMARY_BUTTON}>
                    Add to a group
                  </a>
                  <a href={links.chatLink} target="_blank" rel="noreferrer" className={SECONDARY_BUTTON}>
                    Use a private chat instead
                  </a>
                  <button type="button" onClick={() => router.refresh()} className={SECONDARY_BUTTON}>
                    Refresh the list
                  </button>
                </div>
                <p className="text-xs text-ink-muted">
                  Pick the group in Telegram and confirm. The bot replies there once it is connected. These
                  buttons work for 24 hours; don&apos;t share their links outside your team.
                </p>
              </>
            ) : (
              <button type="button" onClick={connect} disabled={busy} className={PRIMARY_BUTTON}>
                Connect
              </button>
            )}
          </section>

          <section className="surface-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-ink">Connected ({chats.length})</h2>
              <button type="button" onClick={sendTest} disabled={busy} className={SECONDARY_BUTTON}>
                Send a test message
              </button>
            </div>
            {chats.length === 0 ? (
              <p className="text-sm text-ink-muted">Nothing connected yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {chats.map((chat) => (
                  <li key={chat.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-bold text-ink">{chat.name}</p>
                      <p className="text-xs text-ink-muted">Connected {formatDate(chat.linkedAt, "en")}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(chat.id)}
                      disabled={busy}
                      className="rounded-full px-3 py-1.5 text-xs font-bold text-red-500 hover:bg-red-500/10 disabled:opacity-60"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
