/* Word, Excel and PowerPoint files are zip archives; these helpers read only the pieces they name. */
import { strFromU8, unzipSync } from "fflate";

const MAX_ENTRY = 20 * 1024 * 1024;

function names(bytes: Uint8Array): string[] {
  const out: string[] = [];
  try {
    unzipSync(bytes, { filter: (f) => { if (out.length < 5000) out.push(f.name); return false; } });
  } catch { return []; }
  return out;
}

/** Which kind of Office file this is, or null. Files carrying macros are refused. */
export function officeKind(bytes: Uint8Array): "docx" | "xlsx" | "pptx" | null {
  const n = names(bytes);
  if (!n.includes("[Content_Types].xml") || n.some((x) => /vbaProject\.bin$/i.test(x))) return null;
  return n.includes("word/document.xml") ? "docx" : n.includes("xl/workbook.xml") ? "xlsx" : n.includes("ppt/presentation.xml") ? "pptx" : null;
}

/** One XML part of the file as text, refusing one that would unpack to something enormous. */
export function officePart(bytes: Uint8Array, name: string): string | null {
  const out = unzipSync(bytes, { filter: (f) => {
    if (f.name !== name) return false;
    if (f.originalSize > MAX_ENTRY) throw new Error("This document is too large to read.");
    return true;
  } });
  return out[name] ? strFromU8(out[name]) : null;
}
