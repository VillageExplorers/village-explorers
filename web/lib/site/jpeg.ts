/*
  Founder photos arrive already cropped and re-encoded by the editor. The
  server doesn't trust that: it reads the real size from the file and removes
  every metadata block (camera details, GPS location, thumbnails), because
  these files are public.
*/
export const PHOTO_WIDTH = 960;
export const PHOTO_HEIGHT = 1200;

export function cleanJpeg(b: Uint8Array): { bytes: Uint8Array; width: number; height: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2, width = 0, height = 0;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; } // padding
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      if (len < 8) return null;
      height = (b[i + 5] << 8) | b[i + 6];
      width = (b[i + 7] << 8) | b[i + 8];
    }
    if (m === 0xda) { // image data: keep up to the end marker and drop anything after it
      let end = i + 2 + len;
      while (end + 1 < b.length && !(b[end] === 0xff && b[end + 1] === 0xd9)) {
        // A metadata block between scans would survive this copy, so refuse it.
        if (b[end] === 0xff && ((b[end + 1] >= 0xe0 && b[end + 1] <= 0xef) || b[end + 1] === 0xfe)) return null;
        end++;
      }
      if (end + 1 >= b.length || !width || !height) return null;
      keep.push(b.subarray(i, end + 2));
      const bytes = new Uint8Array(keep.reduce((n, k) => n + k.length, 0));
      let o = 0;
      for (const k of keep) { bytes.set(k, o); o += k.length; }
      return { bytes, width, height };
    }
    const metadata = (m >= 0xe1 && m <= 0xef && m !== 0xee) || m === 0xfe;
    if (!metadata) keep.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return null;
}
