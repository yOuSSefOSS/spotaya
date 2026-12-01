import crypto from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { guardAdminMutation } from "@/lib/admin-auth";
import { persistUploadedImages } from "@/lib/uploads";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_INPUT_PIXELS = 40_000_000;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_SHARP_FORMATS = new Set(["jpeg", "png", "webp"]);

export async function POST(request: Request) {
  const denied = await guardAdminMutation(request);
  if (denied) return denied;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  if (file.type && !ALLOWED_MIME.has(file.type)) {
    return NextResponse.json({ error: "Only JPG, PNG, and WebP images are allowed" }, { status: 400 });
  }

  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Image must be between 1 byte and 5 MB" }, { status: 400 });
  }

  const rawBuffer = Buffer.from(await file.arrayBuffer());

  // Validate actual image headers/magic bytes and protect against decompression bombs
  let mainBuffer: Buffer;
  let thumbBuffer: Buffer;
  try {
    const meta = await sharp(rawBuffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    if (!meta.format || !ALLOWED_SHARP_FORMATS.has(meta.format)) {
      return NextResponse.json({ error: "Unsupported or invalid image format" }, { status: 400 });
    }

    const base = sharp(rawBuffer, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
    [mainBuffer, thumbBuffer] = await Promise.all([
      base
        .clone()
        .resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer(),
      base
        .clone()
        .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 78 })
        .toBuffer(),
    ]);
  } catch {
    return NextResponse.json({ error: "Invalid image file" }, { status: 400 });
  }

  const stem = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
  const fileName = `${stem}.webp`;
  const thumbFileName = `${stem}-thumb.webp`;

  try {
    const stored = await persistUploadedImages({
      fileName,
      thumbFileName,
      mainBuffer,
      thumbBuffer,
    });
    return NextResponse.json(
      { url: stored.url, thumbUrl: stored.thumbUrl, storage: stored.storage },
      { status: 201 },
    );
  } catch (err) {
    console.error("[spotaya] Upload storage error:", err);
    const msg =
      err instanceof Error && err.message.includes("Supabase Storage is not configured")
        ? err.message
        : "Could not store uploaded image.";
    return NextResponse.json({ error: msg }, { status: 503 });
  }
}
