"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Bundle, Governorate, OrderSource, StoreSettings } from "@/db/schema";
import type { CartItem, PricedCart } from "@/lib/cart-types";
import { formatMoney } from "@/lib/format";
import type { ProductWithVariants } from "@/lib/pricing";

const FIELD_CLS =
  "w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-pine focus:bg-surface focus:outline-none";

const SOURCES: Array<{ value: OrderSource; label: string }> = [
  { value: "instagram", label: "Instagram DM" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "phone", label: "Phone Call" },
  { value: "manual", label: "Manual / Walk-in" },
];

function buildDefaultBundleSlots(
  bundle: Bundle | undefined,
  productMap: Map<number, ProductWithVariants>,
): Record<string, { productId: number; variantId: number }> {
  if (!bundle) return {};
  const next: Record<string, { productId: number; variantId: number }> = {};
  for (const slot of bundle.slots) {
    const firstProd = slot.productIds
      .map((pid) => productMap.get(pid))
      .find((p) => p && p.active && p.variants.some((v) => v.active));
    const firstVar =
      firstProd?.variants.find((v) => v.active && v.stock > 0) ??
      firstProd?.variants.find((v) => v.active);
    if (firstProd && firstVar) {
      next[slot.key] = { productId: firstProd.id, variantId: firstVar.id };
    }
  }
  return next;
}

