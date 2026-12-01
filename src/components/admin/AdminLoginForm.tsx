"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlueDotsCanvas } from "@/components/motion/GlueDotsCanvas";
import { ThemeToggle } from "@/components/ThemeProvider";

export function AdminLoginForm({
  isDevDefault,
  unconfigured,
}: {
  isDevDefault: boolean;
  unconfigured: boolean;
}) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Invalid password");
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-6 overflow-hidden bg-canvas">
      <GlueDotsCanvas variant="login" />

      <div className="fixed top-5 end-5 z-20">
        <ThemeToggle />
      </div>

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-sm rounded-3xl border border-line glass-panel p-7 sm:p-8 shadow-2xl space-y-5"
      >
        <div className="space-y-3 text-center">
          <Image
            src="/images/spotaya-logo-sm.png"
            alt="spotaya"
            width={420}
            height={120}
            className="h-10 w-auto mx-auto"
          />
          <div>
            <h1 className="text-xl font-extrabold text-ink">Admin Sign In</h1>
            <p className="text-xs text-ink-muted mt-0.5">Manage catalog, orders & seasonal drops</p>
          </div>
        </div>

        {unconfigured && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-500/35 p-3 text-xs text-amber-800 dark:text-amber-200">
            Set <code>ADMIN_PASSWORD</code> and <code>ADMIN_SESSION_SECRET</code> in your environment to sign in.
          </div>
        )}

        {isDevDefault && (
          <div className="rounded-xl border border-line bg-canvas/80 p-3 text-xs text-ink-muted text-center">
            Local dev password: <code className="font-extrabold text-ink">spotaya-admin</code>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="adminPassword" className="block text-xs font-bold text-ink">
            Password
          </label>
          <input
            id="adminPassword"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoFocus
            className="w-full rounded-2xl border border-line bg-canvas px-4 py-3 text-sm text-ink focus:border-pine focus:bg-surface focus:ring-2 focus:ring-pine/20 focus:outline-none transition-all"
          />
        </div>

        {error && <p className="text-xs font-bold text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={loading || unconfigured}
          className="glare-btn w-full rounded-full bg-ochre px-5 py-3 text-sm font-extrabold text-[#0b130f] shadow-lg shadow-ochre/20 hover:bg-ochre-hover disabled:opacity-60"
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
