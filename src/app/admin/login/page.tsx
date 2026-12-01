import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import {
  getAdminPasswordConfig,
  isAdminAuthenticated,
  isAdminSessionSecretConfigured,
} from "@/lib/admin-auth";

export default async function AdminLoginPage() {
  if (await isAdminAuthenticated()) {
    redirect("/admin");
  }
  const { password, isDevDefault } = getAdminPasswordConfig();
  const hasSecret = isAdminSessionSecretConfigured();
  return <AdminLoginForm isDevDefault={isDevDefault} unconfigured={!password || !hasSecret} />;
}
