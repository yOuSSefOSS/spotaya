import { redirect } from "next/navigation";
import { SettingsManager } from "@/components/admin/SettingsManager";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getStoreSettings } from "@/lib/catalog";

export default async function AdminSettingsPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const settings = await getStoreSettings(undefined, { fresh: true });
  return <SettingsManager initialSettings={settings} />;
}
