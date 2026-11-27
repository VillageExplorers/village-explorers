import type { LessonBody } from "@/lib/lesson";

/** Shared fields for a lesson body: used by the master builder and by versions. */
export function LessonFields({ body, idPrefix }: { body?: LessonBody; idPrefix: string }) {
  const f = (k: string) => `${idPrefix}-${k}`;
  return (
    <>
      <div className="ve-field"><label className="ve-label" htmlFor={f("goal")}>Goal</label>
        <input id={f("goal")} name="goal" className="ve-input" defaultValue={body?.goal ?? ""} placeholder="What children notice or practise" /></div>
      <div className="ve-field"><label className="ve-label" htmlFor={f("materials")}>Materials (one per line)</label>
        <p className="ve-hint">These become the family&apos;s checklist.</p>
        <textarea id={f("materials")} name="materials" className="ve-textarea" defaultValue={(body?.materials ?? []).join("\n")} /></div>
      <div className="ve-field"><label className="ve-label" htmlFor={f("steps")}>Steps (one per line)</label>
        <textarea id={f("steps")} name="steps" className="ve-textarea" defaultValue={(body?.steps ?? []).join("\n")} /></div>
      <div className="ve-field"><label className="ve-label" htmlFor={f("ask")}>Wonder together (a question to ask)</label>
        <input id={f("ask")} name="ask" className="ve-input" defaultValue={body?.ask ?? ""} /></div>
      <div className="ve-field"><label className="ve-label" htmlFor={f("tip")}>Caregiver tip</label>
        <input id={f("tip")} name="tip" className="ve-input" defaultValue={body?.tip ?? ""} /></div>
    </>
  );
}
