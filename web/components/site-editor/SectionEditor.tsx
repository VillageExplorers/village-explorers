"use client";

/*
  The editor for one website section. It draws its fields from
  lib/site/sections.ts, keeps everything typed on screen when a save is
  refused, and warns before unsaved work is lost.
*/
import { useActionState, useEffect, useRef, useState } from "react";
import { saveSectionAction, type EditorState } from "@/app/admin/website/actions";
import { Flash } from "@/components/app/Flash";
import { blank, SECTIONS, type Errors, type Field, type SectionKey } from "@/lib/site/sections";
import { PhotoField } from "./PhotoField";
import styles from "./editor.module.css";

type Obj = Record<string, unknown>;
type FieldProps = { f: Field; value: unknown; path: string; errors: Errors; onChange: (v: unknown) => void; owner?: string };

const LEAVE = "You have unsaved changes. Leave without saving them?";

function FieldInput({ f, value, path, errors, onChange, owner }: FieldProps) {
  const id = `w-${path}`;
  const err = errors[path];
  const describedBy = [f.hint && `${id}-hint`, err && `${id}-err`].filter(Boolean).join(" ") || undefined;
  const aria = { "aria-invalid": err ? true : undefined, "aria-describedby": describedBy };
  const notes = (
    <>
      {f.hint ? <p className="ve-hint" id={`${id}-hint`}>{f.hint}</p> : null}
      {err ? <p className="ve-error" id={`${id}-err`}>{err}</p> : null}
    </>
  );

  if (f.type === "group") {
    return (
      <fieldset className={styles.group}>
        <legend>{f.label}</legend>
        <Fields fields={f.fields} value={value as Obj} path={path} errors={errors} onChange={onChange} />
      </fieldset>
    );
  }
  if (f.type === "items") return <ItemsInput f={f} value={value} path={path} errors={errors} onChange={onChange} />;
  if (f.type === "photo") {
    return (
      <div className="ve-field">
        <span className="ve-label">{f.label}</span>
        <PhotoField id={id} value={String(value)} name={owner ?? ""} onChange={onChange} />
        {notes}
      </div>
    );
  }
  if (f.type === "toggle") {
    return (
      <div>
        <label className="ve-check"><input id={id} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} {...aria} />{f.label}</label>
        {notes}
      </div>
    );
  }

  let input: React.ReactNode;
  if (f.type === "select") {
    input = (
      <select id={id} className="ve-input" value={String(value)} onChange={(e) => onChange(e.target.value)} {...aria}>
        {Object.entries(f.options).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
      </select>
    );
  } else if (f.type === "number") {
    input = <input id={id} className={`ve-input ${styles.short}`} type="number" min={f.min} max={f.max} value={Number.isNaN(value) || value === null ? "" : Number(value)}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} {...aria} />;
  } else if (f.type === "date") {
    input = <input id={id} className={`ve-input ${styles.short}`} type="date" value={String(value)} onChange={(e) => onChange(e.target.value)} {...aria} />;
  } else if (f.type === "lines") {
    const sep = f.paragraphs ? "\n\n" : "\n";
    input = <textarea id={id} className="ve-textarea" rows={f.rows ?? 4} value={(value as string[]).join(sep)} onChange={(e) => onChange(e.target.value.split(sep))} {...aria} />;
  } else if (f.rows) {
    input = <textarea id={id} className="ve-textarea" rows={f.rows} value={String(value)} onChange={(e) => onChange(e.target.value)} {...aria} />;
  } else {
    input = <input id={id} className="ve-input" value={String(value)} onChange={(e) => onChange(e.target.value)} {...aria} />;
  }
  const length = f.type === "text" ? String(value).length : 0;
  return (
    <div className="ve-field">
      <label className="ve-label" htmlFor={id}>{f.label}</label>
      {input}
      {f.type === "text" && length > f.max * 0.8 ? (
        <p className={`ve-meta ${styles.count}`} data-over={length > f.max || undefined}>{length} of {f.max} characters</p>
      ) : null}
      {notes}
    </div>
  );
}

