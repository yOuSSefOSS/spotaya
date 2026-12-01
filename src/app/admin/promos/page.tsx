import { desc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { PromosManager } from "@/components/admin/PromosManager";
import { getDb } from "@/db";
import { promoCodes } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/admin-auth";

export default async function AdminPromosPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const db = await getDb();
  const promos = await db.select().from(promoCodes).orderBy(desc(promoCodes.createdAt), desc(promoCodes.id));
  return <PromosManager initialPromos={promos} />;
}
