"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Bundle, BundleSlot, Season } from "@/db/schema";
import {
  resolveOrganizerProduct,
  summarizeBundleIncludedProducts,
} from "@/lib/catalog-relations";
import { formatMoney } from "@/lib/format";
import type { ProductWithVariants } from "@/lib/pricing";

const SEASONS: Season[] = ["core", "winter", "summer"];

type BundleDiscountMode = "none" | "fixed" | "percent" | "custom";

function computeSlotsSeparateTotal(slots: BundleSlot[], productById: Map<number, ProductWithVariants>): number {
  let total = 0;
  for (const slot of slots) {
    const first = slot.productIds.map((pid) => productById.get(pid)).find(Boolean);
    if (first) total += first.price;
  }
  return total;
}

const FIELD_CLS =
  "w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-pine focus:bg-surface focus:outline-none";

function nextSlotKey(existing: BundleSlot[]): string {
  const used = new Set(existing.map((s) => s.key));
  let n = existing.length + 1;
  while (used.has(`slot-${n}`)) {
    n += 1;
  }
  return `slot-${n}`;
}

export function BundlesManager({
  initialBundles,
  products,
  trunkOrganizerProductId = null,
  freeGameEnabled = true,
  trunkOrganizerEnabled = true,
}: {
  initialBundles: Bundle[];
  products: ProductWithVariants[];
  trunkOrganizerProductId?: number | null;
  freeGameEnabled?: boolean;
  trunkOrganizerEnabled?: boolean;
}) {
  const router = useRouter();
  const [bundles, setBundles] = useState(initialBundles);
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [discountMode, setDiscountMode] = useState<BundleDiscountMode>("none");
  const [discountValue, setDiscountValue] = useState("0");
  const [customPrice, setCustomPrice] = useState("0");
  const [taglineEn, setTaglineEn] = useState("");
  const [taglineAr, setTaglineAr] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [unlocksTrunkOrganizer, setUnlocksTrunkOrganizer] = useState(false);
  const [seasons, setSeasons] = useState<Season[]>(["core"]);
  const [active, setActive] = useState(true);
  const [featured, setFeatured] = useState(true);
  const [slots, setSlots] = useState<BundleSlot[]>([]);

  const purchasableProducts = useMemo(() => products.filter((p) => !p.giftOnly), [products]);
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const purchasableIds = useMemo(
    () => new Set(purchasableProducts.map((p) => p.id)),
    [purchasableProducts],
  );
  const organizerProductName =
    resolveOrganizerProduct(products, { trunkOrganizerProductId })?.name ?? "Trunk Organizer Box";

  const separateTotal = useMemo(
    () => computeSlotsSeparateTotal(slots, productById),
    [slots, productById],
  );

  const computedPrice = useMemo(() => {
    if (discountMode === "none") return separateTotal;
    if (discountMode === "fixed") {
      const off = Math.max(0, Math.round(Number(discountValue) || 0));
      return Math.max(0, separateTotal - off);
    }
    if (discountMode === "percent") {
      const pct = Math.min(100, Math.max(0, Number(discountValue) || 0));
      return Math.max(0, Math.round(separateTotal * (1 - pct / 100)));
    }
    return Math.max(0, Math.round(Number(customPrice) || 0));
  }, [discountMode, discountValue, customPrice, separateTotal]);

  const effectiveDiscountEgp = Math.max(0, separateTotal - computedPrice);
  const effectiveDiscountPct =
    separateTotal > 0 && effectiveDiscountEgp > 0
      ? Math.round((effectiveDiscountEgp / separateTotal) * 100)
      : 0;

  const reload = async () => {
    const res = await fetch("/api/admin/bundles");
    if (res.ok) {
      const data = await res.json();
      setBundles(data.bundles);
    }
    router.refresh();
  };

  const openNew = () => {
    setEditingId("new");
    setName("");
    setSlug("");
    const defaultPid = purchasableProducts[0]?.id;
    const initialSlots: BundleSlot[] = defaultPid
      ? [{ key: "slot-1", labelEn: "Item 1", labelAr: "قطعة 1", productIds: [defaultPid] }]
      : [];
    const initialSeparate = computeSlotsSeparateTotal(initialSlots, productById);
    setDiscountMode("none");
    setDiscountValue("0");
    setCustomPrice(String(initialSeparate));
    setTaglineEn("");
    setTaglineAr("");
    setDescriptionEn("");
    setDescriptionAr("");
    setImageUrl("");
    setUnlocksTrunkOrganizer(false);
    setSeasons(["core"]);
    setActive(true);
    setFeatured(false);
    setSlots(initialSlots);
    setMessage(null);
  };

  const openEdit = (b: Bundle) => {
    setEditingId(b.id);
    setName(b.name);
    setSlug(b.slug);
    const sep = computeSlotsSeparateTotal(b.slots, productById);
    if (b.price === sep) {
      setDiscountMode("none");
      setDiscountValue("0");
    } else if (b.price < sep) {
      setDiscountMode("fixed");
      setDiscountValue(String(sep - b.price));
    } else {
      setDiscountMode("custom");
      setDiscountValue("0");
    }
    setCustomPrice(String(b.price));
    setTaglineEn(b.taglineEn);
    setTaglineAr(b.taglineAr);
    setDescriptionEn(b.descriptionEn);
    setDescriptionAr(b.descriptionAr);
    setImageUrl(b.imageUrl ?? "");
    setUnlocksTrunkOrganizer(b.unlocksTrunkOrganizer);
    setSeasons(b.seasons.length ? b.seasons : ["core"]);
    setActive(b.active);
    setFeatured(b.featured);
    setSlots(b.slots);
    setMessage(null);
  };

  const handleImageUpload = async (file: File) => {
    setBusy(true);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ ok: false, text: data.error || "Upload failed" });
        return;
      }
      setImageUrl(data.url);
    } finally {
      setBusy(false);
    }
  };

  const toggleSlotProduct = (slotIdx: number, productId: number) => {
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== slotIdx) return s;
        const validExisting = s.productIds.filter((pid) => purchasableIds.has(pid));
        if (validExisting.includes(productId)) {
          if (validExisting.length <= 1) return s;
          return { ...s, productIds: validExisting.filter((pid) => pid !== productId) };
        }
        return { ...s, productIds: [...validExisting, productId] };
      }),
    );
  };

  const saveBundle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);

    const sanitizedSlots = slots.map((s) => ({
      ...s,
      productIds: s.productIds.filter((pid) => purchasableIds.has(pid)),
    }));
    if (sanitizedSlots.length === 0 || sanitizedSlots.some((s) => s.productIds.length === 0)) {
      setMessage({ ok: false, text: "Every slot must reference at least one existing product." });
      setBusy(false);
      return;
    }

    const payload = {
      name: name.trim(),
      slug: slug.trim().toLowerCase(),
      price: computedPrice,
      taglineEn,
      taglineAr,
      descriptionEn,
      descriptionAr,
      imageUrl: imageUrl.trim() || null,
      unlocksTrunkOrganizer,
      seasons,
      active,
      featured,
      slots: sanitizedSlots,
    };

    try {
      const url = editingId === "new" ? "/api/admin/bundles" : `/api/admin/bundles/${editingId}`;
      const method = editingId === "new" ? "POST" : "PATCH";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ ok: false, text: data.error || "Could not save bundle" });
        return;
      }
      setEditingId(null);
      await reload();
      setMessage({ ok: true, text: "Bundle saved." });
    } finally {
      setBusy(false);
    }
  };

  const removeBundle = async (id: number) => {
    if (!window.confirm("Delete this bundle?")) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/bundles/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMessage({ ok: false, text: data.error || "Could not delete bundle" });
        return;
      }
      await reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Bundles</h1>
          <p className="text-xs text-ink-muted">
            Every bundle unlocks a free party game. Toggle &ldquo;Unlocks Free {organizerProductName}&rdquo; for flagship kits.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="glare-btn rounded-full bg-pine px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark"
        >
          + Add Bundle
        </button>
      </div>

      {message && (
        <div
          className={`rounded-2xl px-4 py-2.5 text-xs font-bold ${
            message.ok
              ? "border border-pine/30 bg-pine/15 text-pine-text"
              : "border border-red-500/30 bg-red-500/10 text-red-500"
          }`}
        >
          {message.text}
        </div>
      )}

      {editingId !== null && (
        <form onSubmit={saveBundle} className="rounded-3xl border-2 border-pine/45 bg-surface p-6 space-y-4 shadow-lg">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ink">
              {editingId === "new" ? "New Bundle" : `Edit: ${name}`}
            </h2>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="text-xs font-bold text-ink-muted hover:text-ink"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Name (EN)</span>
              <input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (editingId === "new") {
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
                  }
                }}
                required
                className={FIELD_CLS}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Slug</span>
              <input value={slug} onChange={(e) => setSlug(e.target.value)} required className={FIELD_CLS} />
            </label>
          </div>

          {/* Per-Bundle Discount & Pricing Calculator */}
          <div className="rounded-2xl border border-line bg-canvas/70 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-ink">
                  Bundle Pricing &amp; Individual Discount
                </p>
                <p className="text-[11px] text-ink-muted">
                  Set any discount you want on this bundle (or keep full price). Storewide product auto-discount will not apply on top of bundles.
                </p>
              </div>
              <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold text-ink-muted">
                Items total: <strong className="text-ink">{formatMoney(separateTotal, "en")}</strong>
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "none", label: "No Discount (Full Price)" },
                  { id: "fixed", label: "Fixed EGP Off" },
                  { id: "percent", label: "Percent % Off" },
                  { id: "custom", label: "Custom Price" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.id === "fixed" && discountMode !== "fixed") {
                      setDiscountValue(String(Math.max(0, separateTotal - computedPrice)));
                    } else if (m.id === "percent" && discountMode !== "percent") {
                      setDiscountValue(String(effectiveDiscountPct));
                    } else if (m.id === "custom" && discountMode !== "custom") {
                      setCustomPrice(String(computedPrice));
                    }
                    setDiscountMode(m.id);
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    discountMode === m.id
                      ? "bg-pine text-white shadow-xs"
                      : "border border-line bg-surface text-ink-muted hover:text-ink"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 items-end">
              {discountMode === "fixed" && (
                <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                  <span>Discount Amount (EGP off — up to {formatMoney(separateTotal, "en")})</span>
                  <input
                    type="number"
                    min={0}
                    max={separateTotal}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className={FIELD_CLS}
                  />
                </label>
              )}

              {discountMode === "percent" && (
                <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                  <span>Discount Percent (0% – 100%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className={FIELD_CLS}
                  />
                </label>
              )}

              {discountMode === "custom" && (
                <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                  <span>Custom Final Bundle Price (EGP)</span>
                  <input
                    type="number"
                    min={0}
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    required
                    className={FIELD_CLS}
                  />
                </label>
              )}

              <div
                className={`rounded-xl border border-line bg-surface px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
                  discountMode === "none" ? "sm:col-span-2" : ""
                }`}
              >
                <div className="space-y-0.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Final Bundle Price
                  </p>
                  <p className="text-lg font-extrabold text-ink">
                    {formatMoney(computedPrice, "en")}
                  </p>
                </div>
                <div className="text-end">
                  {effectiveDiscountEgp > 0 ? (
                    <span className="inline-flex items-center rounded-full bg-ochre/20 border border-ochre/35 px-3 py-1 text-xs font-extrabold text-ochre-dark">
                      Discount: −{formatMoney(effectiveDiscountEgp, "en")} ({effectiveDiscountPct}% off)
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-line bg-canvas px-3 py-1 text-xs font-bold text-ink-muted">
                      No discount
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Tagline (EN)</span>
              <input value={taglineEn} onChange={(e) => setTaglineEn(e.target.value)} className={FIELD_CLS} />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Tagline (AR)</span>
              <input dir="rtl" value={taglineAr} onChange={(e) => setTaglineAr(e.target.value)} className={FIELD_CLS} />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Description (EN)</span>
              <textarea rows={2} value={descriptionEn} onChange={(e) => setDescriptionEn(e.target.value)} className={FIELD_CLS} />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Description (AR)</span>
              <textarea dir="rtl" rows={2} value={descriptionAr} onChange={(e) => setDescriptionAr(e.target.value)} className={FIELD_CLS} />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 items-end">
            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Bundle Photo URL (leave blank for vector illustration)</span>
              <input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="/api/uploads/... or https://..."
                className={FIELD_CLS}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Or Upload Photo (JPG/PNG/WebP, max 5MB)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImageUpload(file);
                }}
                className="block w-full text-xs text-ink-muted"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-bold text-ink">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={unlocksTrunkOrganizer}
                onChange={(e) => setUnlocksTrunkOrganizer(e.target.checked)}
                className="accent-pine"
              />
              Unlocks Free {organizerProductName}
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-pine" />
              Active
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} className="accent-pine" />
              Featured on Home
            </label>
            <div className="flex items-center gap-2">
              <span className="text-ink-muted">Seasons:</span>
              {SEASONS.map((s) => (
                <label key={s} className="inline-flex items-center gap-1 capitalize">
                  <input
                    type="checkbox"
                    checked={seasons.includes(s)}
                    onChange={() =>
                      setSeasons((prev) =>
                        prev.includes(s) ? (prev.length > 1 ? prev.filter((x) => x !== s) : prev) : [...prev, s],
                      )
                    }
                    className="accent-pine"
                  />
                  {s}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-line pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">Bundle Slots</span>
              <button
                type="button"
                disabled={purchasableProducts.length === 0}
                onClick={() =>
                  setSlots((prev) => {
                    const key = nextSlotKey(prev);
                    return [
                      ...prev,
                      {
                        key,
                        labelEn: `Item ${prev.length + 1}`,
                        labelAr: `قطعة ${prev.length + 1}`,
                        productIds: [purchasableProducts[0].id],
                      },
                    ];
                  })
                }
                className="text-xs font-bold text-pine-text hover:underline disabled:opacity-40"
              >
                + Add Slot
              </button>
            </div>

            {slots.map((slot, idx) => {
              const hasMissingProduct = slot.productIds.some((pid) => !purchasableIds.has(pid));
              return (
                <div key={slot.key} className="rounded-2xl border border-line bg-canvas p-3.5 space-y-2.5">
                  <div className="grid gap-2 sm:grid-cols-3 items-center">
                    <input
                      value={slot.labelEn}
                      onChange={(e) =>
                        setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, labelEn: e.target.value } : s)))
                      }
                      placeholder="Label EN"
                      className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                    />
                    <input
                      dir="rtl"
                      value={slot.labelAr}
                      onChange={(e) =>
                        setSlots((prev) => prev.map((s, i) => (i === idx ? { ...s, labelAr: e.target.value } : s)))
                      }
                      placeholder="Label AR"
                      className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setSlots((prev) => prev.filter((_, i) => i !== idx))}
                        disabled={slots.length <= 1}
                        className="text-xs font-bold text-red-500 disabled:opacity-40"
                      >
                        Remove slot
                      </button>
                    </div>
                  </div>

                  {hasMissingProduct && (
                    <p className="text-[11px] font-bold text-ochre-dark">
                      This slot referenced a deleted product — pick one or more active products below.
                    </p>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {purchasableProducts.map((p) => {
                      const selected = slot.productIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleSlotProduct(idx, p.id)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            selected
                              ? "bg-pine text-white"
                              : "border border-line bg-surface text-ink-muted hover:text-ink"
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="glare-btn rounded-full bg-pine px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark"
          >
            {busy ? "Saving…" : "Save Bundle"}
          </button>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {bundles.map((b) => {
          const included = summarizeBundleIncludedProducts(b, products);
          const sepTotal = computeSlotsSeparateTotal(b.slots, productById);
          const discEgp = Math.max(0, sepTotal - b.price);
          const discPct = sepTotal > 0 && discEgp > 0 ? Math.round((discEgp / sepTotal) * 100) : 0;
          return (
            <div key={b.id} className="surface-card rounded-3xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-ink">{b.name}</h3>
                  <p className="text-xs text-ink-muted flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span className="font-extrabold text-ink">{formatMoney(b.price, "en")}</span>
                    {sepTotal > b.price && (
                      <span className="line-through">{formatMoney(sepTotal, "en")}</span>
                    )}
                    <span>· {b.slots.length} slots</span>
                    {discEgp > 0 ? (
                      <span className="rounded-full bg-ochre/20 px-2 py-0.5 text-[10px] font-extrabold text-ochre-dark">
                        −{formatMoney(discEgp, "en")} ({discPct}% off)
                      </span>
                    ) : (
                      <span className="rounded-full border border-line bg-canvas px-2 py-0.5 text-[10px] font-bold text-ink-muted">
                        No discount
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(b)}
                    className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-bold text-ink-inv hover:bg-pine hover:text-white transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeBundle(b.id)}
                    className="rounded-full border border-red-500/35 px-3 py-1.5 text-xs font-bold text-red-500 hover:bg-red-500/10 transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
              {included.length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-ink-muted">
                  {included.map((inc) => (
                    <span
                      key={inc.productId}
                      className="rounded-full border border-line bg-canvas px-2.5 py-0.5"
                    >
                      {inc.count}× {inc.name}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                {freeGameEnabled && (
                  <span className="rounded-full bg-pine/15 px-2.5 py-0.5 text-pine-text">
                    + Free Party Game
                  </span>
                )}
                {b.unlocksTrunkOrganizer && trunkOrganizerEnabled && (
                  <span className="rounded-full bg-ochre/20 px-2.5 py-0.5 text-ochre-dark">
                    + Free {organizerProductName}
                  </span>
                )}
                {!b.active && (
                  <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-red-500">Hidden</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
