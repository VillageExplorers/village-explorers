import { ago, KINDS, type Notification } from "@/lib/notifications";

/** Opening a notification marks it read, then goes where it points. */
export function NotificationList({ items, action }: { items: Notification[]; action: (fd: FormData) => Promise<void> }) {
  if (!items.length) return <p className="ve-empty">Nothing new. You&apos;re all caught up.</p>;
  return (
    <ul className="ve-notes" data-testid="notifications">
      {items.map((n) => (
        <li key={n.id} className={n.read_at ? "read" : "unread"}>
          <form action={action}>
            <input type="hidden" name="id" value={n.id} />
            {n.href && <input type="hidden" name="href" value={n.href} />}
            <button type="submit">
              <span className="ve-meta">{KINDS[n.kind]?.label ?? n.kind} · {ago(n.created_at)}{n.read_at ? "" : " · new"}</span>
              <strong>{n.title}</strong>
              {n.body && <span className="ve-muted">{n.body}</span>}
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}
