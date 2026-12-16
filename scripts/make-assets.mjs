#!/usr/bin/env node
// Brand art from the project's own logo files:
//   node scripts/make-assets.mjs <folder with ORADEX.png, ORADEX.jpg, ORADEX_BANNER.jpg>
// ORADEX.png is the transparent mark, ORADEX.jpg the mark on its dark plate, ORADEX_BANNER.jpg the 3:1 banner.
// Writes public/brand/oradex-mark.webp (trimmed, square, single colour: src/components/site/Mark.tsx uses it as an alpha
// mask so it follows currentColor), oradex-logo.webp, oradex-banner.webp, the favicon set (favicon.ico with 16/32/48 px
// PNGs, icon.png 512, apple-icon.png 180) and the share image src/app/opengraph-image.jpg, and prints OG_V for src/lib/seo.ts.
import sharp from "sharp";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: node scripts/make-assets.mjs <folder with ORADEX.png, ORADEX.jpg, ORADEX_BANNER.jpg>");
  process.exit(2);
}
const p = (x) => fileURLToPath(new URL(`../${x}`, import.meta.url));
mkdirSync(p("public/brand"), { recursive: true });
const PLATE = "#060606";

// Trimmed mark, square, with a 2% margin. Trim against transparency explicitly: by default sharp takes the top-left pixel as
// the background, and in this file that pixel is the lime frame, which would be cut away.
const trimmed = await sharp(join(dir, "ORADEX.png")).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).png().toBuffer({ resolveWithObject: true });
const side = Math.max(trimmed.info.width, trimmed.info.height);
const pad = Math.round(side * 0.02);
const square = await sharp(trimmed.data)
  .extend({
    top: pad + Math.floor((side - trimmed.info.height) / 2),
    bottom: pad + Math.ceil((side - trimmed.info.height) / 2),
    left: pad + Math.floor((side - trimmed.info.width) / 2),
    right: pad + Math.ceil((side - trimmed.info.width) / 2),
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .png()
  .toBuffer();
await sharp(square).resize(1024, 1024).webp({ quality: 95, alphaQuality: 100 }).toFile(p("public/brand/oradex-mark.webp"));

// Logo tile (mark on the plate) and banner, as delivered.
await sharp(join(dir, "ORADEX.jpg")).resize(1024, 1024).webp({ quality: 92 }).toFile(p("public/brand/oradex-logo.webp"));
await sharp(join(dir, "ORADEX_BANNER.jpg")).resize(1500, 500).webp({ quality: 90 }).toFile(p("public/brand/oradex-banner.webp"));

// Icons: the mark on the dark plate; the share of the square the mark takes grows as the icon shrinks so it stays readable.
const onPlate = async (size, share) => {
  const m = Math.round(size * share);
  const mark = await sharp(square).resize(m, m, { kernel: "lanczos3" }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: PLATE } })
    .composite([{ input: mark, gravity: "centre" }])
    .png()
    .toBuffer();
};
writeFileSync(p("src/app/icon.png"), await onPlate(512, 0.72));
writeFileSync(p("src/app/apple-icon.png"), await onPlate(180, 0.7));

// favicon.ico: PNG payloads in an ICO container (sharp cannot write .ico).
const sizes = [16, 32, 48];
const shares = { 16: 0.94, 32: 0.88, 48: 0.86 };
const pngs = await Promise.all(sizes.map(async (s) => sharp(await onPlate(s * 4, shares[s])).resize(s, s, { kernel: "lanczos3" }).png().toBuffer()));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((s, i) => {
  const o = 6 + 16 * i;
  head.writeUInt8(s, o);
  head.writeUInt8(s, o + 1);
  head.writeUInt16LE(1, o + 4);
  head.writeUInt16LE(32, o + 6);
  head.writeUInt32LE(pngs[i].length, o + 8);
  head.writeUInt32LE(offset, o + 12);
  offset += pngs[i].length;
});
writeFileSync(p("src/app/favicon.ico"), Buffer.concat([head, ...pngs]));

// Share image 1200x630: the banner scaled to 630 px high (1890 wide), cut so the mark and the wordmark stay inside.
await sharp(join(dir, "ORADEX_BANNER.jpg"))
  .resize({ height: 630 })
  .extract({ left: 250, top: 0, width: 1200, height: 630 })
  .jpeg({ quality: 88 })
  .toFile(p("src/app/opengraph-image.jpg"));
const v = createHash("sha256").update(readFileSync(p("src/app/opengraph-image.jpg"))).digest("hex").slice(0, 8);
console.log(`assets written; OG_V = "${v}"`);
