import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { bundles } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getBundles } from "@/lib/catalog";
import { bundleInputSchema } from "@/lib/validation";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await getBundles({ activeOnly: false });
  return NextResponse.json({ bundles: rows });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bundleInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const db = await getDb();
  try {
    const [created] = await db
      .insert(bundles)
      .values({
        ...parsed.data,
        imageUrl: parsed.data.imageUrl || null,
      })
      .returning();
    return NextResponse.json({ bundle: created }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Could not create bundle";
    return NextResponse.json({ error: msg }, { status: 409 });
  }
}
