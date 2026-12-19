import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function Toast() {
  const { notifications, dismissNotification } = useApp();
  if (!notifications || notifications.length === 0) return null;

  return (
    <div className="notif-stack" role="region" aria-label="Notifications">
      {notifications.map(n => (
        <div key={n.id} className={`notif-card${n.kind === 'brand' ? ' notif-card--brand' : ''}`} role="status">
          <span className="notif-card__dot" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>{n.title}</div>
            {n.body && <div style={{ fontSize: 12, color: 'var(--ink2)', marginTop: 2 }}>{n.body}</div>}
          </div>
          <button
            type="button"
            className="ibtn"
            style={{ width: 22, height: 22 }}
            onClick={() => dismissNotification(n.id)}
            aria-label="Dismiss notification"
          >
            <X size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}
