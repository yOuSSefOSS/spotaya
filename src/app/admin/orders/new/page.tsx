import { redirect } from "next/navigation";
import { ManualOrderForm } from "@/components/admin/ManualOrderForm";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  getAllProductsWithVariants,
  getBundles,
  getGovernorates,
  getStoreSettings,
} from "@/lib/catalog";

export default async function AdminNewOrderPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const [products, bundles, governorates, settings] = await Promise.all([
    getAllProductsWithVariants({ activeOnly: false, includeGiftOnly: true, fresh: true }),
    getBundles({ activeOnly: false, fresh: true }),
    getGovernorates({ activeOnly: true, fresh: true }),
    getStoreSettings(undefined, { fresh: true }),
  ]);

  return (
    <ManualOrderForm
      products={products}
      bundles={bundles}
      governorates={governorates}
      settings={settings}
    />
  );
}
