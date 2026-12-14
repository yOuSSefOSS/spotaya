import { redirect } from "next/navigation";
import { ProductsManager } from "@/components/admin/ProductsManager";
import { countPendingOfficialMediaUpdates } from "@/db/official-media-sync";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAllProductsWithVariants, getBundles } from "@/lib/catalog";

export default async function AdminProductsPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const [products, rawProducts, rawBundles] = await Promise.all([
    getAllProductsWithVariants({
      activeOnly: false,
      includeGiftOnly: true,
      fresh: true,
    }),
    getAllProductsWithVariants({
      activeOnly: false,
      includeGiftOnly: true,
      fresh: true,
      enrichMedia: false,
    }),
    getBundles({ activeOnly: false, fresh: true, enrichMedia: false }),
  ]);
  const pendingOfficialMediaCount = countPendingOfficialMediaUpdates({
    products: rawProducts,
    bundles: rawBundles,
  });
  return (
    <ProductsManager
      initialProducts={products}
      pendingOfficialMediaCount={pendingOfficialMediaCount}
    />
  );
}
