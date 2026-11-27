import type { Lesson } from "@/lib/lesson";

/** The lesson as families see it. Used in the family portal and the admin preview. */
export function LessonView({ lesson, guidance, children }: { lesson: Lesson; guidance?: string | null; children?: React.ReactNode }) {
  return (
    <div className="ve-stack">
      <header className="ve-stack-sm">
        <p className="ve-eyebrow">
          {lesson.theme ?? lesson.kind} · {lesson.minutes ? `${lesson.minutes} minutes · ` : ""}ages {lesson.ageMin}–{lesson.ageMax}
        </p>
        <h1 className="ve-h2" style={{ margin: 0 }}>{lesson.title}</h1>
        {lesson.versionLabel && (
          <p>
            <span className={`ve-tag${lesson.personal ? " ve-tag--forest" : ""}`}>
              {lesson.personal ? `Made for your child: ${lesson.versionLabel}` : lesson.versionLabel}
            </span>
          </p>
        )}
        {lesson.goal && <p className="ve-lede" style={{ margin: 0 }}>{lesson.goal}</p>}
      </header>

      {lesson.personalNote && (
        <div className="ve-tip"><strong>A note from Village Explorers: </strong>{lesson.personalNote}</div>
      )}
      {guidance && (
        <div className="ve-tip"><strong>Good to know: </strong>{guidance}</div>
      )}

      {children}

      {lesson.steps && lesson.steps.length > 0 && (
        <section className="ve-card ve-box" aria-labelledby="steps-h">
          <h2 id="steps-h">How it goes</h2>
          <ol className="ve-steps-list">{lesson.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          {lesson.ask && <p><strong>Wonder together: </strong>{lesson.ask}</p>}
          {lesson.tip && <p className="ve-muted"><strong>Caregiver tip: </strong>{lesson.tip}</p>}
        </section>
      )}
    </div>
  );
}
