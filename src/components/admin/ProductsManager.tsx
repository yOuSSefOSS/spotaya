"use client";

import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import type { Category, ChairTier, GameType, Pattern, ProductVariant, Season, SpecRow } from "@/db/schema";
import { formatMoney } from "@/lib/format";
import type { ProductWithVariants } from "@/lib/pricing";

const CATEGORIES: Category[] = ["chairs", "tables", "blankets", "games", "accessories"];
const SEASONS: Season[] = ["core", "winter", "summer"];

const FIELD_CLS =
  "w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-pine focus:bg-surface focus:outline-none";

interface VariantDraft {
  id: number;
  name: string;
  colorHex: string;
  accentHex: string;
  pattern: Pattern;
  sku: string;
  stock: string;
  imageUrl: string;
  active: boolean;
}

export function ProductsManager({
  initialProducts,
  pendingOfficialMediaCount = 0,
}: {
  initialProducts: ProductWithVariants[];
  pendingOfficialMediaCount?: number;
}) {
  const router = useRouter();
  const [products, setProducts] = useState(initialProducts);
  const [pendingMediaCount, setPendingMediaCount] = useState(pendingOfficialMediaCount);
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Product form state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState<Category>("chairs");
  const [tier, setTier] = useState<ChairTier | "">("");
  const [gameType, setGameType] = useState<GameType | "">("");
  const [price, setPrice] = useState("450");
  const [compareAtPrice, setCompareAtPrice] = useState("");
  const [taglineEn, setTaglineEn] = useState("");
  const [taglineAr, setTaglineAr] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [galleryUrls, setGalleryUrls] = useState<string[]>([]);
  const [newGalleryUrl, setNewGalleryUrl] = useState("");
  const [seasons, setSeasons] = useState<Season[]>(["core"]);
  const [returnable, setReturnable] = useState(true);
  const [giftOnly, setGiftOnly] = useState(false);
  const [active, setActive] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [specs, setSpecs] = useState<SpecRow[]>([]);

  // New variant form state
  const [newVarProductId, setNewVarProductId] = useState<number | null>(null);
  const [newVarName, setNewVarName] = useState("");
  const [newVarHex, setNewVarHex] = useState("#D9C8A9");
  const [newVarAccent, setNewVarAccent] = useState("#2F5A3B");
  const [newVarPattern, setNewVarPattern] = useState<Pattern>("solid");
  const [newVarSku, setNewVarSku] = useState("");
  const [newVarStock, setNewVarStock] = useState("20");

  // Edit existing variant state
  const [editingVariant, setEditingVariant] = useState<VariantDraft | null>(null);

  const reload = async () => {
    const res = await fetch("/api/admin/products");
    if (res.ok) {
      const data = await res.json();
      setProducts(data.products);
    }
    router.refresh();
  };

  const openNew = () => {
    setEditingId("new");
    setName("");
    setSlug("");
    setCategory("chairs");
    setTier("");
    setGameType("");
    setPrice("450");
    setCompareAtPrice("");
    setTaglineEn("");
    setTaglineAr("");
    setDescriptionEn("");
    setDescriptionAr("");
    setImageUrl("");
    setGalleryUrls([]);
    setNewGalleryUrl("");
    setSeasons(["core"]);
    setReturnable(true);
    setGiftOnly(false);
    setActive(true);
    setFeatured(false);
    setSpecs([]);
    setMessage(null);
  };

  const openEdit = (p: ProductWithVariants) => {
    setEditingId(p.id);
    setName(p.name);
    setSlug(p.slug);
    setCategory(p.category);
    setTier(p.tier ?? "");
    setGameType(p.gameType ?? "");
    setPrice(String(p.price));
    setCompareAtPrice(p.compareAtPrice ? String(p.compareAtPrice) : "");
    setTaglineEn(p.taglineEn);
    setTaglineAr(p.taglineAr);
    setDescriptionEn(p.descriptionEn);
    setDescriptionAr(p.descriptionAr);
    setImageUrl(p.imageUrl ?? "");
    setGalleryUrls(Array.isArray(p.galleryUrls) ? p.galleryUrls : []);
    setNewGalleryUrl("");
    setSeasons(p.seasons.length ? p.seasons : ["core"]);
    setReturnable(p.returnable);
    setGiftOnly(p.giftOnly);
    setActive(p.active);
    setFeatured(p.featured);
    setSpecs(p.specs ?? []);
    setMessage(null);
  };

  const handleCategoryChange = (nextCat: Category) => {
    setCategory(nextCat);
    if (editingId === "new") {
      setReturnable(nextCat === "chairs" || nextCat === "tables");
    }
    if (nextCat !== "chairs") setTier("");
    if (nextCat !== "games") setGameType("");
  };

  const handleImageUpload = async (file: File, onDone: (url: string) => void) => {
    setBusy(true);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: data.error || "Upload failed" });
        return;
      }
      onDone(data.url);
    } catch {
      setMessage({ ok: false, text: "Upload network error" });
    } finally {
      setBusy(false);
    }
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const payload = {
      name: name.trim(),
      slug: slug.trim().toLowerCase(),
      category,
      tier: category === "chairs" && tier ? tier : null,
      gameType: category === "games" && gameType ? gameType : null,
      price: Math.max(0, Math.round(Number(price) || 0)),
      compareAtPrice: compareAtPrice.trim() ? Math.max(0, Math.round(Number(compareAtPrice))) : null,
      taglineEn,
      taglineAr,
      descriptionEn,
      descriptionAr,
      imageUrl: imageUrl.trim() || null,
      galleryUrls: galleryUrls.map((u) => u.trim()).filter(Boolean),
      seasons: seasons.length ? seasons : (["core"] as Season[]),
      returnable,
      giftOnly,
      active,
      featured,
      specs: specs.filter((s) => s.labelEn.trim() && s.valueEn.trim()),
    };

    try {
      const url = editingId === "new" ? "/api/admin/products" : `/api/admin/products/${editingId}`;
      const method = editingId === "new" ? "POST" : "PATCH";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: data.error || "Failed to save product" });
        return;
      }
      setEditingId(null);
      await reload();
      setMessage({ ok: true, text: "Product saved." });
    } finally {
      setBusy(false);
    }
  };

  const toggleProductActive = async (p: ProductWithVariants) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/products/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !p.active }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: data.error || "Could not update product status" });
        return;
      }
      await reload();
      setMessage({ ok: true, text: p.active ? `Archived "${p.name}".` : `Restored "${p.name}".` });
    } finally {
      setBusy(false);
    }
  };

  const deleteProduct = async (p: ProductWithVariants) => {
    if (!window.confirm(`Permanently delete "${p.name}" and all its colorways?`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/products/${p.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: data.error || "Could not delete product" });
        return;
      }
      if (editingId === p.id) setEditingId(null);
      await reload();
      setMessage({ ok: true, text: `Deleted "${p.name}".` });
    } finally {
      setBusy(false);
    }
  };

  const updateVariantStock = async (variantId: number, nextStock: number) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/variants/${variantId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stock: Math.max(0, Math.round(nextStock)) }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMessage({ ok: false, text: data.error || "Could not update stock" });
        return;
      }
      await reload();
      setMessage({ ok: true, text: "Stock updated." });
    } finally {
      setBusy(false);
    }
  };

  const updateVariantImage = async (variantId: number, url: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/variants/${variantId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: url || null }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMessage({ ok: false, text: data.error || "Could not update variant photo" });
        return;
      }
      await reload();
      setMessage({ ok: true, text: "Variant photo updated." });
    } finally {
      setBusy(false);
    }
  };

  const toggleVariantActive = async (variantId: number, nextActive: boolean) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/variants/${variantId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMessage({ ok: false, text: data.error || "Could not update variant status" });
        return;
      }
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const openVariantEdit = (v: ProductVariant) => {
    setEditingVariant({
      id: v.id,
      name: v.name,
      colorHex: v.colorHex,
      accentHex: v.accentHex ?? "#2F5A3B",
      pattern: v.pattern,
      sku: v.sku ?? "",
      stock: String(v.stock),
      imageUrl: v.imageUrl ?? "",
      active: v.active,
    });
  };

  const saveEditingVariant = async () => {
    if (!editingVariant || !editingVariant.name.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/variants/${editingVariant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editingVariant.name.trim(),
          colorHex: editingVariant.colorHex,
          accentHex: editingVariant.pattern === "leaf" ? editingVariant.accentHex : null,
          pattern: editingVariant.pattern,
          sku: editingVariant.sku.trim() || null,
          stock: Math.max(0, Math.round(Number(editingVariant.stock) || 0)),
          imageUrl: editingVariant.imageUrl.trim() || null,
          active: editingVariant.active,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: data.error || "Could not save colorway" });
        return;
      }
      setEditingVariant(null);
      await reload();
      setMessage({ ok: true, text: "Colorway updated." });
    } finally {
      setBusy(false);
    }
  };

  const addVariant = async (productId: number) => {
    if (!newVarName.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/products/${productId}/variants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newVarName.trim(),
          colorHex: newVarHex,
          accentHex: newVarPattern === "leaf" ? newVarAccent : null,
          pattern: newVarPattern,
          sku: newVarSku.trim() || null,
          stock: Math.max(0, Math.round(Number(newVarStock) || 0)),
          active: true,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMessage({ ok: false, text: data.error || "Could not add colorway" });
        return;
      }
      setNewVarProductId(null);
      setNewVarName("");
      setNewVarSku("");
      await reload();
      setMessage({ ok: true, text: "Colorway added." });
    } finally {
      setBusy(false);
    }
  };

  const deleteVariant = async (variantId: number) => {
    if (!window.confirm("Delete this colorway variant?")) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/variants/${variantId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMessage({ ok: false, text: data.error || "Could not delete colorway" });
        return;
      }
      if (editingVariant?.id === variantId) setEditingVariant(null);
      await reload();
      setMessage({ ok: true, text: "Colorway deleted." });
    } finally {
      setBusy(false);
    }
  };

  const toggleSeason = (s: Season) => {
    setSeasons((prev) =>
      prev.includes(s) ? (prev.length > 1 ? prev.filter((x) => x !== s) : prev) : [...prev, s],
    );
  };

  const syncOfficialPhotos = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/catalog/sync-official-media", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ ok: false, text: data.error || "Could not sync official photos & colorways" });
        return;
      }
      setPendingMediaCount(0);
      await reload();
      setMessage({
        ok: true,
        text: `Synced official catalog media (${data.addedVariants ?? 0} colorway(s) added, ${data.updatedVariants ?? 0} updated, ${data.updatedProducts ?? 0} product(s), ${data.updatedBundles ?? 0} bundle(s)).`,
      });
    } finally {
      setBusy(false);
    }
  };

  const addGalleryUrl = (url: string) => {
    const clean = url.trim();
    if (!clean) return;
    setGalleryUrls((prev) => (prev.includes(clean) || prev.length >= 10 ? prev : [...prev, clean]));
    setNewGalleryUrl("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Products &amp; Stock</h1>
          <p className="text-xs text-ink-muted">
            Edit prices, chair specs, multi-photo galleries, and colorway inventory.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="glare-btn rounded-full bg-pine px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark"
        >
          + Add Product
        </button>
      </div>

      {pendingMediaCount > 0 && (
        <div className="rounded-3xl border border-ochre/40 bg-ochre/10 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-sm font-extrabold text-ink">
              Official Studio Photos &amp; Colorways Ready ({pendingMediaCount} pending)
            </p>
            <p className="text-xs text-ink-muted leading-relaxed">
              Syncs official customer chair &amp; table colorways (Everyday: Black, Beige, Leaf Print · Pro: Forest Green, Black, Olive Green, Sand Beige · Table: 5-angle Sand Khaki) and studio photos into your database without touching prices, names, or existing stock.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={syncOfficialPhotos}
            className="glare-btn shrink-0 rounded-full bg-ochre px-5 py-2.5 text-xs font-extrabold text-[#0b130f] shadow-md shadow-ochre/20 hover:bg-ochre-hover disabled:opacity-60"
          >
            {busy ? "Syncing…" : "Sync Official Photos & Colorways"}
          </button>
        </div>
      )}

      {message && (
        <div
          role={message.ok ? "status" : "alert"}
          className={`rounded-2xl px-4 py-2.5 text-xs font-bold ${
            message.ok
              ? "border border-pine/30 bg-pine/15 text-pine-text"
              : "border border-red-500/35 bg-red-500/10 text-red-500"
          }`}
        >
          {message.text}
        </div>
      )}

      {editingId !== null && (
        <form
          onSubmit={saveProduct}
          className="rounded-3xl border-2 border-pine/45 bg-surface p-6 space-y-5 shadow-lg"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-ink">
              {editingId === "new" ? "New Product" : `Edit: ${name}`}
            </h2>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="text-xs font-bold text-ink-muted hover:text-ink"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Name (English)</span>
              <input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (editingId === "new") {
                    setSlug(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-|-$/g, ""),
                    );
                  }
                }}
                required
                className={FIELD_CLS}
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>URL Slug</span>
              <input value={slug} onChange={(e) => setSlug(e.target.value)} required className={FIELD_CLS} />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Category</span>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as Category)}
                className={FIELD_CLS}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            {category === "chairs" && (
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Chair Tier</span>
                <select value={tier} onChange={(e) => setTier(e.target.value as ChairTier | "")} className={FIELD_CLS}>
                  <option value="">None</option>
                  <option value="everyday">Everyday</option>
                  <option value="pro">Pro</option>
                </select>
              </label>
            )}

            {category === "games" && (
              <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                <span>Game Type</span>
                <select
                  value={gameType}
                  onChange={(e) => setGameType(e.target.value as GameType | "")}
                  className={FIELD_CLS}
                >
                  <option value="">None</option>
                  <option value="box">Full Game Box</option>
                  <option value="single">Individual Game (Free-Gift Eligible)</option>
                </select>
              </label>
            )}

            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Price (EGP)</span>
              <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} required className={FIELD_CLS} />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Compare-at Price (optional)</span>
              <input
                type="number"
                min={0}
                value={compareAtPrice}
                onChange={(e) => setCompareAtPrice(e.target.value)}
                className={FIELD_CLS}
              />
            </label>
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

          {/* Primary Photo */}
          <div className="grid gap-3 sm:grid-cols-2 items-end">
            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Primary Product Photo URL (leave blank for vector illustration)</span>
              <input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="/api/uploads/... or https://..."
                className={FIELD_CLS}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
              <span>Or Upload Primary Photo (JPG/PNG/WebP, max 5MB)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImageUpload(file, setImageUrl);
                }}
                className="block w-full text-xs text-ink-muted"
              />
            </label>
          </div>

          {/* Multi-Photo Gallery */}
          <div className="space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                Gallery Photos ({galleryUrls.length}/10)
              </span>
              <label className="text-xs font-bold text-pine-text hover:underline cursor-pointer">
                + Upload Gallery Photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleImageUpload(file, addGalleryUrl);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <div className="flex gap-2">
              <input
                value={newGalleryUrl}
                onChange={(e) => setNewGalleryUrl(e.target.value)}
                placeholder="Paste extra photo URL (/api/uploads/... or https://...)"
                className={`${FIELD_CLS} flex-1`}
              />
              <button
                type="button"
                onClick={() => addGalleryUrl(newGalleryUrl)}
                className="rounded-xl border border-line bg-canvas px-4 py-2 text-xs font-bold text-ink hover:border-pine/50"
              >
                Add URL
              </button>
            </div>
            {galleryUrls.length > 0 && (
              <div className="space-y-1.5">
                {galleryUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3 py-2 text-xs"
                  >
                    <span className="truncate text-ink">{url}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setGalleryUrls((prev) => {
                              const copy = [...prev];
                              [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                              return copy;
                            })
                          }
                          className="text-ink-muted hover:text-ink font-bold"
                          title="Move up"
                        >
                          ↑
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setGalleryUrls((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-red-500 font-bold hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-bold text-ink">
            <div className="flex items-center gap-2">
              <span className="text-ink-muted">Seasons:</span>
              {SEASONS.map((s) => (
                <label key={s} className="inline-flex items-center gap-1 capitalize">
                  <input type="checkbox" checked={seasons.includes(s)} onChange={() => toggleSeason(s)} className="accent-pine" />
                  {s}
                </label>
              ))}
            </div>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={returnable} onChange={(e) => setReturnable(e.target.checked)} className="accent-pine" />
              Returnable (chairs &amp; tables only)
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={giftOnly} onChange={(e) => setGiftOnly(e.target.checked)} className="accent-pine" />
              Gift Only
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-pine" />
              Active
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} className="accent-pine" />
              Featured
            </label>
          </div>

          <div className="space-y-2 border-t border-line pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">Specs</span>
              <button
                type="button"
                onClick={() =>
                  setSpecs((prev) => [...prev, { labelEn: "", labelAr: "", valueEn: "", valueAr: "" }])
                }
                className="text-xs font-bold text-pine-text hover:underline"
              >
                + Add Spec Row
              </button>
            </div>
            {specs.map((row, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-5 items-center">
                <input
                  placeholder="Label EN"
                  value={row.labelEn}
                  onChange={(e) =>
                    setSpecs((prev) => prev.map((r, i) => (i === idx ? { ...r, labelEn: e.target.value } : r)))
                  }
                  className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
                />
                <input
                  dir="rtl"
                  placeholder="Label AR"
                  value={row.labelAr}
                  onChange={(e) =>
                    setSpecs((prev) => prev.map((r, i) => (i === idx ? { ...r, labelAr: e.target.value } : r)))
                  }
                  className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
                />
                <input
                  placeholder="Value EN"
                  value={row.valueEn}
                  onChange={(e) =>
                    setSpecs((prev) => prev.map((r, i) => (i === idx ? { ...r, valueEn: e.target.value } : r)))
                  }
                  className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
                />
                <input
                  dir="rtl"
                  placeholder="Value AR"
                  value={row.valueAr}
                  onChange={(e) =>
                    setSpecs((prev) => prev.map((r, i) => (i === idx ? { ...r, valueAr: e.target.value } : r)))
                  }
                  className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
                />
                <button
                  type="button"
                  onClick={() => setSpecs((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-xs font-bold text-red-500 hover:underline text-start"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="glare-btn rounded-full bg-pine px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-pine/20 hover:bg-pine-dark disabled:opacity-60"
          >
            {busy ? "Saving…" : "Save Product"}
          </button>
        </form>
      )}

      {/* Products List */}
      <div className="space-y-4">
        {products.map((p) => (
          <div key={p.id} className="surface-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold text-ink">{p.name}</h3>
                  <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-bold text-ink-muted capitalize">
                    {p.category}
                  </span>
                  {p.giftOnly && (
                    <span className="rounded-full bg-ochre/20 px-2.5 py-0.5 text-[11px] font-bold text-ochre-dark">
                      Gift Only
                    </span>
                  )}
                  {p.returnable && (
                    <span className="rounded-full bg-pine/15 px-2.5 py-0.5 text-[11px] font-bold text-pine-text">
                      Returnable
                    </span>
                  )}
                  {!p.active && (
                    <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-[11px] font-bold text-red-500">
                      Archived
                    </span>
                  )}
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  {formatMoney(p.price, "en")} · slug: <code className="text-ink/80">{p.slug}</code>
                  {p.galleryUrls.length > 0 ? ` · ${p.galleryUrls.length} gallery photo(s)` : ""}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNewVarProductId(newVarProductId === p.id ? null : p.id)}
                  className="rounded-full border border-line bg-canvas px-3.5 py-1.5 text-xs font-bold text-ink hover:border-pine/50 transition-colors"
                >
                  + Colorway
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(p)}
                  className="rounded-full bg-ink px-4 py-1.5 text-xs font-bold text-ink-inv hover:bg-pine hover:text-white transition-colors"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void toggleProductActive(p)}
                  className="rounded-full border border-line bg-canvas px-3 py-1.5 text-xs font-bold text-ink-muted hover:text-ink transition-colors"
                >
                  {p.active ? "Archive" : "Restore"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void deleteProduct(p)}
                  className="rounded-full border border-red-500/35 px-3 py-1.5 text-xs font-bold text-red-500 hover:bg-red-500/10 transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-ink-muted border-b border-line">
                  <tr>
                    <th className="py-2 text-start">Colorway</th>
                    <th className="py-2 text-start">Pattern</th>
                    <th className="py-2 text-start">Stock</th>
                    <th className="py-2 text-start">Photo</th>
                    <th className="py-2 text-start">Status</th>
                    <th className="py-2 text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {p.variants.map((v) => (
                    <Fragment key={v.id}>
                      <tr className="hover:bg-canvas/50 transition-colors">
                        <td className="py-2.5 font-bold text-ink flex items-center gap-2">
                          <span
                            className="h-4 w-4 rounded-full ring-1 ring-black/20 dark:ring-white/25 shrink-0"
                            style={{
                              background:
                                v.pattern === "leaf"
                                  ? `conic-gradient(from 40deg, ${v.colorHex} 0 25%, ${v.accentHex || "#2F5A3B"} 25% 55%, #F59E0B 55% 78%, #9E4B32 78% 100%)`
                                  : v.colorHex,
                            }}
                          />
                          <span>{v.name}</span>
                          {v.sku && <span className="text-[10px] font-mono text-ink-muted">({v.sku})</span>}
                        </td>
                        <td className="py-2.5 capitalize text-ink-muted">{v.pattern}</td>
                        <td className="py-2.5">
                          <input
                            key={`${v.id}-${v.stock}`}
                            type="number"
                            min={0}
                            defaultValue={v.stock}
                            aria-label={`Stock for ${p.name} ${v.name}`}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                e.currentTarget.blur();
                              }
                            }}
                            onBlur={(e) => {
                              const val = Number(e.target.value);
                              if (Number.isFinite(val) && val !== v.stock) {
                                void updateVariantStock(v.id, val);
                              }
                            }}
                            className="w-20 rounded-lg border border-line bg-canvas px-2 py-1 text-xs font-bold text-ink focus:border-pine focus:outline-none"
                          />
                        </td>
                        <td className="py-2.5">
                          <label className="text-[11px] font-bold text-pine-text hover:underline cursor-pointer">
                            {v.imageUrl ? "Replace" : "Upload"}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  void handleImageUpload(file, (url) => void updateVariantImage(v.id, url));
                                }
                              }}
                            />
                          </label>
                        </td>
                        <td className="py-2.5">
                          <button
                            type="button"
                            onClick={() => void toggleVariantActive(v.id, !v.active)}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              v.active
                                ? "bg-pine/15 text-pine-text"
                                : "bg-canvas-deep text-ink-muted"
                            }`}
                          >
                            {v.active ? "Active" : "Disabled"}
                          </button>
                        </td>
                        <td className="py-2.5 text-end space-x-3">
                          <button
                            type="button"
                            onClick={() =>
                              editingVariant?.id === v.id ? setEditingVariant(null) : openVariantEdit(v)
                            }
                            className="text-pine-text hover:underline font-bold"
                          >
                            {editingVariant?.id === v.id ? "Close" : "Edit"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteVariant(v.id)}
                            className="text-red-500 hover:underline font-bold"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>

                      {editingVariant?.id === v.id && (
                        <tr className="bg-canvas/70">
                          <td colSpan={6} className="p-3.5">
                            <div className="flex flex-wrap items-end gap-3">
                              <label className="flex flex-col gap-1 text-[11px] font-bold text-ink">
                                <span>Colorway Name</span>
                                <input
                                  value={editingVariant.name}
                                  onChange={(e) =>
                                    setEditingVariant({ ...editingVariant, name: e.target.value })
                                  }
                                  className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                                />
                              </label>
                              <label className="flex flex-col gap-1 text-[11px] font-bold text-ink">
                                <span>Color</span>
                                <input
                                  type="color"
                                  value={editingVariant.colorHex}
                                  onChange={(e) =>
                                    setEditingVariant({ ...editingVariant, colorHex: e.target.value })
                                  }
                                  className="h-8 w-12 rounded cursor-pointer"
                                />
                              </label>
                              <label className="flex flex-col gap-1 text-[11px] font-bold text-ink">
                                <span>Pattern</span>
                                <select
                                  value={editingVariant.pattern}
                                  onChange={(e) =>
                                    setEditingVariant({
                                      ...editingVariant,
                                      pattern: e.target.value as Pattern,
                                    })
                                  }
                                  className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                                >
                                  <option value="solid">Solid</option>
                                  <option value="leaf">Leaf Print</option>
                                </select>
                              </label>
                              {editingVariant.pattern === "leaf" && (
                                <label className="flex flex-col gap-1 text-[11px] font-bold text-ink">
                                  <span>Accent</span>
                                  <input
                                    type="color"
                                    value={editingVariant.accentHex}
                                    onChange={(e) =>
                                      setEditingVariant({ ...editingVariant, accentHex: e.target.value })
                                    }
                                    className="h-8 w-12 rounded cursor-pointer"
                                  />
                                </label>
                              )}
                              <label className="flex flex-col gap-1 text-[11px] font-bold text-ink">
                                <span>SKU</span>
                                <input
                                  value={editingVariant.sku}
                                  onChange={(e) =>
                                    setEditingVariant({ ...editingVariant, sku: e.target.value })
                                  }
                                  placeholder="Optional"
                                  className="w-28 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                                />
                              </label>
                              <label className="flex flex-col gap-1 text-[11px] font-bold text-ink">
                                <span>Stock</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={editingVariant.stock}
                                  onChange={(e) =>
                                    setEditingVariant({ ...editingVariant, stock: e.target.value })
                                  }
                                  className="w-20 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                                />
                              </label>
                              <label className="flex flex-col gap-1 text-[11px] font-bold text-ink min-w-[180px] flex-1">
                                <span>Photo URL</span>
                                <input
                                  value={editingVariant.imageUrl}
                                  onChange={(e) =>
                                    setEditingVariant({ ...editingVariant, imageUrl: e.target.value })
                                  }
                                  placeholder="Blank for product default"
                                  className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                                />
                              </label>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void saveEditingVariant()}
                                className="rounded-full bg-pine px-4 py-1.5 text-xs font-bold text-white hover:bg-pine-dark"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingVariant(null)}
                                className="rounded-full border border-line px-3 py-1.5 text-xs font-bold text-ink-muted hover:text-ink"
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            {newVarProductId === p.id && (
              <div className="rounded-2xl border border-line bg-canvas p-4 flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                  <span>Colorway Name</span>
                  <input
                    value={newVarName}
                    onChange={(e) => setNewVarName(e.target.value)}
                    placeholder="e.g. Beige, Leaf Print"
                    className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                  <span>Color</span>
                  <input
                    type="color"
                    value={newVarHex}
                    onChange={(e) => setNewVarHex(e.target.value)}
                    className="h-8 w-12 rounded cursor-pointer"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                  <span>Pattern</span>
                  <select
                    value={newVarPattern}
                    onChange={(e) => setNewVarPattern(e.target.value as Pattern)}
                    className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                  >
                    <option value="solid">Solid</option>
                    <option value="leaf">Leaf Print</option>
                  </select>
                </label>
                {newVarPattern === "leaf" && (
                  <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                    <span>Accent</span>
                    <input
                      type="color"
                      value={newVarAccent}
                      onChange={(e) => setNewVarAccent(e.target.value)}
                      className="h-8 w-12 rounded cursor-pointer"
                    />
                  </label>
                )}
                <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                  <span>SKU (optional)</span>
                  <input
                    value={newVarSku}
                    onChange={(e) => setNewVarSku(e.target.value)}
                    placeholder="CHR-BEI"
                    className="w-28 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-bold text-ink">
                  <span>Stock</span>
                  <input
                    type="number"
                    min={0}
                    value={newVarStock}
                    onChange={(e) => setNewVarStock(e.target.value)}
                    className="w-20 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void addVariant(p.id)}
                  className="rounded-full bg-pine px-4 py-1.5 text-xs font-bold text-white hover:bg-pine-dark"
                >
                  Save Colorway
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
