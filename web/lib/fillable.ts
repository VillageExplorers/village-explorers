/*
  Rebuilds a PDF or Word document as a fillable form.

  Everything happens on our own server: no outside service sees the document.
  1. readPdf / readDocx turn the document into lines, where a line is a run of
     words, blanks to write on, and boxes to tick (from the file's own form
     fields, or from underscores and box characters).
  2. toFields turns the lines into questions, choices, headings and notes.

  It reads layout, not meaning, so the result is always a draft that a person
  checks before any family sees it. Pictures of text (scans, photos) hold no
  words to read; those come back as "scan".
*/
import { officePart } from "./office.ts";
import { fieldKey, MAX_FIELDS, MAX_OPTIONS, type FieldType, type FormField } from "./formFields.ts";

type Piece =
  | { t: "text"; s: string }
  | { t: "blank"; hint?: string; long?: boolean; date?: boolean; options?: string[] }
  | { t: "box"; round?: boolean; hint?: string };
export type Line = { pieces: Piece[]; heading?: boolean; bullet?: boolean; gap?: boolean };

export type Fillable = { title: string; fields: FormField[]; signature: boolean; questions: number; cut: boolean };
export class CannotRead extends Error {}

const MAX_PAGES = 60;
const SCAN = "This document is a scan or a picture, so there are no words to read from it. Add the original Word file or PDF instead, or build the form by hand.";

// ---------- Shared text handling ----------
const tidy = (s: string) => s.replace(/[\s\u00a0]+/g, " ").trim();
const BLANK = /_{3,}|\.{6,}|…{3,}|(?:_ ){3,}_?/;
const BOX = /[☐☑☒□❏❑◻▢]|\[\s?\]/;
const ROUND = /[○◯⭘]|\(\s{1,3}\)/;
const TOKENS = new RegExp(`(${BLANK.source}|${BOX.source}|${ROUND.source})`);

/** Split written text into words, blanks and boxes. */
function pieces(s: string): Piece[] {
  // Symbol fonts store bullets and boxes at private code points.
  return s.replace(/[\uf0b7\uf0a7]/g, "•").replace(/[\uf0a8\uf06f\uf071]/g, "☐").split(TOKENS).filter((x) => x !== undefined && x !== "").map((x): Piece =>
    BLANK.test(x) ? { t: "blank" } : BOX.test(x) ? { t: "box" } : ROUND.test(x) ? { t: "box", round: true } : { t: "text", s: x });
}
const words = (l: Line) => tidy(l.pieces.map((p) => (p.t === "text" ? p.s : " ")).join(""));
const plain = (l: Line) => l.pieces.every((p) => p.t === "text");

// ---------- Word ----------
const XML: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unxml = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
  if (e[0] !== "#") return XML[e] ?? m;
  const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
});
type Node = { name: string; attrs: string; kids: Node[]; text: string };

/** A small reader for Word's XML: elements, attributes as written, and text. No entities or outside references. */
function parseXml(xml: string): Node {
  const root: Node = { name: "", attrs: "", kids: [], text: "" };
  const stack = [root];
  const re = /<(\/?)([\w:.-]+)((?:\s[^<>]*?)?)(\/?)>|([^<]+)/g;
  for (let m; (m = re.exec(xml)); ) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) { if (top.name === "w:t") top.text += unxml(m[5]); continue; }
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const node: Node = { name: m[2], attrs: m[3], kids: [], text: "" };
    top.kids.push(node);
    if (!m[4]) stack.push(node);
  }
  return root;
}
const kid = (n: Node | undefined, name: string) => n?.kids.find((k) => k.name === name);
const attr = (n: Node | undefined, name: string) => { const m = n?.attrs.match(new RegExp(`${name}="([^"]*)"`)); return m ? unxml(m[1]) : undefined; };
const find = (n: Node, name: string): Node | undefined => {
  for (const k of n.kids) { const f = k.name === name ? k : find(k, name); if (f) return f; }
};

