import { eq } from "drizzle-orm";
import type { DB } from "./index";
import { bundles, products, settings, type BundleSlot, type SpecRow } from "./schema";
import { DEFAULT_SETTINGS } from "@/lib/settings-defaults";

type ProductArabicUpgrade = {
  oldTaglineAr: string;
  newTaglineAr: string;
  oldDescriptionAr: string;
  newDescriptionAr: string;
  specReplacements?: Array<{
    labelEn: string;
    oldLabelAr: string;
    newLabelAr: string;
    oldValueAr: string;
    newValueAr: string;
  }>;
};

type BundleArabicUpgrade = {
  oldTaglineAr: string;
  newTaglineAr: string;
  oldDescriptionAr: string;
  newDescriptionAr: string;
  slotLabelReplacements?: Record<string, { oldLabelAr: string; newLabelAr: string }>;
};

export const LEGACY_ANNOUNCEMENT_AR =
  "دروب الشتا نزل · خصم 10% على الطلبات فوق 700 ج.م";

const PRODUCT_UPGRADES_BY_SLUG: Record<string, ProductArabicUpgrade> = {
  "everyday-trunk-chair": {
    oldTaglineAr: "الكرسي السهل اللي ينفع في أي حتة.",
    newTaglineAr: "كرسي خفيف وعملي ييجي معاك في أي حتة.",
    oldDescriptionAr:
      "خفيف تشيله بإيد واحدة، وصغير كفاية إنه يعيش في شنطة العربية على طول. الـEveryday هو الاختيار الاقتصادي للقعدات السريعة والشلل الكبيرة.",
    newDescriptionAr:
      "خفيف تشيله بإيد واحدة، وبيتطبق صغير عشان يعيش في شنطة عربيتك على طول. أنسب اختيار للخروجات السريعة ولما تكون بتجيب للشلة كلها.",
    specReplacements: [
      { labelEn: "Max load", oldLabelAr: "أقصى وزن", newLabelAr: "يشيل لحد", oldValueAr: "100 كجم", newValueAr: "100 كجم" },
      { labelEn: "Frame", oldLabelAr: "الهيكل", newLabelAr: "الشاسيه", oldValueAr: "حديد مدهون", newValueAr: "حديد معالج ضد الصدأ" },
      { labelEn: "Cup holder", oldLabelAr: "مكان للكوباية", newLabelAr: "حامل كوباية", oldValueAr: "أيوه", newValueAr: "موجود" },
      { labelEn: "Padding", oldLabelAr: "تبطين", newLabelAr: "تبطين", oldValueAr: "لأ", newValueAr: "بدون تبطين" },
      { labelEn: "Carry bag", oldLabelAr: "شنطة شيل", newLabelAr: "شنطة شيل", oldValueAr: "أيوه", newValueAr: "موجودة" },
    ],
  },
  "pro-trunk-chair": {
    oldTaglineAr: "خامة أقوى للسهرات الطويلة.",
    newTaglineAr: "خامة أتقل وراحة بجد للسهرات اللي بتطوّل.",
    oldDescriptionAr:
      "قماش أتقل، هيكل أقوى وتبطين مريح للقعدات اللي بتخلص الصبح. نفس التطبيقة، راحة أكتر.",
    newDescriptionAr:
      "قماش أتقل، شاسيه أمتن، وتبطين مريح يخليك قاعد بالساعات لحد الشروق من غير ما تتعب. نفس التطبيقة السهلة، براحة أعلى بكتير.",
    specReplacements: [
      { labelEn: "Max load", oldLabelAr: "أقصى وزن", newLabelAr: "يشيل لحد", oldValueAr: "130 كجم", newValueAr: "130 كجم" },
      { labelEn: "Frame", oldLabelAr: "الهيكل", newLabelAr: "الشاسيه", oldValueAr: "حديد مقوّى", newValueAr: "حديد مقوّى" },
      { labelEn: "Cup holder", oldLabelAr: "مكان للكوباية", newLabelAr: "حامل كوباية", oldValueAr: "أيوه", newValueAr: "موجود" },
      { labelEn: "Padding", oldLabelAr: "تبطين", newLabelAr: "تبطين", oldValueAr: "قعدة وضهر مبطنين", newValueAr: "قعدة وضهر مبطّنين" },
      { labelEn: "Carry bag", oldLabelAr: "شنطة شيل", newLabelAr: "شنطة شيل", oldValueAr: "أيوه", newValueAr: "موجودة" },
    ],
  },
  "fold-flat-trunk-table": {
    oldTaglineAr: "ترابيزة بتتطبق فلات وتدخل ورا الكراسي.",
    newTaglineAr: "ترابيزة بتتطبق فلات ومتاخدش مساحة في الشنطة.",
    oldDescriptionAr: "ترابيزة صغيرة للمشروبات والتسالي وسهرات الألعاب. بتتطبق في ثواني.",
    newDescriptionAr:
      "ترابيزة عملية للمشروبات والسناكس ولعب الكروت — بتتفرد وتتطبق في ثواني ومش بتاخد مكان ورا الكراسي.",
    specReplacements: [
      { labelEn: "Material", oldLabelAr: "الخامة", newLabelAr: "الخامة", oldValueAr: "ألومنيوم", newValueAr: "ألومنيوم خفيف" },
    ],
  },
  "oversized-hoodie-blanket": {
    oldTaglineAr: "بطانية بتتلبس. ليالي البرد اتحلت.",
    newTaglineAr: "بطانية بتتلبس.. سقعة بالليل اتحلت.",
    oldDescriptionAr: "واسعة، مبطنة فرو، ومعمولة لسهرات الشتا ورا الشنطة.",
    newDescriptionAr:
      "واسعة، مبطّنة فرو شيربا ناعم، ومعمولة مخصوص لسهرات الشتا على الكورنيش أو الصحراوي.",
    specReplacements: [
      { labelEn: "Fit", oldLabelAr: "المقاس", newLabelAr: "المقاس", oldValueAr: "مقاس واحد واسع", newValueAr: "وان سايز واسع" },
      { labelEn: "Lining", oldLabelAr: "البطانة", newLabelAr: "البطانة", oldValueAr: "فرو شيربا", newValueAr: "فرو شيربا دافي" },
    ],
  },
  "spot-night-game-box": {
    oldTaglineAr: "كل ألعاب الشلة في علبة واحدة.",
    newTaglineAr: "كل ألعاب الشلة متجمعة في بوكس واحد.",
    oldDescriptionAr: "علبة كاملة من الألعاب الجماعية للقعدات الطويلة — كروت وتحديات ونقاشات.",
    newDescriptionAr:
      "بوكس كامل مليان ألعاب جماعية تخلي القعدة متخلصش — كروت وتحديات ومناقشات للشلة كلها.",
    specReplacements: [
      { labelEn: "Players", oldLabelAr: "عدد اللاعبين", newLabelAr: "عدد اللاعبين", oldValueAr: "3–12", newValueAr: "3–12 لاعب" },
    ],
  },
  "spot-talk-cards": {
    oldTaglineAr: "أسئلة عميقة وروقان.",
    newTaglineAr: "أسئلة حلوة وكلام من القلب.",
    oldDescriptionAr: "كروت أسئلة تخلي القعدة شغالة حتى بعد ما التسالي تخلص.",
    newDescriptionAr:
      "كروت كلام وأسئلة عميقة تخلي القعدة مكملة معاك لحد الصبح حتى بعد ما الشاي والسناكس يخلصوا.",
    specReplacements: [
      { labelEn: "Players", oldLabelAr: "عدد اللاعبين", newLabelAr: "عدد اللاعبين", oldValueAr: "2+", newValueAr: "من 2 وطالع" },
    ],
  },
  "most-likely-to": {
    oldTaglineAr: "شاور، اضحك، وكرر.",
    newTaglineAr: "شاور على صاحبك وضحك للصبح.",
    oldDescriptionAr: "اللعبة الكلاسيكية — مين أكتر واحد ممكن ينام في العربية؟",
    newDescriptionAr:
      "لعبة الشلة اللي متزهقش منها — مين أكتر واحد هينام في العربية أو هينسى المحفظة؟",
    specReplacements: [
      { labelEn: "Players", oldLabelAr: "عدد اللاعبين", newLabelAr: "عدد اللاعبين", oldValueAr: "4+", newValueAr: "من 4 وطالع" },
    ],
  },
  "charades-night": {
    oldTaglineAr: "مثّلها تحت النجوم.",
    newTaglineAr: "تمثيل من غير كلام وضحك هيسمّع الشارع.",
    oldDescriptionAr: "كروت بانتومايم بطعم مصري لسهرات كلها ضحك.",
    newDescriptionAr: "كروت تمثيل بأفكار مصرية تخلي السهرة كلها ضحك وهزار.",
    specReplacements: [
      { labelEn: "Players", oldLabelAr: "عدد اللاعبين", newLabelAr: "عدد اللاعبين", oldValueAr: "4+", newValueAr: "من 4 وطالع" },
    ],
  },
  "trunk-organizer-box": {
    oldTaglineAr: "بيخلي حاجتك جاهزة في الشنطة.",
    newTaglineAr: "يرتّبلك حاجة الشنطة في ثواني.",
    oldDescriptionAr:
      "منظم بيتطبق بيخلي الكراسي والألعاب والبطاطين مترتبة في الشنطة. هدية مع الـSquad Trunk Kit.",
    newDescriptionAr:
      "بوكس منظم بيتطبق ويلمّلك الألعاب والبطاطين وحاجة القعدة عشان شنطة عربيتك تفضل رايقة. بيجيلك هدية ببلاش مع باندلات الشلة الكبيرة.",
  },
};

