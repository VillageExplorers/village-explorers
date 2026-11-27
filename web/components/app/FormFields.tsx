/* Renders a form's questions (fill-in) or its answers (read-only). */
import type { FormField } from "@/lib/comms";
import { shortDate } from "@/lib/lesson";

export function FormInputs({ fields, answers = {}, disabled }: { fields: FormField[]; answers?: Record<string, string>; disabled?: boolean }) {
  return (
    <>
      {fields.map((f) => {
        const id = `f_${f.key}`;
        const label = <label className="ve-label" htmlFor={id}>{f.label}{f.required ? "" : " (optional)"}</label>;
        if (f.type === "yes_no") {
          return (
            <fieldset key={f.key} className="ve-chips">
              <legend className="ve-label">{f.label}{f.required ? "" : " (optional)"}</legend>
              {["yes", "no"].map((v) => (
                <label key={v} className="ve-chip">
                  <input type="radio" name={id} value={v} defaultChecked={answers[f.key] === v} required={f.required} disabled={disabled} />
                  <span>{v === "yes" ? "Yes" : "No"}</span>
                </label>
              ))}
            </fieldset>
          );
        }
        return (
          <div key={f.key} className="ve-field">
            {label}
            {f.type === "long_text" ? (
              <textarea id={id} name={id} className="ve-textarea" rows={4} maxLength={5000} required={f.required} defaultValue={answers[f.key] ?? ""} disabled={disabled} />
            ) : (
              <input id={id} name={id} className="ve-input" type={f.type === "date" ? "date" : "text"} maxLength={500}
                required={f.required} defaultValue={answers[f.key] ?? ""} disabled={disabled} />
            )}
          </div>
        );
      })}
    </>
  );
}

export function FormAnswers({ fields, answers, signedName, submittedAt, by }: {
  fields: FormField[]; answers: Record<string, string>; signedName: string | null; submittedAt: string; by: string | null;
}) {
  return (
    <dl className="ve-dl" data-testid="form-answers">
      {fields.map((f) => (
        <div key={f.key}>
          <dt>{f.label}</dt>
          <dd>{answers[f.key] ? (f.type === "yes_no" ? (answers[f.key] === "yes" ? "Yes" : "No") : f.type === "date" ? shortDate(answers[f.key]) : answers[f.key]) : <span className="ve-muted">No answer</span>}</dd>
        </div>
      ))}
      <div>
        <dt>Signed</dt>
        <dd>{signedName ? `${signedName}` : "Not signed"} · sent by {by ?? "a guardian"} on {shortDate(submittedAt)}</dd>
      </div>
    </dl>
  );
}
