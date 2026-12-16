import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Cloud, ExternalLink, Globe, Home, Lock,
  Maximize2, Plus, RotateCw, Search, Shield, ShieldCheck, X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { encodeWithEngine } from '../lib/proxy';

const SHORTCUTS = [
  { label: 'Google', url: 'https://www.google.com', icon: 'https://www.google.com/s2/favicons?domain=google.com&sz=64' },
  { label: 'YouTube', url: 'https://www.youtube.com', icon: 'https://www.google.com/s2/favicons?domain=youtube.com&sz=64' },
  { label: 'Discord', url: 'https://discord.com/app', icon: 'https://www.google.com/s2/favicons?domain=discord.com&sz=64' },
  { label: 'Spotify', url: 'https://open.spotify.com', icon: 'https://www.google.com/s2/favicons?domain=open.spotify.com&sz=64' },
  { label: 'GitHub', url: 'https://github.com', icon: 'https://www.google.com/s2/favicons?domain=github.com&sz=64' },
  { label: 'Instagram', url: 'https://www.instagram.com', icon: 'https://www.google.com/s2/favicons?domain=instagram.com&sz=64' },
  { label: 'TikTok', url: 'https://www.tiktok.com', icon: 'https://www.google.com/s2/favicons?domain=tiktok.com&sz=64' },
  { label: 'Wikipedia', url: 'https://en.wikipedia.org', icon: 'https://www.google.com/s2/favicons?domain=en.wikipedia.org&sz=64' }
];

const VPN_REGIONS = [
  { id: 'auto', label: 'US Edge' },
  { id: 'cf', label: 'CF Relay' },
  { id: 'eu', label: 'EU Relay' }
];

function ShortcutIcon({ src, label }) {
  const [err, setErr] = useState(false);
  if (err || !src) return <Globe size={20} style={{ color: 'var(--brand)' }} strokeWidth={1.5} />;
  return (
    <img
      src={src}
      alt={label}
      style={{ width: 22, height: 22, borderRadius: 4, objectFit: 'contain' }}
      onError={() => setErr(true)}
    />
  );
}

function normalizeInputToUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[^\s]+\.[^\s]{2,}/.test(s)) return 'https://' + s;
  return `https://duckduckgo.com/?q=${encodeURIComponent(s)}`;
}

