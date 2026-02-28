#!/usr/bin/env node
/**
 * Generate all favicon/icon sizes from asokitchen-icon.png
 * Run: node scripts/generate-favicons.mjs
 */
import sharp from "sharp";
import { readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const src = join(root, "public", "asokitchen-icon.png");
const publicDir = join(root, "public");
const appDir = join(root, "app");

async function generate() {
  const input = readFileSync(src);

  // favicon.ico — 32x32 PNG wrapped as ICO
  // We'll generate a 32x32 PNG and use it directly (browsers accept .ico as PNG)
  const ico16 = await sharp(input).resize(16, 16).png().toBuffer();
  const ico32 = await sharp(input).resize(32, 32).png().toBuffer();

  // Build a proper ICO file with both 16x16 and 32x32
  const icoBuffer = buildIco([
    { width: 16, height: 16, data: ico16 },
    { width: 32, height: 32, data: ico32 },
  ]);
  writeFileSync(join(publicDir, "favicon.ico"), icoBuffer);
  console.log("✓ favicon.ico (16x16 + 32x32)");

  // Standard favicon PNGs
  const sizes = [
    { size: 16, name: "favicon-16x16.png" },
    { size: 32, name: "favicon-32x32.png" },
    { size: 192, name: "icon-192.png" },
    { size: 512, name: "icon-512.png" },
  ];

  for (const { size, name } of sizes) {
    await sharp(input).resize(size, size).png().toFile(join(publicDir, name));
    console.log(`✓ ${name}`);
  }

  // Apple touch icon — 180x180 with slight padding on solid bg
  await sharp(input)
    .resize(180, 180)
    .png()
    .toFile(join(publicDir, "apple-touch-icon.png"));
  console.log("✓ apple-touch-icon.png (180x180)");

  // Next.js App Router icon — place in app/ for automatic <link> injection
  await sharp(input).resize(32, 32).png().toFile(join(appDir, "icon.png"));
  console.log("✓ app/icon.png (32x32)");

  // Apple icon in app/ dir for automatic injection
  await sharp(input)
    .resize(180, 180)
    .png()
    .toFile(join(appDir, "apple-icon.png"));
  console.log("✓ app/apple-icon.png (180x180)");

  // OG image — 1200x630, icon centered on dark background
  const ogWidth = 1200;
  const ogHeight = 630;
  const iconSize = 200;
  const ogIcon = await sharp(input).resize(iconSize, iconSize).png().toBuffer();

  await sharp({
    create: {
      width: ogWidth,
      height: ogHeight,
      channels: 4,
      background: { r: 10, g: 10, b: 12, alpha: 1 }, // near-black, matches dark theme
    },
  })
    .composite([
      {
        input: ogIcon,
        left: Math.round((ogWidth - iconSize) / 2),
        top: Math.round((ogHeight - iconSize) / 2 - 40),
      },
      {
        input: Buffer.from(
          `<svg width="${ogWidth}" height="${ogHeight}">
            <text x="${ogWidth / 2}" y="${Math.round(ogHeight / 2 + iconSize / 2 + 10)}"
              font-family="system-ui, -apple-system, sans-serif" font-size="48" font-weight="700"
              fill="white" text-anchor="middle">aso.kitchen</text>
            <text x="${ogWidth / 2}" y="${Math.round(ogHeight / 2 + iconSize / 2 + 55)}"
              font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="400"
              fill="#a1a1aa" text-anchor="middle">AI-Powered App Icon Generator</text>
          </svg>`
        ),
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toFile(join(publicDir, "og.png"));
  console.log("✓ og.png (1200x630)");

  console.log("\nDone! All icons generated.");
}

/**
 * Build a minimal ICO file from PNG buffers
 */
function buildIco(images) {
  const headerSize = 6;
  const entrySize = 16;
  const numImages = images.length;
  let offset = headerSize + entrySize * numImages;

  // ICO header
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = ICO
  header.writeUInt16LE(numImages, 4);

  const entries = [];
  for (const img of images) {
    const entry = Buffer.alloc(entrySize);
    entry.writeUInt8(img.width >= 256 ? 0 : img.width, 0);
    entry.writeUInt8(img.height >= 256 ? 0 : img.height, 1);
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(img.data.length, 8); // data size
    entry.writeUInt32LE(offset, 12); // data offset
    entries.push(entry);
    offset += img.data.length;
  }

  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

generate().catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});
