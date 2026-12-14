import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { syncOfficialCatalogMedia } from "@/db/official-media-sync";
import { guardAdminMutation } from "@/lib/admin-auth";
import { CACHE_TAGS, revalidateCatalogTags } from "@/lib/catalog";

export async function POST(request: Request) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  try {
    const db = await getDb();
    const summary = await syncOfficialCatalogMedia(db);
    revalidateCatalogTags(CACHE_TAGS.products, CACHE_TAGS.bundles, CACHE_TAGS.catalog);
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    console.error("[spotaya] Failed to sync official product media:", err);
    return NextResponse.json(
      { error: "Could not sync official product photos & colorways." },
      { status: 500 },
    );
  }
}