function docxPieces(n: Node, out: Piece[] = [], ctx = { field: "" }): Piece[] {
  for (const k of n.kids) {
    if (k.name === "w:pPr" || k.name === "w:del" || k.name === "mc:Fallback") continue;
    if (k.name === "w:sdt") {
      const pr = kid(k, "w:sdtPr");
      const hint = attr(kid(pr, "w:alias"), "w:val") ?? attr(kid(pr, "w:tag"), "w:val");
      const list = kid(pr, "w:dropDownList") ?? kid(pr, "w:comboBox");
      if (kid(pr, "w14:checkbox")) out.push({ t: "box", hint });
      else if (list) {
        const options = list.kids.map((i) => attr(i, "w:displayText") ?? attr(i, "w:value") ?? "").map(tidy).filter((o) => o && !/^choose an item/i.test(o));
        out.push({ t: "blank", hint, options });
      } else if (kid(pr, "w:date")) out.push({ t: "blank", hint, date: true });
      else if (kid(pr, "w:showingPlcHdr") || kid(pr, "w:text")) out.push({ t: "blank", hint });
      else { const c = kid(k, "w:sdtContent"); if (c) docxPieces(c, out, ctx); }
      continue;
    }
    if (k.name === "w:r") {
      // Old-style form fields: begin (with its settings) … separate … shown text … end.
      const mark = kid(k, "w:fldChar");
      const kind = attr(mark, "w:fldCharType");
      if (kind === "begin") {
        const ff = kid(mark, "w:ffData");
        if (ff) {
          const hint = attr(kid(ff, "w:statusText"), "w:val");
          const dd = kid(ff, "w:ddList");
          out.push(kid(ff, "w:checkBox") ? { t: "box", hint }
            : dd ? { t: "blank", hint, options: dd.kids.filter((x) => x.name === "w:listEntry").map((x) => tidy(attr(x, "w:val") ?? "")).filter(Boolean) }
              : { t: "blank", hint });
          ctx.field = "form";
        }
        continue;
      }
      if (kind === "end") { ctx.field = ""; continue; }
      if (ctx.field) continue;
      const underlined = /\S/.test(kid(kid(k, "w:rPr"), "w:u")?.attrs ?? "") && attr(kid(kid(k, "w:rPr"), "w:u"), "w:val") !== "none";
      for (const x of k.kids) {
        if (x.name === "w:t") {
          // An underlined run of spaces is a line to write on.
          if (underlined && /^[\s\u00a0]{4,}$/.test(x.text)) out.push({ t: "blank" });
          else out.push(...pieces(x.text));
        } else if (x.name === "w:tab") out.push(underlined ? { t: "blank" } : { t: "text", s: "  " });
        else if (x.name === "w:br" || x.name === "w:cr") out.push({ t: "text", s: "\n" });
        else if (x.name === "w:sym") {
          const c = (attr(x, "w:char") ?? "").toUpperCase().slice(-2);
          if (/wingdings/i.test(attr(x, "w:font") ?? "") && ["6F", "70", "71", "72", "A8", "FE", "FD"].includes(c)) out.push({ t: "box" });
        }
      }
      continue;
    }
    docxPieces(k, out, ctx);
  }
  return out;
}

function docxLines(p: Node): Line[] {
  const pr = kid(p, "w:pPr");
  const style = attr(kid(pr, "w:pStyle"), "w:val") ?? "";
  const all = docxPieces(p);
  // Word splits a run of underscores across pieces; join text first so blanks are seen whole.
  const joined: Piece[] = [];
  for (const x of all) {
    const last = joined[joined.length - 1];
    if (x.t === "text" && last?.t === "text") last.s += x.s;
    else if (x.t === "blank" && last?.t === "blank" && !x.options && !last.options) continue;
    else joined.push({ ...x } as Piece);
  }
  const lines: Piece[][] = [[]];
  for (const x of joined) {
    if (x.t !== "text") { lines[lines.length - 1].push(x); continue; }
    x.s.split("\n").forEach((s, i) => { if (i) lines.push([]); lines[lines.length - 1].push(...pieces(s)); });
  }
  const runs = p.kids.filter((k) => k.name === "w:r" && k.kids.some((t) => t.name === "w:t" && t.text.trim()));
  const bold = runs.length > 0 && runs.every((r) => { const b = kid(kid(r, "w:rPr"), "w:b"); return b && !/"(0|false)"/.test(b.attrs); });
  return lines.map((l) => {
    const line: Line = { pieces: l, bullet: Boolean(kid(pr, "w:numPr")) || /^list/i.test(style), gap: true };
    const s = words(line);
    line.heading = plain(line) && s.length > 1 && s.length <= 120 && (/^(heading|title|subtitle)/i.test(style) || (bold && !/[:?]$/.test(s) && !line.bullet && s.length <= 80));
    return line;
  });
}

