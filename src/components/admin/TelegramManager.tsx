"use client";

import { useState } from "react";

type ActionResult = { link?: string; delivered?: number; total?: number; error?: string };

const SECONDARY_BUTTON =
  "rounded-full border border-line bg-canvas px-4 py-2 text-xs font-bold text-ink hover:border-pine disabled:opacity-60";

export function TelegramManager({ configured, chatCount }: { configured: boolean; chatCount: number }) {
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async (action: "connect" | "test"): Promise<ActionResult | null> => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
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
    const data = await run("connect");
    if (!data?.link) return;
    setLink(data.link);
    setFeedback({ ok: true, text: "The bot is on. Open it on the phone and press Start." });
  };

  const sendTest = async () => {
    const data = await run("test");
    if (!data) return;
    const { delivered = 0, total = 0 } = data;
    setFeedback(
      total === 0
        ? { ok: false, text: "No phones are connected yet." }
        : { ok: delivered === total, text: `Test delivered to ${delivered} of ${total}.` },
    );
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
            <h2 className="text-base font-extrabold text-ink">Connect a phone</h2>
            <ol className="list-decimal space-y-1 ps-5 text-sm text-ink-muted">
              <li>Turn on the bot with the button below. You only need to do this once.</li>
              <li>Open the bot on the phone that should get the alerts and press Start. It replies with a chat ID.</li>
              <li>
                In Vercel, save that ID as <code>TELEGRAM_CHAT_ID</code> for Production, then redeploy. For more
                phones, separate the IDs with commas.
              </li>
            </ol>
            <p className="text-sm text-ink-muted">Connected phones can see order details, so only add your team.</p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={connect}
                disabled={busy}
                className="glare-btn rounded-full bg-pine px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark disabled:opacity-60"
              >
                Turn on the bot
              </button>
              {link && (
                <a href={link} target="_blank" rel="noreferrer" className={SECONDARY_BUTTON}>
                  Open {link.replace("https://", "")}
                </a>
              )}
            </div>
          </section>

          <section className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
            <h2 className="text-base font-extrabold text-ink">Connected chats: {chatCount}</h2>
            <button type="button" onClick={sendTest} disabled={busy} className={SECONDARY_BUTTON}>
              Send a test message
            </button>
          </section>
        </>
      )}
    </div>
  );
}
