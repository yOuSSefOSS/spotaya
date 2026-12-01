import { redirect } from "next/navigation";
import { ProductsManager } from "@/components/admin/ProductsManager";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAllProductsWithVariants } from "@/lib/catalog";

export default async function AdminProductsPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const products = await getAllProductsWithVariants({
    activeOnly: false,
    includeGiftOnly: true,
    fresh: true,
  });
  return <ProductsManager initialProducts={products} />;
}