const cellLines = (c: Node): Line[] => c.kids.flatMap((k) => (k.name === "w:p" ? docxLines(k) : []));
const cellText = (c: Node) => tidy(cellLines(c).map(words).join(" "));
const cellBare = (c: Node) => cellLines(c).every((l) => plain(l) && !words(l));

/** Tables in forms are usually a label beside an empty cell, or a grid to fill in. */
function tableLines(t: Node): Line[] {
  const rows = t.kids.filter((k) => k.name === "w:tr").map((r) => r.kids.filter((k) => k.name === "w:tc")).filter((r) => r.length);
  const ask = (label: string, long = false): Line => ({ pieces: [{ t: "text", s: label }, { t: "blank", long }], gap: true });
  const head = rows[0] ?? [];
  const body = rows.slice(1);
  const grid = head.length > 1 && body.length > 0 && head.slice(1).every((c) => cellText(c)) && body.every((r) => r.slice(1).every(cellBare));
  if (grid) {
    const cols = head.map(cellText);
    if (body.every((r) => cellBare(r[0]))) return cols.filter(Boolean).map((c) => ask(c, true)); // blank rows under headings
    const each = body.length * (cols.length - 1) <= 24;
    return body.flatMap((r) => {
      const label = cellText(r[0]);
      if (!label) return [];
      return each ? cols.slice(1).map((c) => ask(`${label}: ${c}`)) : [ask(`${label} (${cols.slice(1).join(", ")})`, true)];
    });
  }
  return rows.flatMap((r) => {
    const out: Line[] = [];
    for (let i = 0; i < r.length; i++) {
      const next = r[i + 1];
      const lines = cellLines(r[i]).filter((l) => !plain(l) || words(l));
      if (next && lines.length && lines.every(plain) && cellBare(next)) { out.push(ask(cellText(r[i]))); i++; }
      // "Label" beside a cell holding only blanks or boxes: read them as one line.
      else if (next && lines.length === 1 && plain(lines[0]) && cellLines(next).some((l) => !plain(l)) && cellLines(next).filter((l) => !plain(l) || words(l)).length === 1) {
        out.push({ pieces: [...lines[0].pieces, { t: "text", s: " " }, ...cellLines(next).flatMap((l) => l.pieces)], gap: true }); i++;
      } else out.push(...lines);
    }
    return out;
  });
}

export function readDocx(bytes: Uint8Array): Line[] {
  const xml = officePart(bytes, "word/document.xml");
  const body = xml ? find(parseXml(xml), "w:body") : undefined;
  if (!body) throw new CannotRead("This Word file couldn't be read. Open it in Word, save a new copy, and try that one.");
  const walk = (n: Node): Line[] => n.kids.flatMap((k) =>
    k.name === "w:p" ? docxLines(k) : k.name === "w:tbl" ? tableLines(k)
      : k.name === "w:sdt" ? walk(kid(k, "w:sdtContent") ?? { name: "", attrs: "", kids: [], text: "" }) : []);
  return walk(body);
}

// ---------- PDF ----------
type Bit = { x: number; y: number; w: number; h: number; p: Piece };

