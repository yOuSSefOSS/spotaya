import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { getAdminPasswordConfig, isAdminAuthenticated } from "@/lib/admin-auth";

export default async function AdminLoginPage() {
  if (await isAdminAuthenticated()) {
    redirect("/admin");
  }
  const { password, isDevDefault } = getAdminPasswordConfig();
  return <AdminLoginForm isDevDefault={isDevDefault} unconfigured={!password} />;
}
