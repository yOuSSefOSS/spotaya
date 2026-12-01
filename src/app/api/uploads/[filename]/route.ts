import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { getUploadsDir, SAFE_UPLOAD_FILENAME } from "@/lib/uploads";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/uploads/[filename]">) {
  const { filename } = await ctx.params;
  if (!SAFE_UPLOAD_FILENAME.test(filename)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const primaryPath = path.join(getUploadsDir(), filename);
  const legacyPath = path.join(process.cwd(), "public", "uploads", filename);

  let bytes: Buffer | null = null;
  for (const candidate of [primaryPath, legacyPath]) {
    try {
      bytes = await fs.readFile(/* turbopackIgnore: true */ candidate);
      break;
    } catch {
      // try next location
    }
  }

  if (!bytes) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
