import { redirect } from "next/navigation";
import { BundlesManager } from "@/components/admin/BundlesManager";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAllProductsWithVariants, getBundles } from "@/lib/catalog";

export default async function AdminBundlesPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const [bundles, products] = await Promise.all([
    getBundles({ activeOnly: false }),
    getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true }),
  ]);
  return <BundlesManager initialBundles={bundles} products={products} />;
}
