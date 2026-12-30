import { LessonFields } from "./LessonFields";
import { Submit } from "@/components/app/Submit";
import type { LessonBody } from "@/lib/lesson";
import { saveMasterAction } from "@/app/admin/actions";

type Master = { id: string; kind: string; title: string; theme: string | null; age_min: number; age_max: number; minutes: number | null; body: LessonBody };

const KINDS = ["activity", "lesson", "printable", "recipe", "video", "caregiver_guide"];

/** The lesson and activity builder. */
export function MasterForm({ master }: { master?: Master }) {
  return (
    <form action={saveMasterAction} className="ve-stack-sm">
      <input type="hidden" name="id" value={master?.id ?? ""} />
      <div className="ve-field"><label className="ve-label" htmlFor="m-title">Title</label>
        <input id="m-title" name="title" className="ve-input" required minLength={3} maxLength={120} defaultValue={master?.title ?? ""} /></div>
      <div className="ve-form-grid">
        <div className="ve-field"><label className="ve-label" htmlFor="m-kind">Type</label>
          <select id="m-kind" name="kind" className="ve-select" defaultValue={master?.kind ?? "activity"}>
            {KINDS.map((k) => <option key={k} value={k}>{k.replace("_", " ")}</option>)}
          </select></div>
        <div className="ve-field"><label className="ve-label" htmlFor="m-theme">Theme</label>
          <input id="m-theme" name="theme" className="ve-input" defaultValue={master?.theme ?? ""} placeholder="Outdoor, Ocean, Kitchen" /></div>
        <div className="ve-field"><label className="ve-label" htmlFor="m-min">Youngest age</label>
          <input id="m-min" name="age_min" type="number" min={0} max={12} className="ve-input" defaultValue={master?.age_min ?? 2} /></div>
        <div className="ve-field"><label className="ve-label" htmlFor="m-max">Oldest age</label>
          <input id="m-max" name="age_max" type="number" min={0} max={12} className="ve-input" defaultValue={master?.age_max ?? 6} /></div>
        <div className="ve-field"><label className="ve-label" htmlFor="m-mins">Minutes</label>
          <input id="m-mins" name="minutes" type="number" min={1} max={240} className="ve-input" defaultValue={master?.minutes ?? 15} /></div>
      </div>
      <LessonFields body={master?.body} idPrefix="m" />
      <div className="ve-actions"><Submit className="ve-btn">{master ? "Save changes" : "Save as draft"}</Submit></div>
    </form>
  );
}
