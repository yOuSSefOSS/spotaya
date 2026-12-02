"use client";

import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { whatsappLink } from "@/lib/format";
import { renderWhatsAppTemplate } from "@/lib/whatsapp-templates";

/**
 * Minimal, compact, unobtrusive floating WhatsApp button.
 * Respects iOS safe-area-inset-bottom, lifts above sticky mobile CTA bars & mobile dock,
 * and uses the admin's customizable default greeting message from Settings.
 */
export function WhatsAppFloat({
  locale,
  whatsappNumber,
  storeName = "spotaya",
  customMessage,
}: {
  locale: Locale;
  whatsappNumber: string;
  storeName?: string;
  customMessage?: string;
}) {
  const dict = getDictionary(locale);
  const resolvedMessage = renderWhatsAppTemplate(
    customMessage?.trim() || dict.whatsapp.hello,
    { store_name: storeName },
  );
  const href = whatsappLink(whatsappNumber, resolvedMessage);

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={dict.whatsapp.label}
      title={dict.whatsapp.label}
      className="whatsapp-fab-pos group fixed end-4 sm:end-5 z-30 flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C8A4B] rounded-full"
    >
      {/* Subtle peek pill revealed on desktop hover */}
      <span className="pointer-events-none hidden sm:inline-flex items-center rounded-full border border-line glass-panel px-3 py-1.5 text-[11px] font-semibold text-ink shadow-lg opacity-0 translate-x-2 rtl:-translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
        {dict.whatsapp.label}
      </span>

      <span className="relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center">
        <span
          aria-hidden="true"
          className="animate-pulse-ring absolute inset-0 rounded-full bg-[#1C8A4B]/45"
        />
        <span className="relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-[#1C8A4B] text-white shadow-xl shadow-[#1C8A4B]/30 ring-2 ring-surface transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:bg-[#16743E] group-active:scale-95">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12.04 2a9.9 9.9 0 0 0-8.52 14.95L2 22l5.2-1.36A9.92 9.92 0 1 0 12.04 2Zm5.78 14.08c-.24.68-1.4 1.3-1.94 1.38-.5.07-1.14.1-1.84-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.9-4.29-5.05-4.49-.15-.2-1.2-1.6-1.2-3.05s.76-2.16 1.03-2.46c.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.33.02.53-.1.2-.15.32-.29.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.36 1.46.3.15.47.12.64-.07.17-.2.74-.86.94-1.15.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.5.22.57.34.07.12.07.71-.17 1.39Z" />
          </svg>
        </span>
      </span>
    </a>
  );
}
