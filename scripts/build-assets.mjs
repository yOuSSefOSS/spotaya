import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const sourceLogo = path.join(root, "Spotaya nbg Logo.png");
const publicImagesDir = path.join(root, "public", "images");
const appDir = path.join(root, "src", "app");

// Remove create-next-app default SVGs if still present.
for (const leftover of ["file.svg", "globe.svg", "next.svg", "vercel.svg", "window.svg"]) {
  const p = path.join(root, "public", leftover);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

fs.mkdirSync(publicImagesDir, { recursive: true });

async function buildAssets() {
  if (!fs.existsSync(sourceLogo)) {
    throw new Error(`Missing logo source file at ${sourceLogo}`);
  }

  // Keep the client's finalized logo exact and untouched, trimmed neatly with small padding.
  const trimmed = await sharp(sourceLogo).trim().toBuffer();
  const meta = await sharp(trimmed).metadata();

  // Save full high-res logo and compact web logo (exact original colors preserved).
  await sharp(trimmed)
    .resize({ width: Math.min(meta.width ?? 1200, 1200), withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toFile(path.join(publicImagesDir, "spotaya-logo.png"));

  await sharp(trimmed)
    .resize({ width: 420, withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toFile(path.join(publicImagesDir, "spotaya-logo-sm.png"));

  // Generate 1200x630 transparent share/OG preview featuring the exact no-bg logo centered cleanly
  // (looks crisp in WhatsApp, Instagram, TikTok, and X link previews in both light & dark modes).
  const ogLogoBuf = await sharp(trimmed)
    .resize({ width: 1020, height: 470, fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer();

  await sharp({
    create: {
      width: 1200,
      height: 630,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: ogLogoBuf, gravity: "center" }])
    .png({ palette: true, quality: 95, compressionLevel: 9 })
    .toFile(path.join(publicImagesDir, "spotaya-share-logo.png"));

  // Generate crisp brand app icon & favicon (exact client palette #02421F + #FCAC09 pin).
  const iconSvg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
      <rect x="16" y="16" width="480" height="480" rx="112" fill="#02421F"/>
      <rect x="40" y="40" width="432" height="432" rx="90" fill="none" stroke="#FFFFFF" stroke-width="14"/>
      <path d="M256 102 C183 102 126 159 126 232 C126 318 232 406 250 420 C253.5 423 258.5 423 262 420 C280 406 386 318 386 232 C386 159 329 102 256 102 Z" fill="#FCAC09"/>
      <circle cx="256" cy="230" r="56" fill="#02421F"/>
    </svg>
  `);

  await sharp(iconSvg).resize(192, 192).png().toFile(path.join(appDir, "icon.png"));
  await sharp(iconSvg).resize(180, 180).png().toFile(path.join(appDir, "apple-icon.png"));

  // Remove stale default favicon.ico so Next.js serves src/app/icon.png consistently.
  const staleFavicon = path.join(appDir, "favicon.ico");
  if (fs.existsSync(staleFavicon)) fs.unlinkSync(staleFavicon);

  console.log("Brand assets built in public/images/ and src/app/icon.png.");
}

buildAssets().catch((err) => {
  console.error(err);
  process.exit(1);
});