export async function readPdf(bytes: Uint8Array): Promise<Line[]> {
  const { getDocumentProxy } = await import("unpdf");
  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(bytes)); // a copy: the reader takes the memory over
  } catch (e) {
    throw new CannotRead(/password/i.test(String(e)) ? "This PDF is locked with a password. Save a copy without the password and add that one."
      : "This PDF couldn't be read. Open it, save or print it as a new PDF, and try that one.");
  }
  try {
    if (pdf.numPages > MAX_PAGES) throw new CannotRead(`This document has ${pdf.numPages} pages. Fillable versions work for up to ${MAX_PAGES}; split it first.`);
    const pages: Line[][] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const bits: Bit[] = [];
      for (const it of (await page.getTextContent()).items) {
        if (!("str" in it) || !it.str.trim()) continue;
        const t = it.transform as number[];
        bits.push({ x: t[4], y: t[5], w: it.width, h: Math.abs(t[3]) || it.height || 10, p: { t: "text", s: it.str } });
      }
      for (const a of await page.getAnnotations()) {
        if (a.subtype !== "Widget" || a.hidden || a.pushButton) continue;
        const [x1, y1, x2, y2] = a.rect as number[];
        const h = Math.abs(y2 - y1), hint = tidy(String(a.alternativeText || "")) || undefined;
        // Sit the field on the baseline of the words beside it.
        const at = { x: Math.min(x1, x2), y: Math.min(y1, y2) + Math.min(3, h / 4), w: Math.abs(x2 - x1), h: Math.min(h, 12) };
        const options = Array.isArray(a.options) ? a.options.map((o: { displayValue?: string }) => tidy(String(o.displayValue ?? ""))).filter(Boolean) : [];
        bits.push({ ...at, y: a.multiLine ? Math.max(y1, y2) - 10 : at.y, p:
          a.checkBox || a.radioButton ? { t: "box", round: Boolean(a.radioButton), hint }
            : { t: "blank", hint: a.fieldType === "Sig" ? hint ?? "Signature" : hint, long: Boolean(a.multiLine), options: options.length ? options : undefined } });
      }
      pages.push(pdfLines(bits));
    }
    // Page numbers and running headers aren't part of the form.
    const seen = new Map<string, number>();
    const mark = (l: Line) => words(l).toLowerCase().replace(/\d+/g, "#");
    for (const p of pages) for (const k of new Set([...p.slice(0, 2), ...p.slice(-2)].filter(plain).map(mark))) seen.set(k, (seen.get(k) ?? 0) + 1);
    return pages.flatMap((p, n) => p.filter((l, i) => !plain(l) || !(i < 2 || i >= p.length - 2)
      || !(/^(page )?#( (of|\/) #)?$/.test(mark(l)) || (n > 0 && (seen.get(mark(l)) ?? 0) > 1))));
  } finally {
    await pdf.loadingTask.destroy().catch(() => {});
  }
}

function pdfLines(bits: Bit[]): Line[] {
  const rows: { y: number; h: number; bits: Bit[] }[] = [];
  for (const b of bits.sort((a, c) => c.y - a.y)) {
    const row = rows.find((r) => Math.abs(r.y - b.y) <= Math.max(3, Math.min(r.h, b.h) * 0.45));
    if (row) row.bits.push(b); else rows.push({ y: b.y, h: b.h, bits: [b] });
  }
  rows.sort((a, b) => b.y - a.y);
  // The size most of the words are set in; clearly larger lines are headings.
  const sizes = new Map<number, number>();
  for (const b of bits) if (b.p.t === "text") sizes.set(Math.round(b.h), (sizes.get(Math.round(b.h)) ?? 0) + b.p.s.length);
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
  let prevY = Infinity, prevH = body;
  return rows.map((r) => {
    let s = ""; const out: Piece[] = []; let end = -Infinity;
    const flush = () => { if (s) out.push(...pieces(s)); s = ""; };
    for (const b of r.bits.sort((a, c) => a.x - c.x)) {
      const space = b.x - end;
      if (b.p.t === "text") {
        // A printed box or underline can sit under a real form field: keep the field only.
        const under = r.bits.some((f) => f !== b && f.p.t !== "text" && b.x + b.w / 2 >= f.x - 2 && b.x + b.w / 2 <= f.x + f.w + 2) && pieces(b.p.s).every((p) => p.t !== "text" || !p.s.trim());
        if (under) continue;
        if (s && space > b.h * 0.15) s += space > b.h * 2.5 ? "   " : " ";
        s += b.p.s;
      } else { flush(); out.push(b.p); }
      end = Math.max(end, b.x + b.w);
    }
    flush();
    const line: Line = { pieces: out, gap: prevY - r.y > Math.max(prevH, r.h) * 1.75 };
    prevY = r.y; prevH = r.h;
    const w = words(line);
    line.bullet = /^\s*([•●▪‣·–-]|\d{1,2}[.)])\s/.test(w);
    line.heading = plain(line) && w.length > 1 && w.length <= 120 && Math.max(...r.bits.map((b) => b.h)) >= body * 1.18;
    return line;
  });
}

// ---------- Lines to questions ----------
const SIGN = /\bsignature\b|\bsigned( by)?\b|\bsign here\b/i;
const DATE = /\bdates?\b|\bd\.?o\.?b\b|\bbirthday\b|\bborn on\b/i;
const LONG = /\b(describe|explain|notes?|comments?|tell us|list|details|anything else|goals?|observations?|reflections?|concerns|instructions)\b/i;
const YESNO = /^(.*?)[\s:(]*\b(?:yes\s*(?:\/|or|\s)\s*no|y\s*\/\s*n)\b\)?\s*$/i;
const PICKONE = /\b(choose|select|circle|check|pick|tick|mark) one\b/i;

