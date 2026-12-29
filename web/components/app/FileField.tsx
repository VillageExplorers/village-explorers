"use client";

/*
  Choosing files that upload as soon as they're picked.

  Each file goes up in small parts with its progress shown. A part that fails
  is sent again by itself, a lost connection waits and carries on, and what
  has already arrived is never sent twice. The form then carries only the
  upload's id, so a mistake elsewhere on the form doesn't lose the file.
  Pressing the form's button early is fine: it goes once the files are in.
  Without JavaScript this is an ordinary file input.
*/
import { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useFormStatus } from "react-dom";
import { DOCUMENT_TYPES, DOCUMENT_WORDS, FILLABLE_TYPES, MAX_FILE_MB, MAX_FILES, MAX_PHOTO_MB, PART_BYTES, PHOTO_TYPES, refuseFile } from "@/lib/uploadRules";

type Item = { key: number; name: string; size: number; sent: number; state: "sending" | "waiting" | "done" | "failed" | "refused"; id?: string; why?: string };
type Job = { file: File; id?: string; done: Set<number>; stop: AbortController };

const TRIES = 6;
const KINDS = { document: [DOCUMENT_TYPES, MAX_FILE_MB], photo: [PHOTO_TYPES, MAX_PHOTO_MB], fillable: [FILLABLE_TYPES, MAX_FILE_MB] } as const;
const size = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
class Refused extends Error {}
/** Files on a form being saved. Coming back with a mistake rebuilds the page, and they're picked up from here. */
const saving = new Map<string, Item[]>();

/** Wait before trying again, or until the connection is back. */
function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const end = () => { clearTimeout(t); window.removeEventListener("online", end); signal.removeEventListener("abort", stop); resolve(); };
    const stop = () => { clearTimeout(t); window.removeEventListener("online", end); reject(new DOMException("stopped", "AbortError")); };
    const t = setTimeout(end, ms);
    window.addEventListener("online", end);
    signal.addEventListener("abort", stop);
  });
}

async function send(url: string, init: RequestInit, stop: AbortSignal, onWait: (waiting: boolean) => void): Promise<Response> {
  for (let i = 0; ; i++) {
    // Give up on a part that hangs, or when the file is removed. (Older iPhones lack AbortSignal.any.)
    const one = new AbortController();
    const end = () => one.abort();
    const t = setTimeout(end, 90_000);
    stop.addEventListener("abort", end);
    try {
      const r = await fetch(url, { ...init, signal: one.signal });
      if (r.ok) { onWait(false); return r; }
      const why = ((await r.json().catch(() => null)) as { error?: string } | null)?.error;
      if (r.status < 500 && r.status !== 429 && r.status !== 408) throw new Refused(why ?? "This file couldn't be uploaded.");
    } catch (e) {
      if (e instanceof Refused || stop.aborted) throw e;
    } finally {
      clearTimeout(t);
      stop.removeEventListener("abort", end);
    }
    if (i + 1 >= TRIES) throw new Error("The connection kept dropping.");
    onWait(true);
    await pause(navigator.onLine ? Math.min(8000, 600 * 2 ** i) : 60_000, stop);
  }
}

