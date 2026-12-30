import { redirect } from "next/navigation";
import { TelegramManager } from "@/components/admin/TelegramManager";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAlertChatIds, getBotToken } from "@/lib/telegram";

export default async function AdminTelegramPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  return <TelegramManager configured={Boolean(getBotToken())} chatCount={getAlertChatIds().length} />;
}