export default function BrowserView() {
  const { proxyEngine, setProxyEngine, showToast } = useApp();
  const stageRef = useRef(null);
  const [tabs, setTabs] = useState([{ id: 1, title: 'New Tab', rawUrl: '', proxiedUrl: '', history: [], historyIdx: -1, reload: 0 }]);
  const [activeId, setActiveId] = useState(1);
  const [addr, setAddr] = useState('');
  const [ntpQuery, setNtpQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [vpnOn, setVpnOn] = useState(() => localStorage.getItem('async_vpn_on') === '1');
  const [vpnRegion, setVpnRegion] = useState(() => localStorage.getItem('async_vpn_region') || 'auto');

  const activeTab = tabs.find(t => t.id === activeId) || tabs[0];

  useEffect(() => {
    setAddr(activeTab?.rawUrl || '');
  }, [activeId, activeTab?.rawUrl]);

  useEffect(() => {
    try {
      localStorage.setItem('async_vpn_on', vpnOn ? '1' : '0');
      localStorage.setItem('async_vpn_region', vpnRegion);
    } catch {}
  }, [vpnOn, vpnRegion]);

  const navigateTab = async (input, opts = {}) => {
    const url = normalizeInputToUrl(input);
    if (!url) return;
    setLoading(true);
    let host = url;
    try { host = new URL(url).hostname.replace(/^www\./, ''); } catch {}
    const useVpn = opts.vpn !== undefined ? opts.vpn : vpnOn;
    const region = opts.region || vpnRegion;
    try {
      const proxied = await encodeWithEngine(url, opts.engine || proxyEngine, { vpn: useVpn, region });
      setTabs(prev => prev.map(t => {
        if (t.id !== activeTab.id) return t;
        const baseHist = t.historyIdx >= 0 ? t.history.slice(0, t.historyIdx + 1) : [];
        const nextHist = baseHist[baseHist.length - 1] === url ? baseHist : [...baseHist, url];
        return {
          ...t,
          rawUrl: url,
          proxiedUrl: proxied,
          title: host,
          history: nextHist,
          historyIdx: nextHist.length - 1
        };
      }));
      setAddr(url);
    } catch (err) {
      showToast(err.message || 'Could not initialize proxy engine');
    } finally {
      setLoading(false);
    }
  };

  const stepHistory = async (delta) => {
    const nextIdx = (activeTab?.historyIdx ?? -1) + delta;
    if (nextIdx < 0 || nextIdx >= (activeTab?.history?.length || 0)) return;
    const url = activeTab.history[nextIdx];
    if (!url) return;
    let host = url;
    try { host = new URL(url).hostname.replace(/^www\./, ''); } catch {}
    const proxied = await encodeWithEngine(url, proxyEngine, { vpn: vpnOn, region: vpnRegion });
    setTabs(prev => prev.map(t => (t.id === activeTab.id ? { ...t, rawUrl: url, proxiedUrl: proxied, title: host, historyIdx: nextIdx } : t)));
    setAddr(url);
  };

  useEffect(() => {
    if (window.__asyncPendingUrl) {
      const pending = window.__asyncPendingUrl;
      window.__asyncPendingUrl = '';
      navigateTab(pending);
    }
  });

  const addTab = () => {
    const id = Date.now();
    setTabs(prev => [...prev, { id, title: 'New Tab', rawUrl: '', proxiedUrl: '', history: [], historyIdx: -1, reload: 0 }]);
    setActiveId(id);
    setAddr('');
  };

  const closeTab = (id) => {
    if (tabs.length === 1) {
      setTabs([{ id: tabs[0].id, title: 'New Tab', rawUrl: '', proxiedUrl: '', history: [], historyIdx: -1, reload: 0 }]);
      setAddr('');
      return;
    }
    const next = tabs.filter(t => t.id !== id);
    setTabs(next);
    if (activeId === id) setActiveId(next[next.length - 1].id);
  };

  const toggleVpn = () => {
    const next = !vpnOn;
    setVpnOn(next);
    showToast(next ? `VPN Stealth Relay active (${VPN_REGIONS.find(r => r.id === vpnRegion)?.label || vpnRegion})` : 'VPN Relay off');
    if (activeTab?.rawUrl) {
      navigateTab(activeTab.rawUrl, { vpn: next, region: vpnRegion });
    }
  };

  const switchEngine = (eng) => {
    setProxyEngine(eng);
    showToast(`Engine: ${eng === 'vanilla' ? 'VanillaPXY' : eng === 'rammerhead' ? 'Rammerhead' : 'Scramjet'}`);
    if (activeTab?.rawUrl) {
      navigateTab(activeTab.rawUrl, { engine: eng });
    }
  };

  const isCrossOrigin = /^https?:\/\//i.test(activeTab?.proxiedUrl || '');

  return (
    <div ref={stageRef} className="workspace view-wrap">
      <div className="wb-tabs">
        {tabs.map(t => (
          <div
            key={t.id}
            className={`wb-tab${t.id === activeTab?.id ? ' on' : ''}`}
            onClick={() => setActiveId(t.id)}
          >
            <Globe size={13} strokeWidth={1.5} style={{ flexShrink: 0, color: t.id === activeTab?.id ? 'var(--brand)' : 'var(--ink3)' }} />
            <span className="wb-tab__t">{t.title}</span>
            <button
              type="button"
              className="wb-tab__x"
              onClick={e => { e.stopPropagation(); closeTab(t.id); }}
              aria-label="Close Tab"
            >
              <X size={12} />
            </button>
          </div>
        ))}
        <button type="button" className="ibtn" style={{ width: 28, height: 28, marginBottom: 4 }} onClick={addTab} title="New Tab">
          <Plus size={14} />
        </button>
      </div>

      <div className="wb-bar">
        <button
          type="button"
          className="ibtn"
          title="Home / New Tab"
          onClick={() => setTabs(prev => prev.map(t => (t.id === activeTab.id ? { ...t, rawUrl: '', proxiedUrl: '', title: 'New Tab' } : t)))}
        >
          <Home size={14} />
        </button>
        <button
          type="button"
          className="ibtn"
          title="Back"
          disabled={(activeTab?.historyIdx ?? 0) <= 0}
          onClick={() => stepHistory(-1)}
        >
          <ArrowLeft size={14} />
        </button>
        <button
          type="button"
          className="ibtn"
          title="Forward"
          disabled={(activeTab?.historyIdx ?? -1) >= (activeTab?.history?.length || 0) - 1}
          onClick={() => stepHistory(1)}
        >
          <ArrowRight size={14} />
        </button>
        <button
          type="button"
          className="ibtn"
          title="Reload"
          onClick={() => setTabs(prev => prev.map(t => (t.id === activeTab.id ? { ...t, reload: t.reload + 1 } : t)))}
        >
          <RotateCw size={14} />
        </button>

        <form className="wb-url" onSubmit={e => { e.preventDefault(); navigateTab(addr); }}>
          <Lock size={13} style={{ color: vpnOn ? 'var(--ok)' : 'var(--ink3)', flexShrink: 0 }} />
          <input
            type="text"
            placeholder="Search anything or enter URL..."
            value={addr}
            onChange={e => setAddr(e.target.value)}
          />
          <button type="submit" className="btn btn--brand btn--sm" style={{ height: 24 }}>
            {loading ? '...' : 'Go'}
          </button>
        </form>

        <button
          type="button"
          className={`btn btn--sm${vpnOn ? ' btn--brand' : ''}`}
          style={{ height: 30, gap: 5 }}
          onClick={toggleVpn}
          title="Toggle stealth header-scrubbed VPN relay"
        >
          {vpnOn ? <ShieldCheck size={13} /> : <Shield size={13} />}
          <span>VPN</span>
        </button>

        {vpnOn && (
          <div className="seg">
            {VPN_REGIONS.map(r => (
              <button
                key={r.id}
                type="button"
                className={vpnRegion === r.id ? 'on' : ''}
                onClick={() => {
                  setVpnRegion(r.id);
                  if (activeTab?.rawUrl) navigateTab(activeTab.rawUrl, { vpn: true, region: r.id });
                }}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}

        <div className="seg">
          <button
            type="button"
            className={proxyEngine === 'vanilla' ? 'on' : ''}
            onClick={() => switchEngine('vanilla')}
          >
            VanillaPXY
          </button>
          <button
            type="button"
            className={proxyEngine === 'rammerhead' ? 'on' : ''}
            onClick={() => switchEngine('rammerhead')}
          >
            Rammerhead
          </button>
          <button
            type="button"
            className={proxyEngine === 'scramjet' ? 'on' : ''}
            onClick={() => switchEngine('scramjet')}
          >
            Scramjet
          </button>
        </div>

        <button
          type="button"
          className="ibtn"
          title="Fullscreen"
          onClick={() => stageRef.current?.requestFullscreen?.().catch(() => {})}
        >
          <Maximize2 size={14} />
        </button>

        {activeTab?.proxiedUrl && (
          <button
            type="button"
            className="ibtn"
            title="Open in new tab"
            onClick={() => window.open(activeTab.proxiedUrl, '_blank', 'noopener')}
          >
            <ExternalLink size={14} />
          </button>
        )}
      </div>

      <div className="wb-stage">
        {activeTab?.proxiedUrl ? (
          isCrossOrigin ? (
            <iframe
              key={`xo-${activeTab.id}-${activeTab.reload}-${activeTab.proxiedUrl}`}
              ref={el => { if (el) el.credentialless = true; }}
              credentialless=""
              className="wb-frame"
              src={activeTab.proxiedUrl}
              title={activeTab.title}
              referrerPolicy="no-referrer"
              allowFullScreen
              allow="autoplay; fullscreen; clipboard-read; clipboard-write; encrypted-media; picture-in-picture"
            />
          ) : (
            <iframe
              key={`so-${activeTab.id}-${activeTab.reload}-${activeTab.proxiedUrl}`}
              className="wb-frame"
              src={activeTab.proxiedUrl}
              title={activeTab.title}
              referrerPolicy="no-referrer"
              allowFullScreen
              allow="autoplay; fullscreen; clipboard-read; clipboard-write; encrypted-media; picture-in-picture"
            />
          )
        ) : (
          <div className="wb-ntp">
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
              <Cloud size={38} style={{ color: 'var(--brand)', transform: 'translateY(1px)' }} strokeWidth={2} />
              <span className="brand-script" data-no-shield="1" style={{ fontSize: 36, lineHeight: 1.05 }}>async</span>
            </div>

            <form
              className="wb-url"
              style={{ width: 'min(540px, 100%)', height: 46, flex: 'none' }}
              onSubmit={e => { e.preventDefault(); navigateTab(ntpQuery); }}
            >
              <Search size={16} style={{ color: 'var(--ink3)' }} />
              <input
                type="text"
                placeholder="Search DuckDuckGo or enter any URL..."
                value={ntpQuery}
                onChange={e => setNtpQuery(e.target.value)}
              />
              <button type="submit" className="btn btn--brand btn--sm">
                Go <ArrowRight size={13} />
              </button>
            </form>

            <div className="wb-shortcuts">
              {SHORTCUTS.map(sc => (
                <button key={sc.url} type="button" className="wb-sc" onClick={() => navigateTab(sc.url)}>
                  <ShortcutIcon src={sc.icon} label={sc.label} />
                  <span>{sc.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
