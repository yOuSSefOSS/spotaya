import { redirect } from "next/navigation";
import { BundlesManager } from "@/components/admin/BundlesManager";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAllProductsWithVariants, getBundles, getStoreSettings } from "@/lib/catalog";

export default async function AdminBundlesPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const [bundles, products, settings] = await Promise.all([
    getBundles({ activeOnly: false, fresh: true }),
    getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true, fresh: true }),
    getStoreSettings(undefined, { fresh: true }),
  ]);
  return (
    <BundlesManager
      initialBundles={bundles}
      products={products}
      trunkOrganizerProductId={settings.trunkOrganizerProductId}
      freeGameEnabled={settings.freeGameEnabled}
      trunkOrganizerEnabled={settings.trunkOrganizerEnabled}
    />
  );
}
