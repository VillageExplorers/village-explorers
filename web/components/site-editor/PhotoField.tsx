"use client";

/*
  Founder photo: choose, frame to the site's 4:5 portrait, confirm, upload.
  Framing happens in the browser, so whatever is outside the frame never
  leaves the device. The server checks the size and strips metadata again.
*/
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { uploadPhotoAction } from "@/app/admin/website/actions";
import { PHOTO_HEIGHT as H, PHOTO_WIDTH as W } from "@/lib/site/jpeg";
import { photoSrc } from "@/lib/site/sections";
import styles from "./editor.module.css";

export function PhotoField({ id, value, name, onChange }: { id: string; value: string; name: string; onChange: (v: string) => void }) {
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [frame, setFrame] = useState({ zoom: 1, x: 0.5, y: 0.5 });
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  // The visible part of the photo, in its own pixels.
  const crop = (b: ImageBitmap) => {
    const scale = Math.min(b.width / W, b.height / H) / frame.zoom;
    return { w: W * scale, h: H * scale };
  };

  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (!img || !c) return;
    const { w, h } = crop(img);
    c.imageSmoothingQuality = "high";
    c.fillStyle = "#f7f3e8";
    c.fillRect(0, 0, W, H);
    c.drawImage(img, (img.width - w) * frame.x, (img.height - h) * frame.y, w, h, 0, 0, W, H);
  });

  const close = () => {
    img?.close();
    setImg(null);
    setSure(false);
    setError("");
    if (file.current) file.current.value = "";
  };
  const choose = async (f?: File) => {
    if (!f) return;
    setError("");
    try {
      const b = await createImageBitmap(f, { imageOrientation: "from-image" });
      if (Math.min(b.width / 4, b.height / 5) < 120) {
        b.close();
        throw new Error("That photo is too small. Use one at least 480 by 600 pixels.");
      }
      setFrame({ zoom: 1, x: 0.5, y: 0.5 });
      setSure(false);
      setImg(b);
    } catch (e) {
      setError(e instanceof Error && e.message.startsWith("That photo") ? e.message : "This photo can't be opened here. Use a JPEG, PNG or WebP photo.");
    }
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current || !img) return;
    const { w, h } = crop(img);
    const k = w / e.currentTarget.clientWidth;
    const dx = (e.clientX - drag.current.x) * k, dy = (e.clientY - drag.current.y) * k;
    drag.current = { x: e.clientX, y: e.clientY };
    const shift = (v: number, d: number, room: number) => (room > 1 ? Math.min(1, Math.max(0, v - d / room)) : v);
    setFrame((f) => ({ ...f, x: shift(f.x, dx, img.width - w), y: shift(f.y, dy, img.height - h) }));
  };
  const upload = async () => {
    setBusy(true);
    setError("");
    try {
      const blob = await new Promise<Blob | null>((r) => canvas.current!.toBlob(r, "image/jpeg", 0.88));
      if (!blob) throw new Error();
      const fd = new FormData();
      fd.set("file", new File([blob], "photo.jpg", { type: "image/jpeg" }));
      fd.set("confirm", sure ? "yes" : "no");
      const r = await uploadPhotoAction(fd);
      if (r.photo) { onChange(r.photo); close(); } else setError(r.error ?? "The photo wasn't uploaded. Try again.");
    } catch {
      setError("The photo wasn't uploaded. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  const slider = (key: "zoom" | "x" | "y", label: string, min: number, max: number) => (
    <label className={styles.slider}>{label}
      <input type="range" min={min} max={max} step={0.01} value={frame[key]} onChange={(e) => setFrame({ ...frame, [key]: Number(e.target.value) })} />
    </label>
  );

  return (
    <div className={styles.photo}>
      {img ? (
        <canvas ref={canvas} width={W} height={H} className={styles.frame} role="img" aria-label="Your photo inside the frame"
          onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={onMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
      ) : <img src={photoSrc(value)} alt={`Current photo of ${name}`} width={W} height={H} />}
      <div className={styles.photoTools}>
        <div hidden={Boolean(img)}>
          <label className="ve-label" htmlFor={id}>Choose a new photo</label>
          <input ref={file} id={id} type="file" className="ve-input" accept="image/jpeg,image/png,image/webp" onChange={(e) => choose(e.target.files?.[0])} />
        </div>
        {img ? (
          <>
            <p>Drag the photo, or use the sliders, until only {name} is in the frame. Anything outside the frame is cut off and never uploaded.</p>
            {slider("zoom", "Zoom", 1, 4)}
            {slider("x", "Left and right", 0, 1)}
            {slider("y", "Up and down", 0, 1)}
            <label className="ve-check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
              Only {name} is in the frame. No children or other people.</label>
            <div className="ve-actions">
              <button type="button" className="ve-btn ve-btn--small" disabled={!sure || busy} onClick={upload}>{busy ? "Uploading…" : "Use this photo"}</button>
              <button type="button" className="ve-btn ve-btn--small ve-btn--secondary" disabled={busy} onClick={close}>Cancel</button>
            </div>
          </>
        ) : null}
        {error ? <p className="ve-error" role="alert">{error}</p> : null}
      </div>
    </div>
  );
}
