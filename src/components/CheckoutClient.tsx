"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Governorate, PaymentMethod, StoreSettings } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { fmt, getDictionary } from "@/i18n";
import { formatMoney, normalizeEgyptianMobile } from "@/lib/format";
import { useCart } from "./CartProvider";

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
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [promoInput, setPromoInput] = useState("");
  const displayedPromo = promoCode ?? promoInput;

  const [submitting, setSubmitting] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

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
          className="glare-btn inline-flex rounded-full bg-ochre px-7 py-3 text-sm font-extrabold text-[#0b130f] hover:bg-ochre-hover"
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
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = dict.checkout.errors.email;
    }
    if (!govCode) errs.governorateCode = dict.checkout.errors.required;
    if (city.trim().length < 2) errs.city = dict.checkout.errors.required;
    if (address.trim().length < 5) errs.address = dict.checkout.errors.required;
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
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
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
        }),
      });

      const data = await res.json();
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
        } else {
          setFormError(dict.checkout.errors.generic);
        }
        return;
      }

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

  const inputClass = (hasErr?: string) =>
    `w-full rounded-2xl border px-4 py-3 text-sm bg-canvas text-ink placeholder:text-ink-muted/65 focus:bg-surface focus:outline-none focus:ring-2 transition-all ${
      hasErr
        ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
        : "border-line focus:border-pine focus:ring-pine/20"
    }`;

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-8 lg:grid-cols-12 lg:items-start">
      {/* Left: Customer, Delivery, Payment */}
      <div className="lg:col-span-7 space-y-6">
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
              {locale === "ar" ? "جرّب تاني" : "Retry"}
            </button>
          </div>
        )}

        {priced?.hasIssues && (
          <div className="rounded-2xl border border-ochre/45 bg-ochre/12 px-4 py-3 flex items-center justify-between gap-3 text-sm text-ink">
            <span className="font-semibold">{dict.checkout.fixCart}</span>
            <button
              type="button"
              onClick={openDrawer}
              className="rounded-full bg-ochre px-4 py-1.5 text-xs font-extrabold text-[#0b130f] shrink-0"
            >
              {dict.cart.title}
            </button>
          </div>
        )}

        {/* 01 Contact */}
        <section className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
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
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className={inputClass(fieldErrors.customerName)}
            />
            {fieldErrors.customerName && (
              <p className="text-xs font-semibold text-red-500">{fieldErrors.customerName}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="phone" className="block text-xs font-bold text-ink">
                {dict.checkout.phone} *
              </label>
              <input
                id="phone"
                type="tel"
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

            <div className="space-y-1.5">
              <label htmlFor="altPhone" className="block text-xs font-bold text-ink">
                {dict.checkout.altPhone}{" "}
                <span className="font-normal text-ink-muted">({dict.common.optional})</span>
              </label>
              <input
                id="altPhone"
                type="tel"
                dir="ltr"
                value={altPhone}
                onChange={(e) => setAltPhone(e.target.value)}
                className={inputClass(fieldErrors.altPhone)}
              />
              {fieldErrors.altPhone && (
                <p className="text-xs font-semibold text-red-500">{fieldErrors.altPhone}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-xs font-bold text-ink">
              {dict.checkout.email}{" "}
              <span className="font-normal text-ink-muted">({dict.common.optional})</span>
            </label>
            <input
              id="email"
              type="email"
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
        <section className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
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
                  <optgroup key={zone} label={zone}>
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
              placeholder={dict.checkout.addressHint}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={inputClass(fieldErrors.address)}
            />
            {fieldErrors.address && (
              <p className="text-xs font-semibold text-red-500">{fieldErrors.address}</p>
            )}
          </div>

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
        </section>

        {/* 03 Payment Method (COD + InstaPay only) */}
        <section className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-ochre text-xs font-extrabold text-[#0b130f]">
              03
            </span>
            <h2 className="text-base font-extrabold text-ink">{dict.checkout.payment}</h2>
          </div>

          <div className="grid gap-3">
            {/* Cash on Delivery */}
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
                  className="mt-1 h-4 w-4 accent-pine"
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

            {/* InstaPay */}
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
                  className="mt-1 h-4 w-4 accent-pine"
                />
                <div className="flex-1 space-y-1">
                  <p className="text-sm font-extrabold text-ink">{dict.checkout.instapay}</p>
                  <p className="text-xs text-ink-muted">{dict.checkout.instapayDesc}</p>
                </div>
              </div>
            </label>
          </div>
        </section>
      </div>

      {/* Right: Sticky Order Summary */}
      <aside className="lg:col-span-5 lg:sticky lg:top-28 surface-card rounded-3xl p-5 sm:p-6 space-y-5">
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
                <p className="text-xs text-ink-muted" dir="ltr">
                  {line.components.map((c) => `${c.slotLabel}: ${c.variantName}`).join(" · ")}
                </p>
              )}
            </li>
          ))}

          {(priced?.gifts ?? []).map((gift) => (
            <li key={gift.giftKind} className="py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="rounded-full bg-ochre/20 px-2 py-0.5 text-[10px] font-extrabold text-ochre-dark shrink-0">
                  {dict.common.free}
                </span>
                <span className="font-bold text-pine-text truncate" dir="ltr">
                  {gift.name}
                </span>
              </div>
              <span className="text-xs text-ink-muted line-through shrink-0">
                {formatMoney(gift.worth, locale)}
              </span>
            </li>
          ))}
        </ul>

        {priced?.freeGameUnlocked && priced.availableFreeGames.length > 0 && (
          <div className="rounded-2xl bg-pine/10 border border-pine/25 p-3.5 space-y-1.5">
            <label htmlFor="checkoutFreeGame" className="block text-xs font-bold text-pine-text">
              {dict.gifts.chooseGame}
            </label>
            <select
              id="checkoutFreeGame"
              value={freeGameProductId ?? ""}
              onChange={(e) => selectFreeGame(e.target.value ? Number(e.target.value) : null)}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink"
            >
              <option value="">{dict.gifts.teamPick}</option>
              {priced.availableFreeGames.map((g) => (
                <option key={g.productId} value={g.productId}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Inline promo code box */}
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
              className="flex-1 rounded-xl border border-line bg-canvas px-3 py-2.5 text-xs font-bold uppercase tracking-wider text-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-muted focus:border-pine focus:bg-surface focus:outline-none"
            />
            {promoCode ? (
              <button
                type="button"
                onClick={() => {
                  setPromoInput("");
                  removePromo();
                }}
                className="rounded-xl border border-line bg-canvas px-3 py-2 text-xs font-bold text-ink-muted hover:text-ink"
              >
                {dict.cart.removePromo}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => displayedPromo.trim() && applyPromo(displayedPromo)}
                className="rounded-xl bg-ink px-4 py-2 text-xs font-bold text-ink-inv hover:bg-pine hover:text-white transition-colors"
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

        {/* Totals */}
        <div className="space-y-2 border-t border-line pt-4 text-sm">
          <div className="flex justify-between text-ink-muted">
            <span>{dict.cart.subtotal}</span>
            <span className="font-bold text-ink">
              {formatMoney(priced?.subtotal ?? 0, locale)}
            </span>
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
            <span className="font-bold text-ink">
              {priced?.shippingFee !== null && priced?.shippingFee !== undefined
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

        <button
          type="submit"
          disabled={submitting || loading || !priced || Boolean(priced.hasIssues)}
          className="glare-btn w-full rounded-full bg-ochre px-6 py-4 text-sm font-extrabold text-[#0b130f] shadow-xl shadow-ochre/25 hover:bg-ochre-hover disabled:opacity-60 disabled:cursor-not-allowed"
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
    </form>
  );
}
