import { useEffect, useRef, useState } from 'react';
import { Link2, Monitor, Shield, ExternalLink, ChevronDown, Check, Copy } from 'lucide-react';
import { api, openCloakedTab } from '../lib/api';
import { useApp } from '../context/AppContext';

const FILTERS = ['GoGuardian', 'Securly', 'Lightspeed', 'Linewize', 'iBoss', 'Cisco Umbrella'];

function DiscordIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style={{ color: '#818cf8' }} aria-hidden="true">
      <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.056c2.053 1.508 4.041 2.423 5.993 3.03a.078.078 0 0 0 .084-.028c.462-.63.873-1.295 1.226-1.994a.076.076 0 0 0-.042-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .079.01c.12.099.246.198.373.292a.077.077 0 0 1-.007.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028c1.961-.607 3.95-1.522 6.002-3.03a.077.077 0 0 0 .032-.055c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.029ZM8.02 15.331c-1.183 0-2.157-1.086-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.419 0 1.333-.956 2.419-2.157 2.419Zm7.975 0c-1.183 0-2.157-1.086-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.419 0 1.333-.946 2.419-2.157 2.419Z" />
    </svg>
  );
}

export default function LinksView() {
  const { showToast } = useApp();
  const [filter, setFilter] = useState('GoGuardian');
  const [ddOpen, setDdOpen] = useState(false);
  const ddRef = useRef(null);

  useEffect(() => {
    const onDocDown = (e) => {
      if (ddRef.current && !ddRef.current.contains(e.target)) setDdOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);
  const [count, setCount] = useState(4);
  const [byod, setByod] = useState('');
  const [links, setLinks] = useState([]);
  const [genBusy, setGenBusy] = useState(false);

  const [scanHost, setScanHost] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const [scanBusy, setScanBusy] = useState(false);

  const generateMirrors = async () => {
    setGenBusy(true);
    try {
      const d = await api('/api/linkgen', {
        method: 'POST',
        body: { filters: [filter], count, byodDomain: byod }
      });
      setLinks(d.links || []);
    } catch (err) {
      showToast(err.message);
    } finally {
      setGenBusy(false);
    }
  };

  const scanDomain = async (e) => {
    e?.preventDefault?.();
    if (!scanHost.trim()) return;
    setScanBusy(true);
    try {
      const d = await api('/api/linkgen/scan', {
        method: 'POST',
        body: { target: scanHost.trim(), url: scanHost.trim() }
      });
      setScanResult(d);
    } catch (err) {
      showToast(err.message);
    } finally {
      setScanBusy(false);
    }
  };

  return (
    <div className="page view-wrap">
      <div className="page-head">
        <div>
          <h1 className="serif">Lessons</h1>
          <p>Fresh verified Vercel, Cloudflare, Cloud Workstations, Netlify, GitHub, DuckDNS &amp; FreeDNS mirrors, domain scanner, and cloaked launch.</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 18 }}>
        <button type="button" className="col-card" onClick={() => window.open('https://discord.gg/3EtMkSk77A', '_blank', 'noopener')}>
          <DiscordIcon />
          <b>Async Discord</b>
          <span>Backup mirrors and announcements</span>
        </button>
        <button type="button" className="col-card" onClick={() => openCloakedTab()}>
          <Monitor size={18} style={{ color: 'var(--brand)' }} />
          <b>Open Cloaked</b>
          <span>Launch hidden inside about:blank</span>
        </button>
      </div>

      <div className="grid-2">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link2 size={18} style={{ color: 'var(--brand)' }} />
            <div>
              <h2 style={{ fontSize: 16, margin: 0 }}>Linkgen</h2>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink2)' }}>Checks live Vercel, Cloudflare, Netlify, GitHub, DuckDNS &amp; FreeDNS mirrors.</p>
            </div>
          </div>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>Filter Profile</label>
              <div className="dd-wrap" ref={ddRef}>
                <button type="button" className="dd-btn" onClick={() => setDdOpen(o => !o)}>
                  <span>{filter}</span>
                  <ChevronDown size={15} style={{ color: 'var(--ink3)' }} />
                </button>
                {ddOpen && (
                  <div className="dd-menu">
                    {FILTERS.map(f => (
                      <button
                        key={f}
                        type="button"
                        className={`dd-item${filter === f ? ' on' : ''}`}
                        onClick={() => { setFilter(f); setDdOpen(false); }}
                      >
                        <span>{f}</span>
                        {filter === f && <Check size={13} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>How Many (1–8)</label>
                <input className="input" type="number" min={1} max={8} value={count} onChange={e => setCount(Math.max(1, Math.min(8, Number(e.target.value) || 1)))} />
              </div>
              <div style={{ flex: 2 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>Custom Domain / Cloud Workstations (Optional)</label>
                <input className="input" type="text" placeholder="workspace.cluster.cloudworkstations.dev" value={byod} onChange={e => setByod(e.target.value)} />
              </div>
            </div>
          </div>

          <button type="button" className="btn btn--brand" onClick={generateMirrors} disabled={genBusy}>
            {genBusy ? 'Checking Live Mirrors...' : 'Check & Generate Mirrors'}
          </button>

          {links.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
              {links.map((item, i) => {
                let hostLabel = item.url;
                try { hostLabel = new URL(item.url).hostname; } catch {}
                return (
                  <div key={i} style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{hostLabel}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--ink3)', marginTop: 2 }}>
                        {item.provider} · <span style={{ color: 'var(--ok)' }}>{item.status || 'Unblocked'}</span> · {item.latency}ms
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="ibtn"
                        title="Copy mirror URL"
                        onClick={() => { navigator.clipboard?.writeText(item.url); showToast('Copied mirror link'); }}
                      >
                        <Copy size={13} />
                      </button>
                      <a className="btn btn--sm" href={item.url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink size={13} /> Open
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <form className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }} onSubmit={scanDomain}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Shield size={18} style={{ color: 'var(--brand)' }} />
            <div>
              <h2 style={{ fontSize: 16, margin: 0 }}>Domain Scanner</h2>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink2)' }}>Live DNS, TLS, and HTTP reachability probe.</p>
            </div>
          </div>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>Target Address</label>
              <input className="input" type="text" placeholder="example.com" value={scanHost} onChange={e => setScanHost(e.target.value)} />
            </div>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--ink3)', lineHeight: 1.5 }}>
              Supports domains or full URLs — verifies DNS resolution, HTTPS/TLS handshake, HTTP status, and school filter categorization.
            </p>
          </div>

          <button type="submit" className="btn btn--primary" disabled={scanBusy}>
            {scanBusy ? 'Scanning...' : 'Check Domain'}
          </button>

          {scanResult && (
            <div style={{ padding: 12, borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--line)', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong>{scanResult.host || scanHost}</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span className="badge" style={{ color: scanResult.dnsResolved ? 'var(--ok)' : 'var(--danger)' }}>
                    {scanResult.dnsResolved ? 'DNS OK' : 'No DNS'}
                  </span>
                  <span className="badge" style={{ color: scanResult.httpReachable ? 'var(--brand)' : 'var(--danger)' }}>
                    {scanResult.httpReachable ? `HTTP ${scanResult.httpStatus}` : 'Unreachable'}
                  </span>
                </div>
              </div>
              {Array.isArray(scanResult.results) && scanResult.results.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                  {scanResult.results.map((r, idx) => {
                    const color = r.status === 'clean' ? 'var(--ok)' : r.status === 'flagged' ? 'var(--warn)' : 'var(--danger)';
                    return (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 8px', borderRadius: 6, background: 'var(--card)', border: '1px solid var(--line)' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{r.filter}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>{r.detail}</div>
                        </div>
                        <span className="badge" style={{ color, textTransform: 'capitalize', flexShrink: 0 }}>{r.status}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
