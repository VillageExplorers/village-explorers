/*
  Placeholder files for the fictional seed documents: simple flat drawings
  (a hill and a sun in brand colours), never photos of people, and a
  one-page PDF. No path aliases, so the hosted seed script can import it.
*/
import { crc32, deflateSync } from "node:zlib";

function png(width: number, height: number, pixel: (x: number, y: number) => [number, number, number]): Uint8Array {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y);
      const o = y * (width * 3 + 1) + 1 + x * 3;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const palettes = [
  { sky: "#F7F3E8", hill: "#91AD80", sun: "#EAC66B" },
  { sky: "#E6EDDF", hill: "#304D3B", sun: "#D58B70" },
  { sky: "#F6E6BC", hill: "#91AD80", sun: "#D58B70" },
];

function scene(i: number) {
  const p = palettes[i % palettes.length];
  const W = 320, H = 240;
  return png(W, H, (x, y) => {
    const hillY = 160 - 40 * Math.sin((x / W) * Math.PI + i);
    if (y > hillY) return hex(p.hill);
    const dx = x - (90 + i * 60), dy = y - 70;
    if (dx * dx + dy * dy < 28 * 28) return hex(p.sun);
    return hex(p.sky);
  });
}

export const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n" +
    "4 0 obj<</Length 60>>stream\nBT /F1 18 Tf 72 720 Td (Fictional consent form - test data) Tj ET\nendstream endobj\n" +
    "5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);


/** A sample coloring sheet: dark outlines on white (a sun over a leaf, or a sun over three hills). */
function coloringSheet(i: number) {
  const W = 600, H = 780, line = 5;
  const ink: [number, number, number] = [48, 77, 59];
  const white: [number, number, number] = [255, 255, 255];
  const ring = (x: number, y: number, cx: number, cy: number, r: number) => Math.abs(Math.hypot(x - cx, y - cy) - r) < line;
  return png(W, H, (x, y) => {
    if (x < 18 || y < 18 || x > W - 18 || y > H - 18) return white;
    if (x < 24 || y < 24 || x > W - 24 || y > H - 24) return ink; // page border
    if (ring(x, y, 150, 160, 70)) return ink; // sun
    if (i % 2 === 0) {
      // a leaf (two arcs meeting at the tips) and its stem
      if ((ring(x, y, 220, 480, 170) || ring(x, y, 380, 480, 170)) && x > 210 && x < 390 && y > 330 && y < 630) return ink;
      if (Math.abs(x - 300) < 3 && y > 340 && y < 720) return ink;
    } else {
      for (const [cx, cy, r] of [[150, 760, 230], [330, 800, 260], [500, 760, 200]]) if (ring(x, y, cx, cy, r)) return ink;
    }
    return white;
  });
}

/** The placeholder bytes for a seed document path (the nth image gets the nth scene). */
export function placeholderFile(path: string, imageIndex: number): Uint8Array {
  if (path.startsWith("library/")) return path.endsWith(".pdf") ? PDF : coloringSheet(imageIndex);
  return path.endsWith(".pdf") ? PDF : scene(imageIndex);
}
