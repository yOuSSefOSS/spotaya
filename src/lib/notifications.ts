import type { Order, OrderItem, StoreSettings } from "@/db/schema";
import { formatMoney, whatsappLink } from "./format";
import { getSiteUrl } from "./site";
import {
  buildOrderTemplateVars,
  getDefaultAdminWhatsAppPreset,
  isSurpriseGiftOrderItem,
  renderWhatsAppTemplate,
  selectAdminWhatsAppTemplate,
} from "./whatsapp-templates";

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function summarizeItemsText(items: OrderItem[]): string {
  return items
    .map((item) => {
      if (item.kind === "gift") return `🎁 [FREE GIFT] ${item.name}`;
      if (item.kind === "bundle" && item.components?.length) {
        const detail = item.components.map((c) => `${c.slotLabel}: ${c.variantName}`).join(", ");
        return `• ${item.quantity}× ${item.name} (${detail})`;
      }
      return `• ${item.quantity}× ${item.name}${item.variantName ? ` (${item.variantName})` : ""}`;
    })
    .join("\n");
}

async function sendTelegramOrderAlert(
  order: Order,
  items: OrderItem[],
  settings: StoreSettings,
): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) return;

  const siteUrl = getSiteUrl();
  const storeName = settings.storeName || "spotaya";
  const customerIntlPhone = `20${order.phone.replace(/^0/, "")}`;
  const orderLocale = order.locale === "ar" ? "ar" : "en";
  const receiptUrl = `${siteUrl}/${orderLocale}/orders/${encodeURIComponent(order.number)}?token=${encodeURIComponent(order.accessToken)}`;
  const waTemplate = selectAdminWhatsAppTemplate(
    getDefaultAdminWhatsAppPreset(order),
    settings,
    orderLocale,
  );
  const waText = renderWhatsAppTemplate(
    waTemplate,
    buildOrderTemplateVars({ ...order, items }, settings, orderLocale, {
      receiptUrl,
      hideSurpriseGameName: true,
    }),
  );
  const waHref = whatsappLink(customerIntlPhone, waText);

  const badge =
    order.status === "pending_whatsapp"
      ? "⚠️ COD > Threshold (WhatsApp Confirm Needed)"
      : order.status === "awaiting_payment"
        ? "💳 InstaPay (Awaiting Transfer)"
        : "✅ Direct COD Ready";

  const lines = [
    `🏕️ <b>New ${escapeHtml(storeName)} Order: ${escapeHtml(order.number)}</b>`,
    badge,
    "",
    `👤 <b>${escapeHtml(order.customerName)}</b> · <code>${escapeHtml(order.phone)}</code>`,
    `📍 ${escapeHtml(order.governorateName)} — ${escapeHtml(order.city)}`,
    `🏠 ${escapeHtml(order.address)}`,
    order.notes ? `📝 ${escapeHtml(order.notes)}` : "",
    "",
    `<b>Items:</b>\n${escapeHtml(summarizeItemsText(items))}`,
    "",
    `💰 <b>Total: ${escapeHtml(formatMoney(order.total, "en"))}</b> (Subtotal ${order.subtotal}, Shipping ${order.shippingFee})`,
    order.utmSource ? `📣 Source: ${escapeHtml(order.utmSource)}${order.utmCampaign ? ` / ${escapeHtml(order.utmCampaign)}` : ""}` : "",
    "",
    `<a href="${escapeHtml(`${siteUrl}/admin/orders/${order.id}`)}">Open in Admin</a> · <a href="${escapeHtml(waHref)}">WhatsApp Customer</a>`,
  ].filter(Boolean);

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: lines.join("\n"),
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    console.warn(`[spotaya] Telegram alert failed (${res.status})`);
  }
}

async function sendResendEmail(payload: {
  to: string;
  subject: string;
  html: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return;
  const from = process.env.EMAIL_FROM?.trim() || "spotaya <orders@spotaya.eg>";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [payload.to],
      subject: payload.subject,
      html: payload.html,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    console.warn(`[spotaya] Resend email failed (${res.status})`);
  }
}

