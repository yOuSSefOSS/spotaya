import "@fontsource-variable/outfit";
import "@fontsource-variable/readex-pro";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { AdminShell } from "@/components/admin/AdminShell";
import { ClickSparkProvider } from "@/components/motion/ClickSparkProvider";
import { ThemeInitScript, ThemeProvider } from "@/components/ThemeProvider";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import "../globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "spotaya Admin",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [authed, reqHeaders] = await Promise.all([isAdminAuthenticated(), headers()]);
  const nonce = reqHeaders.get("x-nonce") ?? undefined;

  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <ThemeInitScript nonce={nonce} />
      </head>
      <body className="min-h-screen bg-canvas text-ink selection:bg-ochre/30">
        <ThemeProvider>
          <ClickSparkProvider>
            {authed ? <AdminShell>{children}</AdminShell> : children}
          </ClickSparkProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