export function FileField({ name, label, kind = "document", multiple = false, required = false, disabled = false, hint }: {
  name: string; label: string; kind?: keyof typeof KINDS; multiple?: boolean; required?: boolean; disabled?: boolean; hint?: React.ReactNode;
}) {
  const id = useId();
  const [types, maxMb] = KINDS[kind];
  const [items, setItems] = useState<Item[]>([]);
  const [over, setOver] = useState(false);
  const [said, setSaid] = useState("");
  const [queued, setQueued] = useState(false);
  const jobs = useRef(new Map<number, Job>());
  const nextKey = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef<Item[]>([]);
  const wanted = useRef<{ form: HTMLFormElement; by: HTMLElement | null } | null>(null);
  latest.current = items;

  const change = (key: number, to: Partial<Item>) => setItems((all) => all.map((i) => (i.key === key ? { ...i, ...to } : i)));

  async function run(key: number) {
    const job = jobs.current.get(key);
    if (!job) return;
    change(key, { state: "sending", why: undefined });
    const wait = (w: boolean) => change(key, { state: w ? "waiting" : "sending" });
    try {
      job.id ??= ((await (await send("/api/uploads", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filename: job.file.name, size: job.file.size }),
      }, job.stop.signal, wait)).json()) as { id: string }).id;
      const total = Math.ceil(job.file.size / PART_BYTES);
      const left = Array.from({ length: total }, (_, n) => n).filter((n) => !job.done.has(n));
      const worker = async () => {
        for (let n = left.shift(); n !== undefined; n = left.shift()) {
          await send(`/api/uploads/${job.id}?part=${n}`, { method: "PUT", body: job.file.slice(n * PART_BYTES, (n + 1) * PART_BYTES) }, job.stop.signal, wait);
          job.done.add(n);
          change(key, { sent: Math.min(job.file.size, job.done.size * PART_BYTES) });
        }
      };
      await Promise.all([worker(), worker()]);
      change(key, { state: "done", id: job.id, sent: job.file.size });
      setSaid(`${job.file.name} is ready.`);
    } catch (e) {
      if (job.stop.signal.aborted) return;
      const why = e instanceof Refused ? e.message : "The connection dropped. What arrived is kept.";
      if (e instanceof Refused && /expired/.test(why)) { job.id = undefined; job.done.clear(); }
      change(key, { state: "failed", why });
      setSaid(`${job.file.name} didn't upload. ${why}`);
    }
  }

  function add(list: FileList | File[]) {
    let files = [...list];
    if (!files.length) return;
    if (!multiple) { files = files.slice(0, 1); latest.current.forEach((i) => remove(i.key)); }
    const room = MAX_FILES - (multiple ? latest.current.filter((i) => i.state !== "refused").length : 0);
    setSaid(files.length > room ? `Up to ${MAX_FILES} files at a time. Only the first ${Math.max(0, room)} were added.` : "");
    const fresh = files.slice(0, Math.max(0, room)).map((file): Item => {
      const key = nextKey.current++;
      const why = refuseFile(file.name, file.size, types as string[], maxMb);
      if (!why) jobs.current.set(key, { file, done: new Set(), stop: new AbortController() });
      return { key, name: file.name, size: file.size, sent: 0, state: why ? "refused" : "sending", why: why ?? undefined };
    });
    setItems((all) => [...(multiple ? all : []), ...fresh]);
    fresh.filter((i) => i.state === "sending").forEach((i) => void run(i.key));
  }

  function remove(key: number) {
    const job = jobs.current.get(key);
    const sent = job?.id ?? latest.current.find((i) => i.key === key)?.id;
    job?.stop.abort();
    if (sent) void fetch(`/api/uploads/${sent}`, { method: "DELETE", keepalive: true }).catch(() => {});
    jobs.current.delete(key);
    setItems((all) => all.filter((i) => i.key !== key));
  }

  // The form's button, pressed while files are still going up: hold it, then press it again.
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const place = `${location.pathname} ${name}`;
    const kept = saving.get(place);
    saving.delete(place);
    if (kept?.length && new URLSearchParams(location.search).has("error")) setItems(kept.map((i) => ({ ...i, key: nextKey.current++ })));
    // A file picked before the page finished loading.
    const early = [...(input.current?.files ?? [])];
    if (early.length) { input.current!.value = ""; add(early); }
    const hold = (e: SubmitEvent) => {
      const busy = latest.current.some((i) => i.state === "sending" || i.state === "waiting");
      const bad = latest.current.some((i) => i.state === "failed" || i.state === "refused");
      if (!busy && !bad) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (bad) { setSaid("One of the files didn't upload. Try it again or remove it, then continue."); return; }
      wanted.current = { form, by: e.submitter };
      setQueued(true);
    };
    form.addEventListener("submit", hold, true);
    return () => form.removeEventListener("submit", hold, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!wanted.current || items.some((i) => i.state === "sending" || i.state === "waiting")) return;
    const { form, by } = wanted.current;
    wanted.current = null;
    setQueued(false);
    if (!items.length || items.some((i) => i.state !== "done")) return;
    form.requestSubmit(by);
  }, [items]);

  // After a save: the files are used, so start clean. After a mistake: keep them.
  const { pending } = useFormStatus();
  const params = useSearchParams();
  const was = useRef(false);
  useEffect(() => {
    const place = `${location.pathname} ${name}`;
    if (pending) { was.current = true; saving.set(place, latest.current.filter((i) => i.state === "done")); return; }
    if (!was.current) return;
    // The result arrives in the address a moment after the form settles.
    const used = new Set(latest.current.map((i) => i.key));
    const t = setTimeout(() => {
      was.current = false;
      if (new URLSearchParams(location.search).has("error")) return;
      used.forEach((k) => jobs.current.delete(k));
      setItems((all) => all.filter((i) => !used.has(i.key)));
      setSaid("");
    }, 250);
    return () => clearTimeout(t);
  }, [pending, params, name]);

  // Leaving part-way through a file loses it, so the browser asks first.
  const busy = items.some((i) => i.state === "sending" || i.state === "waiting");
  useEffect(() => {
    if (!busy) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [busy]);
  useEffect(() => { const all = jobs.current; return () => all.forEach((j) => j.stop.abort()); }, []);

  const what = kind === "photo" ? "JPEG, PNG or WebP" : kind === "fillable" ? "PDF or Word (.docx)" : DOCUMENT_WORDS;
  return (
    <div className="ve-field ve-files">
      <label className="ve-label" htmlFor={id}>{label}</label>
      {hint && <p className="ve-hint" id={`${id}-more`}>{hint}</p>}
      <div className={`ve-drop${over ? " is-over" : ""}`}
        onDragOver={(e) => { if (disabled) return; e.preventDefault(); setOver(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)) setOver(false); }}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) add(e.dataTransfer.files); }}>
        <input ref={input} id={id} name={name} type="file" accept={types.join(",")} multiple={multiple} disabled={disabled}
          required={required && !items.some((i) => i.state !== "refused")} aria-describedby={`${hint ? `${id}-more ` : ""}${id}-hint`}
          onChange={(e) => { const picked = [...(e.target.files ?? [])]; e.target.value = ""; add(picked); }} />
        <p className="ve-hint" id={`${id}-hint`}><span className="ve-drop-tip">Or drop {multiple ? "files" : "a file"} here. </span>{what}, up to {maxMb} MB{multiple ? " each" : ""}.</p>
      </div>
      {items.length > 0 && (
        <ul className="ve-filelist">
          {items.map((i) => (
            <li key={i.key} data-state={i.state}>
              <span className="ve-filename">{i.name}</span>
              <span className="ve-meta">
                {i.state === "done" ? `Ready · ${size(i.size)}` : i.state === "sending" ? `${Math.round((i.sent / i.size) * 100)}% of ${size(i.size)}`
                  : i.state === "waiting" ? "Connection lost. Carrying on when it's back…" : i.why}
              </span>
              {(i.state === "sending" || i.state === "waiting") && <progress max={i.size} value={i.sent} aria-label={`Uploading ${i.name}`} />}
              <span className="ve-fileacts">
                {i.state === "failed" && <button type="button" className="ve-linkbtn" onClick={() => void run(i.key)}>Try again</button>}
                <button type="button" className="ve-linkbtn" onClick={() => remove(i.key)}>Remove<span className="ve-sr-only"> {i.name}</span></button>
              </span>
              {i.state === "done" && <input type="hidden" name={`upload:${name}`} value={i.id} />}
            </li>
          ))}
        </ul>
      )}
      <p className={`ve-hint ve-filesaid${queued || !/ is ready\.$/.test(said) ? "" : " ve-sr-only"}`} role="status">{queued ? "Finishing the upload, then saving…" : said}</p>
    </div>
  );
}