function Fields({ fields, value, path, errors, onChange }: { fields: Field[]; value: Obj; path: string; errors: Errors; onChange: (v: unknown) => void }) {
  return (
    <>
      {fields.map((f) => (
        <FieldInput key={f.key} f={f} value={value[f.key]} path={path ? `${path}.${f.key}` : f.key} errors={errors}
          owner={typeof value.first === "string" ? value.first : undefined} onChange={(v) => onChange({ ...value, [f.key]: v })} />
      ))}
    </>
  );
}

function ItemsInput({ f, value, path, errors, onChange }: Omit<FieldProps, "f"> & { f: Extract<Field, { type: "items" }> }) {
  const items = value as Obj[];
  const box = useRef<HTMLFieldSetElement>(null);
  // Stable keys, so an open entry stays open when entries move.
  const next = useRef(items.length);
  const [keys, setKeys] = useState(() => items.map((_, i) => i));
  const [open, setOpen] = useState<Set<number>>(() => new Set(f.fixed ? keys : []));
  const [said, setSaid] = useState("");

  const move = (i: number, d: number) => {
    const swap = <T,>(a: T[]) => { const b = [...a]; [b[i], b[i + d]] = [b[i + d], b[i]]; return b; };
    onChange(swap(items));
    setKeys(swap(keys));
    setSaid(`Moved to position ${i + d + 1} of ${items.length}.`);
  };
  const remove = (i: number) => {
    onChange(items.filter((_, j) => j !== i));
    setKeys(keys.filter((_, j) => j !== i));
    setSaid(`Removed. ${items.length - 1} left.`);
    box.current?.focus();
  };
  const add = () => {
    const k = next.current++;
    onChange([...items, blank(f.fields)]);
    setKeys([...keys, k]);
    setOpen(new Set(open).add(k));
    setTimeout(() => document.getElementById(`w-${path}.${items.length}.${f.titleKey}`)?.focus(), 0);
  };
  const toggle = (k: number, on: boolean) => setOpen((o) => { const n = new Set(o); if (on) n.add(k); else n.delete(k); return n; });

  return (
    <fieldset className={styles.items} ref={box} tabIndex={-1}>
      <legend>{f.label}</legend>
      {items.map((item, i) => {
        const bad = Object.keys(errors).some((e) => e.startsWith(`${path}.${i}.`));
        const title = String(item[f.titleKey] || `New ${f.itemLabel.toLowerCase()}`);
        return (
          <details key={keys[i]} className={styles.item} data-bad={bad || undefined} open={bad || open.has(keys[i])} onToggle={(e) => toggle(keys[i], e.currentTarget.open)}>
            <summary><span>{title}</span>{bad ? <span className="ve-tag ve-tag--clay">Needs a change</span> : null}</summary>
            <div className={styles.itemBody}>
              <Fields fields={f.fields} value={item} path={`${path}.${i}`} errors={errors} onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))} />
              {!f.fixed ? (
                <div className={styles.itemTools}>
                  <button type="button" className="ve-linkbtn" disabled={i === 0} onClick={() => move(i, -1)}>Move up<span className="ve-sr-only">: {title}</span></button>
                  <button type="button" className="ve-linkbtn" disabled={i === items.length - 1} onClick={() => move(i, 1)}>Move down<span className="ve-sr-only">: {title}</span></button>
                  <button type="button" className="ve-linkbtn" disabled={items.length <= f.min} onClick={() => remove(i)}>Remove<span className="ve-sr-only">: {title}</span></button>
                </div>
              ) : null}
            </div>
          </details>
        );
      })}
      {errors[path] ? <p className="ve-error">{errors[path]}</p> : null}
      {!f.fixed ? (
        items.length < f.maxItems
          ? <button type="button" className="ve-btn ve-btn--small ve-btn--secondary" onClick={add}>Add {/^[aeiou]/i.test(f.itemLabel) ? "an" : "a"} {f.itemLabel.toLowerCase()}</button>
          : <p className="ve-meta">That&apos;s the most this page can hold ({f.maxItems}).</p>
      ) : null}
      <p className="ve-sr-only" role="status">{said}</p>
    </fieldset>
  );
}

