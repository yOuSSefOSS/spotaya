import type { Category, ChairTier, GameType, Pattern, OrderItemComponent } from "@/db/schema";

export type CartProductItem = {
  key: string;
  kind: "product";
  productId: number;
  variantId: number;
  quantity: number;
};

export type CartBundleSelection = {
  slotKey: string;
  productId: number;
  variantId: number;
};

export type CartBundleItem = {
  key: string;
  kind: "bundle";
  bundleId: number;
  selections: CartBundleSelection[];
  quantity: number;
};

export type CartItem = CartProductItem | CartBundleItem;

export type CartIssueCode = "unavailable" | "out_of_stock" | "insufficient_stock" | "invalid_selection";

export type CartIssue = {
  code: CartIssueCode;
  available?: number;
};

export type PricedLine = {
  key: string;
  kind: "product" | "bundle";
  productId?: number;
  variantId?: number;
  bundleId?: number;
  slug: string;
  name: string;
  category?: Category;
  tier?: ChairTier | null;
  gameType?: GameType | null;
  variantName?: string;
  colorHex?: string;
  accentHex?: string | null;
  pattern?: Pattern;
  imageUrl?: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  returnable: boolean;
  unlocksTrunkOrganizer?: boolean;
  bundleVisualKind?: "chairs_table" | "cozy_kit";
  bundleIsPro?: boolean;
  bundleGameBoxName?: string;
  components?: OrderItemComponent[];
  issue?: CartIssue;
};

export type PricedGift = {
  giftKind: "free_game" | "trunk_organizer";
  productId: number;
  variantId: number;
  slug: string;
  name: string;
  variantName: string;
  worth: number;
  colorHex: string;
  accentHex: string | null;
  pattern: Pattern;
  imageUrl: string | null;
  autoAssigned?: boolean;
};

export type FreeGameOption = {
  productId: number;
  variantId: number;
  slug: string;
  name: string;
  taglineEn: string;
  taglineAr: string;
  price: number;
  colorHex: string;
  stock: number;
};

export type PromoEvaluationStatus =
  | "none"
  | "applied"
  | "not_better"
  | "not_found"
  | "inactive"
  | "expired"
  | "not_started"
  | "used_up"
  | "min_subtotal";

export type PromoEvaluation = {
  code: string | null;
  status: PromoEvaluationStatus;
  discount: number;
  minSubtotal?: number;
};

export type PricedCart = {
  lines: PricedLine[];
  gifts: PricedGift[];
  availableFreeGames: FreeGameOption[];
  selectedFreeGameId: number | null;
  hasAnyBundle: boolean;
  hasOrganizerBundle: boolean;
  freeGameUnlocked: boolean;
  trunkOrganizerUnlocked: boolean;
  trunkOrganizerOutOfStock: boolean;
  subtotal: number;
  autoDiscount: number;
  autoDiscountThreshold: number;
  autoDiscountPercent: number;
  amountToAutoDiscount: number;
  promo: PromoEvaluation;
  promoDiscount: number;
  shippingFee: number | null;
  freeShippingApplied: boolean;
  freeShippingThreshold: number;
  governorate: {
    code: string;
    nameEn: string;
    nameAr: string;
    fee: number;
    etaEn: string;
    etaAr: string;
  } | null;
  total: number;
  codDirectMax: number;
  requiresWhatsappForCod: boolean;
  hasIssues: boolean;
  itemCount: number;
};
