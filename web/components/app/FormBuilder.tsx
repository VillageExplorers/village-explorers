"use client";

/* Form template editor: title, scope, signature, and the questions, headings and notes in order. */
import { useState } from "react";
import { Submit } from "@/components/app/Submit";
import { hasOptions, isStatic, MAX_FIELDS, type FieldType, type FormField } from "@/lib/formFields";

const TYPES: { v: FieldType; label: string }[] = [
  { v: "text", label: "Short answer" },
  { v: "long_text", label: "Paragraph" },
  { v: "yes_no", label: "Yes or no" },
  { v: "choice", label: "Pick one" },
  { v: "checks", label: "Pick any" },
  { v: "date", label: "Date" },
  { v: "file", label: "File upload" },
  { v: "heading", label: "Heading (no answer)" },
  { v: "note", label: "Instructions (no answer)" },
];
type Row = { id: number; type: FieldType; f?: FormField };

export function FormBuilder({ action, template, disabled }: {
  action: (fd: FormData) => Promise<void>;
  template?: { id: string; title: string; description: string; scope: string; requires_signature: boolean; fields: FormField[] };
  disabled?: boolean;
}) {
  const [rows, setRows] = useState<Row[]>(() => {
    const have = (template?.fields ?? []).map((f, id): Row => ({ id, type: f.type, f }));
    const spare = disabled ? 0 : Math.max(have.length < MAX_FIELDS ? 1 : 0, 3 - have.length);
    return [...have, ...Array.from({ length: spare }, (_, n): Row => ({ id: have.length + n, type: "text" }))];
  });
  const add = () => setRows([...rows, { id: Math.max(-1, ...rows.map((r) => r.id)) + 1, type: "text" }]);
  const up = (i: number) => setRows(rows.map((r, n) => (n === i - 1 ? rows[i] : n === i ? rows[i - 1] : r)));

  return (
    <form action={action} className="ve-card ve-box ve-form">
      {template && <input type="hidden" name="id" value={template.id} />}
      <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: "1rem", minWidth: 0 }}>
        <div className="ve-field"><label className="ve-label" htmlFor="ft-title">Title</label>
          <input id="ft-title" name="title" className="ve-input" required minLength={3} maxLength={120} defaultValue={template?.title} /></div>
        <div className="ve-field"><label className="ve-label" htmlFor="ft-desc">What it&apos;s for (families see this)</label>
          <textarea id="ft-desc" name="description" className="ve-textarea" rows={2} maxLength={1000} defaultValue={template?.description} /></div>
        <div className="ve-form-grid">
          <div className="ve-field"><label className="ve-label" htmlFor="ft-scope">Filled in for</label>
            <select id="ft-scope" name="scope" className="ve-input" defaultValue={template?.scope ?? "family"}>
              <option value="family">The whole family</option>
              <option value="child">One child</option>
            </select></div>
          <label className="ve-check" style={{ alignSelf: "end" }}>
            <input type="checkbox" name="requires_signature" defaultChecked={template?.requires_signature ?? true} /> A guardian signs by typing their name
          </label>
        </div>
        <div className="ve-qlist-head"><strong>Questions</strong> <span className="ve-hint">(a blank one is skipped)</span></div>
        <ol className="ve-qlist">
          {rows.map((r, i) => (
            <li key={r.id} data-kind={isStatic(r.type) ? "words" : "question"}>
              {r.f && <input type="hidden" name={`key_${i}`} value={r.f.key} />}
              <div className="ve-qmain">
                {r.type === "note"
                  ? <textarea aria-label={`Instructions ${i + 1}`} name={`label_${i}`} className="ve-textarea" rows={Math.min(8, Math.max(3, Math.ceil((r.f?.label.length ?? 0) / 45) + (r.f?.label.split("\n").length ?? 0)))} maxLength={2000} defaultValue={r.f?.label} />
                  : <input aria-label={`Question ${i + 1}`} name={`label_${i}`} className="ve-input" maxLength={200} defaultValue={r.f?.label} />}
                <select aria-label={`Answer type for question ${i + 1}`} name={`type_${i}`} className="ve-input" defaultValue={r.type}
                  onChange={(e) => { const type = e.target.value as FieldType; setRows(rows.map((x) => (x.id === r.id ? { ...x, type } : x))); }}>
                  {TYPES.map((t) => <option key={t.v} value={t.v}>{t.label}</option>)}
                </select>
              </div>
              {hasOptions(r.type) && (
                <label className="ve-field"><span className="ve-hint">Choices, one on each line</span>
                  <textarea name={`options_${i}`} className="ve-textarea" rows={Math.min(8, Math.max(3, r.f?.options?.length ?? 0))} defaultValue={r.f?.options?.join("\n")} /></label>
              )}
              <div className="ve-qacts">
                {!isStatic(r.type) && r.type !== "checks" && <label className="ve-check"><input type="checkbox" name={`required_${i}`} defaultChecked={r.f?.required ?? false} /> Required<span className="ve-sr-only">, question {i + 1}</span></label>}
                {!disabled && <span>
                  {i > 0 && <button type="button" className="ve-linkbtn" onClick={() => up(i)}>Move up<span className="ve-sr-only"> question {i + 1}</span></button>}
                  <button type="button" className="ve-linkbtn ve-linkbtn--danger" onClick={() => setRows(rows.filter((x) => x.id !== r.id))}>Remove<span className="ve-sr-only"> question {i + 1}</span></button>
                </span>}
              </div>
            </li>
          ))}
        </ol>
        {!disabled && rows.length < MAX_FIELDS && (
          <button type="button" className="ve-btn ve-btn--small ve-btn--secondary" style={{ justifySelf: "start" }} onClick={add}>Add a question</button>
        )}
        <p className="ve-hint">Avoid asking for more than you need. Medical and support details are visible only to the child&apos;s guardians and the assigned team.</p>
        <div className="ve-actions"><Submit className="ve-btn">Save form</Submit></div>
      </fieldset>
    </form>
  );
}
