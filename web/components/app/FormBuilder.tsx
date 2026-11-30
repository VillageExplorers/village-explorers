/* Form template editor: title, scope, signature and up to 12 questions. */
import type { FormField } from "@/lib/comms";

const TYPES: { v: FormField["type"]; label: string }[] = [
  { v: "text", label: "Short answer" },
  { v: "long_text", label: "Paragraph" },
  { v: "yes_no", label: "Yes or no" },
  { v: "date", label: "Date" },
  { v: "file", label: "File upload (PDF or image)" },
];

export function FormBuilder({ action, template, disabled }: {
  action: (fd: FormData) => Promise<void>;
  template?: { id: string; title: string; description: string; scope: string; requires_signature: boolean; fields: FormField[] };
  disabled?: boolean;
}) {
  const rows = Array.from({ length: Math.max(12, (template?.fields.length ?? 0) + 3) }, (_, i) => template?.fields[i]);
  return (
    <form action={action} className="ve-card ve-box ve-form">
      {template && <input type="hidden" name="id" value={template.id} />}
      <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: "1rem" }}>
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
        <div className="ve-table-wrap">
          <table className="ve-table">
            <caption className="ve-label" style={{ textAlign: "left" }}>Questions (leave a row blank to skip it)</caption>
            <thead><tr><th scope="col">#</th><th scope="col">Question</th><th scope="col">Answer type</th><th scope="col">Required</th></tr></thead>
            <tbody>
              {rows.map((f, i) => (
                <tr key={i}>
                  <td>{i + 1}{f && <input type="hidden" name={`key_${i}`} value={f.key} />}</td>
                  <td><input aria-label={`Question ${i + 1}`} name={`label_${i}`} className="ve-input" maxLength={200} defaultValue={f?.label} /></td>
                  <td>
                    <select aria-label={`Answer type for question ${i + 1}`} name={`type_${i}`} className="ve-input" defaultValue={f?.type ?? "text"}>
                      {TYPES.map((t) => <option key={t.v} value={t.v}>{t.label}</option>)}
                    </select>
                  </td>
                  <td><input aria-label={`Question ${i + 1} is required`} type="checkbox" name={`required_${i}`} defaultChecked={f?.required ?? false} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="ve-hint">Avoid asking for more than you need. Medical and support details are visible only to the child&apos;s guardians and the assigned team.</p>
        <div className="ve-actions"><button className="ve-btn" type="submit">Save form</button></div>
      </fieldset>
    </form>
  );
}
