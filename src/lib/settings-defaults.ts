import type { StoreSettings } from "@/db/schema";

/**
 * Defaults used when seeding and deep-merged with existing `settings.data` JSONB rows.
 * Everything here is editable from /admin/settings with zero manual DB migration required.
 */
export const DEFAULT_SETTINGS: StoreSettings = {
  // Brand & Contact
  storeName: "spotaya",
  whatsappNumber: "201000000000",
  supportPhone: "",
  supportEmail: "",
  workingHoursEn: "Daily, 12 PM – 12 AM (Cairo time)",
  workingHoursAr: "يومياً من 12 الضهر لـ 12 بالليل",
  socialHandle: "@spotaya.eg",
  instagramUrl: "https://www.instagram.com/",
  tiktokUrl: "https://www.tiktok.com/",
  facebookUrl: "",
  footerTaglineEn: "",
  footerTaglineAr: "",

  // Payments & Pricing Rules
  instapayHandle: "spotaya@instapay",
  instapayAccountName: "spotaya",
  codEnabled: true,
  instapayEnabled: true,
  autoDiscountThreshold: 700,
  autoDiscountPercent: 10,
  codDirectMax: 850,
  freeShippingThreshold: 0,
  promoCodesEnabled: true,
  cartUpsellEnabled: true,
  lowStockBadgeThreshold: 5,
  returnWindowDays: 14,

  // Gifts
  freeGameEnabled: true,
  surpriseMeGiftEnabled: true,
  trunkOrganizerEnabled: true,
  trunkOrganizerProductId: null,

  // Storefront, Season & Hero Customization
  activeSeason: "winter",
  showAnnouncementBar: true,
  announcementEn: "Winter drop is live · 10% off orders over EGP 700",
  announcementAr: "كولكشن الشتا نزل · خصم 10% تلقائي فوق 700 ج.م",
  announcementLink: "",
  heroEyebrowEn: "",
  heroEyebrowAr: "",
  heroTitleEn: "",
  heroTitleAr: "",
  heroSubtitleEn: "",
  heroSubtitleAr: "",
  heroCtaEn: "",
  heroCtaAr: "",
  showMarqueeTicker: true,
  marqueeItemsEn: [],
  marqueeItemsAr: [],
  showHowItWorks: false,
  showChairComparison: true,
  showDiscountBanner: false,
  showTrustStrip: true,
  showSocialStrip: true,
  storeNoticeEnabled: false,
  storeNoticeEn: "",
  storeNoticeAr: "",

  // Appearance & Mobile Scroll UX
  defaultTheme: "dark",
  mobileBottomDockEnabled: true,
  scrollProgressBarEnabled: true,
  backToTopEnabled: true,
  whatsappFloatEnabled: true,
  clickSparkEnabled: true,
  showPlaceholderPhotoNote: true,

  // Checkout Options
  checkoutRequireEmail: false,
  checkoutShowAltPhone: true,
  checkoutShowNotes: true,
  checkoutBannerEn: "",
  checkoutBannerAr: "",

  // Customizable WhatsApp Message Templates
  whatsappAdminOrderAr: [
    "أهلاً يا {{customer_name}} 👋",
    "بنأكد معاك أوردرك من {{store_name}} رقم {{order_number}}",
    "",
    "{{items_and_gifts}}",
    "",
    "📍 العنوان: {{full_address}}",
    "💳 طريقة الدفع: {{payment_method}}",
    "💰 الإجمالي شامل الشحن: {{total}}",
    "",
    "ممكن تأكّد معانا البيانات عشان نجهّزه ونشحنهولك على طول؟",
  ].join("\n"),
  whatsappAdminOrderEn: [
    "Hi {{customer_name}} 👋",
    "We're confirming your {{store_name}} order *{{order_number}}*:",
    "",
    "{{items_and_gifts}}",
    "",
    "📍 Delivery: {{full_address}}",
    "💳 Payment: {{payment_method}}",
    "💰 Total (incl. shipping): *{{total}}*",
    "",
    "Please reply to confirm these details so we can pack and dispatch right away!",
  ].join("\n"),

  whatsappAdminDepositAr: [
    "أهلاً يا {{customer_name}} 👋",
    "بخصوص أوردرك من {{store_name}} رقم *{{order_number}}* (الإجمالي {{total}}):",
    "عشان نأكد الشحن، تقدر تحوّل على InstaPay:",
    "• العنوان: {{instapay_handle}}",
    "• الاسم: {{instapay_name}}",
    "• المطلوب تحويله: {{deposit}}",
    "وابعتلنا سكرين التحويل هنا وهنجهّز الأوردر فوراً 🙌",
  ].join("\n"),
  whatsappAdminDepositEn: [
    "Hi {{customer_name}} 👋",
    "For your {{store_name}} order *{{order_number}}* (Total {{total}}):",
    "To confirm dispatch, please transfer via InstaPay:",
    "• Address: {{instapay_handle}}",
    "• Account: {{instapay_name}}",
    "• Amount: {{deposit}}",
    "Send us the screenshot here and we'll pack it right away 🙌",
  ].join("\n"),

  whatsappAdminShippedAr: [
    "خبر حلو يا {{customer_name}} 🚚",
    "أوردرك من {{store_name}} رقم *{{order_number}}* طلع مع شركة الشحن!",
    "• الشركة: {{courier}}",
    "• رقم البوليصة: {{tracking_number}}",
    "• المطلوب عند الاستلام: {{remaining_cod}}",
    "قعدة حلوة إن شاء الله 🏕️",
  ].join("\n"),
  whatsappAdminShippedEn: [
    "Good news {{customer_name}} 🚚",
    "Your {{store_name}} order *{{order_number}}* is on the way!",
    "• Courier: {{courier}}",
    "• Tracking: {{tracking_number}}",
    "• Cash on delivery: {{remaining_cod}}",
    "Enjoy the hangout 🏕️",
  ].join("\n"),

  whatsappCustomerCodConfirmAr: [
    "أهلاً {{store_name}} 👋 عايز أأكد الأوردر بتاعي رقم *{{order_number}}*",
    "{{items_and_gifts}}",
    "الإجمالي: {{total}} — التوصيل لـ {{city}}، {{governorate}}",
  ].join("\n"),
  whatsappCustomerCodConfirmEn: [
    "Hi {{store_name}} 👋 I'd like to confirm my order *{{order_number}}*",
    "{{items_and_gifts}}",
    "Total: {{total}} — Delivery to {{city}}, {{governorate}}",
  ].join("\n"),

  whatsappCustomerInstapayAr:
    "أهلاً {{store_name}} 👋 ده سكرين تحويل InstaPay لأوردر رقم *{{order_number}}* (الإجمالي {{total}}).",
  whatsappCustomerInstapayEn:
    "Hi {{store_name}} 👋 Here's my InstaPay transfer screenshot for order *{{order_number}}* (Total {{total}}).",

  whatsappSupportHelloAr: "أهلاً {{store_name}} 👋 عندي استفسار صغير.",
  whatsappSupportHelloEn: "Hi {{store_name}} 👋 I have a quick question.",

  whatsappReturnAr: "أهلاً {{store_name}} 👋 عايز أعمل استرجاع أو استبدال لأوردر رقم #",
  whatsappReturnEn: "Hi {{store_name}} 👋 I'd like to request a return or exchange for order #",

  // Analytics & Ad Pixels
  metaPixelId: "",
  tiktokPixelId: "",
  gaMeasurementId: "",
};
