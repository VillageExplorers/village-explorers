import Link from "next/link";
import { FavoriteButton, SampleTag } from "@/components/app/Resources";
import { AGE_BANDS, COLLECTIONS, resourceHref, SETTINGS, TRAINING_CATEGORIES, type Resource } from "@/lib/resources";

const isVideoFile = (u: string) => /\.(mp4|webm)(\?|$)/i.test(u);

/** A family resource as families see it (also the admin preview). */
export function ResourceView({ r, related = [], back, family = false }: { r: Resource; related?: Resource[]; back: string; family?: boolean }) {
  const b = r.body;
  const col = r.collection ? COLLECTIONS[r.collection] : null;
  const fileUrl = (id: string) => `/api/library-files/${id}`;
  return (
    <article className="ve-stack" data-testid="resource-view">
      <header className="ve-stack-sm">
        <p className="ve-eyebrow">
          {col?.title ?? r.kind}{r.theme ? ` · ${r.theme}` : ""}{r.minutes ? ` · ${r.minutes} min` : ""} · ages {r.age_min}–{r.age_max}
        </p>
        <h1 className="ve-h2" style={{ margin: 0 }}>{r.title}</h1>
        <div className="ve-row"><SampleTag show={r.sample} />{family && <FavoriteButton r={r} back={back} />}</div>
        {r.summary && <p className="ve-lede" style={{ margin: 0 }}>{r.summary}</p>}
      </header>

      {r.sample && (
        <p className="ve-notice" role="note">This is sample content written to test the portal. It hasn&apos;t been reviewed by Bianca and Alex.</p>
      )}

      {r.collection === "around_the_table" && (
        <section className="ve-table-card">
          <h2>{b.prompt}</h2>
          {b.steps && b.steps.length > 0 && <ol className="ve-steps-list">{b.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
          {b.toddler && <p className="toddler"><strong>Little ones can join: </strong>{b.toddler}</p>}
        </section>
      )}

      {r.collection === "coloring" && (
        <section className="ve-stack-sm">
          {r.files.length === 0 && <p className="ve-empty">The sheet hasn&apos;t been uploaded yet.</p>}
          {r.files.map((f) => f.content_type.startsWith("image/") ? (
            <img key={f.id} className="ve-sheet-preview" src={fileUrl(f.id)} alt={`Coloring sheet: ${r.title}`} />
          ) : (
            <p key={f.id}><a className="ve-btn ve-btn--secondary" href={fileUrl(f.id)}>Download {f.filename}</a></p>
          ))}
        </section>
      )}

      {r.collection === "training" && (
        <section className="ve-stack-sm">
          <p className="ve-meta">{TRAINING_CATEGORIES[b.category ?? ""] ?? "Guide"}{b.age_band ? ` · ${AGE_BANDS[b.age_band] ?? b.age_band}` : ""}</p>
          {b.video_url ? (
            isVideoFile(b.video_url) ? (
              <video className="ve-video" controls preload="metadata" src={b.video_url}>
                {b.captions && <track kind="captions" srcLang="en" label="English" src={`/api/resources/${r.id}/captions`} default />}
              </video>
            ) : (
              <p><a className="ve-btn" href={b.video_url} rel="noopener noreferrer" target="_blank">Watch the video</a></p>
            )
          ) : (
            <p className="ve-empty">The video hasn&apos;t been added yet. The transcript is below.</p>
          )}
          {b.transcript && (
            <details className="ve-card ve-box" open={!b.video_url}>
              <summary><strong>Transcript</strong></summary>
              <p style={{ whiteSpace: "pre-line" }}>{b.transcript}</p>
            </details>
          )}
        </section>
      )}

      {r.kind === "recipe" && (
        <section className="ve-card ve-box ve-recipe">
          <p className="ve-meta">{b.prep_minutes ? `Prep ${b.prep_minutes} min` : ""}{b.serves ? ` · serves ${b.serves}` : ""}{b.season ? ` · ${b.season}` : ""}</p>
          {b.ingredients && b.ingredients.length > 0 && (<><h2>Ingredients</h2><ul>{b.ingredients.map((x, i) => <li key={i}>{x}</li>)}</ul></>)}
          {b.steps && b.steps.length > 0 && (<><h2>Steps</h2><ol className="ve-steps-list">{b.steps.map((x, i) => <li key={i}>{x}</li>)}</ol></>)}
          {b.vary && <p><strong>Vary the texture: </strong>{b.vary}</p>}
        </section>
      )}

      {b.tips && b.tips.length > 0 && (
        <section className="ve-card ve-box"><h2>Tips</h2><ul className="ve-list">{b.tips.map((t, i) => <li key={i}><p>{t}</p></li>)}</ul></section>
      )}

      {(r.collection === "on_the_go" || r.collection === "adapted") && (
        <section className="ve-card ve-box">
          {b.setting && <p className="ve-meta">{SETTINGS[b.setting] ?? b.setting}</p>}
          {b.goal && <p className="ve-lede">{b.goal}</p>}
          {b.materials && b.materials.length > 0 && (<><h2>What you&apos;ll need</h2><ul>{b.materials.map((m, i) => <li key={i}>{m}</li>)}</ul></>)}
          {b.steps && b.steps.length > 0 && (<><h2>How it goes</h2><ol className="ve-steps-list">{b.steps.map((s, i) => <li key={i}>{s}</li>)}</ol></>)}
          {b.toddler && <p><strong>Little ones can join: </strong>{b.toddler}</p>}
        </section>
      )}

      {related.length > 0 && (
        <section aria-labelledby="rel-h" className="ve-stack-sm ve-no-print">
          <h2 id="rel-h" className="ve-h3" style={{ margin: 0 }}>Related</h2>
          <ul className="ve-list">
            {related.map((x) => (
              <li key={x.id}><p><Link className="ve-textlink" href={family ? resourceHref(x) : `/admin/resources/${x.id}`}>{x.title}</Link></p>
                <p className="ve-meta">{x.collection ? COLLECTIONS[x.collection].title : x.kind}</p></li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
