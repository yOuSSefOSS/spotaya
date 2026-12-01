import type { StoreSettings } from "@/db/schema";

/**
 * Defaults used when seeding. Everything here is editable from /admin/settings.
 * WhatsApp number and InstaPay handle are PLACEHOLDERS until the client provides real ones.
 */
export const DEFAULT_SETTINGS: StoreSettings = {
  whatsappNumber: "201000000000",
  instapayHandle: "spotaya@instapay",
  instapayAccountName: "spotaya",
  instagramUrl: "https://www.instagram.com/",
  tiktokUrl: "https://www.tiktok.com/",
  autoDiscountThreshold: 700,
  autoDiscountPercent: 10,
  codDirectMax: 850,
  activeSeason: "winter",
  announcementEn: "Winter drop is live · 10% off orders over EGP 700",
  announcementAr: "دروب الشتا نزل · خصم 10% على الطلبات فوق 700 ج.م",
  returnWindowDays: 14,
  freeGameEnabled: true,
  trunkOrganizerEnabled: true,
  metaPixelId: "",
  tiktokPixelId: "",
  gaMeasurementId: "",
};
