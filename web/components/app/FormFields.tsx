/* Renders a form's questions (fill-in) or its answers (read-only). */
import { FileField } from "@/components/app/FileField";
import { isStatic, type FormField } from "@/lib/formFields";
import { shortDate } from "@/lib/lesson";

export function FormInputs({ fields, answers = {}, files = {}, disabled }: {
  fields: FormField[]; answers?: Record<string, string>; files?: Record<string, string>; disabled?: boolean;
}) {
  return (
    <>
      {fields.map((f) => {
        const id = `f_${f.key}`;
        const label = <label className="ve-label" htmlFor={id}>{f.label}{f.required ? "" : " (optional)"}</label>;
        if (f.type === "heading") return <h3 key={f.key} className="ve-form-heading">{f.label}</h3>;
        if (f.type === "note") return <p key={f.key} className="ve-form-note">{f.label}</p>;
        if (f.type === "choice" || f.type === "checks") {
          const picked = (answers[f.key] ?? "").split("\n");
          return (
            <fieldset key={f.key} className="ve-chips">
              <legend className="ve-label">{f.label}{f.type === "checks" ? " (choose any)" : f.required ? "" : " (optional)"}</legend>
              {(f.options ?? []).map((o) => (
                <label key={o} className="ve-chip">
                  <input type={f.type === "checks" ? "checkbox" : "radio"} name={id} value={o} defaultChecked={picked.includes(o)}
                    required={f.type === "choice" && f.required} disabled={disabled} />
                  <span>{o}</span>
                </label>
              ))}
            </fieldset>
          );
        }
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
        if (f.type === "file") {
          const current = answers[f.key] && files[answers[f.key]] ? answers[f.key] : "";
          return (
            <div key={f.key}>
              {current && <input type="hidden" name={`${id}_doc`} value={current} />}
              <FileField name={id} label={`${f.label}${f.required ? "" : " (optional)"}`} required={f.required && !current} disabled={disabled}
                hint={<>Private to this form: the team and the guardians only.
                  {current ? <> Attached: <a className="ve-textlink" href={`/api/files/${current}`}>{files[current]}</a>. Choose another file to replace it.</> : null}</>} />
            </div>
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

export function FormAnswers({ fields, answers, files = {}, signedName, submittedAt, by }: {
  fields: FormField[]; answers: Record<string, string>; files?: Record<string, string>; signedName: string | null; submittedAt: string; by: string | null;
}) {
  return (
    <dl className="ve-dl" data-testid="form-answers">
      {fields.filter((f) => !isStatic(f.type)).map((f) => (
        <div key={f.key}>
          <dt>{f.label}</dt>
          <dd>{answers[f.key] && f.type === "file" ? (
            <a className="ve-textlink" href={`/api/files/${answers[f.key]}`}>{files[answers[f.key]] ?? "Attached file"}</a>
          ) : answers[f.key] ? (f.type === "yes_no" ? (answers[f.key] === "yes" ? "Yes" : "No") : f.type === "date" ? shortDate(answers[f.key]) : f.type === "checks" ? answers[f.key].split("\n").join(", ") : answers[f.key]) : <span className="ve-muted">No answer</span>}</dd>
        </div>
      ))}
      <div>
        <dt>Signed</dt>
        <dd>{signedName ? `${signedName}` : "Not signed"} · sent by {by ?? "a guardian"} on {shortDate(submittedAt)}</dd>
      </div>
    </dl>
  );
}
