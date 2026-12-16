import { redirect } from "next/navigation";
import { SettingsManager } from "@/components/admin/SettingsManager";
import { countLegacySeededArabicItems } from "@/db/arabic-copy-upgrade";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  getAllProductsWithVariants,
  getBundles,
  getGovernorates,
  getShippingCoverageCopy,
  getStoreSettings,
} from "@/lib/catalog";
import { deriveCatalogMeta } from "@/lib/catalog-relations";

export default async function AdminSettingsPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const settings = await getStoreSettings(undefined, { fresh: true });
  const products = await getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true, fresh: true });
  const bundles = await getBundles({ activeOnly: false, fresh: true });
  const activeGovs = await getGovernorates({ activeOnly: true, fresh: true });

  const catalogMeta = deriveCatalogMeta(products, bundles, settings);
  const giftProducts = products
    .filter((p) => p.giftOnly || p.active)
    .map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      active: p.active,
      giftOnly: p.giftOnly,
    }));

  const legacyArabicCount = countLegacySeededArabicItems({
    products,
    bundles,
    announcementAr: settings.announcementAr,
  });

  const firstTable = products.find((p) => p.category === "tables");

  return (
    <SettingsManager
      initialSettings={settings}
      giftProducts={giftProducts}
      legacyArabicCount={legacyArabicCount}
      shippingCoverage={{
        en: getShippingCoverageCopy(activeGovs, "en").marqueeText,
        ar: getShippingCoverageCopy(activeGovs, "ar").marqueeText,
      }}
      sampleCatalogNames={{
        bundleName: catalogMeta.organizerBundleName,
        chairName: catalogMeta.everydayChairName,
        tableName: firstTable?.name,
        gameName: catalogMeta.freeGameNames[0],
        organizerName: catalogMeta.organizerProductName,
      }}
    />
  );
}
