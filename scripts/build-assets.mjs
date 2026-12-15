import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const sourceLogo = path.join(root, "Spotaya nbg Logo.png");
const rawAssetsDir = path.join(root, "assetts");
const publicImagesDir = path.join(root, "public", "images");
const publicProductsDir = path.join(publicImagesDir, "products");
const appDir = path.join(root, "src", "app");

// Remove create-next-app default SVGs if still present.
for (const leftover of ["file.svg", "globe.svg", "next.svg", "vercel.svg", "window.svg"]) {
  const p = path.join(root, "public", leftover);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

fs.mkdirSync(publicImagesDir, { recursive: true });
fs.mkdirSync(publicProductsDir, { recursive: true });

/**
 * Normalizes a clean studio product image into a uniform 1200x900 (4:3) WebP + 480x360 thumbnail.
 * Extends the photo's own left/right studio cyclorama gradient seamlessly (zero rectangular seam lines!)
 * and fits the full product centered with generous breathing room so legs/backs never clip.
 */
async function buildStudioProductAsset({ sourceFile, outName, scale = 0.92 }) {
  const inputPath = path.join(rawAssetsDir, sourceFile);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Missing raw product asset: ${inputPath}`);
  }

  const targetW = 1200;
  const targetH = 900;

  // Preserve full original studio photo (flattened to neutral white if alpha), then fit cleanly inside 1200x900
  const flattened = await sharp(inputPath)
    .rotate()
    .flatten({ background: { r: 245, g: 245, b: 244 } })
    .toBuffer();

  const innerMaxH = Math.round(targetH * scale);
  const innerMaxW = Math.round(targetW * scale);
  const fitted = await sharp(flattened)
    .resize({
      width: innerMaxW,
      height: innerMaxH,
      fit: "inside",
      withoutEnlargement: false,
      kernel: sharp.kernel.lanczos3,
    })
    .toBuffer();

  const fMeta = await sharp(fitted).metadata();
  const fw = fMeta.width ?? targetW;
  const fh = fMeta.height ?? targetH;

  // Build seamless cyclorama background by sampling the outer 24px edge strips of the fitted photo
  // and stretching/blurring them across the full 1200x900 canvas so top-to-bottom lighting matches 100%.
  const stripW = Math.max(8, Math.min(28, Math.floor(fw * 0.04)));
  const stripH = Math.max(8, Math.min(28, Math.floor(fh * 0.04)));

  const leftEdge = await sharp(fitted)
    .extract({ left: 0, top: 0, width: stripW, height: fh })
    .resize({ width: Math.ceil(targetW / 2), height: targetH, fit: "fill" })
    .blur(18)
    .toBuffer();
  const rightEdge = await sharp(fitted)
    .extract({ left: fw - stripW, top: 0, width: stripW, height: fh })
    .resize({ width: Math.ceil(targetW / 2), height: targetH, fit: "fill" })
    .blur(18)
    .toBuffer();
  const topEdge = await sharp(fitted)
    .extract({ left: 0, top: 0, width: fw, height: stripH })
    .resize({ width: targetW, height: Math.max(2, Math.ceil((targetH - fh) / 2) + 24), fit: "fill" })
    .blur(18)
    .toBuffer();
  const bottomEdge = await sharp(fitted)
    .extract({ left: 0, top: fh - stripH, width: fw, height: stripH })
    .resize({ width: targetW, height: Math.max(2, Math.ceil((targetH - fh) / 2) + 24), fit: "fill" })
    .blur(18)
    .toBuffer();

  const bgCanvas = await sharp({
    create: {
      width: targetW,
      height: targetH,
      channels: 3,
      background: { r: 244, g: 244, b: 243 },
    },
  })
    .composite([
      { input: leftEdge, left: 0, top: 0 },
      { input: rightEdge, left: targetW - Math.ceil(targetW / 2), top: 0 },
      { input: topEdge, left: 0, top: 0 },
      {
        input: bottomEdge,
        left: 0,
        top: targetH - Math.max(2, Math.ceil((targetH - fh) / 2) + 24),
      },
    ])
    .blur(12)
    .png()
    .toBuffer();

  // Feather only the outermost 5% edges of the studio photo with a soft SVG alpha mask
  // so it melts invisibly into the matched cyclorama backdrop.
  const featherX = Math.max(18, Math.round(fw * 0.055));
  const featherY = Math.max(14, Math.round(fh * 0.04));
  const maskSvg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${fw}" height="${fh}">
      <defs>
        <filter id="f"><feGaussianBlur stdDeviation="${Math.round(featherX * 0.45)}"/></filter>
      </defs>
      <rect x="${featherX}" y="${featherY}" width="${Math.max(1, fw - featherX * 2)}" height="${Math.max(1, fh - featherY * 2)}" rx="24" fill="white" filter="url(#f)"/>
    </svg>
  `);
  const maskPng = await sharp(maskSvg).png().toBuffer();

  const featheredSubject = await sharp(fitted)
    .ensureAlpha()
    .composite([{ input: maskPng, blend: "dest-in" }])
    .png()
    .toBuffer();

  const mainBuf = await sharp(bgCanvas)
    .composite([{ input: featheredSubject, gravity: "center" }])
    .webp({ quality: 86, effort: 6 })
    .toBuffer();

  const thumbBuf = await sharp(mainBuf)
    .resize({ width: 480, height: 360, fit: "cover" })
    .webp({ quality: 80, effort: 5 })
    .toBuffer();

  const mainPath = path.join(publicProductsDir, `${outName}.webp`);
  const thumbPath = path.join(publicProductsDir, `${outName}-thumb.webp`);
  await Promise.all([fs.promises.writeFile(mainPath, mainBuf), fs.promises.writeFile(thumbPath, thumbBuf)]);
  return {
    outName,
    mainKB: Math.round(mainBuf.length / 1024),
    thumbKB: Math.round(thumbBuf.length / 1024),
  };
}