export function SectionEditor({ section, initial, rev, hasDraft, flash }: {
  section: SectionKey; initial: unknown; rev: number; hasDraft: boolean; flash: { ok?: string; error?: string };
}) {
  const [state, action, pending] = useActionState<EditorState, FormData>(saveSectionAction, { rev, at: 0 });
  const [content, setContent] = useState(initial as Obj);
  const [dirty, setDirty] = useState(false);
  const [version, setVersion] = useState(0);
  const [seen, setSeen] = useState({ rev, at: 0, hideAt: 0 });
  const top = useRef<HTMLDivElement>(null);

  // A new revision that didn't come from this editor (restore, discard) replaces what's on screen.
  if (rev !== seen.rev) {
    const own = rev === state.rev;
    setSeen({ rev, at: state.at, hideAt: own ? seen.hideAt : state.at });
    if (!own) { setContent(initial as Obj); setVersion(version + 1); }
    setDirty(false);
  } else if (state.at !== seen.at) {
    setSeen({ ...seen, at: state.at });
    if (state.status) setDirty(false);
  }

  useEffect(() => {
    if (!state.at) return;
    const bad = state.errors ? document.querySelector<HTMLElement>("#website-editor [aria-invalid=true]") : null;
    (bad ?? top.current)?.focus();
  }, [state]);

  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    const leave = (e: Event) => {
      const t = e.target as HTMLElement;
      const leaving = e.type === "submit" ? t.matches("[data-replaces-draft]") : t.closest("a[href]") && !t.closest("a[target=_blank]");
      if (leaving && !window.confirm(LEAVE)) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", leave, true);
    document.addEventListener("submit", leave, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", leave, true);
      document.removeEventListener("submit", leave, true);
    };
  }, [dirty]);

  const fresh = state.at > seen.hideAt;
  const canPublish = dirty || (state.status && fresh ? state.status === "draft" : hasDraft);
  return (
    <form id="website-editor" action={action} className={styles.form} noValidate>
      <div ref={top} tabIndex={-1} className={styles.message}>
        <Flash ok={fresh ? state.ok : flash.ok} error={fresh ? state.error : flash.error} />
      </div>
      <input type="hidden" name="section" value={section} />
      <input type="hidden" name="rev" value={Math.max(rev, state.rev)} />
      <input type="hidden" name="content" value={JSON.stringify(content)} />
      <fieldset className={styles.plain} disabled={pending} key={version}>
        <legend className="ve-sr-only">{SECTIONS[section].title}</legend>
        <Fields fields={SECTIONS[section].fields} value={content} path="" errors={(fresh && state.errors) || {}}
          onChange={(v) => { setContent(v as Obj); setDirty(true); }} />
      </fieldset>
      <div className={styles.bar}>
        <p className="ve-meta" data-testid="editor-status">{pending ? "Saving…" : dirty ? "Unsaved changes" : canPublish ? "Draft saved, not published" : "No unpublished changes"}</p>
        <div className="ve-actions">
          <button className="ve-btn ve-btn--small ve-btn--secondary" name="intent" value="save" disabled={pending || !dirty}>Save draft</button>
          <button className="ve-btn ve-btn--small ve-btn--secondary" name="intent" value="preview" disabled={pending || !canPublish}>Preview</button>
          <button className="ve-btn ve-btn--small" name="intent" value="publish" disabled={pending || !canPublish}>Publish</button>
        </div>
      </div>
    </form>
  );
}
