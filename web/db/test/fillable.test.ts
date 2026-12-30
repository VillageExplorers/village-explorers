/*
  Turning documents into fillable forms (lib/fillable.ts). The documents are
  built here, so what goes in is as visible as what comes out. No database.
*/
import { test } from "node:test";
import assert from "node:assert/strict";
import { strToU8, zipSync } from "fflate";
import { makeFillable } from "../../lib/fillable.ts";
import { officeKind } from "../../lib/office.ts";
import { refuseFile, DOCUMENT_TYPES } from "../../lib/uploadRules.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const p = (s: string, style = "") => `<w:p>${style ? `<w:pPr>${style}</w:pPr>` : ""}<w:r><w:t xml:space="preserve">${esc(s)}</w:t></w:r></w:p>`;
const h = (s: string) => p(s, '<w:pStyle w:val="Heading1"/>');
const li = (s: string) => p(s, '<w:numPr><w:ilvl w:val="0"/></w:numPr>');
const table = (rows: string[][]) => `<w:tbl>${rows.map((r) => `<w:tr>${r.map((c) => `<w:tc>${c ? p(c) : "<w:p/>"}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`;
const docx = (body: string, extra: Record<string, Uint8Array> = {}) => zipSync({
  "[Content_Types].xml": strToU8("<Types/>"), "word/document.xml": strToU8(`<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>`), ...extra });
const word = async (body: string, opts = {}) => {
  const r = await makeFillable({ bytes: docx(body), name: "my_plan-v2.docx", ext: "docx" }, opts);
  return { ...r, list: r.fields.map((f) => [f.type, f.label, ...(f.options ? [f.options] : [])]) };
};

/** A minimal PDF: text at positions, and form fields. */
function pdf(texts: [number, number, number, string][], widgets: string[] = []) {
  const content = texts.map(([x, y, size, s]) => `BT /F1 ${size} Tf ${x} ${y} Td (${s.replace(/([()\\])/g, "\\$1")}) Tj ET`).join("\n");
  const objs = [
    `<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [${widgets.map((_, i) => `${6 + i} 0 R`).join(" ")}] >> >>`,
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> /Annots [${widgets.map((_, i) => `${6 + i} 0 R`).join(" ")}] >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...widgets.map((w) => `<< /Type /Annot /Subtype /Widget /F 4 ${w} >>`),
  ];
  let out = "%PDF-1.7\n";
  const at = objs.map((o, i) => { const n = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return n; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}

test("Word: blanks, boxes, questions, lists and signature lines", async () => {
  const r = await word(h("Weekly Plan") + p("Fill this in together before Sunday.") + h("About your child")
    + p("Child's name: ________  Date of birth: ________") + p("Does your child nap?  ☐ Yes  ☐ No")
    + p("Which do they enjoy?") + p("☐ Mud") + p("☐ Music") + p("☐ Other: ______")
    + p("You will need:") + li("Crayons") + li("Paper") + p("Pick one: ( ) Weekly ( ) Monthly")
    + p("Tell us about a favorite moment:") + p("______________") + p("______________")
    + p("☐ I agree to be contacted.") + p("Parent signature: ________ Date: ______"));
  assert.equal(r.title, "Weekly Plan");
  assert.equal(r.signature, true);
  assert.deepEqual(r.list, [
    ["note", "Fill this in together before Sunday."], ["heading", "About your child"],
    ["text", "Child's name"], ["date", "Date of birth"], ["yes_no", "Does your child nap?"],
    ["checks", "Which do they enjoy?", ["Mud", "Music", "Other"]], ["text", "Other"],
    ["note", "You will need:\n• Crayons\n• Paper"], ["choice", "Pick one", ["Weekly", "Monthly"]],
    ["long_text", "Tell us about a favorite moment"], ["yes_no", "I agree to be contacted."],
  ]);
  assert.equal(new Set(r.fields.map((f) => f.key)).size, r.fields.length);
});

test("Word: tables become questions, and Word's own form controls are read", async () => {
  const sdt = (pr: string) => `<w:sdt><w:sdtPr>${pr}</w:sdtPr><w:sdtContent><w:r><w:t>Click here</w:t></w:r></w:sdtContent></w:sdt>`;
  const r = await word(table([["Day", "Morning", "Evening"], ["Monday", "", ""], ["Tuesday", "", ""]]) + table([["Doctor", ""], ["Phone", ""]])
    + `<w:p><w:r><w:t>Starts on </w:t></w:r>${sdt("<w:date/>")}</w:p>`
    + `<w:p><w:r><w:t>Pace </w:t></w:r>${sdt('<w:dropDownList><w:listItem w:displayText="Gentle"/><w:listItem w:displayText="Busy"/></w:dropDownList>')}</w:p>`);
  assert.deepEqual(r.list, [["text", "Monday: Morning"], ["text", "Monday: Evening"], ["text", "Tuesday: Morning"], ["text", "Tuesday: Evening"],
    ["text", "Doctor"], ["text", "Phone"], ["date", "Starts on"], ["choice", "Pace", ["Gentle", "Busy"]]]);
  assert.equal(r.title, "my plan v2");
});

test("a plan with nothing to fill in keeps its words and gains a notes box", async () => {
  const r = await word(h("Mud kitchen") + p("Mix, pour and stir outside.") + li("Old pots"));
  assert.deepEqual(r.list, [["note", "Mix, pour and stir outside.\n• Old pots"], ["long_text", "Your notes"]]);
});

test("from a family's own document only the questions are taken", async () => {
  const r = await word(h("Juniper's record") + p("Juniper was poorly in May.") + p("Doctor: ______"), { notes: false });
  assert.deepEqual(r.list, [["text", "Doctor"]]);
  await assert.rejects(word(p("Juniper was poorly in May."), { notes: false }), /no blanks or questions/);
});

test("a very long document is cut to what a form can hold, questions first", async () => {
  const r = await word(Array.from({ length: 120 }, (_, i) => p(`Question ${i}: ______`)).join(""));
  assert.equal(r.fields.length, 80);
  assert.equal(r.cut, true);
});

test("PDF: printed blanks and the file's own form fields", async () => {
  const bytes = pdf([[72, 740, 22, "Enrollment"], [72, 700, 11, "Please complete every section so we can plan well."], [72, 660, 11, "Parent name"], [72, 630, 11, "Any siblings?"],
    [200, 630, 11, "Yes"], [260, 630, 11, "No"], [72, 600, 11, "Phone: ____________"]], [
    "/FT /Tx /T (a) /Rect [180 655 380 673]", "/FT /Btn /T (y) /Rect [180 627 194 641]", "/FT /Btn /T (n) /Rect [240 627 254 641]"]);
  const r = await makeFillable({ bytes, name: "e.pdf", ext: "pdf" });
  assert.equal(r.title, "Enrollment");
  assert.deepEqual(r.fields.map((f) => [f.type, f.label]), [["note", "Please complete every section so we can plan well."],
    ["text", "Parent name"], ["yes_no", "Any siblings?"], ["text", "Phone"]]);
  assert.ok(bytes.length > 0, "the original bytes are left alone");
});

test("scans, photos and damaged files say what to do instead", async () => {
  await assert.rejects(makeFillable({ bytes: pdf([]), name: "scan.pdf", ext: "pdf" }), /scan or a picture/);
  await assert.rejects(makeFillable({ bytes: new Uint8Array(9), name: "a.jpg", ext: "jpg" }), /scan or a picture/);
  await assert.rejects(makeFillable({ bytes: strToU8("%PDF-1.4 nonsense"), name: "a.pdf", ext: "pdf" }), /couldn't be read/);
  await assert.rejects(makeFillable({ bytes: docx(""), name: "a.xlsx", ext: "xlsx" }), /PDF and Word/);
});

test("Office files are recognised by what's inside, and macros are refused", () => {
  assert.equal(officeKind(docx(p("hi"))), "docx");
  assert.equal(officeKind(docx(p("hi"), { "word/vbaProject.bin": new Uint8Array(4) })), null);
  assert.equal(officeKind(zipSync({ "a.txt": strToU8("x") })), null);
  assert.equal(officeKind(strToU8("PK\x03\x04 not a zip")), null);
  assert.match(refuseFile("old.doc", 10, DOCUMENT_TYPES, 20)!, /\.docx or PDF/);
  assert.match(refuseFile("big.pdf", 21 * 1048576, DOCUMENT_TYPES, 20)!, /limit is 20 MB/);
  assert.equal(refuseFile("Plan.PDF", 10, DOCUMENT_TYPES, 20), null);
});