export function ManualOrderForm({
  products,
  bundles,
  governorates,
  settings,
}: {
  products: ProductWithVariants[];
  bundles: Bundle[];
  governorates: Governorate[];
  settings: StoreSettings;
}) {
  const router = useRouter();

  const purchasableProducts = useMemo(
    () => products.filter((p) => p.active && !p.giftOnly && p.variants.some((v) => v.active)),
    [products],
  );
  const singleGames = useMemo(
    () =>
      products.filter(
        (p) =>
          p.active &&
          p.category === "games" &&
          p.gameType === "single" &&
          p.variants.some((v) => v.active && v.stock > 0),
      ),
    [products],
  );
  const activeBundles = useMemo(() => bundles.filter((b) => b.active), [bundles]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const [items, setItems] = useState<CartItem[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<number>(purchasableProducts[0]?.id ?? 0);
  const selectedProduct = productMap.get(selectedProductId) ?? purchasableProducts[0];
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    selectedProduct?.variants.find((v) => v.active && v.stock > 0)?.id ??
      selectedProduct?.variants.find((v) => v.active)?.id ??
      0,
  );
  const [productQty, setProductQty] = useState(1);

  const [selectedBundleId, setSelectedBundleId] = useState<number>(activeBundles[0]?.id ?? 0);
  const selectedBundle = activeBundles.find((b) => b.id === selectedBundleId) ?? activeBundles[0];
  const [bundleSlotSelections, setBundleSlotSelections] = useState<
    Record<string, { productId: number; variantId: number }>
  >(() => buildDefaultBundleSlots(activeBundles[0], productMap));
  const [bundleQty, setBundleQty] = useState(1);

  const handleProductChange = (nextProdId: number) => {
    setSelectedProductId(nextProdId);
    const prod = productMap.get(nextProdId);
    if (!prod) return;
    const activeVars = prod.variants.filter((v) => v.active);
    const firstInStock = activeVars.find((v) => v.stock > 0) ?? activeVars[0];
    setSelectedVariantId(firstInStock?.id ?? 0);
  };

  const handleBundleChange = (nextBundleId: number) => {
    setSelectedBundleId(nextBundleId);
    const nextBundle = activeBundles.find((b) => b.id === nextBundleId);
    setBundleSlotSelections(buildDefaultBundleSlots(nextBundle, productMap));
  };

  const [promoCode, setPromoCode] = useState("");
  const [freeGameProductId, setFreeGameProductId] = useState<number | null>(singleGames[0]?.id ?? null);
  const [source, setSource] = useState<OrderSource>("instagram");
  const [locale, setLocale] = useState<"ar" | "en">("ar");
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [altPhone, setAltPhone] = useState("");
  const [email, setEmail] = useState("");
  const [governorateCode, setGovernorateCode] = useState(governorates[0]?.code ?? "CAI");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "instapay">("cod");
  const [markConfirmed, setMarkConfirmed] = useState(true);

  const [pricedState, setPricedState] = useState<{
    key: string;
    data: PricedCart | null;
    error: boolean;
  }>({
    key: "",
    data: null,
    error: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasBundle = items.some((i) => i.kind === "bundle");
  const pricingKey = useMemo(
    () =>
      items.length === 0
        ? ""
        : JSON.stringify({
            items,
            promoCode: promoCode.trim() || null,
            freeGameProductId: hasBundle && settings.freeGameEnabled ? freeGameProductId : null,
            governorateCode,
          }),
    [items, promoCode, freeGameProductId, governorateCode, hasBundle, settings.freeGameEnabled],
  );

  // Live server pricing preview
  useEffect(() => {
    if (!pricingKey) return;
    const controller = new AbortController();
    fetch("/api/cart/price", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: pricingKey,
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: PricedCart) => {
        if (!controller.signal.aborted && data && Array.isArray(data.lines)) {
          setPricedState({ key: pricingKey, data, error: false });
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (!controller.signal.aborted) {
          setPricedState((prev) => ({ key: pricingKey, data: prev.data, error: true }));
        }
      });

    return () => controller.abort();
  }, [pricingKey]);

  const priced = items.length === 0 ? null : pricedState.data;
  const pricingLoading = Boolean(pricingKey) && pricedState.key !== pricingKey;
  const pricingFailed = Boolean(pricingKey) && pricedState.key === pricingKey && pricedState.error;

  const addProductLine = () => {
    if (!selectedProduct || !selectedVariantId) return;
    const key = `p:${selectedProduct.id}:${selectedVariantId}`;
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + productQty } : i));
      }
      return [
        ...prev,
        {
          key,
          kind: "product",
          productId: selectedProduct.id,
          variantId: selectedVariantId,
          quantity: Math.max(1, productQty),
        },
      ];
    });
    setProductQty(1);
  };

  const addBundleLine = () => {
    if (!selectedBundle) return;
    const selections = selectedBundle.slots
      .map((slot) => {
        const picked = bundleSlotSelections[slot.key];
        if (!picked) return null;
        return { slotKey: slot.key, productId: picked.productId, variantId: picked.variantId };
      })
      .filter((s): s is { slotKey: string; productId: number; variantId: number } => Boolean(s));

    if (selections.length !== selectedBundle.slots.length) {
      setError("Pick a colorway for every bundle slot first.");
      return;
    }

    const sig = selections.map((s) => `${s.slotKey}=${s.productId}:${s.variantId}`).join("|");
    const key = `b:${selectedBundle.id}:${sig}`;
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + bundleQty } : i));
      }
      return [
        ...prev,
        {
          key,
          kind: "bundle",
          bundleId: selectedBundle.id,
          selections,
          quantity: Math.max(1, bundleQty),
        },
      ];
    });
    setBundleQty(1);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError("Add at least one item or bundle.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items,
          promoCode: promoCode.trim() || null,
          freeGameProductId: hasBundle && settings.freeGameEnabled ? freeGameProductId : null,
          customerName: customerName.trim(),
          phone: phone.trim(),
          altPhone: altPhone.trim() || null,
          email: email.trim() || null,
          governorateCode,
          city: city.trim(),
          address: address.trim(),
          notes: notes.trim() || null,
          adminNotes: adminNotes.trim() || null,
          paymentMethod,
          locale,
          source,
          markConfirmed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const firstIssue = Array.isArray(data.issues) && data.issues[0];
        const detail =
          firstIssue && typeof firstIssue.message === "string"
            ? `${Array.isArray(firstIssue.path) && firstIssue.path.length ? `${firstIssue.path.join(".")}: ` : ""}${firstIssue.message}`
            : data.error || "Could not create order.";
        setError(detail);
        return;
      }
      router.push(`/admin/orders/${data.order.id}`);
      router.refresh();
    } catch {
      setError("Network error while creating order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/orders" className="text-xs font-bold text-ink-muted hover:text-pine-text">
            ← Back to orders
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink mt-1">
            Create Manual Order
          </h1>
          <p className="text-xs text-ink-muted">
            Log Instagram DM, WhatsApp, or phone orders with real-time stock deduction and pricing.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-bold text-red-500">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Add Product */}
          <section className="surface-card rounded-3xl p-5 space-y-4">
            <h2 className="text-sm font-extrabold text-ink">1. Add Individual Item</h2>
            <div className="grid gap-3 sm:grid-cols-12 items-end">
              <label className="sm:col-span-5 flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Product</span>
                <select
                  value={selectedProductId}
                  onChange={(e) => handleProductChange(Number(e.target.value))}
                  className={FIELD_CLS}
                >
                  {purchasableProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatMoney(p.price, "en")}
                    </option>
                  ))}
                </select>
              </label>

              <label className="sm:col-span-4 flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Colorway</span>
                <select
                  value={selectedVariantId}
                  onChange={(e) => setSelectedVariantId(Number(e.target.value))}
                  className={FIELD_CLS}
                >
                  {(selectedProduct?.variants.filter((v) => v.active) ?? []).map((v) => (
                    <option key={v.id} value={v.id} disabled={v.stock <= 0}>
                      {v.name} ({v.stock} in stock)
                    </option>
                  ))}
                </select>
              </label>

              <label className="sm:col-span-3 flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Qty</span>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={productQty}
                    onChange={(e) => setProductQty(Math.max(1, Number(e.target.value) || 1))}
                    className={`${FIELD_CLS} w-16`}
                  />
                  <button
                    type="button"
                    onClick={addProductLine}
                    className="rounded-xl bg-pine px-3.5 py-2 text-xs font-bold text-white hover:bg-pine-dark shrink-0"
                  >
                    + Add
                  </button>
                </div>
              </label>
            </div>
          </section>

          {/* Add Bundle */}
          {activeBundles.length > 0 && (
            <section className="surface-card rounded-3xl p-5 space-y-4">
              <h2 className="text-sm font-extrabold text-ink">2. Or Add Bundle Kit</h2>
              <div className="grid gap-3 sm:grid-cols-12 items-end">
                <label className="sm:col-span-8 flex flex-col gap-1 text-xs font-bold text-ink">
                  <span>Bundle</span>
                  <select
                    value={selectedBundleId}
                    onChange={(e) => handleBundleChange(Number(e.target.value))}
                    className={FIELD_CLS}
                  >
                    {activeBundles.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} — {formatMoney(b.price, "en")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="sm:col-span-4 flex flex-col gap-1 text-xs font-bold text-ink">
                  <span>Qty</span>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={bundleQty}
                      onChange={(e) => setBundleQty(Math.max(1, Number(e.target.value) || 1))}
                      className={`${FIELD_CLS} w-16`}
                    />
                    <button
                      type="button"
                      onClick={addBundleLine}
                      className="rounded-xl bg-ochre px-3.5 py-2 text-xs font-extrabold text-[#0b130f] hover:bg-ochre-hover shrink-0"
                    >
                      + Add Kit
                    </button>
                  </div>
                </label>
              </div>

              {selectedBundle && (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {selectedBundle.slots.map((slot) => {
                    const allowedProducts = slot.productIds
                      .map((pid) => productMap.get(pid))
                      .filter((p): p is ProductWithVariants => Boolean(p && p.active));
                    const current = bundleSlotSelections[slot.key];
                    const chosenProduct =
                      (current ? productMap.get(current.productId) : null) ?? allowedProducts[0];
                    return (
                      <div
                        key={slot.key}
                        className="rounded-2xl border border-line bg-canvas p-3 space-y-2"
                      >
                        <p className="text-[11px] font-extrabold text-ink">{slot.labelEn}</p>
                        {allowedProducts.length > 1 && (
                          <select
                            value={chosenProduct?.id ?? ""}
                            onChange={(e) => {
                              const nextProd = productMap.get(Number(e.target.value));
                              const firstVar =
                                nextProd?.variants.find((v) => v.active && v.stock > 0) ??
                                nextProd?.variants.find((v) => v.active);
                              if (nextProd && firstVar) {
                                setBundleSlotSelections((prev) => ({
                                  ...prev,
                                  [slot.key]: { productId: nextProd.id, variantId: firstVar.id },
                                }));
                              }
                            }}
                            className="w-full rounded-lg border border-line bg-surface px-2 py-1 text-xs text-ink"
                          >
                            {allowedProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <select
                          value={current?.variantId ?? ""}
                          onChange={(e) => {
                            if (!chosenProduct) return;
                            setBundleSlotSelections((prev) => ({
                              ...prev,
                              [slot.key]: {
                                productId: chosenProduct.id,
                                variantId: Number(e.target.value),
                              },
                            }));
                          }}
                          className="w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink"
                        >
                          {(chosenProduct?.variants.filter((v) => v.active) ?? []).map((v) => (
                            <option key={v.id} value={v.id} disabled={v.stock <= 0}>
                              {v.name} ({v.stock} left)
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Customer & Shipping */}
          <section className="surface-card rounded-3xl p-5 space-y-4">
            <h2 className="text-sm font-extrabold text-ink">3. Customer &amp; Delivery</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Order Source</span>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value as OrderSource)}
                  className={FIELD_CLS}
                >
                  {SOURCES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Customer Language (for WhatsApp &amp; receipt)</span>
                <select
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as "ar" | "en")}
                  className={FIELD_CLS}
                >
                  <option value="ar">Arabic (العربية)</option>
                  <option value="en">English</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Customer Name *</span>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full name"
                  className={FIELD_CLS}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Egyptian Mobile *</span>
                <input
                  required
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className={FIELD_CLS}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Alt Phone (optional)</span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={altPhone}
                  onChange={(e) => setAltPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className={FIELD_CLS}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Email (optional)</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className={FIELD_CLS}
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Governorate *</span>
                <select
                  value={governorateCode}
                  onChange={(e) => setGovernorateCode(e.target.value)}
                  className={FIELD_CLS}
                >
                  {governorates.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.nameEn} ({formatMoney(g.fee, "en")})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Area / City *</span>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. New Cairo, Maadi, Smouha"
                  className={FIELD_CLS}
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-xs font-bold text-ink">
              <span>Full Street Address *</span>
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Building, street, floor, landmark"
                className={FIELD_CLS}
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Delivery Notes (visible on packing slip)</span>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Call 30 mins before arrival"
                  className={FIELD_CLS}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-ink">
                <span>Internal Admin Notes</span>
                <input
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="e.g. IG handle @username"
                  className={FIELD_CLS}
                />
              </label>
            </div>
          </section>
        </div>

        {/* Right Sticky Summary */}
        <aside className="lg:col-span-5 surface-card rounded-3xl p-5 space-y-4 lg:sticky lg:top-6">
          <h2 className="text-base font-extrabold text-ink">Order Summary</h2>

          {items.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line p-6 text-center text-xs text-ink-muted">
              No items added yet. Pick products or bundles on the left.
            </p>
          ) : (
            <ul className="divide-y divide-line text-xs">
              {items.map((item) => {
                const pricedLine = priced?.lines.find((l) => l.key === item.key);
                return (
                  <li key={item.key} className="py-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-ink">
                        {pricedLine?.name ?? (item.kind === "product" ? `Product #${item.productId}` : `Bundle #${item.bundleId}`)}
                      </p>
                      {pricedLine?.variantName && (
                        <p className="text-ink-muted">{pricedLine.variantName}</p>
                      )}
                      {pricedLine?.components && (
                        <p className="text-[11px] text-ink-muted">
                          {pricedLine.components
                            .map((c) => `${c.slotLabel}: ${c.productName} (${c.variantName})`)
                            .join(" · ")}
                        </p>
                      )}
                      {pricedLine?.issue && (
                        <p className="text-[11px] font-bold text-red-500 mt-0.5">
                          Issue: {pricedLine.issue.code}
                          {typeof pricedLine.issue.available === "number"
                            ? ` (${pricedLine.issue.available} available)`
                            : ""}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex items-center rounded-full border border-line bg-canvas">
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) =>
                              prev
                                .map((x) => (x.key === item.key ? { ...x, quantity: x.quantity - 1 } : x))
                                .filter((x) => x.quantity > 0),
                            )
                          }
                          className="px-2 py-0.5 font-bold text-ink"
                        >
                          −
                        </button>
                        <span className="px-1.5 font-bold text-ink">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) =>
                              prev.map((x) =>
                                x.key === item.key ? { ...x, quantity: x.quantity + 1 } : x,
                              ),
                            )
                          }
                          className="px-2 py-0.5 font-bold text-ink"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((x) => x.key !== item.key))}
                        className="text-red-500 font-bold hover:underline"
                      >
                        ✕
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {hasBundle && settings.freeGameEnabled && singleGames.length > 0 && (
            <label className="flex flex-col gap-1 text-xs font-bold text-ink">
              <span>Free Party Game Gift</span>
              <select
                value={freeGameProductId ?? ""}
                onChange={(e) => setFreeGameProductId(e.target.value ? Number(e.target.value) : null)}
                className={FIELD_CLS}
              >
                {settings.surpriseMeGiftEnabled !== false && (
                  <option value="">Surprise me (team&apos;s pick)</option>
                )}
                {singleGames.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="space-y-1">
            <label className="flex flex-col gap-1 text-xs font-bold text-ink">
              <span>Promo Code (optional)</span>
              <input
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="e.g. WINTER15"
                className={`${FIELD_CLS} uppercase`}
              />
            </label>
            {priced && promoCode.trim() && priced.promo.status !== "none" && (
              <p
                className={`text-[11px] font-bold ${
                  priced.promo.status === "applied" ? "text-pine-text" : "text-ochre-dark"
                }`}
              >
                {priced.promo.status === "applied"
                  ? `Promo ${priced.promo.code} applied (−${formatMoney(priced.promoDiscount, "en")})`
                  : priced.promo.status === "not_better"
                    ? `Auto ${priced.autoDiscountPercent}% discount is already better (code won't stack).`
                    : `Promo rejected: ${priced.promo.status.replace(/_/g, " ")}`}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
            <button
              type="button"
              onClick={() => setPaymentMethod("cod")}
              className={`rounded-xl border px-3 py-2.5 text-center transition-colors ${
                paymentMethod === "cod"
                  ? "border-pine bg-pine/15 text-pine-text"
                  : "border-line bg-canvas text-ink-muted"
              }`}
            >
              Cash on Delivery
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod("instapay")}
              className={`rounded-xl border px-3 py-2.5 text-center transition-colors ${
                paymentMethod === "instapay"
                  ? "border-pine bg-pine/15 text-pine-text"
                  : "border-line bg-canvas text-ink-muted"
              }`}
            >
              InstaPay
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-ink">
            <input
              type="checkbox"
              checked={markConfirmed}
              onChange={(e) => setMarkConfirmed(e.target.checked)}
              className="accent-pine h-4 w-4"
            />
            Mark order Confirmed immediately
          </label>

          {priced && (
            <div className="space-y-1.5 border-t border-line pt-3 text-xs">
              {priced.gifts.length > 0 && (
                <div className="rounded-xl bg-pine/10 border border-pine/25 px-3 py-2 space-y-0.5 text-pine-text font-bold">
                  {priced.gifts.map((g, idx) => (
                    <p key={idx}>+ FREE: {g.name}</p>
                  ))}
                </div>
              )}
              <div className="flex justify-between text-ink-muted">
                <span>Subtotal</span>
                <span>{formatMoney(priced.subtotal, "en")}</span>
              </div>
              {priced.autoDiscount > 0 && (
                <div className="flex justify-between text-pine-text font-bold">
                  <span>Auto Discount</span>
                  <span>−{formatMoney(priced.autoDiscount, "en")}</span>
                </div>
              )}
              {priced.promoDiscount > 0 && (
                <div className="flex justify-between text-pine-text font-bold">
                  <span>Promo ({priced.promo.code})</span>
                  <span>−{formatMoney(priced.promoDiscount, "en")}</span>
                </div>
              )}
              <div className="flex justify-between text-ink-muted">
                <span>Shipping</span>
                <span className={priced.freeShippingApplied ? "font-bold text-pine-text" : ""}>
                  {priced.freeShippingApplied
                    ? "FREE"
                    : priced.shippingFee != null
                      ? formatMoney(priced.shippingFee, "en")
                      : "—"}
                </span>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-base font-extrabold text-ink">
                <span>Total {pricingLoading ? "…" : ""}</span>
                <span>{formatMoney(priced.total, "en")}</span>
              </div>
              {pricingFailed && (
                <p className="text-[11px] font-bold text-red-500">
                  Could not refresh live pricing preview — check connection before submitting.
                </p>
              )}
              {priced.hasIssues && (
                <p className="text-[11px] font-bold text-red-500">
                  Resolve stock/availability issues above before submitting.
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || items.length === 0 || Boolean(priced?.hasIssues)}
            className="glare-btn w-full rounded-full bg-pine px-6 py-3 text-sm font-extrabold text-white shadow-md shadow-pine/20 hover:bg-pine-dark disabled:opacity-50"
          >
            {submitting ? "Creating Order…" : "Create Order & Deduct Stock"}
          </button>
        </aside>
      </div>
    </form>
  );
}
