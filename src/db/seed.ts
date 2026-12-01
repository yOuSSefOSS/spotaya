import { DEFAULT_SETTINGS } from "@/lib/settings-defaults";
import type { DB } from "./index";
import {
  bundles,
  governorates,
  productVariants,
  products,
  promoCodes,
  settings,
  type BundleSlot,
  type SpecRow,
} from "./schema";

/**
 * PLACEHOLDER CATALOG. Prices, specs and colorway assignments are illustrative until the client
 * confirms them; everything is editable from the admin panel.
 */

const COLORS = {
  beige: { name: "Beige", colorHex: "#D9C8A9", accentHex: null, pattern: "solid" as const },
  navy: { name: "Navy", colorHex: "#22304A", accentHex: null, pattern: "solid" as const },
  forest: { name: "Forest Green", colorHex: "#2E4B36", accentHex: null, pattern: "solid" as const },
  leaf: { name: "Leaf Print", colorHex: "#E6DCC4", accentHex: "#3F6B45", pattern: "leaf" as const },
};

const spec = (labelEn: string, labelAr: string, valueEn: string, valueAr = valueEn): SpecRow => ({
  labelEn,
  labelAr,
  valueEn,
  valueAr,
});

type SeedProduct = Omit<typeof products.$inferInsert, "id"> & {
  variants: Array<{
    name: string;
    colorHex: string;
    accentHex: string | null;
    pattern: "solid" | "leaf";
    stock: number;
  }>;
};