/**
 * Crops a lifestyle photo cleanly into a 1200x900 (4:3) WebP + 480x360 thumbnail for bundle cards.
 */
async function buildLifestyleCardAsset({ sourceFile, outName, extractRegion }) {
  const inputPath = path.join(rawAssetsDir, sourceFile);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Missing lifestyle asset: ${inputPath}`);
  }

  let pipeline = sharp(inputPath).rotate();
  if (extractRegion) {
    pipeline = pipeline.extract(extractRegion);
  }

  const mainBuf = await pipeline
    .resize({ width: 1200, height: 900, fit: "cover", position: "attention" })
    .modulate({ brightness: 1.04, saturation: 1.05 })
    .webp({ quality: 84, effort: 6 })
    .toBuffer();

  const thumbBuf = await sharp(mainBuf)
    .resize({ width: 480, height: 360, fit: "cover" })
    .webp({ quality: 78, effort: 5 })
    .toBuffer();

  await Promise.all([
    fs.promises.writeFile(path.join(publicProductsDir, `${outName}.webp`), mainBuf),
    fs.promises.writeFile(path.join(publicProductsDir, `${outName}-thumb.webp`), thumbBuf),
  ]);

  return {
    outName,
    mainKB: Math.round(mainBuf.length / 1024),
    thumbKB: Math.round(thumbBuf.length / 1024),
  };
}

/**
 * Generates responsive hero background images from the official customer hangout photo (1797277032172.jpeg).
 * Trims empty dark space above the trunk lid so the squad, chairs, X-frames, and table sit prominently in frame.
 */
async function buildHeroAssets() {
  const heroSource = path.join(rawAssetsDir, "1797277032172.jpeg");
  if (!fs.existsSync(heroSource)) {
    console.warn("Skipping hero assets: assetts/1797277032172.jpeg not found.");
    return;
  }

  const meta = await sharp(heroSource).rotate().metadata();
  const w = meta.width ?? 6000;
  const h = meta.height ?? 4000;

  // Raise framing up by trimming empty top space above the trunk so foreground chairs & table are unmistakably visible
  const desktopTop = Math.round(h * 0.14);
  const desktopH = h - desktopTop;
  const desktopBuf = await sharp(heroSource)
    .rotate()
    .extract({ left: 0, top: desktopTop, width: w, height: desktopH })
    .resize({ width: 1920, height: Math.round((1920 * desktopH) / w), fit: "cover" })
    .modulate({ brightness: 1.06, saturation: 1.05 })
    .sharpen({ sigma: 0.7 })
    .webp({ quality: 83, effort: 6 })
    .toBuffer();

  // Keep both left & right foreground chairs + table + open trunk inside a wide mobile showcase crop
  const mobileLeft = Math.round(w * 0.06);
  const mobileW = Math.round(w * 0.88);
  const mobileTop = Math.round(h * 0.15);
  const mobileH = h - mobileTop;
  const mobileBuf = await sharp(heroSource)
    .rotate()
    .extract({ left: mobileLeft, top: mobileTop, width: mobileW, height: mobileH })
    .resize({ width: 1200, height: Math.round((1200 * mobileH) / mobileW), fit: "cover" })
    .modulate({ brightness: 1.06, saturation: 1.05 })
    .sharpen({ sigma: 0.7 })
    .webp({ quality: 82, effort: 6 })
    .toBuffer();

  await Promise.all([
    fs.promises.writeFile(path.join(publicImagesDir, "hero-spot-desktop.webp"), desktopBuf),
    fs.promises.writeFile(path.join(publicImagesDir, "hero-spot-mobile.webp"), mobileBuf),
  ]);

  console.log(
    `Hero assets built: hero-spot-desktop.webp (${Math.round(desktopBuf.length / 1024)}KB), hero-spot-mobile.webp (${Math.round(mobileBuf.length / 1024)}KB)`,
  );
}

const OFFICIAL_STUDIO_SPECS = [
  // Everyday Trunk Chair (Straight-back folding chair)
  { sourceFile: "IMG-20261213-WA0077.jpg", outName: "everyday-black-1", scale: 1.0 },
  { sourceFile: "1797174074521.jpg", outName: "everyday-black-2", scale: 1.0 },
  { sourceFile: "file_00000000dcc88210a72b35183f6fa2fc.png", outName: "everyday-black-3", scale: 0.94 },
  { sourceFile: "IMG-20261213-WA0087.jpg", outName: "everyday-beige-1", scale: 1.0 },
  { sourceFile: "IMG-20261213-WA0078.jpg", outName: "everyday-leaf-1", scale: 1.0 },
  { sourceFile: "IMG-20261213-WA0074.jpg", outName: "everyday-carry-bag", scale: 1.0 },

  // Pro Trunk Chair (Scooped bucket lounge chair)
  { sourceFile: "IMG-20261213-WA0075.jpg", outName: "pro-forest-green-1", scale: 1.0 },
  { sourceFile: "IMG-20261213-WA0085.jpg", outName: "pro-black-1", scale: 1.0 },
  { sourceFile: "IMG-20261213-WA0079.jpg", outName: "pro-olive-green-1", scale: 1.0 },
  { sourceFile: "IMG-20261213-WA0083.jpg", outName: "pro-sand-beige-1", scale: 1.0 },
  { sourceFile: "IMG-20261213-WA0076.jpg", outName: "pro-carry-bag", scale: 1.0 },

  // Fold-Flat Trunk Table (Roll-top aluminium table — complete 5-shot sequence)
  { sourceFile: "IMG-20261213-WA0081.jpg", outName: "table-sand-1", scale: 1.0 },
  { sourceFile: "IMG-20261213-WA0080.jpg", outName: "table-sand-2", scale: 1.0 },
  { sourceFile: "IMG-20261213-WA0082.jpg", outName: "table-sand-3", scale: 1.0 },
  { sourceFile: "IMG-20261213-WA0084.jpg", outName: "table-sand-4", scale: 1.0 },
  { sourceFile: "IMG-20261213-WA0086.jpg", outName: "table-sand-5", scale: 1.0 },
];

async function buildOfficialProductAssets() {
  if (!fs.existsSync(rawAssetsDir)) {
    console.warn("Skipping product photo build: assetts/ directory not found.");
    return;
  }

  const results = [];
  for (const spec of OFFICIAL_STUDIO_SPECS) {
    results.push(await buildStudioProductAsset(spec));
  }

  // Lifestyle bundle showcase photos (Squad Trunk Kit & Squad Trunk Kit Pro)
  results.push(
    await buildLifestyleCardAsset({
      sourceFile: "1797277032172.jpeg",
      outName: "bundle-squad-classic",
      extractRegion: { left: 480, top: 200, width: 5040, height: 3780 },
    }),
  );
  results.push(
    await buildLifestyleCardAsset({
      sourceFile: "IMG-20261213-WA0043.jpg",
      outName: "bundle-squad-pro",
      extractRegion: { left: 0, top: 480, width: 1200, height: 900 },
    }),
  );

  for (const r of results) {
    console.log(`  product asset: ${r.outName}.webp (${r.mainKB}KB, thumb ${r.thumbKB}KB)`);
  }
}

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

  await buildHeroAssets();
  await buildOfficialProductAssets();

  console.log("All brand, hero, and official product assets built cleanly.");
}

buildAssets().catch((err) => {
  console.error(err);
  process.exit(1);
});
