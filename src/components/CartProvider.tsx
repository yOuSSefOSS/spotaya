"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { CartBundleSelection, CartItem, PricedCart } from "@/lib/cart-types";

const STORAGE_KEY = "spotaya_cart_v1";
export const MAX_PRODUCT_QTY = 50;
export const MAX_BUNDLE_QTY = 20;
const MAX_CART_LINES = 50;

type PersistedCart = {
  items: CartItem[];
  promoCode: string | null;
  freeGameProductId: number | null;
};

const EMPTY_CART: PersistedCart = {
  items: [],
  promoCode: null,
  freeGameProductId: null,
};

let cachedRaw: string | null = null;
let cachedSnapshot: PersistedCart = EMPTY_CART;
const listeners = new Set<() => void>();

function emitCartChange() {
  for (const listener of listeners) listener();
}

function clampQty(kind: "product" | "bundle", qty: number): number {
  const max = kind === "bundle" ? MAX_BUNDLE_QTY : MAX_PRODUCT_QTY;
  return Math.max(1, Math.min(max, Math.floor(Number.isFinite(qty) ? qty : 1)));
}

function sanitizePersistedItems(rawItems: unknown): CartItem[] {
  if (!Array.isArray(rawItems)) return [];
  const clean: CartItem[] = [];
  for (const entry of rawItems) {
    if (clean.length >= MAX_CART_LINES) break;
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    if (
      obj.kind === "product" &&
      typeof obj.key === "string" &&
      obj.key.length > 0 &&
      typeof obj.productId === "number" &&
      Number.isInteger(obj.productId) &&
      obj.productId > 0 &&
      typeof obj.variantId === "number" &&
      Number.isInteger(obj.variantId) &&
      obj.variantId > 0 &&
      typeof obj.quantity === "number"
    ) {
      clean.push({
        key: obj.key.slice(0, 200),
        kind: "product",
        productId: obj.productId,
        variantId: obj.variantId,
        quantity: clampQty("product", obj.quantity),
      });
    } else if (
      obj.kind === "bundle" &&
      typeof obj.key === "string" &&
      obj.key.length > 0 &&
      typeof obj.bundleId === "number" &&
      Number.isInteger(obj.bundleId) &&
      obj.bundleId > 0 &&
      Array.isArray(obj.selections) &&
      obj.selections.length > 0 &&
      typeof obj.quantity === "number"
    ) {
      const selections: CartBundleSelection[] = [];
      for (const s of obj.selections.slice(0, 20)) {
        if (
          s &&
          typeof s === "object" &&
          typeof (s as Record<string, unknown>).slotKey === "string" &&
          typeof (s as Record<string, unknown>).productId === "number" &&
          typeof (s as Record<string, unknown>).variantId === "number"
        ) {
          const sel = s as CartBundleSelection;
          if (sel.slotKey && Number.isInteger(sel.productId) && sel.productId > 0 && Number.isInteger(sel.variantId) && sel.variantId > 0) {
            selections.push({
              slotKey: sel.slotKey.slice(0, 100),
              productId: sel.productId,
              variantId: sel.variantId,
            });
          }
        }
      }
      if (selections.length > 0) {
        clean.push({
          key: obj.key.slice(0, 400),
          kind: "bundle",
          bundleId: obj.bundleId,
          selections,
          quantity: clampQty("bundle", obj.quantity),
        });
      }
    }
  }
  return clean;
}

function readPersistedCart(): PersistedCart {
  if (typeof window === "undefined") return EMPTY_CART;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;
    if (!raw) {
      cachedSnapshot = EMPTY_CART;
      return cachedSnapshot;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedCart>;
    cachedSnapshot = {
      items: sanitizePersistedItems(parsed.items),
      promoCode: typeof parsed.promoCode === "string" ? parsed.promoCode.slice(0, 40) : null,
      freeGameProductId:
        typeof parsed.freeGameProductId === "number" &&
        Number.isInteger(parsed.freeGameProductId) &&
        parsed.freeGameProductId > 0
          ? parsed.freeGameProductId
          : null,
    };
    return cachedSnapshot;
  } catch {
    cachedSnapshot = EMPTY_CART;
    return cachedSnapshot;
  }
}

function writePersistedCart(updater: (prev: PersistedCart) => PersistedCart) {
  const prev = readPersistedCart();
  const next = updater(prev);
  const raw = JSON.stringify(next);
  cachedRaw = raw;
  cachedSnapshot = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, raw);
    } catch {
      // ignore storage quota errors
    }
  }
  emitCartChange();
}