const SEED_PRODUCTS: SeedProduct[] = [
  {
    slug: "everyday-trunk-chair",
    name: "Everyday Trunk Chair",
    category: "chairs",
    tier: "everyday",
    price: 450,
    taglineEn: "The easy, go-anywhere fold chair.",
    taglineAr: "الكرسي السهل اللي ينفع في أي حتة.",
    descriptionEn:
      "Light enough to grab with one hand, compact enough to live in your trunk forever. The Everyday chair is the budget-friendly pick for quick spots and big squads.",
    descriptionAr:
      "خفيف تشيله بإيد واحدة، وصغير كفاية إنه يعيش في شنطة العربية على طول. الـEveryday هو الاختيار الاقتصادي للقعدات السريعة والشلل الكبيرة.",
    specs: [
      spec("Max load", "أقصى وزن", "100 kg", "100 كجم"),
      spec("Chair weight", "وزن الكرسي", "2.8 kg", "2.8 كجم"),
      spec("Frame", "الهيكل", "Powder-coated steel", "حديد مدهون"),
      spec("Cup holder", "مكان للكوباية", "Yes", "أيوه"),
      spec("Padding", "تبطين", "No", "لأ"),
      spec("Carry bag", "شنطة شيل", "Yes", "أيوه"),
    ],
    seasons: ["core", "winter", "summer"],
    returnable: true,
    featured: true,
    sortOrder: 1,
    variants: [
      { ...COLORS.beige, stock: 40 },
      { ...COLORS.navy, stock: 40 },
      { ...COLORS.forest, stock: 40 },
    ],
  },
  {
    slug: "pro-trunk-chair",
    name: "Pro Trunk Chair",
    category: "chairs",
    tier: "pro",
    price: 850,
    compareAtPrice: null,
    taglineEn: "Upgraded build for the long, late hangouts.",
    taglineAr: "خامة أقوى للسهرات الطويلة.",
    descriptionEn:
      "Thicker fabric, a sturdier frame and padded comfort for hangouts that turn into sunrise. Same trunk-friendly fold, more comfort.",
    descriptionAr: "قماش أتقل، هيكل أقوى وتبطين مريح للقعدات اللي بتخلص الصبح. نفس التطبيقة، راحة أكتر.",
    specs: [
      spec("Max load", "أقصى وزن", "130 kg", "130 كجم"),
      spec("Chair weight", "وزن الكرسي", "3.6 kg", "3.6 كجم"),
      spec("Frame", "الهيكل", "Reinforced steel", "حديد مقوّى"),
      spec("Cup holder", "مكان للكوباية", "Yes", "أيوه"),
      spec("Padding", "تبطين", "Padded seat & back", "قعدة وضهر مبطنين"),
      spec("Carry bag", "شنطة شيل", "Yes", "أيوه"),
    ],
    seasons: ["core", "winter", "summer"],
    returnable: true,
    featured: true,
    sortOrder: 2,
    variants: [
      { ...COLORS.navy, stock: 25 },
      { ...COLORS.forest, stock: 25 },
      { ...COLORS.leaf, stock: 25 },
    ],
  },
  {
    slug: "fold-flat-trunk-table",
    name: "Fold-Flat Trunk Table",
    category: "tables",
    price: 550,
    taglineEn: "Flat-folding table that slides behind your chairs.",
    taglineAr: "ترابيزة بتتطبق فلات وتدخل ورا الكراسي.",
    descriptionEn: "A compact companion table for drinks, snacks and game nights. Folds flat in seconds.",
    descriptionAr: "ترابيزة صغيرة للمشروبات والتسالي وسهرات الألعاب. بتتطبق في ثواني.",
    specs: [
      spec("Top size", "مقاس السطح", "60 × 45 cm", "60 × 45 سم"),
      spec("Weight", "الوزن", "2.5 kg", "2.5 كجم"),
      spec("Material", "الخامة", "Aluminium", "ألومنيوم"),
    ],
    seasons: ["core", "winter", "summer"],
    returnable: true,
    featured: true,
    sortOrder: 3,
    variants: [{ name: "Standard", colorHex: "#BFA27A", accentHex: null, pattern: "solid", stock: 30 }],
  },
  {
    slug: "oversized-hoodie-blanket",
    name: "Oversized Hoodie Blanket",
    category: "blankets",
    price: 650,
    taglineEn: "A blanket you can wear. Cold nights solved.",
    taglineAr: "بطانية بتتلبس. ليالي البرد اتحلت.",
    descriptionEn: "Oversized, sherpa-lined and made for behind-the-trunk winter nights.",
    descriptionAr: "واسعة، مبطنة فرو، ومعمولة لسهرات الشتا ورا الشنطة.",
    specs: [
      spec("Fit", "المقاس", "One size, oversized", "مقاس واحد واسع"),
      spec("Lining", "البطانة", "Sherpa fleece", "فرو شيربا"),
    ],
    seasons: ["winter"],
    returnable: false,
    featured: true,
    sortOrder: 4,
    variants: [
      { ...COLORS.beige, stock: 30 },
      { ...COLORS.navy, stock: 30 },
      { ...COLORS.forest, stock: 30 },
    ],
  },
  {
    slug: "spot-night-game-box",
    name: "Spot Night Game Box",
    category: "games",
    gameType: "box",
    price: 600,
    taglineEn: "Every game your squad needs, in one box.",
    taglineAr: "كل ألعاب الشلة في علبة واحدة.",
    descriptionEn: "A full box of party games for long hangouts — cards, challenges and debates.",
    descriptionAr: "علبة كاملة من الألعاب الجماعية للقعدات الطويلة — كروت وتحديات ونقاشات.",
    specs: [spec("Players", "عدد اللاعبين", "3–12")],
    seasons: ["core", "winter", "summer"],
    returnable: false,
    sortOrder: 5,
    variants: [{ name: "Standard", colorHex: "#233044", accentHex: "#FCAC09", pattern: "solid", stock: 20 }],
  },
  {
    slug: "spot-talk-cards",
    name: "Spot Talk Cards",
    category: "games",
    gameType: "single",
    price: 150,
    taglineEn: "Deep questions, chill vibes.",
    taglineAr: "أسئلة عميقة وروقان.",
    descriptionEn: "Conversation cards that keep the spot going after the snacks run out.",
    descriptionAr: "كروت أسئلة تخلي القعدة شغالة حتى بعد ما التسالي تخلص.",
    specs: [spec("Players", "عدد اللاعبين", "2+")],
    seasons: ["core"],
    returnable: false,
    sortOrder: 6,
    variants: [{ name: "Standard", colorHex: "#C88A36", accentHex: null, pattern: "solid", stock: 50 }],
  },
  {
    slug: "most-likely-to",
    name: "Most Likely To",
    category: "games",
    gameType: "single",
    price: 150,
    taglineEn: "Point, laugh, repeat.",
    taglineAr: "شاور، اضحك، وكرر.",
    descriptionEn: "The classic group game — who's most likely to fall asleep in the car?",
    descriptionAr: "اللعبة الكلاسيكية — مين أكتر واحد ممكن ينام في العربية؟",
    specs: [spec("Players", "عدد اللاعبين", "4+")],
    seasons: ["core"],
    returnable: false,
    sortOrder: 7,
    variants: [{ name: "Standard", colorHex: "#02421F", accentHex: null, pattern: "solid", stock: 50 }],
  },
  {
    slug: "charades-night",
    name: "Charades Night",
    category: "games",
    gameType: "single",
    price: 150,
    taglineEn: "Act it out under the stars.",
    taglineAr: "مثّلها تحت النجوم.",
    descriptionEn: "Egyptian-twist charades cards for loud, fun nights.",
    descriptionAr: "كروت بانتومايم بطعم مصري لسهرات كلها ضحك.",
    specs: [spec("Players", "عدد اللاعبين", "4+")],
    seasons: ["core"],
    returnable: false,
    sortOrder: 8,
    variants: [{ name: "Standard", colorHex: "#7A3E2B", accentHex: null, pattern: "solid", stock: 50 }],
  },
  {
    slug: "trunk-organizer-box",
    name: "Trunk Organizer Box",
    category: "accessories",
    price: 400,
    taglineEn: "Keeps your spotaya gear trunk-ready.",
    taglineAr: "بيخلي حاجتك جاهزة في الشنطة.",
    descriptionEn: "A collapsible organizer that keeps chairs, games and blankets tidy in your trunk. Free with the Squad Trunk Kit.",
    descriptionAr: "منظم بيتطبق بيخلي الكراسي والألعاب والبطاطين مترتبة في الشنطة. هدية مع الـSquad Trunk Kit.",
    specs: [],
    seasons: ["core"],
    returnable: false,
    giftOnly: true,
    sortOrder: 9,
    variants: [{ name: "Standard", colorHex: "#1F1F1F", accentHex: "#FCAC09", pattern: "solid", stock: 30 }],
  },
];

