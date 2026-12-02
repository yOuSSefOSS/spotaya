"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Governorate, PaymentMethod, StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { readStoredUtm, trackAnalyticsEvent } from "@/lib/analytics";
import { formatMoney, formatZoneLabel, normalizeEgyptianMobile } from "@/lib/format";
import { useCart } from "./CartProvider";

const CHECKOUT_DRAFT_KEY = "spotaya_checkout_draft_v1";

type CheckoutDraft = {
  customerName: string;
  phone: string;
  altPhone: string;
  email: string;
  govCode: string;
  city: string;
  address: string;
  notes: string;
  paymentMethod: PaymentMethod;
};

function readDraft(): Partial<CheckoutDraft> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<CheckoutDraft>;
  } catch {
    return {};
  }
}

function clearDraft() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
  } catch {
    // ignore storage errors
  }
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function CheckoutClient({
  locale,
  governorates,
  settings,
}: {
  locale: Locale;
  governorates: Governorate[];
  settings: StoreSettings;
}) {
  const dict = getDictionary(locale);
  const router = useRouter();
  const {
    items,
    priced,
    loading,
    pricingError,
    hydrated,
    promoCode,
    freeGameProductId,
    governorateCode,
    setGovernorateCode,
    selectFreeGame,
    applyPromo,
    removePromo,
    clearCart,
    refreshPrice,
    openDrawer,
  } = useCart();

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [altPhone, setAltPhone] = useState("");
  const [email, setEmail] = useState("");
  const [govCode, setGovCode] = useState(governorateCode || governorates[0]?.code || "");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const defaultPaymentMethod: PaymentMethod =
    settings.codEnabled !== false ? "cod" : "instapay";
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(defaultPaymentMethod);
  const [promoInput, setPromoInput] = useState("");
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);

  const displayedPromo = promoCode ?? promoInput;
  const [submitting, setSubmitting] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Stable idempotency key per checkout cart snapshot so double-taps never double-order
  const cartSig = useMemo(
    () => JSON.stringify({ items, promoCode, freeGameProductId, govCode, paymentMethod }),
    [items, promoCode, freeGameProductId, govCode, paymentMethod],
  );
  const idempotencyRef = useRef<{ sig: string; key: string }>({ sig: "", key: "" });
  const getIdempotencyKey = () => {
    if (idempotencyRef.current.sig !== cartSig || !idempotencyRef.current.key) {
      idempotencyRef.current = { sig: cartSig, key: makeIdempotencyKey() };
    }
    return idempotencyRef.current.key;
  };

  // Restore saved draft from sessionStorage on mount (preserves inputs across EN <-> AR switch!)
  useEffect(() => {
    const draft = readDraft();
    const raf = window.requestAnimationFrame(() => {
      if (draft.customerName) setCustomerName(draft.customerName);
      if (draft.phone) setPhone(draft.phone);
      if (draft.altPhone) setAltPhone(draft.altPhone);
      if (draft.email) setEmail(draft.email);
      if (draft.govCode && governorates.some((g) => g.code === draft.govCode)) {
        setGovCode(draft.govCode);
      }
      if (draft.city) setCity(draft.city);
      if (draft.address) setAddress(draft.address);
      if (draft.notes) setNotes(draft.notes);
      if (
        (draft.paymentMethod === "cod" && settings.codEnabled !== false) ||
        (draft.paymentMethod === "instapay" && settings.instapayEnabled !== false)
      ) {
        setPaymentMethod(draft.paymentMethod);
      }
      setDraftRestored(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [governorates, settings.codEnabled, settings.instapayEnabled]);

  // Persist checkout form inputs into sessionStorage
  useEffect(() => {
    if (!draftRestored || orderPlaced) return;
    try {
      const payload: CheckoutDraft = {
        customerName,
        phone,
        altPhone,
        email,
        govCode,
        city,
        address,
        notes,
        paymentMethod,
      };
      window.sessionStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }, [draftRestored, orderPlaced, customerName, phone, altPhone, email, govCode, city, address, notes, paymentMethod]);

  // Track InitiateCheckout once when priced cart loads
  const checkoutTrackedRef = useRef(false);
  useEffect(() => {
    if (priced && priced.subtotal > 0 && !checkoutTrackedRef.current) {
      checkoutTrackedRef.current = true;
      trackAnalyticsEvent("InitiateCheckout", {
        value: priced.total,
        numItems: priced.itemCount,
      });
    }
  }, [priced]);

  // Coordinate sticky mobile/tablet Place Order bar (lg:hidden) with WhatsAppFloat
  useEffect(() => {
    if (items.length === 0 || orderPlaced) return;
    document.body.dataset.stickyCta = "lg";
    return () => {
      delete document.body.dataset.stickyCta;
    };
  }, [items.length, orderPlaced]);

  useEffect(() => {
    if (govCode) {
      setGovernorateCode(govCode);
    }
    return () => setGovernorateCode(null);
  }, [govCode, setGovernorateCode]);

  const groupedGovs = useMemo(() => {
    const groups = new Map<string, Governorate[]>();
    for (const g of governorates) {
      const list = groups.get(g.zone) ?? [];
      list.push(g);
      groups.set(g.zone, list);
    }
    return Array.from(groups.entries());
  }, [governorates]);

  const selectedGov = governorates.find((g) => g.code === govCode) ?? null;

  if (!hydrated) {
    return (
      <div className="surface-card rounded-3xl p-10 text-center text-sm text-ink-muted">
        {dict.common.loading}
      </div>
    );
  }

  if (orderPlaced) {
    return (
      <div className="surface-card rounded-3xl p-12 text-center space-y-3">
        <p className="text-base font-extrabold text-pine-text">{dict.order.thanks}</p>
        <p className="text-sm text-ink-muted">{dict.common.loading}</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="surface-card rounded-3xl p-12 text-center space-y-4">
        <p className="text-base font-bold text-ink">{dict.checkout.emptyCart}</p>
        <Link
          href={`/${locale}/shop`}
          className="glare-btn inline-flex min-h-[46px] items-center rounded-full bg-ochre px-7 py-3 text-sm font-extrabold text-[#0b130f] hover:bg-ochre-hover"
        >
          {dict.cart.emptyCta}
        </Link>
      </div>
    );
  }

  const requiresWhatsapp = Boolean(priced?.requiresWhatsappForCod && paymentMethod === "cod");
  const codMaxFormatted = formatMoney(priced?.codDirectMax ?? settings.codDirectMax, locale);

  const validateClient = () => {
    const errs: Record<string, string> = {};
    if (customerName.trim().length < 2) errs.customerName = dict.checkout.errors.required;
    if (!normalizeEgyptianMobile(phone)) errs.phone = dict.checkout.errors.phone;
    if (altPhone.trim() && !normalizeEgyptianMobile(altPhone)) {
      errs.altPhone = dict.checkout.errors.phone;
    }
    if (settings.checkoutRequireEmail && !email.trim()) {
      errs.email = dict.checkout.errors.required;
    } else if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = dict.checkout.errors.email;
    }
    if (!govCode) errs.governorateCode = dict.checkout.errors.required;
    if (city.trim().length < 2) errs.city = dict.checkout.errors.required;
    if (address.trim().length < 5) errs.address = dict.checkout.errors.required;
    setFieldErrors(errs);

    const firstKey = Object.keys(errs)[0];
    if (firstKey) {
      const idMap: Record<string, string> = {
        customerName: "customerName",
        phone: "phone",
        altPhone: "altPhone",
        email: "email",
        governorateCode: "governorate",
        city: "city",
        address: "address",
      };
      const el = document.getElementById(idMap[firstKey] ?? firstKey);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus({ preventScroll: true });
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!validateClient()) return;
    if (!priced || priced.hasIssues) {
      setFormError(dict.checkout.fixCart);
      return;
    }

    setSubmitting(true);
    try {
      const utm = readStoredUtm();
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": getIdempotencyKey(),
        },
        body: JSON.stringify({
          items,
          promoCode: priced?.promo.status === "applied" ? priced.promo.code : null,
          freeGameProductId,
          customerName: customerName.trim(),
          phone: phone.trim(),
          altPhone: altPhone.trim() || null,
          email: email.trim() || null,
          governorateCode: govCode,
          city: city.trim(),
          address: address.trim(),
          notes: notes.trim() || null,
          paymentMethod,
          locale,
          ...utm,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "stock_conflict" || data.error === "cart_issues") {
          setFormError(dict.checkout.errors.stock);
          await refreshPrice();
        } else if (data.error === "promo_invalid") {
          setFormError(dict.checkout.errors.promo);
          removePromo();
        } else if (data.error === "invalid_governorate") {
          setFormError(dict.checkout.errors.governorate);
        } else if (data.error === "invalid_phone") {
          setFieldErrors((prev) => ({ ...prev, phone: dict.checkout.errors.phone }));
        } else if (data.error === "payment_method_disabled") {
          setFormError(dict.checkout.errors.paymentDisabled);
        } else if (data.error === "email_required") {
          setFieldErrors((prev) => ({ ...prev, email: dict.checkout.errors.required }));
        } else if (data.error === "idempotency_conflict") {
          idempotencyRef.current = { sig: "", key: "" };
          setFormError(dict.checkout.errors.generic);
        } else {
          setFormError(dict.checkout.errors.generic);
        }
        return;
      }

      clearDraft();
      setOrderPlaced(true);
      clearCart();
      router.push(
        `/${locale}/orders/${encodeURIComponent(data.orderNumber)}?token=${encodeURIComponent(data.accessToken)}`,
      );
    } catch {
      setFormError(dict.checkout.errors.generic);
    } finally {
      setSubmitting(false);
    }
  };

  // text-base (16px) on mobile prevents iOS Safari / Instagram WebView auto-zoom on focus
  const inputClass = (hasErr?: string) =>
    `w-full min-h-[46px] rounded-2xl border px-4 py-3 text-base sm:text-sm bg-canvas text-ink placeholder:text-ink-muted/65 focus:bg-surface focus:outline-none focus:ring-2 transition-all ${
      hasErr
        ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
        : "border-line focus:border-pine focus:ring-pine/20"
    }`;

  const surpriseEnabled = settings.surpriseMeGiftEnabled !== false;
  const chosenExplicitGame =
    freeGameProductId !== null
      ? priced?.availableFreeGames.find((g) => g.productId === freeGameProductId) ?? null
      : null;
  const selectGameValue =
    chosenExplicitGame?.productId ??
    (surpriseEnabled ? "" : (priced?.selectedFreeGameId ?? priced?.availableFreeGames[0]?.productId ?? ""));
  const checkoutBanner =
    (locale === "ar" ? settings.checkoutBannerAr : settings.checkoutBannerEn)?.trim() || "";

  const renderSummaryDetails = (idPrefix: "mobile" | "desktop") => (
    <div className="space-y-4">
      <ul className="divide-y divide-line text-sm">
        {(priced?.lines ?? []).map((line) => (
          <li key={line.key} className="py-3 first:pt-0 space-y-1">
            <div className="flex justify-between gap-2">
              <span className="font-bold text-ink" dir="ltr">
                {line.quantity}× {line.name}
                {line.variantName ? ` (${line.variantName})` : ""}
              </span>
              <span className="font-extrabold text-ink shrink-0">
                {formatMoney(line.lineTotal, locale)}
              </span>
            </div>
            {line.components && line.components.length > 0 && (
              <p className="text-xs text-ink-muted">
                {line.components
                  .map(
                    (c) =>
                      `${locale === "ar" && c.slotLabelAr ? c.slotLabelAr : c.slotLabel}: ${c.productName} (${c.variantName})`,
                  )
                  .join(" · ")}
              </p>
            )}
          </li>
        ))}

        {(priced?.gifts ?? []).map((gift) => {
          const isSurpriseGame =
            gift.giftKind === "free_game" &&
            surpriseEnabled &&
            !chosenExplicitGame;
          const giftLabel = isSurpriseGame
            ? dict.gifts.surpriseGiftLabel
            : gift.giftKind === "free_game" && chosenExplicitGame
              ? chosenExplicitGame.name
              : gift.name;
          return (
            <li key={gift.giftKind} className="py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="rounded-full bg-ochre/20 px-2 py-0.5 text-[10px] font-extrabold text-ochre-dark shrink-0">
                  {dict.gifts.freeBadge}
                </span>
                <span
                  className="font-bold text-pine-text truncate"
                  dir={isSurpriseGame ? undefined : "ltr"}
                >
                  {giftLabel}
                </span>
              </div>
              <span className="text-xs text-ink-muted line-through shrink-0">
                {formatMoney(
                  gift.giftKind === "free_game" && chosenExplicitGame
                    ? chosenExplicitGame.price
                    : gift.worth,
                  locale,
                )}
              </span>
            </li>
          );
        })}
      </ul>

      {priced?.freeGameUnlocked && priced.availableFreeGames.length > 0 && (
        <div className="rounded-2xl bg-pine/10 border border-pine/25 p-3.5 space-y-1.5">
          <label htmlFor={`checkoutFreeGame-${idPrefix}`} className="block text-xs font-bold text-pine-text">
            {dict.gifts.chooseGame}
          </label>
          <select
            id={`checkoutFreeGame-${idPrefix}`}
            value={selectGameValue}
            onChange={(e) => selectFreeGame(e.target.value ? Number(e.target.value) : null)}
            className="w-full min-h-[42px] rounded-xl border border-line bg-surface px-3 py-2 text-base sm:text-xs font-semibold text-ink"
          >
            {surpriseEnabled && <option value="">{dict.gifts.teamPick}</option>}
            {priced.availableFreeGames.map((g) => (
              <option key={g.productId} value={g.productId}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Inline promo code box */}
      {settings.promoCodesEnabled !== false && (
        <div className="space-y-1.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={displayedPromo}
              onChange={(e) => {
                if (promoCode) removePromo();
                setPromoInput(e.target.value.toUpperCase());
              }}
              placeholder={dict.cart.promoPlaceholder}
              className="flex-1 min-h-[44px] rounded-xl border border-line bg-canvas px-3 py-2 text-base sm:text-xs font-bold uppercase tracking-wider text-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-muted focus:border-pine focus:bg-surface focus:outline-none"
            />
            {promoCode ? (
              <button
                type="button"
                onClick={() => {
                  setPromoInput("");
                  removePromo();
                }}
                className="min-h-[44px] rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs font-bold text-ink-muted hover:text-ink"
              >
                {dict.cart.removePromo}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => displayedPromo.trim() && applyPromo(displayedPromo)}
                className="min-h-[44px] rounded-xl bg-ink px-4 py-2 text-xs font-bold text-ink-inv hover:bg-pine hover:text-white transition-colors"
              >
                {dict.cart.apply}
              </button>
            )}
          </div>
          {priced && priced.promo.status !== "none" && (
            <p
              className={`text-xs font-semibold ${
                priced.promo.status === "applied" ? "text-pine-text" : "text-ochre-dark"
              }`}
            >
              {priced.promo.status === "applied" && priced.promo.code
                ? fmt(dict.cart.promo.applied, { code: priced.promo.code })
                : priced.promo.status === "not_better"
                  ? fmt(dict.cart.promo.not_better, { percent: priced.autoDiscountPercent })
                  : priced.promo.status === "min_subtotal"
                    ? fmt(dict.cart.promo.min_subtotal, {
                        amount: formatMoney(priced.promo.minSubtotal ?? 0, locale),
                      })
                    : dict.cart.promo[priced.promo.status]}
            </p>
          )}
        </div>
      )}

      {/* Totals */}
      <div className="space-y-2 border-t border-line pt-4 text-sm">
        <div className="flex justify-between text-ink-muted">
          <span>{dict.cart.subtotal}</span>
          <span className="font-bold text-ink">{formatMoney(priced?.subtotal ?? 0, locale)}</span>
        </div>

        {priced && priced.autoDiscount > 0 && (
          <div className="flex justify-between text-pine-text">
            <span>
              {fmt(dict.cart.autoDiscount, {
                percent: priced.autoDiscountPercent,
                threshold: formatMoney(priced.autoDiscountThreshold, locale),
              })}
            </span>
            <span className="font-bold">−{formatMoney(priced.autoDiscount, locale)}</span>
          </div>
        )}

        {priced && priced.promoDiscount > 0 && priced.promo.code && (
          <div className="flex justify-between text-pine-text">
            <span>{fmt(dict.cart.promoDiscount, { code: priced.promo.code })}</span>
            <span className="font-bold">−{formatMoney(priced.promoDiscount, locale)}</span>
          </div>
        )}

        <div className="flex justify-between text-ink-muted">
          <span>
            {selectedGov
              ? fmt(dict.checkout.shippingTo, {
                  gov: locale === "ar" ? selectedGov.nameAr : selectedGov.nameEn,
                })
              : dict.cart.shipping}
          </span>
          <span className={`font-bold ${priced?.freeShippingApplied ? "text-pine-text" : "text-ink"}`}>
            {priced?.freeShippingApplied
              ? dict.common.free
              : priced?.shippingFee !== null && priced?.shippingFee !== undefined
                ? formatMoney(priced.shippingFee, locale)
                : selectedGov
                  ? formatMoney(selectedGov.fee, locale)
                  : "—"}
          </span>
        </div>

        <div className="flex justify-between border-t border-line pt-3 text-lg font-extrabold text-ink">
          <span>{dict.cart.total}</span>
          <span>
            {loading && !priced ? dict.common.loading : formatMoney(priced?.total ?? 0, locale)}
          </span>
        </div>
      </div>
    </div>
  );

  const submitDisabled = submitting || loading || !priced || Boolean(priced.hasIssues);

  return (
    <form
      id="spotaya-checkout-form"
      onSubmit={handleSubmit}
      noValidate
      className="grid gap-6 lg:gap-8 lg:grid-cols-12 lg:items-start pb-24 lg:pb-0"
    >
      {/* Mobile Top Collapsible Order Summary Accordion */}
      <div className="lg:hidden surface-card rounded-3xl overflow-hidden">
        <button
          type="button"
          onClick={() => setMobileSummaryOpen((v) => !v)}
          aria-expanded={mobileSummaryOpen}
          className="flex w-full min-h-[56px] items-center justify-between gap-3 px-4 py-3.5 text-start"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-extrabold text-pine-text">
              {mobileSummaryOpen ? dict.checkout.hideSummary : dict.checkout.showSummary}
            </span>
            {priced && (
              <span className="rounded-full bg-canvas-deep px-2.5 py-0.5 text-[11px] font-bold text-ink-muted shrink-0">
                {locale === "ar"
                  ? priced.itemCount === 1
                    ? "منتج واحد"
                    : priced.itemCount === 2
                      ? "منتجين"
                      : priced.itemCount <= 10
                        ? `${priced.itemCount} منتجات`
                        : `${priced.itemCount} منتج`
                  : priced.itemCount === 1
                    ? "1 item"
                    : `${priced.itemCount} items`}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-base font-extrabold text-ink">
              {loading && !priced ? dict.common.loading : formatMoney(priced?.total ?? 0, locale)}
            </span>
            <span
              aria-hidden="true"
              className={`text-xs text-ink-muted transition-transform duration-200 ${
                mobileSummaryOpen ? "rotate-180" : ""
              }`}
            >
              ▼
            </span>
          </div>
        </button>

        {mobileSummaryOpen && (
          <div className="border-t border-line px-4 py-4">
            {renderSummaryDetails("mobile")}
          </div>
        )}
      </div>

      {/* Left: Customer, Delivery, Payment */}
      <div className="min-w-0 lg:col-span-7 space-y-5 sm:space-y-6">
        {formError && (
          <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-600 dark:text-red-300">
            {formError}
          </div>
        )}

        {pricingError && (
          <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3 text-sm text-red-600 dark:text-red-300">
            <span className="font-semibold">{dict.checkout.errors.generic}</span>
            <button
              type="button"
              onClick={() => void refreshPrice()}
              className="rounded-full bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white shrink-0"
            >
              {dict.common.retry}
            </button>
          </div>
        )}

        {priced?.hasIssues && (
          <div className="rounded-2xl border border-ochre/45 bg-ochre/12 px-4 py-3 flex items-center justify-between gap-3 text-sm text-ink">
            <span className="font-semibold">{dict.checkout.fixCart}</span>
            <button
              type="button"
              onClick={openDrawer}
              className="rounded-full bg-ochre px-4 py-2 text-xs font-extrabold text-[#0b130f] shrink-0"
            >
              {dict.cart.title}
            </button>
          </div>
        )}

        {/* 01 Contact */}
        <section className="surface-card rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-pine text-xs font-extrabold text-white">
              01
            </span>
            <h2 className="text-base font-extrabold text-ink">{dict.checkout.contact}</h2>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="customerName" className="block text-xs font-bold text-ink">
              {dict.checkout.name} *
            </label>
            <input
              id="customerName"
              type="text"
              autoComplete="name"
              enterKeyHint="next"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className={inputClass(fieldErrors.customerName)}
            />
            {fieldErrors.customerName && (
              <p className="text-xs font-semibold text-red-500">{fieldErrors.customerName}</p>
            )}
          </div>

          <div className={settings.checkoutShowAltPhone !== false ? "grid gap-4 sm:grid-cols-2" : ""}>
            <div className="space-y-1.5">
              <label htmlFor="phone" className="block text-xs font-bold text-ink">
                {dict.checkout.phone} *
              </label>
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                enterKeyHint="next"
                dir="ltr"
                autoComplete="tel"
                placeholder={dict.checkout.phoneHint}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass(fieldErrors.phone)}
              />
              {fieldErrors.phone && (
                <p className="text-xs font-semibold text-red-500">{fieldErrors.phone}</p>
              )}
            </div>

            {settings.checkoutShowAltPhone !== false && (
              <div className="space-y-1.5">
                <label htmlFor="altPhone" className="block text-xs font-bold text-ink">
                  {dict.checkout.altPhone}{" "}
                  <span className="font-normal text-ink-muted">({dict.common.optional})</span>
                </label>
                <input
                  id="altPhone"
                  type="tel"
                  inputMode="tel"
                  enterKeyHint="next"
                  dir="ltr"
                  value={altPhone}
                  onChange={(e) => setAltPhone(e.target.value)}
                  className={inputClass(fieldErrors.altPhone)}
                />
                {fieldErrors.altPhone && (
                  <p className="text-xs font-semibold text-red-500">{fieldErrors.altPhone}</p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-xs font-bold text-ink">
              {dict.checkout.email}{" "}
              {settings.checkoutRequireEmail ? (
                "*"
              ) : (
                <span className="font-normal text-ink-muted">({dict.common.optional})</span>
              )}
            </label>
            <input
              id="email"
              type="email"
              inputMode="email"
              enterKeyHint="next"
              dir="ltr"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass(fieldErrors.email)}
            />
            {fieldErrors.email && (
              <p className="text-xs font-semibold text-red-500">{fieldErrors.email}</p>
            )}
          </div>
        </section>

        {/* 02 Delivery */}
        <section className="surface-card rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-pine text-xs font-extrabold text-white">
              02
            </span>
            <h2 className="text-base font-extrabold text-ink">{dict.checkout.delivery}</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="governorate" className="block text-xs font-bold text-ink">
                {dict.checkout.governorate} *
              </label>
              <select
                id="governorate"
                value={govCode}
                onChange={(e) => setGovCode(e.target.value)}
                className={inputClass(fieldErrors.governorateCode)}
              >
                <option value="">{dict.checkout.selectGovernorate}</option>
                {groupedGovs.map(([zone, govs]) => (
                  <optgroup key={zone} label={formatZoneLabel(zone, locale)}>
                    {govs.map((g) => (
                      <option key={g.code} value={g.code}>
                        {locale === "ar" ? g.nameAr : g.nameEn} — {formatMoney(g.fee, locale)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {selectedGov && (
                <p className="text-xs font-medium text-pine-text">
                  {fmt(dict.checkout.eta, {
                    eta: locale === "ar" ? selectedGov.etaAr : selectedGov.etaEn,
                  })}
                </p>
              )}
              {fieldErrors.governorateCode && (
                <p className="text-xs font-semibold text-red-500">{fieldErrors.governorateCode}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="city" className="block text-xs font-bold text-ink">
                {dict.checkout.city} *
              </label>
              <input
                id="city"
                type="text"
                autoComplete="address-level2"
                enterKeyHint="next"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={inputClass(fieldErrors.city)}
              />
              {fieldErrors.city && (
                <p className="text-xs font-semibold text-red-500">{fieldErrors.city}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="address" className="block text-xs font-bold text-ink">
              {dict.checkout.address} *
            </label>
            <textarea
              id="address"
              rows={2}
              autoComplete="street-address"
              placeholder={dict.checkout.addressHint}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={inputClass(fieldErrors.address)}
            />
            {fieldErrors.address && (
              <p className="text-xs font-semibold text-red-500">{fieldErrors.address}</p>
            )}
          </div>

          {settings.checkoutShowNotes !== false && (
            <div className="space-y-1.5">
              <label htmlFor="notes" className="block text-xs font-bold text-ink">
                {dict.checkout.notes}{" "}
                <span className="font-normal text-ink-muted">({dict.common.optional})</span>
              </label>
              <textarea
                id="notes"
                rows={2}
                placeholder={dict.checkout.notesHint}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputClass()}
              />
            </div>
          )}
        </section>

        {/* 03 Payment Method (COD + InstaPay, controlled by Settings) */}
        <section className="surface-card rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-ochre text-xs font-extrabold text-[#0b130f]">
              03
            </span>
            <h2 className="text-base font-extrabold text-ink">{dict.checkout.payment}</h2>
          </div>

          <div className="grid gap-3">
            {/* Cash on Delivery */}
            {settings.codEnabled !== false && (
              <label
                className={`block rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 ${
                  paymentMethod === "cod"
                    ? "border-pine bg-pine/10 ring-1 ring-pine shadow-sm"
                    : "border-line bg-canvas/60 hover:border-pine/50"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cod"
                    checked={paymentMethod === "cod"}
                    onChange={() => setPaymentMethod("cod")}
                    className="mt-1 h-5 w-5 accent-pine shrink-0"
                  />
                  <div className="flex-1 space-y-1">
                    <p className="text-sm font-extrabold text-ink">{dict.checkout.cod}</p>
                    <p className="text-xs text-ink-muted">{dict.checkout.codDesc}</p>
                    {priced?.requiresWhatsappForCod && (
                      <div className="mt-2.5 rounded-xl border border-ochre/45 bg-ochre/12 px-3 py-2.5 text-xs font-semibold text-ink">
                        {fmt(dict.checkout.codWhatsapp, { amount: codMaxFormatted })}
                      </div>
                    )}
                  </div>
                </div>
              </label>
            )}

            {/* InstaPay */}
            {settings.instapayEnabled !== false && (
              <label
                className={`block rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 ${
                  paymentMethod === "instapay"
                    ? "border-pine bg-pine/10 ring-1 ring-pine shadow-sm"
                    : "border-line bg-canvas/60 hover:border-pine/50"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="instapay"
                    checked={paymentMethod === "instapay"}
                    onChange={() => setPaymentMethod("instapay")}
                    className="mt-1 h-5 w-5 accent-pine shrink-0"
                  />
                  <div className="flex-1 space-y-1">
                    <p className="text-sm font-extrabold text-ink">{dict.checkout.instapay}</p>
                    <p className="text-xs text-ink-muted">{dict.checkout.instapayDesc}</p>
                  </div>
                </div>
              </label>
            )}
          </div>

          {checkoutBanner && (
            <div className="rounded-2xl border border-pine/25 bg-pine/10 px-4 py-3 text-xs font-semibold text-pine-text">
              {checkoutBanner}
            </div>
          )}
        </section>
      </div>

      {/* Right: Desktop Sticky Order Summary */}
      <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-28 surface-card rounded-3xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-ink">{dict.checkout.summary}</h2>
          <button
            type="button"
            onClick={openDrawer}
            className="text-xs font-bold text-pine-text hover:underline"
          >
            {dict.cart.title}
          </button>
        </div>

        {renderSummaryDetails("desktop")}

        <button
          type="submit"
          disabled={submitDisabled}
          className="glare-btn w-full min-h-[50px] rounded-full bg-ochre px-6 py-4 text-sm font-extrabold text-[#0b130f] shadow-xl shadow-ochre/25 hover:bg-ochre-hover disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {submitting
            ? dict.checkout.placing
            : requiresWhatsapp
              ? dict.checkout.placeOrderWhatsapp
              : dict.checkout.placeOrder}
        </button>

        <p className="text-center text-[11px] text-ink-muted">
          {dict.checkout.agree}{" "}
          <Link href={`/${locale}/returns`} className="underline hover:text-ink">
            {dict.footer.returns}
          </Link>
        </p>
      </aside>

      {/* Mobile Return Policy Note */}
      <p className="lg:hidden text-center text-xs text-ink-muted px-2">
        {dict.checkout.agree}{" "}
        <Link href={`/${locale}/returns`} className="underline hover:text-ink">
          {dict.footer.returns}
        </Link>
      </p>

      {/* Mobile Sticky Bottom Place Order Bar */}
      <div
        data-sticky-cta-bar="lg"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-line-strong/80 bg-surface/[0.97] backdrop-blur-xl px-4 pt-2.5 safe-pb shadow-[0_-8px_30px_-10px_rgba(0,0,0,0.45)]"
      >
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <div className="shrink-0">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
              {dict.cart.total}
            </p>
            <p className="text-base font-extrabold text-ink leading-tight">
              {loading && !priced ? dict.common.loading : formatMoney(priced?.total ?? 0, locale)}
            </p>
          </div>
          <button
            type="submit"
            disabled={submitDisabled}
            className="glare-btn flex-1 min-h-[48px] rounded-full bg-ochre px-5 py-3 text-sm font-extrabold text-[#0b130f] shadow-lg shadow-ochre/25 hover:bg-ochre-hover disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {submitting
              ? dict.checkout.placing
              : requiresWhatsapp
                ? dict.checkout.placeOrderWhatsapp
                : dict.checkout.placeOrder}
          </button>
        </div>
      </div>
    </form>
  );
}
