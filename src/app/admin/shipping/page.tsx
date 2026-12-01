import { redirect } from "next/navigation";
import { ShippingManager } from "@/components/admin/ShippingManager";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getGovernorates } from "@/lib/catalog";

export default async function AdminShippingPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const governorates = await getGovernorates({ activeOnly: false, fresh: true });
  return <ShippingManager initialGovernorates={governorates} />;
}
