import { Submit } from "@/components/app/Submit";
import { saveResourceAction } from "@/app/admin/resource-actions";
import { AGE_BANDS, SETTINGS, SUPPORT, TRAINING_CATEGORIES, type Collection, type Resource } from "@/lib/resources";

const val = (a?: string[]) => (a ?? []).join("\n");

function Text({ id, name, label, v, rows, hint, required }: { id: string; name: string; label: string; v?: string; rows?: number; hint?: string; required?: boolean }) {
  return (
    <div className="ve-field">
      <label className="ve-label" htmlFor={id}>{label}</label>
      {rows ? <textarea id={id} name={name} className="ve-textarea" style={{ minHeight: `${rows * 1.6}rem` }} defaultValue={v ?? ""} required={required} />
        : <input id={id} name={name} className="ve-input" defaultValue={v ?? ""} required={required} />}
      {hint && <p className="ve-hint">{hint}</p>}
    </div>
  );
}

function Pick({ id, name, label, v, options }: { id: string; name: string; label: string; v?: string; options: Record<string, string> }) {
  return (
    <div className="ve-field"><label className="ve-label" htmlFor={id}>{label}</label>
      <select id={id} name={name} className="ve-select" defaultValue={v ?? ""}>
        <option value="">Choose</option>
        {Object.entries(options).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select></div>
  );
}

/** The editor for every family resource collection: the fields change with the collection. */
export function ResourceForm({ collection, r }: { collection: Collection; r?: Resource }) {
  const b = r?.body ?? {};
  const onePerLine = "One per line.";
  return (
    <form action={saveResourceAction} className="ve-stack-sm" data-testid="resource-form">
      <input type="hidden" name="id" value={r?.id ?? ""} />
      <input type="hidden" name="collection" value={collection} />
      <Text id="rs-title" name="title" label="Title" v={r?.title} required />
      {collection === "around_the_table" && (
        <>
          <fieldset className="ve-chips">
            <legend className="ve-label">Kind of card</legend>
            <label className="ve-chip"><input type="radio" name="card" value="topic" defaultChecked={b.card !== "game"} /><span>Conversation topic</span></label>
            <label className="ve-chip"><input type="radio" name="card" value="game" defaultChecked={b.card === "game"} /><span>Quick game</span></label>
          </fieldset>
          <Text id="rs-prompt" name="prompt" label="What's on the card (read aloud)" v={b.prompt} rows={2} required hint="Short enough to read aloud with the phone put down." />
          <Text id="rs-steps" name="steps" label="Game steps (optional)" v={val(b.steps)} rows={3} hint={onePerLine} />
          <Text id="rs-tod" name="toddler" label="How little ones can join" v={b.toddler} hint="A gesture, a sound or a choice." />
        </>
      )}
      {collection === "on_the_go" && (
        <>
          <Pick id="rs-set" name="setting" label="Where" v={b.setting} options={SETTINGS} />
          <Text id="rs-steps" name="steps" label="Steps" v={val(b.steps)} rows={4} hint={onePerLine} />
          <Text id="rs-tod" name="toddler" label="How little ones can join (optional)" v={b.toddler} />
        </>
      )}
      {collection === "picky_eater" && (
        <>
          <fieldset className="ve-chips">
            <legend className="ve-label">Kind</legend>
            <label className="ve-chip"><input type="radio" name="kind" value="caregiver_guide" defaultChecked={r?.kind !== "recipe"} /><span>Mealtime tips</span></label>
            <label className="ve-chip"><input type="radio" name="kind" value="recipe" defaultChecked={r?.kind === "recipe"} /><span>Recipe card</span></label>
          </fieldset>
          <Text id="rs-tips" name="tips" label="Tips (for a tips page)" v={val(b.tips)} rows={4} hint={onePerLine} />
          <div className="ve-form-grid">
            <div className="ve-field"><label className="ve-label" htmlFor="rs-prep">Prep minutes</label>
              <input id="rs-prep" name="prep_minutes" type="number" min={1} max={240} className="ve-input" defaultValue={b.prep_minutes ?? ""} /></div>
            <Text id="rs-serves" name="serves" label="Serves" v={b.serves} />
            <Text id="rs-season" name="season" label="Season" v={b.season} />
          </div>
          <Text id="rs-ing" name="ingredients" label="Ingredients (with cup measurements)" v={val(b.ingredients)} rows={4} hint={onePerLine} />
          <Text id="rs-steps" name="steps" label="Steps" v={val(b.steps)} rows={4} hint={onePerLine} />
          <Text id="rs-vary" name="vary" label="Ways to vary texture or serve separately" v={b.vary} rows={2} />
        </>
      )}
      {collection === "adapted" && (
        <>
          <Pick id="rs-sup" name="support" label="Kind of support" v={b.support} options={SUPPORT} />
          <Text id="rs-goal" name="goal" label="Goal" v={b.goal} />
          <Text id="rs-mat" name="materials" label="Materials" v={val(b.materials)} rows={3} hint={onePerLine} />
          <Text id="rs-steps" name="steps" label="Steps" v={val(b.steps)} rows={4} hint={onePerLine} />
        </>
      )}
      {collection === "training" && (
        <>
          <div className="ve-form-grid">
            <Pick id="rs-cat" name="category" label="Category" v={b.category} options={TRAINING_CATEGORIES} />
            <Pick id="rs-band" name="age_band" label="Age band (positive discipline)" v={b.age_band} options={AGE_BANDS} />
          </div>
          <Text id="rs-url" name="video_url" label="Video link (https)" v={b.video_url}
            hint="A link to where the video is hosted. An .mp4 or .webm link plays in the page; other links open in a new tab." />
          <Text id="rs-tr" name="transcript" label="Transcript" v={b.transcript} rows={6} />
          <Text id="rs-cap" name="captions" label="Captions (WebVTT, optional)" v={b.captions} rows={4} hint="Paste the captions file's text. It starts with WEBVTT." />
        </>
      )}
      {collection === "coloring" && <p className="ve-hint">Save, then upload the sheet (PDF or image) below.</p>}
      <Text id="rs-sum" name="summary" label="Short summary (optional)" v={r?.summary} rows={2} />
      <div className="ve-form-grid">
        <Text id="rs-theme" name="theme" label="Theme" v={r?.theme ?? ""} />
        <div className="ve-field"><label className="ve-label" htmlFor="rs-min">Youngest age</label>
          <input id="rs-min" name="age_min" type="number" min={0} max={12} className="ve-input" defaultValue={r?.age_min ?? 1} /></div>
        <div className="ve-field"><label className="ve-label" htmlFor="rs-max">Oldest age</label>
          <input id="rs-max" name="age_max" type="number" min={0} max={12} className="ve-input" defaultValue={r?.age_max ?? 8} /></div>
        <div className="ve-field"><label className="ve-label" htmlFor="rs-mins">Minutes</label>
          <input id="rs-mins" name="minutes" type="number" min={1} max={240} className="ve-input" defaultValue={r?.minutes ?? ""} /></div>
        <div className="ve-field"><label className="ve-label" htmlFor="rs-pos">Order</label>
          <input id="rs-pos" name="position" type="number" min={0} max={9999} className="ve-input" defaultValue={r?.position ?? 0} /></div>
      </div>
      <Text id="rs-tags" name="tags" label="Tags (optional)" v={(r?.tags ?? []).join(", ")} hint="Separate with commas." />
      <div className="ve-actions"><Submit className="ve-btn">{r ? "Save changes" : "Save as draft"}</Submit></div>
    </form>
  );
}
