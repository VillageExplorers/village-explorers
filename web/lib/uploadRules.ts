/* What may be uploaded. Shared by the browser (early, friendly checks) and the server (the real ones). */
export const PART_BYTES = 1024 * 1024;
export const MAX_FILE_MB = 20;
export const MAX_PHOTO_MB = 10;
export const MAX_FILES = 10;

export const DOCUMENT_TYPES = [".pdf", ".docx", ".xlsx", ".pptx", ".jpg", ".jpeg", ".png", ".webp"];
export const PHOTO_TYPES = [".jpg", ".jpeg", ".png", ".webp"];
export const FILLABLE_TYPES = [".pdf", ".docx"];
export const DOCUMENT_WORDS = "PDF, Word, Excel, PowerPoint or image";

const ext = (name: string) => name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? "";
export const canBeFillable = (name: string) => FILLABLE_TYPES.includes(ext(name));

/** Why this file can't be used, in words that say what to do instead; null when it's fine. */
export function refuseFile(name: string, size: number, types: string[], maxMb: number): string | null {
  const e = ext(name);
  if (size === 0) return "This file is empty.";
  if (!types.includes(e)) {
    if ([".doc", ".xls", ".ppt"].includes(e)) return `This is an older Office file. Open it, choose Save As, pick ${e}x or PDF, then add that copy.`;
    if (e === ".pages" || e === ".numbers" || e === ".key") return "Export this from your Mac or iPad as a PDF first, then add the PDF.";
    if (e === ".heic" || e === ".heif") return "This is an iPhone photo format. Save or share it as a JPEG, then add that copy.";
    return types === PHOTO_TYPES ? "Choose a JPEG, PNG or WebP image."
      : types === FILLABLE_TYPES ? "Choose a PDF or a Word file (.docx)." : `Choose a ${DOCUMENT_WORDS} file.`;
  }
  if (size > maxMb * 1024 * 1024) return `This file is ${(size / 1048576).toFixed(1)} MB. The limit is ${maxMb} MB.`;
  return null;
}
