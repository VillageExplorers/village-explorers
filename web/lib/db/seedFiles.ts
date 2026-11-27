/*
  Placeholder files for the fictional seed documents, so the private-file
  flow can be exercised locally. Simple flat drawings (a hill and a sun in
  brand colours), never photos of people.
*/
import { crc32, deflateSync } from "node:zlib";
import type { Queryable } from "./withUser";
import { putFile } from "@/lib/storage";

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

const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n" +
    "4 0 obj<</Length 60>>stream\nBT /F1 18 Tf 72 720 Td (Fictional consent form - test data) Tj ET\nendstream endobj\n" +
    "5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

export async function writeSeedFiles(q: Queryable) {
  const { rows } = await q.query<{ storage_path: string }>("select storage_path from documents order by id");
  let i = 0;
  for (const { storage_path } of rows) {
    await putFile(storage_path, storage_path.endsWith(".pdf") ? PDF : scene(i++));
  }
}
