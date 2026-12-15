#!/usr/bin/env node
// Brand art, drawn for this project from the mark in src/components/site/Mark.tsx (three price lines meeting at one point):
//   node scripts/make-assets.mjs
// writes public/brand/oradex-mark.webp, oradex-logo.webp, oradex-banner.webp, the favicon set (favicon.ico with 16/32/48 px
// RGBA PNGs, icon.png, apple-icon.png) and the share image src/app/opengraph-image.jpg, and prints OG_V for src/lib/seo.ts.
// The owner's own files replace the drawn ones later.
import sharp from "sharp";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const p = (x) => fileURLToPath(new URL(`../${x}`, import.meta.url));
mkdirSync(p("public/brand"), { recursive: true });
const BLACK = "#000000";
const LIME = "#ccff00";
const src = readFileSync(p("src/components/site/Mark.tsx"), "utf8");
const FRAME = /frame: "([^"]+)"/.exec(src)[1];
const LINES = /lines: "([^"]+)"/.exec(src)[1];
const DOT = /dot: \{ cx: ([\d.]+), cy: ([\d.]+), r: ([\d.]+) \}/.exec(src).slice(1).map(Number);

const markPaths = (ink, { frame = true } = {}) => `
  ${frame ? `<path d="${FRAME}" fill="none" stroke="${ink}" stroke-width="1.6"/>` : ""}
  <path d="${LINES}" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="square"/>
  <circle cx="${DOT[0]}" cy="${DOT[1]}" r="${DOT[2]}" fill="${ink}"/>`;

// The site's logo block: black mark on a green square.
const markSvg = (size, { bg = LIME, ink = "#000", pad = 0 } = {}) => {
  const s = 24 + pad * 2;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-pad} ${-pad} ${s} ${s}">
  ${bg ? `<rect x="${-pad}" y="${-pad}" width="${s}" height="${s}" fill="${bg}"/>` : ""}
  ${markPaths(ink)}
</svg>`);
};

await sharp(markSvg(1024, { bg: null, ink: LIME, pad: 0.5 })).webp({ quality: 95, alphaQuality: 100 }).toFile(p("public/brand/oradex-mark.webp"));
await sharp(markSvg(1024, { pad: 4 })).webp({ quality: 92 }).toFile(p("public/brand/oradex-logo.webp"));
await sharp(markSvg(192, { pad: 2.5 })).png().toFile(p("src/app/icon.png"));
await sharp(markSvg(180, { pad: 2.5 })).png().toFile(p("src/app/apple-icon.png"));

// favicon.ico: 16, 32 and 48 px RGBA PNG images; at 16 px the frame is dropped so the lines stay readable.
const sizes = [16, 32, 48];
const tiny = (s) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s * 4}" height="${s * 4}" viewBox="1 1 22 22"><rect x="1" y="1" width="22" height="22" fill="${LIME}"/>${markPaths("#000", { frame: false })}</svg>`);
const pngs = await Promise.all(sizes.map((s) => sharp(s === 16 ? tiny(s) : markSvg(s * 4, { pad: 1 })).resize(s, s, { kernel: "lanczos3" }).ensureAlpha().png().toBuffer()));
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

// Banner and share image: black field, three families of thin price lines drawing together from the right (like the hero),
// dots on the left, a green logo block, the two-tone headline.
const lines = (w, h) => {
  let out = "";
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const colors = [LIME, "#f5f6f3", "#8c968c"];
  const meet = h * 0.55;
  const x0 = w * 0.38;
  for (let fam = 0; fam < 3; fam++) {
    for (let i = 0; i < 16; i++) {
      const y0 = h * (0.08 + ((fam + (i + 0.5) / 16) / 3) * 0.84);
      const a1 = 5 + rnd() * 12;
      const f1 = 0.004 + rnd() * 0.004;
      const p1 = rnd() * 6.28;
      let d = "";
      for (let x = w; x >= x0; x -= 8) {
        const k = (x - x0) / (w - x0);
        const y = y0 + (meet - y0) * (1 - Math.pow(k, 1.6)) * 0.72 + Math.sin(x * f1 + p1) * a1 * (0.35 + 0.65 * k);
        d += `${x === w ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      out += `<path d="${d}" fill="none" stroke="${colors[fam]}" stroke-opacity="${(fam === 0 ? 0.35 + rnd() * 0.4 : 0.1 + rnd() * 0.2).toFixed(2)}" stroke-width="${fam === 0 ? 1.4 : 1}"/>`;
    }
  }
  for (let i = 0; i < 160; i++) {
    const x = x0 - rnd() * w * 0.12;
    const y = meet + (rnd() - 0.5) * h * 0.5;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.8 + rnd() * 2).toFixed(1)}" fill="${rnd() < 0.6 ? LIME : "#f5f6f3"}" fill-opacity="${(0.15 + rnd() * 0.6).toFixed(2)}"/>`;
  }
  return out;
};
const scene = (w, h, { l1, l2, sub }) => {
  const b = h * 0.13;
  const k = (b * 0.62) / 24;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="${BLACK}"/>
  ${lines(w, h)}
  <rect x="0" y="0" width="${b * 3.4}" height="${b}" fill="${LIME}"/>
  <g transform="translate(${b * 0.3} ${b * 0.19}) scale(${k})">${markPaths("#000")}</g>
  <text x="${b * 0.3 + 26 * k}" y="${b * 0.64}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="${b * 0.36}" fill="#000">ORADEX</text>
  <text x="${w * 0.06}" y="${h * 0.6}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="${h * 0.115}" letter-spacing="-3" fill="#f5f6f3">${l1}</text>
  <text x="${w * 0.06}" y="${h * 0.73}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="${h * 0.115}" letter-spacing="-3" fill="#7b817b">${l2}</text>
  <text x="${w * 0.06}" y="${h * 0.88}" font-family="Menlo, monospace" font-size="${h * 0.03}" letter-spacing="2" fill="#9aa09a">${sub}</text>
</svg>`);
};
const words = { l1: "Oracle, pool, feed.", l2: "Side by side.", sub: "STOCK-TOKEN LENDING MARKETS ON ROBINHOOD CHAIN" };
await sharp(scene(1200, 630, words)).jpeg({ quality: 88 }).toFile(p("src/app/opengraph-image.jpg"));
await sharp(scene(1500, 500, words)).webp({ quality: 88 }).toFile(p("public/brand/oradex-banner.webp"));
const v = createHash("sha256").update(readFileSync(p("src/app/opengraph-image.jpg"))).digest("hex").slice(0, 8);
console.log(`assets written; OG_V = "${v}"`);
