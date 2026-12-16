import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';

export default function AdBanner() {
  const { user } = useAuth();
  const { view } = useApp();
  const [cfg, setCfg] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const nativeHostRef = useRef(null);
  const fallbackHostRef = useRef(null);

  useEffect(() => {
    api('/api/config/ads')
      .then(d => {
        if (d?.enabled) setCfg(d);
      })
      .catch(() => {});
  }, []);

  const isPlus = user?.plan === 'plus';

  // Social Bar (injected once on document.body for Free users only)
  useEffect(() => {
    const existing = document.getElementById('async-adsterra-social-bar');
    if (isPlus || !cfg?.enabled || !cfg?.socialBarScriptUrl) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    const s = document.createElement('script');
    s.id = 'async-adsterra-social-bar';
    s.setAttribute('data-cfasync', 'false');
    s.src = cfg.socialBarScriptUrl;
    s.async = true;
    document.body.appendChild(s);
  }, [cfg?.enabled, cfg?.socialBarScriptUrl, isPlus]);

  // Native Banner script (injected once per mount)
  useEffect(() => {
    const host = nativeHostRef.current;
    if (!host || isPlus || dismissed || !cfg?.enabled || !cfg?.nativeScriptUrl || !cfg?.nativeContainerId) return;
    if (view === 'vm') return;
    if (host.dataset.loaded === cfg.nativeScriptUrl) return;
    host.dataset.loaded = cfg.nativeScriptUrl;

    const s = document.createElement('script');
    s.async = true;
    s.setAttribute('fetchpriority', 'high');
    s.setAttribute('data-cfasync', 'false');
    s.src = cfg.nativeScriptUrl;
    host.appendChild(s);
  }, [cfg?.enabled, cfg?.nativeScriptUrl, cfg?.nativeContainerId, isPlus, dismissed, view]);

  // Optional fallback script banner
  useEffect(() => {
    const host = fallbackHostRef.current;
    if (!host || !cfg?.scriptUrl || cfg?.nativeScriptUrl || isPlus || dismissed) return;
    host.innerHTML = '';
    const s = document.createElement('script');
    s.src = cfg.scriptUrl;
    s.async = true;
    host.appendChild(s);
    return () => {
      if (host) host.innerHTML = '';
    };
  }, [cfg?.scriptUrl, cfg?.nativeScriptUrl, isPlus, dismissed]);

  // Sandboxed 728x90 high-CPM Adsterra Leaderboard Banner srcDoc
  const banner728Html = useMemo(() => {
    if (!cfg?.banner728Key) return '';
    const safeKey = String(cfg.banner728Key).replace(/[^a-zA-Z0-9_-]/g, '');
    const safeHost = String(cfg.banner728Host || 'www.highperformanceformat.com').replace(/[^a-zA-Z0-9.-]/g, '');
    if (!safeKey || !safeHost) return '';
    return `<!doctype html><html><body style="margin:0;padding:0;display:flex;justify-content:center;align-items:center;background:transparent;overflow:hidden;"><script>atOptions={'key':'${safeKey}','format':'iframe','height':90,'width':728,'params':{}};</script><script src="https://${safeHost}/${safeKey}/invoke.js"></script></body></html>`;
  }, [cfg?.banner728Key, cfg?.banner728Host]);

  if (!cfg?.enabled || isPlus || dismissed) return null;
  if (view === 'vm') return null;
  if (!cfg.nativeScriptUrl && !cfg.banner728Key && !cfg.iframeUrl && !cfg.scriptUrl && !cfg.sponsorText) return null;

  return (
    <div
      style={{
        margin: '16px auto 22px',
        width: 'min(960px, calc(100% - 32px))',
        padding: '12px 16px',
        borderRadius: 18,
        background: 'var(--card)',
        border: '1px solid var(--line)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <span className="badge" style={{ fontSize: 10.5 }}>Sponsored</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="ibtn"
            style={{ width: 26, height: 26 }}
            aria-label="Hide ad"
            onClick={() => setDismissed(true)}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {banner728Html && (
        <div style={{ width: '100%', overflowX: 'auto', display: 'flex', justifyContent: 'center' }}>
          <iframe
            srcDoc={banner728Html}
            title="Sponsored Leaderboard"
            style={{ border: 0, width: 728, maxWidth: '100%', height: 90, borderRadius: 10, background: 'transparent' }}
            loading="lazy"
          />
        </div>
      )}

      {cfg.nativeScriptUrl && cfg.nativeContainerId ? (
        <div ref={nativeHostRef} style={{ width: '100%', minHeight: 90 }}>
          <div id={cfg.nativeContainerId} />
        </div>
      ) : cfg.iframeUrl ? (
        <iframe
          src={cfg.iframeUrl}
          title="Sponsored"
          style={{ border: 0, height: 90, width: '100%', borderRadius: 10, background: 'transparent' }}
          loading="lazy"
        />
      ) : cfg.scriptUrl ? (
        <div ref={fallbackHostRef} style={{ width: '100%', minHeight: 50, overflow: 'hidden' }} />
      ) : cfg.sponsorText ? (
        <span style={{ fontSize: 12.5, color: 'var(--ink2)' }}>{cfg.sponsorText}</span>
      ) : null}
    </div>
  );
}