const BUNDLE_UPGRADES_BY_SLUG: Record<string, BundleArabicUpgrade> = {
  "squad-trunk-kit": {
    oldTaglineAr: "4 كراسي + ترابيزة. لوّن على مزاجك للشلة كلها.",
    newTaglineAr: "قعدة الشلة الكاملة — شكّل ألوانك على مزاجك.",
    oldDescriptionAr:
      "القعدة الكاملة: 4 كراسي Everyday بالألوان اللي تحبها + ترابيزة بتتطبق. معاها لعبة جماعية هدية وصندوق منظم للشنطة هدية.",
    newDescriptionAr:
      "العدة الكاملة للشلة كلها بألوانك المفضلة — جاهزة تتحط في شنطة العربية وتفردها في أي حتة ومعاها هدايا ببلاش.",
  },
  "squad-trunk-kit-pro": {
    oldTaglineAr: "4 كراسي Pro + ترابيزة للسهرات الطويلة.",
    newTaglineAr: "أعلى راحة للشلة للسهرات اللي بتسحب لحد الصبح.",
    oldDescriptionAr:
      "4 كراسي Pro بألوانك المفضلة + ترابيزة بتتطبق. معاها لعبة جماعية هدية وصندوق منظم للشنطة هدية.",
    newDescriptionAr:
      "4 كراسي مبطّنة بألوانك المفضلة مع ترابيزة بتتطبق وهدايا ببلاش — قعدة مريحة مهما السهرة طوّلت.",
  },
  "winter-cozy-kit": {
    oldTaglineAr: "2 بطانية هودي + علبة ألعاب كاملة.",
    newTaglineAr: "الدفا واللعب في باكدج واحد لليالي الشتا.",
    oldDescriptionAr: "كل اللي محتاجه لليلة برد ورا الشنطة. معاها لعبة جماعية فردي هدية.",
    newDescriptionAr:
      "كل اللي محتاجه عشان تدفي السهرة وتولّع القعدة مع صحابك — وكمان معاه لعبة كروت هدية.",
    slotLabelReplacements: {
      "blanket-1": { oldLabelAr: "بطانية هودي 1", newLabelAr: "هودي بلانكت 1" },
      "blanket-2": { oldLabelAr: "بطانية هودي 2", newLabelAr: "هودي بلانكت 2" },
      "game-box": { oldLabelAr: "علبة الألعاب", newLabelAr: "بوكس الألعاب" },
    },
  },
};