function subscribeCartStore(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      cachedRaw = null;
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getServerCartSnapshot(): PersistedCart {
  return EMPTY_CART;
}

const subscribeHydrated = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

type CartContextValue = {
  items: CartItem[];
  promoCode: string | null;
  freeGameProductId: number | null;
  governorateCode: string | null;
  priced: PricedCart | null;
  loading: boolean;
  pricingError: boolean;
  drawerOpen: boolean;
  hydrated: boolean;
  itemCount: number;
  openDrawer: () => void;
  closeDrawer: () => void;
  addProduct: (productId: number, variantId: number, quantity?: number, openAfter?: boolean) => void;
  addBundle: (
    bundleId: number,
    selections: CartBundleSelection[],
    quantity?: number,
    openAfter?: boolean,
  ) => void;
  updateQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  applyPromo: (code: string) => void;
  removePromo: () => void;
  selectFreeGame: (productId: number | null) => void;
  setGovernorateCode: (code: string | null) => void;
  clearCart: () => void;
  refreshPrice: () => Promise<void>;
};

const CartContext = createContext<CartContextValue | null>(null);

export function makeProductKey(productId: number, variantId: number): string {
  return `p:${productId}:${variantId}`;
}

export function makeBundleKey(bundleId: number, selections: CartBundleSelection[]): string {
  const sig = [...selections]
    .sort((a, b) => a.slotKey.localeCompare(b.slotKey))
    .map((s) => `${s.slotKey}=${s.productId}:${s.variantId}`)
    .join(",");
  return `b:${bundleId}:${sig}`;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const cart = useSyncExternalStore(subscribeCartStore, readPersistedCart, getServerCartSnapshot);
  const hydrated = useSyncExternalStore(subscribeHydrated, getClientHydrated, getServerHydrated);
  const { items, promoCode, freeGameProductId } = cart;

  const [governorateCode, setGovernorateCode] = useState<string | null>(null);
  const [pricedState, setPricedState] = useState<{
    sig: string;
    data: PricedCart | null;
    error: boolean;
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const reqSeq = useRef(0);

  const requestSig = useMemo(
    () => JSON.stringify({ items, promoCode, freeGameProductId, governorateCode, refreshTick }),
    [items, promoCode, freeGameProductId, governorateCode, refreshTick],
  );

  useEffect(() => {
    if (!hydrated || items.length === 0) return;

    const controller = new AbortController();
    const seq = ++reqSeq.current;

    fetch("/api/cart/price", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items,
        promoCode,
        freeGameProductId,
        governorateCode,
      }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as PricedCart;
      })
      .then((data) => {
        if (seq === reqSeq.current) {
          setPricedState({ sig: requestSig, data, error: false });
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (seq === reqSeq.current) {
          setPricedState((prev) => ({ sig: requestSig, data: prev?.data ?? null, error: true }));
        }
      });

    return () => controller.abort();
  }, [hydrated, items, promoCode, freeGameProductId, governorateCode, requestSig]);

  const priced = items.length === 0 ? null : (pricedState?.data ?? null);
  const loading = hydrated && items.length > 0 && pricedState?.sig !== requestSig;
  const pricingError = items.length > 0 && pricedState?.sig === requestSig && Boolean(pricedState.error);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const addProduct = useCallback(
    (productId: number, variantId: number, quantity = 1, openAfter = false) => {
      const key = makeProductKey(productId, variantId);
      const safeQty = clampQty("product", quantity);
      writePersistedCart((prev) => {
        const existing = prev.items.find((it) => it.key === key);
        if (!existing && prev.items.length >= MAX_CART_LINES) return prev;
        const nextItems = existing
          ? prev.items.map((it) =>
              it.key === key ? { ...it, quantity: clampQty("product", it.quantity + safeQty) } : it,
            )
          : [...prev.items, { key, kind: "product" as const, productId, variantId, quantity: safeQty }];
        return { ...prev, items: nextItems };
      });
      if (openAfter) setDrawerOpen(true);
    },
    [],
  );

  const addBundle = useCallback(
    (bundleId: number, selections: CartBundleSelection[], quantity = 1, openAfter = false) => {
      const key = makeBundleKey(bundleId, selections);
      const safeQty = clampQty("bundle", quantity);
      writePersistedCart((prev) => {
        const existing = prev.items.find((it) => it.key === key);
        if (!existing && prev.items.length >= MAX_CART_LINES) return prev;
        const nextItems = existing
          ? prev.items.map((it) =>
              it.key === key ? { ...it, quantity: clampQty("bundle", it.quantity + safeQty) } : it,
            )
          : [...prev.items, { key, kind: "bundle" as const, bundleId, selections, quantity: safeQty }];
        return { ...prev, items: nextItems };
      });
      if (openAfter) setDrawerOpen(true);
    },
    [],
  );

  const updateQuantity = useCallback((key: string, quantity: number) => {
    writePersistedCart((prev) => ({
      ...prev,
      items:
        quantity <= 0
          ? prev.items.filter((it) => it.key !== key)
          : prev.items.map((it) =>
              it.key === key ? { ...it, quantity: clampQty(it.kind, quantity) } : it,
            ),
    }));
  }, []);

  const removeItem = useCallback((key: string) => {
    writePersistedCart((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.key !== key),
    }));
  }, []);

  const applyPromo = useCallback((code: string) => {
    const clean = code.trim().toUpperCase().slice(0, 40);
    writePersistedCart((prev) => ({ ...prev, promoCode: clean || null }));
  }, []);

  const removePromo = useCallback(() => {
    writePersistedCart((prev) => ({ ...prev, promoCode: null }));
  }, []);

  const selectFreeGame = useCallback((productId: number | null) => {
    writePersistedCart((prev) => ({ ...prev, freeGameProductId: productId }));
  }, []);

  const clearCart = useCallback(() => {
    writePersistedCart(() => EMPTY_CART);
    setPricedState(null);
  }, []);

  const refreshPrice = useCallback(async () => {
    setRefreshTick((t) => t + 1);
  }, []);

  const itemCount = useMemo(() => items.reduce((sum, it) => sum + it.quantity, 0), [items]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      promoCode,
      freeGameProductId,
      governorateCode,
      priced,
      loading,
      pricingError,
      drawerOpen,
      hydrated,
      itemCount,
      openDrawer,
      closeDrawer,
      addProduct,
      addBundle,
      updateQuantity,
      removeItem,
      applyPromo,
      removePromo,
      selectFreeGame,
      setGovernorateCode,
      clearCart,
      refreshPrice,
    }),
    [
      items,
      promoCode,
      freeGameProductId,
      governorateCode,
      priced,
      loading,
      pricingError,
      drawerOpen,
      hydrated,
      itemCount,
      openDrawer,
      closeDrawer,
      addProduct,
      addBundle,
      updateQuantity,
      removeItem,
      applyPromo,
      removePromo,
      selectFreeGame,
      clearCart,
      refreshPrice,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
