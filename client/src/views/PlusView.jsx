import { Check, ExternalLink, MessageSquare } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function PlusView() {
  const { games, navigate } = useApp();
  const countLabel = games?.length ? `${games.length.toLocaleString()}+` : '1,600+';

  return (
    <div className="page view-wrap">
      <div style={{ textAlign: 'center', maxWidth: 580, margin: '0 auto 28px' }}>
        <h1 className="serif" style={{ fontSize: 36, margin: 0 }}>Async</h1>
        <p style={{ color: 'var(--ink2)', margin: '8px 0 0' }}>
          Everything included in your Async workspace, plus our Discord community for backup mirrors and updates.
        </p>
      </div>

      <div className="grid-2" style={{ maxWidth: 840, margin: '0 auto 24px', alignItems: 'stretch' }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14, borderColor: 'var(--brand-border)', background: 'linear-gradient(180deg, var(--brand-soft), var(--card))' }}>
          <h2 className="serif" style={{ fontSize: 24, margin: 0 }}>Included Features</h2>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8, flex: 1, fontSize: 13.5, color: 'var(--ink2)' }}>
            <li style={{ display: 'flex', gap: 8 }}><Check size={15} style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 3 }} /> OpenRouter AI + 8/day NavyAI Flagship preview</li>
            <li style={{ display: 'flex', gap: 8 }}><Check size={15} style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 3 }} /> {countLabel} Games, Music, Movies, TV Shows &amp; YouTube</li>
            <li style={{ display: 'flex', gap: 8 }}><Check size={15} style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 3 }} /> Browser, VMs, Live Mirrors &amp; Synced Library</li>
          </ul>
          <button type="button" className="btn btn--brand btn--full" onClick={() => navigate('home')}>
            Back to Workspace
          </button>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="serif" style={{ fontSize: 24, margin: 0 }}>Async Community</h2>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink2)', flex: 1, lineHeight: 1.55 }}>
            Join the Async Discord server for fresh unblocked links, mirror announcements, and feature updates.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <a
              className="btn btn--primary"
              style={{ flex: 1 }}
              href="https://discord.gg/3EtMkSk77A"
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageSquare size={14} /> Join Async Discord <ExternalLink size={12} />
            </a>
            <button type="button" className="btn" onClick={() => navigate('links')}>
              Linkgen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