async function sendCustomerConfirmationEmail(
  order: Order,
  items: OrderItem[],
  settings: StoreSettings,
): Promise<void> {
  if (!order.email || !process.env.RESEND_API_KEY?.trim()) return;

  const isAr = order.locale === "ar";
  const locale = isAr ? "ar" : "en";
  const siteUrl = getSiteUrl();
  const receiptUrl = `${siteUrl}/${locale}/orders/${encodeURIComponent(order.number)}?token=${encodeURIComponent(order.accessToken)}`;
  const totalStr = formatMoney(order.total, locale);

  const storeName = settings.storeName || "spotaya";
  const itemsHtml = items
    .map((item) => {
      const displayName =
        isSurpriseGiftOrderItem(item)
          ? isAr
            ? "لعبة مفاجأة من اختيارنا"
            : "Mystery Party Game (team's pick)"
          : item.name;
      const label =
        item.kind === "gift"
          ? `${isAr ? "[هدية]" : "[FREE GIFT]"} ${escapeHtml(displayName)}`
          : `${item.quantity}× ${escapeHtml(displayName)}${item.variantName ? ` — ${escapeHtml(item.variantName)}` : ""}`;
      const price = item.kind === "gift" ? (isAr ? "هدية" : "Free") : formatMoney(item.lineTotal, locale);
      return `<tr><td style="padding:8px 0;border-bottom:1px solid #e5e7eb">${label}</td><td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700">${escapeHtml(price)}</td></tr>`;
    })
    .join("");

  const nextStep =
    order.status === "pending_whatsapp"
      ? isAr
        ? `عشان أوردرك فوق ${formatMoney(order.codDirectMaxSnapshot, "ar")}، هنأكده معاك بسرعة على واتساب قبل ما نشحن.`
        : `Because your order is above ${formatMoney(order.codDirectMaxSnapshot, "en")}, our team will confirm it with you on WhatsApp before shipping.`
      : order.status === "awaiting_payment"
        ? isAr
          ? `حوّل ${totalStr} على InstaPay (${escapeHtml(settings.instapayHandle)}) وابعتلنا سكرين التحويل على واتساب وهنجهّزه على طول.`
          : `Transfer ${totalStr} via InstaPay (${escapeHtml(settings.instapayHandle)}) and send us the screenshot on WhatsApp.`
        : isAr
          ? `أوردرك معانا وبنجهّزهولك — هنكلمك قبل ما المندوب يطلع. جهّز ${totalStr} عند الاستلام.`
          : `We're on it and will call you to confirm before shipping. Keep ${totalStr} ready for the courier.`;

  const html = `
    <div dir="${isAr ? "rtl" : "ltr"}" style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0b130f">
      <h2 style="color:#0b5d32;margin:0 0 8px">${escapeHtml(storeName)}</h2>
      <h1 style="font-size:22px;margin:0 0 12px">${isAr ? "أوردرك اتسجل بنجاح — منوّرنا!" : "Order placed — thank you!"}</h1>
      <p style="margin:0 0 16px;color:#4b5a52">${isAr ? "رقم الأوردر" : "Order number"}: <strong>${escapeHtml(order.number)}</strong></p>
      <div style="background:#f6f6f1;border:1px solid #e1e0d5;border-radius:12px;padding:14px;margin-bottom:18px;font-size:14px">
        ${nextStep}
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:16px">
        ${itemsHtml}
        <tr><td style="padding:10px 0;font-weight:700">${isAr ? "الإجمالي" : "Total"}</td><td style="padding:10px 0;text-align:right;font-weight:800;font-size:16px">${escapeHtml(totalStr)}</td></tr>
      </table>
      <p style="margin:0 0 18px;font-size:13px;color:#4b5a52">
        ${escapeHtml(order.address)}, ${escapeHtml(order.city)}, ${escapeHtml(order.governorateName)}
      </p>
      <a href="${receiptUrl}" style="display:inline-block;background:#0b5d32;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:700;font-size:14px">
        ${isAr ? "شوف إيصال الأوردر" : "View Order Receipt"}
      </a>
    </div>
  `;

  await sendResendEmail({
    to: order.email,
    subject: isAr ? `أوردرك من ${storeName} — ${order.number}` : `Your ${storeName} order ${order.number}`,
    html,
  });
}

async function sendAdminAlertEmail(
  order: Order,
  items: OrderItem[],
  settings: StoreSettings,
): Promise<void> {
  const adminEmail = process.env.ORDER_ALERT_EMAIL?.trim();
  if (!adminEmail || !process.env.RESEND_API_KEY?.trim()) return;

  const siteUrl = getSiteUrl();
  const storeName = settings.storeName || "spotaya";
  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0b130f">
      <h2 style="margin:0 0 8px;color:#0b5d32">New ${escapeHtml(storeName)} Order: ${escapeHtml(order.number)}</h2>
      <p style="margin:0 0 12px"><strong>Status:</strong> ${escapeHtml(order.status)} · <strong>Payment:</strong> ${escapeHtml(order.paymentMethod.toUpperCase())}</p>
      <p style="margin:0 0 12px">
        <strong>${escapeHtml(order.customerName)}</strong> (${escapeHtml(order.phone)})<br/>
        ${escapeHtml(order.address)}, ${escapeHtml(order.city)}, ${escapeHtml(order.governorateName)}
      </p>
      <pre style="background:#f6f6f1;padding:12px;border-radius:10px;font-size:13px;white-space:pre-wrap">${escapeHtml(summarizeItemsText(items))}</pre>
      <p style="font-size:16px;font-weight:800">Total: ${escapeHtml(formatMoney(order.total, "en"))}</p>
      <a href="${siteUrl}/admin/orders/${order.id}" style="display:inline-block;background:#0b5d32;color:#fff;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:700;font-size:13px">Manage Order in Admin</a>
    </div>
  `;

  await sendResendEmail({
    to: adminEmail,
    subject: `[${storeName}] New Order ${order.number} — ${formatMoney(order.total, "en")} (${order.paymentMethod.toUpperCase()})`,
    html,
  });
}

/**
 * Fires optional new-order alerts (Telegram bot + Resend customer & admin emails).
 * Safe to call inside Next.js `after()` — never throws and gracefully no-ops when unconfigured.
 */
export async function notifyNewOrder(
  order: Order,
  items: OrderItem[],
  settings: StoreSettings,
): Promise<void> {
  await Promise.allSettled([
    sendTelegramOrderAlert(order, items, settings),
    sendCustomerConfirmationEmail(order, items, settings),
    sendAdminAlertEmail(order, items, settings),
  ]);
}
