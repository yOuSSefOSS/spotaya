import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { governorates } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getGovernorates } from "@/lib/catalog";
import { governorateUpdateSchema } from "@/lib/validation";

const bulkSchema = z.object({
  updates: z.array(governorateUpdateSchema).min(1).max(40),
});

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await getGovernorates({ activeOnly: false });
  return NextResponse.json({ governorates: rows });
}

export async function PATCH(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bulkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const db = await getDb();
  await db.transaction(async (tx) => {
    for (const row of parsed.data.updates) {
      await tx
        .update(governorates)
        .set({
          fee: row.fee,
          etaEn: row.etaEn,
          etaAr: row.etaAr,
          active: row.active,
        })
        .where(eq(governorates.id, row.id));
    }
  });

  const updated = await getGovernorates({ activeOnly: false });
  return NextResponse.json({ governorates: updated });
}
