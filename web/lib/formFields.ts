/* What a form can hold. Shared by the builder, the importer, the server and the tests. */
export type FieldType = "text" | "long_text" | "yes_no" | "date" | "choice" | "checks" | "file" | "heading" | "note";
export type FormField = { key: string; label: string; type: FieldType; required?: boolean; options?: string[] };

export const MAX_FIELDS = 80;
export const MAX_OPTIONS = 20;
/** Words on the form with nothing to answer. */
export const isStatic = (t: FieldType) => t === "heading" || t === "note";
export const hasOptions = (t: FieldType) => t === "choice" || t === "checks";

/** A short, unique name for a question's answer, made from its words. */
export function fieldKey(label: string, used: Set<string>, wanted = ""): string {
  let key = wanted || label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || "q";
  if (!/^[a-z]/.test(key)) key = `q_${key}`;
  key = key.slice(0, 40);
  let unique = key;
  for (let n = 2; used.has(unique); n++) unique = `${key.slice(0, 36)}_${n}`;
  used.add(unique);
  return unique;
}