/** Governorates. Shipping covers North Egypt at launch; Upper Egypt/remote governorates are seeded inactive. */
const GOVERNORATES: Array<[code: string, en: string, ar: string, zone: string, fee: number, active: boolean]> = [
  ["CAI", "Cairo", "القاهرة", "Greater Cairo", 70, true],
  ["GIZ", "Giza", "الجيزة", "Greater Cairo", 70, true],
  ["QAL", "Qalyubia", "القليوبية", "Greater Cairo", 75, true],
  ["ALX", "Alexandria", "الإسكندرية", "Alexandria & Coast", 85, true],
  ["BEH", "Beheira", "البحيرة", "Delta", 85, true],
  ["KFS", "Kafr El Sheikh", "كفر الشيخ", "Delta", 85, true],
  ["DAK", "Dakahlia", "الدقهلية", "Delta", 85, true],
  ["DAM", "Damietta", "دمياط", "Delta", 85, true],
  ["GHA", "Gharbia", "الغربية", "Delta", 85, true],
  ["MNF", "Monufia", "المنوفية", "Delta", 85, true],
  ["SHR", "Sharqia", "الشرقية", "Delta", 85, true],
  ["PTS", "Port Said", "بورسعيد", "Canal", 90, true],
  ["ISM", "Ismailia", "الإسماعيلية", "Canal", 90, true],
  ["SUZ", "Suez", "السويس", "Canal", 90, true],
  ["MAT", "Matrouh (North Coast)", "مطروح (الساحل الشمالي)", "Alexandria & Coast", 120, true],
  ["NSI", "North Sinai", "شمال سيناء", "Sinai & Red Sea", 150, false],
  ["SSI", "South Sinai", "جنوب سيناء", "Sinai & Red Sea", 150, false],
  ["RED", "Red Sea", "البحر الأحمر", "Sinai & Red Sea", 150, false],
  ["FAY", "Fayoum", "الفيوم", "Upper Egypt", 110, false],
  ["BNS", "Beni Suef", "بني سويف", "Upper Egypt", 110, false],
  ["MIN", "Minya", "المنيا", "Upper Egypt", 120, false],
  ["AST", "Asyut", "أسيوط", "Upper Egypt", 130, false],
  ["SOH", "Sohag", "سوهاج", "Upper Egypt", 130, false],
  ["QEN", "Qena", "قنا", "Upper Egypt", 140, false],
  ["LUX", "Luxor", "الأقصر", "Upper Egypt", 140, false],
  ["ASN", "Aswan", "أسوان", "Upper Egypt", 150, false],
  ["WAD", "New Valley", "الوادي الجديد", "Upper Egypt", 160, false],
];

const ETA: Record<string, [string, string]> = {
  "Greater Cairo": ["2–3 days", "2–3 أيام"],
  "Alexandria & Coast": ["3–4 days", "3–4 أيام"],
  Delta: ["3–4 days", "3–4 أيام"],
  Canal: ["3–4 days", "3–4 أيام"],
  "Sinai & Red Sea": ["5–7 days", "5–7 أيام"],
  "Upper Egypt": ["4–6 days", "4–6 أيام"],
};

export async function seedIfEmpty(db: DB): Promise<boolean> {
  const existing = await db.select({ id: settings.id }).from(settings).limit(1);
  if (existing.length > 0) return false;
  await seed(db);
  return true;
}