function computeUpgradedSpecs(
  specs: SpecRow[],
  replacements?: ProductArabicUpgrade["specReplacements"],
): { changed: boolean; specs: SpecRow[] } {
  if (!replacements?.length || !Array.isArray(specs)) {
    return { changed: false, specs };
  }
  let changed = false;
  const next = specs.map((row) => {
    const rule = replacements.find((r) => r.labelEn === row.labelEn);
    if (!rule) return row;
    let nextLabelAr = row.labelAr;
    let nextValueAr = row.valueAr;
    if (row.labelAr === rule.oldLabelAr && rule.oldLabelAr !== rule.newLabelAr) {
      nextLabelAr = rule.newLabelAr;
      changed = true;
    }
    if (row.valueAr === rule.oldValueAr && rule.oldValueAr !== rule.newValueAr) {
      nextValueAr = rule.newValueAr;
      changed = true;
    }
    return { ...row, labelAr: nextLabelAr, valueAr: nextValueAr };
  });
  return { changed, specs: next };
}

function computeUpgradedSlots(
  slots: BundleSlot[],
  replacements?: BundleArabicUpgrade["slotLabelReplacements"],
): { changed: boolean; slots: BundleSlot[] } {
  if (!replacements || !Array.isArray(slots)) {
    return { changed: false, slots };
  }
  let changed = false;
  const next = slots.map((slot) => {
    const rule = replacements[slot.key];
    if (rule && slot.labelAr === rule.oldLabelAr) {
      changed = true;
      return { ...slot, labelAr: rule.newLabelAr };
    }
    return slot;
  });
  return { changed, slots: next };
}