const label = (s: string) => tidy(s).replace(/^[•●▪‣·]\s*/, "").replace(/[\s:;,\-–—*]+$/, "").replace(/^[\s:;,\-–—)]+/, "").slice(0, 200).trim();

/** @param words include headings and instructions, not only the questions. */
export function toFields(input: Line[], { notes = true } = {}): Omit<Fillable, "title"> & { heading: string | null } {
  const lines = input.filter((l) => l.pieces.some((p) => p.t !== "text") || words(l));
  const out: Omit<FormField, "key">[] = [];
  let signature = false, heading: string | null = null, group: { f: Omit<FormField, "key">; round: boolean } | null = null;
  let waiting: Line | null = null; // the last words seen, in case the next line answers them
  let blankBefore: Omit<FormField, "key"> | null = null;

  const typeFor = (l: string, p?: Extract<Piece, { t: "blank" }>): FieldType =>
    p?.options ? "choice" : p?.date || (DATE.test(l) && l.length < 60) ? "date" : p?.long || LONG.test(l) || l.endsWith("?") ? "long_text" : "text";
  const ask = (l: string, type: FieldType, options?: string[]) => {
    const f: Omit<FormField, "key"> = { label: l.length > 1 ? l : "Your answer", type, required: false, ...(options ? { options } : {}) };
    out.push(f);
    return f;
  };
  const note = (l: Line) => {
    if (!notes) return;
    const s = l.bullet && /^\p{L}/u.test(words(l)) ? `• ${words(l)}` : words(l), last = out[out.length - 1];
    if (l.heading) { if (label(s).length > 1) out.push({ label: label(s), type: "heading" }); return; }
    if (s.length < 2) return;
    // Lines of one paragraph belong together.
    const joined = last?.type === "note" ? last.label + (l.bullet || l.gap ? "\n" : " ") + s : "";
    if (joined && joined.length <= 1500) last!.label = joined; else out.push({ label: s.slice(0, 1500), type: "note" });
  };
  const settle = (next?: Line) => {
    if (!waiting) return;
    const l = waiting, s = words(l);
    waiting = null;
    const yn = s.match(YESNO);
    if (yn && label(yn[1]).length > 2) { ask(label(yn[1]), "yes_no"); return; }
    if (l.heading) return note(l);
    if (/\?$/.test(s) && s.length <= 200) { ask(label(s), "long_text"); return; }
    // "Allergies:" with nothing after it is a question; "You will need:" before a list is not.
    const listFollows = next && plain(next) && !next.heading && !/[:?]$/.test(words(next)) && !YESNO.test(words(next));
    if (/:$/.test(s) && s.length <= 80 && !listFollows) {
      if (SIGN.test(s)) { signature = true; return; }
      const parts = s.split(/:\s*/).map(label).filter((x) => x.length > 1); // "Name:   Age:" on one line
      for (const x of parts) ask(x, typeFor(x));
      return;
    }
    note(l);
  };

  lines.forEach((l, i) => {
    if (l.heading && !heading) { heading = label(words(l)); waiting = null; return; }
    if (plain(l)) { settle(l); group = null; blankBefore = null; waiting = l; return; }

    // Leading words, then boxes with the words after each, then blanks.
    let said = "";
    const boxes: { round: boolean; s: string; hint?: string }[] = [];
    const later: { l: string; p: Extract<Piece, { t: "blank" }> }[] = [];
    let first = true;
    const signed = SIGN.test(words(l));
    const only = l.pieces.every((p) => p.t === "blank" || (p.t === "text" && !p.s.trim()));
    l.pieces.forEach((p, k) => {
      if (p.t === "text") { if (boxes.length) boxes[boxes.length - 1].s += p.s; else said += p.s; return; }
      if (p.t === "box") { boxes.push({ round: Boolean(p.round), s: "", hint: p.hint }); return; }
      if (boxes.length) { // "☐ Other: ____"
        const b = boxes[boxes.length - 1];
        later.push({ l: label(b.s) || "Other", p }); return;
      }
      // Words after the blank in brackets, "____ (parent)", name it when nothing came before.
      const after = l.pieces[k + 1];
      const own = label(said) || (after?.t === "text" ? label(after.s.match(/^\s*\(([^)]+)\)/)?.[1] ?? "") : "");
      let q = own;
      if (first && !own) {
        if (only && blankBefore) { if (blankBefore.type === "text") blankBefore.type = "long_text"; said = ""; return; } // another line of the same answer
        if (waiting && !waiting.heading) { q = label(words(waiting)); waiting = null; }
        else q = p.hint ?? "";
      } else if (first) settle(l);
      first = false; said = "";
      if (SIGN.test(q) || SIGN.test(p.hint ?? "") && !own) { signature = true; return; }
      if (signed && /^(today'?s )?date$/i.test(q)) return; // signing records the date by itself
      if (!q) q = p.hint ?? "";
      const f = ask(q, typeFor(q, p), p.options);
      blankBefore = f;
    });
    if (!boxes.length) { group = null; return; }

    const opts = boxes.map((b) => label(b.s) || b.hint || "").map((o) => o.slice(0, 200)).filter(Boolean);
    const round = boxes[0].round;
    let prompt = label(said);
    if (!prompt && !group && waiting && !waiting.heading) { prompt = label(words(waiting)); waiting = null; }
    if (!prompt && group && group.round === round && (group.f.options?.length ?? 0) + opts.length <= MAX_OPTIONS) {
      group.f.options!.push(...opts.filter((o) => !group!.f.options!.includes(o)));
    } else {
      settle(l); blankBefore = null;
      const yesNo = opts.length === 2 && /^y(es)?$/i.test(opts[0]) && /^no?$/i.test(opts[1]);
      const more = lines[i + 1] && !words({ pieces: lines[i + 1].pieces.slice(0, 1) }) && lines[i + 1].pieces.some((p) => p.t === "box");
      if (yesNo) { ask(prompt || "Yes or no", "yes_no"); group = null; }
      else if (opts.length === 1 && !prompt && !more) { ask(opts[0], "yes_no"); group = null; } // "☐ I agree to…"
      else if (opts.length) {
        const one = round || PICKONE.test(prompt);
        group = { f: ask(prompt || "Tick all that apply", one ? "choice" : "checks", [...new Set(opts)].slice(0, MAX_OPTIONS)), round };
      }
    }
    for (const x of later) ask(x.l, typeFor(x.l, x.p), x.p.options);
  });
  settle();

  const answers = (f: { type: FieldType }) => f.type !== "heading" && f.type !== "note";
  // A heading with nothing under it says nothing.
  let kept = out.filter((f, i) => f.type !== "heading" || (out[i + 1] && out[i + 1].type !== "heading"));
  const cut = kept.length > MAX_FIELDS;
  if (cut) { const qs = kept.filter(answers); kept = qs.length >= MAX_FIELDS ? qs.slice(0, MAX_FIELDS) : kept.filter((f) => f.type !== "note").slice(0, MAX_FIELDS); }
  const used = new Set<string>();
  const fields = kept.map((f) => ({ key: fieldKey(f.label, used), ...f }));
  return { fields, signature, questions: fields.filter(answers).length, cut, heading };
}

/** The whole job: a document in, a draft form out. */
export async function makeFillable(file: { bytes: Uint8Array; name: string; ext: string }, opts: { notes?: boolean } = {}): Promise<Fillable> {
  if (file.ext !== "pdf" && file.ext !== "docx") {
    throw new CannotRead(/^(jpg|png|webp)$/.test(file.ext) ? SCAN : "Fillable versions can be made from PDF and Word files. Save this one as a PDF first.");
  }
  const lines = file.ext === "pdf" ? await readPdf(file.bytes) : readDocx(file.bytes);
  if (!lines.some((l) => words(l).length > 1)) throw new CannotRead(SCAN);
  const { heading, ...r } = toFields(lines, opts);
  if (!r.questions && !(opts.notes ?? true)) throw new CannotRead("There are no blanks or questions to fill in here, so there's nothing to turn into a form.");
  if (!r.questions) r.fields = [...r.fields.slice(0, MAX_FIELDS - 1), { key: "your_notes", label: "Your notes", type: "long_text" }];
  const fromName = tidy(file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " "));
  const title = (((opts.notes ?? true) && heading) || fromName).slice(0, 120);
  return { title: title.length >= 3 ? title : "Form from a document", ...r };
}
