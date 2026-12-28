/* Shared message views for the family and admin portals (server components). */
import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { AUDIENCE, type MessageRow, type Person, type ThreadRow } from "@/lib/comms";
import { shortDate } from "@/lib/lesson";

const TIME = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" });

export function ThreadList({ threads, base, showFamily }: { threads: ThreadRow[]; base: string; showFamily?: boolean }) {
  if (!threads.length) return <p className="ve-empty">No conversations yet.</p>;
  return (
    <ul className="ve-threads" data-testid="threads">
      {threads.map((t) => (
        <li key={t.id} className={t.unread ? "is-unread" : undefined}>
          <Link href={`${base}/${t.id}`}>
            <span className="ve-thread-subject">
              {t.subject}
              {t.unread > 0 && <span className="ve-badge" aria-label={`${t.unread} unread`}>{t.unread}</span>}
            </span>
            <span className="ve-meta">
              {showFamily ? `${t.family} · ` : ""}{t.child ? `About ${t.child}` : "Whole family"} · {AUDIENCE[t.audience]?.short ?? "Everyone caring"}
              {t.last_author ? ` · last from ${t.last_author}` : ""} · {shortDate(t.last_message_at)}
              {t.closed_at ? " · closed" : ""}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ThreadView({ thread, messages, people, me, replyAction, canReply }: {
  thread: ThreadRow; messages: MessageRow[]; people: Person[]; me: string; replyAction: (fd: FormData) => Promise<void>; canReply: boolean;
}) {
  return (
    <div className="ve-stack">
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">{thread.child ? `About ${thread.child}` : thread.family}</p>
          <h1>{thread.subject}</h1>
          <p className="ve-muted">{AUDIENCE[thread.audience].label}. {AUDIENCE[thread.audience].help}</p>
        </div>
      </div>
      <details className="ve-card ve-box ve-people" data-testid="thread-people">
        <summary className="ve-textlink">Who can read this conversation ({people.length})</summary>
        <ul className="ve-list">
          {people.map((p, i) => (
            <li key={`${p.name}-${i}`} className="ve-row">
              <span>{p.is_me ? `${p.name} (you)` : p.name}</span>
              <span className="ve-meta">{p.role}</span>
            </li>
          ))}
        </ul>
        <p className="ve-hint">This list updates by itself: if someone&apos;s access changes, they stop seeing the conversation straight away.</p>
      </details>
      <ol className="ve-messages" aria-label="Messages">
        {messages.map((m) => (
          <li key={m.id} className={m.author_id === me ? "is-mine" : m.staff ? "is-team" : undefined}>
            <p className="ve-meta">
              <strong>{m.author_id === me ? "You" : m.author}</strong>{m.staff && m.author_id !== me ? " · Village Explorers" : ""} · <time dateTime={m.created_at}>{TIME.format(new Date(m.created_at))}</time>
            </p>
            <p className="ve-message-body">{m.body}</p>
          </li>
        ))}
      </ol>
      {thread.closed_at ? (
        <p className="ve-empty">This conversation was closed by the team. Start a new one if you need anything.</p>
      ) : canReply ? (
        <form action={replyAction} className="ve-card ve-box ve-form">
          <input type="hidden" name="thread_id" value={thread.id} />
          <div className="ve-field">
            <label className="ve-label" htmlFor="reply">Reply</label>
            <textarea id="reply" name="body" className="ve-textarea" required maxLength={5000} rows={4} />
          </div>
          <div className="ve-actions"><Submit className="ve-btn">Send reply</Submit></div>
        </form>
      ) : null}
    </div>
  );
}
