import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { upgradeLegacyArabicCopy } from "@/db/arabic-copy-upgrade";
import { guardAdminMutation } from "@/lib/admin-auth";
import { CACHE_TAGS, revalidateCatalogTags } from "@/lib/catalog";

export async function POST(request: Request) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  try {
    const db = await getDb();
    const summary = await upgradeLegacyArabicCopy(db);
    revalidateCatalogTags(
      CACHE_TAGS.products,
      CACHE_TAGS.bundles,
      CACHE_TAGS.settings,
      CACHE_TAGS.catalog,
    );
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    console.error("[spotaya] Failed to upgrade legacy Arabic copy:", err);
    return NextResponse.json(
      { error: "Could not refresh legacy Arabic copy." },
      { status: 500 },
    );
  }
}
