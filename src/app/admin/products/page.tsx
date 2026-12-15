import { redirect } from "next/navigation";
import { ProductsManager } from "@/components/admin/ProductsManager";
import { countPendingOfficialMediaUpdates } from "@/db/official-media-sync";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAllProductsWithVariants, getBundles } from "@/lib/catalog";
import { enrichProductWithOfficialMedia } from "@/lib/official-catalog-media";

export default async function AdminProductsPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  // Load raw catalog sequentially (3 small queries instead of 5 parallel queries)
  // and derive enriched view in memory so connection poolers stay fast and rock-solid.
  const rawProducts = await getAllProductsWithVariants({
    activeOnly: false,
    includeGiftOnly: true,
    fresh: true,
    enrichMedia: false,
  });
  const rawBundles = await getBundles({ activeOnly: false, fresh: true, enrichMedia: false });
  const products = rawProducts.map((p) => enrichProductWithOfficialMedia(p));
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