/** Counts how many unmodified legacy seeded Arabic records exist in the live DB. */
export function countLegacySeededArabicItems(input: {
  products: Array<{ slug: string; taglineAr: string; descriptionAr: string; specs: SpecRow[] }>;
  bundles: Array<{ slug: string; taglineAr: string; descriptionAr: string; slots: BundleSlot[] }>;
  announcementAr: string;
}): number {
  let count = 0;

  for (const p of input.products) {
    const rule = PRODUCT_UPGRADES_BY_SLUG[p.slug];
    if (!rule) continue;
    const specsCheck = computeUpgradedSpecs(p.specs, rule.specReplacements);
    if (
      p.taglineAr === rule.oldTaglineAr ||
      p.descriptionAr === rule.oldDescriptionAr ||
      specsCheck.changed
    ) {
      count += 1;
    }
  }

  for (const b of input.bundles) {
    const rule = BUNDLE_UPGRADES_BY_SLUG[b.slug];
    if (!rule) continue;
    const slotsCheck = computeUpgradedSlots(b.slots, rule.slotLabelReplacements);
    if (
      b.taglineAr === rule.oldTaglineAr ||
      b.descriptionAr === rule.oldDescriptionAr ||
      slotsCheck.changed
    ) {
      count += 1;
    }
  }

  if (input.announcementAr === LEGACY_ANNOUNCEMENT_AR) {
    count += 1;
  }

  return count;
}

/**
 * Safely and idempotently upgrades ONLY exact unmodified legacy seeded Arabic strings
 * in existing Postgres databases (such as live Supabase), never overwriting custom owner edits.
 */
export async function upgradeLegacyArabicCopy(db: DB): Promise<{
  updatedProducts: number;
  updatedBundles: number;
  updatedAnnouncement: boolean;
}> {
  let updatedProducts = 0;
  let updatedBundles = 0;
  let updatedAnnouncement = false;

  await db.transaction(async (tx) => {
    const allProducts = await tx.select().from(products);
    for (const p of allProducts) {
      const rule = PRODUCT_UPGRADES_BY_SLUG[p.slug];
      if (!rule) continue;
      const nextTaglineAr = p.taglineAr === rule.oldTaglineAr ? rule.newTaglineAr : p.taglineAr;
      const nextDescriptionAr =
        p.descriptionAr === rule.oldDescriptionAr ? rule.newDescriptionAr : p.descriptionAr;
      const specsRes = computeUpgradedSpecs(p.specs, rule.specReplacements);

      if (
        nextTaglineAr !== p.taglineAr ||
        nextDescriptionAr !== p.descriptionAr ||
        specsRes.changed
      ) {
        await tx
          .update(products)
          .set({
            taglineAr: nextTaglineAr,
            descriptionAr: nextDescriptionAr,
            specs: specsRes.specs,
            updatedAt: new Date(),
          })
          .where(eq(products.id, p.id));
        updatedProducts += 1;
      }
    }

    const allBundles = await tx.select().from(bundles);
    for (const b of allBundles) {
      const rule = BUNDLE_UPGRADES_BY_SLUG[b.slug];
      if (!rule) continue;
      const nextTaglineAr = b.taglineAr === rule.oldTaglineAr ? rule.newTaglineAr : b.taglineAr;
      const nextDescriptionAr =
        b.descriptionAr === rule.oldDescriptionAr ? rule.newDescriptionAr : b.descriptionAr;
      const slotsRes = computeUpgradedSlots(b.slots, rule.slotLabelReplacements);

      if (
        nextTaglineAr !== b.taglineAr ||
        nextDescriptionAr !== b.descriptionAr ||
        slotsRes.changed
      ) {
        await tx
          .update(bundles)
          .set({
            taglineAr: nextTaglineAr,
            descriptionAr: nextDescriptionAr,
            slots: slotsRes.slots,
          })
          .where(eq(bundles.id, b.id));
        updatedBundles += 1;
      }
    }

    const [settingsRow] = await tx.select().from(settings).where(eq(settings.id, 1)).limit(1);
    if (settingsRow && settingsRow.data.announcementAr === LEGACY_ANNOUNCEMENT_AR) {
      await tx
        .update(settings)
        .set({
          data: {
            ...DEFAULT_SETTINGS,
            ...settingsRow.data,
            announcementAr: DEFAULT_SETTINGS.announcementAr,
          },
          updatedAt: new Date(),
        })
        .where(eq(settings.id, 1));
      updatedAnnouncement = true;
    }
  });

  return { updatedProducts, updatedBundles, updatedAnnouncement };
}