export async function seed(db: DB): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(settings).values({ id: 1, data: DEFAULT_SETTINGS }).onConflictDoNothing();

    const idBySlug = new Map<string, number>();
    for (const { variants, ...p } of SEED_PRODUCTS) {
      const [row] = await tx.insert(products).values(p).returning({ id: products.id });
      idBySlug.set(p.slug, row.id);
      await tx.insert(productVariants).values(
        variants.map((v, i) => ({
          productId: row.id,
          name: v.name,
          colorHex: v.colorHex,
          accentHex: v.accentHex,
          pattern: v.pattern,
          stock: v.stock,
          sku: `${p.slug.toUpperCase().slice(0, 12)}-${v.name.toUpperCase().replace(/\s+/g, "")}`,
          sortOrder: i,
        })),
      );
    }

    const id = (slug: string) => {
      const v = idBySlug.get(slug);
      if (!v) throw new Error(`Seed: missing product ${slug}`);
      return v;
    };
    const chairSlots = (slug: string): BundleSlot[] =>
      [1, 2, 3, 4].map((n) => ({
        key: `chair-${n}`,
        labelEn: `Chair ${n}`,
        labelAr: `كرسي ${n}`,
        productIds: [id(slug)],
      }));
    const tableSlot: BundleSlot = {
      key: "table",
      labelEn: "Table",
      labelAr: "ترابيزة",
      productIds: [id("fold-flat-trunk-table")],
    };

    await tx.insert(bundles).values([
      {
        slug: "squad-trunk-kit",
        name: "Squad Trunk Kit",
        taglineEn: "4 chairs + 1 table. Mix the colorways for the whole crew.",
        taglineAr: "4 كراسي + ترابيزة. لوّن على مزاجك للشلة كلها.",
        descriptionEn:
          "The flagship spot setup: four Everyday chairs in any colorways you like plus a fold-flat table. Comes with a free party game and a free trunk organizer box.",
        descriptionAr:
          "القعدة الكاملة: 4 كراسي Everyday بالألوان اللي تحبها + ترابيزة بتتطبق. معاها لعبة جماعية هدية وصندوق منظم للشنطة هدية.",
        price: 2150,
        slots: [...chairSlots("everyday-trunk-chair"), tableSlot],
        unlocksTrunkOrganizer: true,
        seasons: ["core", "winter", "summer"],
        featured: true,
        sortOrder: 1,
      },
      {
        slug: "squad-trunk-kit-pro",
        name: "Squad Trunk Kit Pro",
        taglineEn: "4 Pro chairs + 1 table for the long nights.",
        taglineAr: "4 كراسي Pro + ترابيزة للسهرات الطويلة.",
        descriptionEn:
          "Four Pro chairs in your favourite colorways plus a fold-flat table. Comes with a free party game and a free trunk organizer box.",
        descriptionAr: "4 كراسي Pro بألوانك المفضلة + ترابيزة بتتطبق. معاها لعبة جماعية هدية وصندوق منظم للشنطة هدية.",
        price: 3650,
        slots: [...chairSlots("pro-trunk-chair"), tableSlot],
        unlocksTrunkOrganizer: true,
        seasons: ["core", "winter", "summer"],
        featured: true,
        sortOrder: 2,
      },
      {
        slug: "winter-cozy-kit",
        name: "Winter Cozy Kit",
        taglineEn: "2 hoodie blankets + a full game box.",
        taglineAr: "2 بطانية هودي + علبة ألعاب كاملة.",
        descriptionEn: "Everything for a cold night behind the trunk. Comes with a free individual party game.",
        descriptionAr: "كل اللي محتاجه لليلة برد ورا الشنطة. معاها لعبة جماعية فردي هدية.",
        price: 1690,
        slots: [
          {
            key: "blanket-1",
            labelEn: "Hoodie blanket 1",
            labelAr: "بطانية هودي 1",
            productIds: [id("oversized-hoodie-blanket")],
          },
          {
            key: "blanket-2",
            labelEn: "Hoodie blanket 2",
            labelAr: "بطانية هودي 2",
            productIds: [id("oversized-hoodie-blanket")],
          },
          {
            key: "game-box",
            labelEn: "Game box",
            labelAr: "علبة الألعاب",
            productIds: [id("spot-night-game-box")],
          },
        ],
        unlocksTrunkOrganizer: false,
        seasons: ["winter"],
        featured: true,
        sortOrder: 3,
      },
    ]);

    await tx.insert(governorates).values(
      GOVERNORATES.map(([code, nameEn, nameAr, zone, fee, active], i) => ({
        code,
        nameEn,
        nameAr,
        zone,
        fee,
        active,
        etaEn: ETA[zone]?.[0] ?? "",
        etaAr: ETA[zone]?.[1] ?? "",
        sortOrder: i,
      })),
    );

    await tx.insert(promoCodes).values({
      code: "WELCOME50",
      type: "fixed",
      value: 50,
      minSubtotal: 400,
      maxUses: 200,
    });
  });
}
