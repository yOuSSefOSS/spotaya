import "@fontsource-variable/outfit";
import "@fontsource-variable/readex-pro";
import Image from "next/image";
import Link from "next/link";
import { GlueDotsCanvas } from "@/components/motion/GlueDotsCanvas";
import { ThemeInitScript, ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

export default function GlobalNotFound() {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <ThemeInitScript />
      </head>
      <body className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6 relative overflow-hidden">
        <ThemeProvider>
          <GlueDotsCanvas variant="login" />
          <div className="relative z-10 max-w-md w-full rounded-3xl border border-line glass-panel p-8 sm:p-10 text-center space-y-5 shadow-2xl">
            <Image
              src="/images/spotaya-logo-sm.png"
              alt="spotaya"
              width={420}
              height={120}
              className="h-11 w-auto mx-auto"
            />
            <span className="inline-flex items-center gap-2 rounded-full border border-ochre/30 bg-ochre/10 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-ochre-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-ochre animate-pulse" />
              404
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight text-ink">
              This spot doesn&apos;t exist
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed">
              The page you&apos;re looking for moved or never existed.
            </p>
            <div className="pt-2">
              <Link
                href="/en"
                className="glare-btn inline-flex items-center justify-center rounded-full bg-ochre px-7 py-3 text-sm font-bold text-[#0b130f] shadow-lg shadow-ochre/20 hover:bg-ochre-hover"
              >
                Back to spotaya
              </Link>
            </div>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
