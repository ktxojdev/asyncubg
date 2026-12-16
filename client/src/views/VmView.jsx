import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Cloud, Globe, Maximize2, Monitor, Play, RotateCw, Square, Terminal } from 'lucide-react';
import { api } from '../lib/api';

const VM_CATALOG = [
  {
    id: 'debian',
    name: 'Debian Linux',
    sub: 'x86 · Full Linux Container',
    desc: 'Full Linux terminal & dev tools in WebAssembly — run Python, Bash, Node, and GCC right in your browser.',
    recommended: true,
    kind: 'webvm',
    url: 'https://webvm.io/',
    Icon: Terminal
  },
  {
    id: 'hyperbeam',
    name: 'Hyperbeam',
    sub: 'Cloud · Managed Chromium VM',
    desc: 'Remote cloud Chromium browser streamed in HD via Hyperbeam with fast internet and zero local CPU load.',
    kind: 'hyperbeam',
    Icon: Cloud
  },
  {
    id: 'firefox',
    name: 'Firefox',
    sub: 'Gecko · Sandboxed Browser',
    desc: 'Isolated WebAssembly Firefox running locally inside your tab for private, sandboxed browsing.',
    kind: 'firefox',
    Icon: Globe
  },
  {
    id: 'kolibri',
    name: 'KolibriOS',
    sub: 'x86 · Fast Graphical OS',
    desc: 'Ultra-lightweight graphical desktop OS written in assembly with built-in apps and retro games.',
    kind: 'v86',
    os: 'kolibri',
    Icon: Monitor
  },
  {
    id: 'windows101',
    name: 'Windows 1.01',
    sub: 'x86 · Classic Desktop',
    desc: 'Original 1985 Microsoft Windows desktop featuring Paint, Clock, Calculator, and Reversi.',
    kind: 'v86',
    os: 'windows101',
    Icon: Monitor
  },
  {
    id: 'freedos',
    name: 'FreeDOS',
    sub: 'x86 · Classic DOS Shell',
    desc: 'Fast MS-DOS compatible command-line environment for retro utilities and classic scripts.',
    kind: 'v86',
    os: 'freedos',
    Icon: Terminal
  }
];

const INITIAL_FIREFOX_STATE = {
  phase: 'loading',
  progressPhase: 'Preparing Firefox WASM...',
  percent: '',
  fillWidth: '0%',
  status: 'Downloading runtime...',
  jspi: '',
  hasJspi: true,
  booted: false,
  ready: false,
  error: '',
  logs: ''
};

const INITIAL_HB_STATE = {
  status: 'idle',
  embedUrl: '',
  sessionId: '',
  error: ''
};

export default function VmView() {
  const frameRef = useRef(null);
  const [activeVm, setActiveVm] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [fxState, setFxState] = useState(INITIAL_FIREFOX_STATE);
  const [hbState, setHbState] = useState(INITIAL_HB_STATE);

  useEffect(() => {
    const onMessage = (ev) => {
      const d = ev.data;
      if (!d || d.type !== 'async-vm') return;
      if (d.event === 'state') {
        setFxState(prev => ({
          ...prev,
          phase: d.phase || prev.phase,
          progressPhase: d.progressPhase || prev.progressPhase,
          percent: d.percent ?? prev.percent,
          fillWidth: d.fillWidth || prev.fillWidth,
          status: d.status || prev.status,
          jspi: d.jspi ?? prev.jspi,
          hasJspi: typeof d.hasJspi === 'boolean' ? d.hasJspi : prev.hasJspi,
          booted: Boolean(d.booted),
          ready: Boolean(d.ready)
        }));
      } else if (d.event === 'log') {
        setFxState(prev => ({ ...prev, logs: d.text || prev.logs }));
      } else if (d.event === 'error') {
        setFxState(prev => ({ ...prev, error: d.message || 'VM failed to boot' }));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const startHyperbeam = async (forceNew = false) => {
    setHbState({ status: 'loading', embedUrl: '', sessionId: '', error: '' });
    try {
      const res = await api('/api/vms/hyperbeam/launch', {
        method: 'POST',
        body: { startUrl: 'https://www.google.com', forceNew }
      });
      const embedUrl = res.url || res.embed_url || '';
      if (!embedUrl) throw new Error('Hyperbeam did not return an embed URL.');
      setHbState({
        status: 'ready',
        embedUrl,
        sessionId: res.session_id || '',
        error: ''
      });
      setReloadKey(k => k + 1);
    } catch (err) {
      setHbState({
        status: 'error',
        embedUrl: '',
        sessionId: '',
        error: err.message || 'Hyperbeam failed to launch cloud VM'
      });
    }
  };

  const launchVm = (vm) => {
    setFxState(INITIAL_FIREFOX_STATE);
    setHbState(INITIAL_HB_STATE);
    setActiveVm(vm);
    setReloadKey(k => k + 1);
    if (vm.kind === 'hyperbeam') {
      startHyperbeam(false);
    }
  };

  const stopVm = () => {
    if (activeVm?.kind === 'hyperbeam' && hbState.sessionId) {
      api(`/api/vms/hyperbeam/${encodeURIComponent(hbState.sessionId)}`, { method: 'DELETE' }).catch(() => {});
    }
    setActiveVm(null);
    setHbState(INITIAL_HB_STATE);
  };

  const reloadVm = () => {
    if (activeVm?.kind === 'hyperbeam') {
      startHyperbeam(true);
      return;
    }
    setFxState(INITIAL_FIREFOX_STATE);
    setReloadKey(k => k + 1);
  };

  const forceFirefoxLaunch = () => {
    try {
      frameRef.current?.contentWindow?.postMessage({ type: 'async-vm-cmd', cmd: 'launch' }, '*');
    } catch {}
  };

  if (activeVm) {
    const isFx = activeVm.kind === 'firefox';
    const isWebVm = activeVm.kind === 'webvm';
    const isHb = activeVm.kind === 'hyperbeam';
    const frameSrc = isHb
      ? hbState.embedUrl
      : isFx
      ? '/firefox-vm/index.html'
      : isWebVm
      ? activeVm.url
      : `/v86-vm/index.html?os=${encodeURIComponent(activeVm.os || 'freedos')}`;

    const badgeText = isHb
      ? (hbState.status === 'error' ? 'Error' : hbState.status === 'ready' ? 'Running' : 'Launching')
      : !isFx
      ? 'Running'
      : fxState.error
      ? 'Error'
      : fxState.hasJspi === false
      ? 'JSPI Required'
      : fxState.booted
      ? 'Running'
      : 'Booting';

    return (
      <div className="workspace view-wrap">
        <div style={{ padding: '8px 14px', background: 'var(--sidebar)', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" className="btn btn--sm" onClick={stopVm}>
              <ArrowLeft size={14} /> All VMs
            </button>
            <strong style={{ fontSize: 13.5 }}>{activeVm.name}</strong>
            <span className="badge">{badgeText}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="ibtn" title="Reload VM" onClick={reloadVm}>
              <RotateCw size={15} />
            </button>
            <button type="button" className="btn btn--sm" onClick={stopVm}>
              <Square size={12} fill="currentColor" /> Stop
            </button>
            <button type="button" className="ibtn" title="Fullscreen" onClick={() => document.getElementById('vmStageBox')?.requestFullscreen?.().catch(() => {})}>
              <Maximize2 size={15} />
            </button>
          </div>
        </div>

        <div id="vmStageBox" style={{ flex: 1, position: 'relative', background: '#050810' }}>
          {isHb ? (
            hbState.status === 'ready' && frameSrc ? (
              <iframe
                key={`hb-${reloadKey}-${frameSrc}`}
                ref={el => { frameRef.current = el; if (el) el.credentialless = true; }}
                credentialless=""
                src={frameSrc}
                title={activeVm.name}
                style={{ width: '100%', height: '100%', border: 0 }}
                allow="autoplay; fullscreen; clipboard-read; clipboard-write; microphone"
              />
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
                <div className="card" style={{ width: 'min(440px, 100%)', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                  <Cloud size={26} style={{ color: hbState.status === 'error' ? 'var(--danger)' : 'var(--brand)' }} />
                  <strong style={{ fontSize: 15 }}>
                    {hbState.status === 'error' ? 'Hyperbeam could not start' : 'Spinning up Hyperbeam Cloud VM...'}
                  </strong>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--ink2)' }}>
                    {hbState.status === 'error' ? hbState.error : 'Allocating remote Chromium container...'}
                  </p>
                  {hbState.status === 'error' && (
                    <button type="button" className="btn btn--brand btn--sm" onClick={() => startHyperbeam(true)}>
                      <RotateCw size={13} /> Retry
                    </button>
                  )}
                </div>
              </div>
            )
          ) : isWebVm ? (
            <iframe
              key={reloadKey}
              ref={el => { frameRef.current = el; if (el) el.credentialless = true; }}
              credentialless=""
              src={frameSrc}
              title={activeVm.name}
              style={{ width: '100%', height: '100%', border: 0 }}
              allow="autoplay; fullscreen; clipboard-read; clipboard-write"
            />
          ) : (
            <iframe
              key={reloadKey}
              ref={frameRef}
              src={frameSrc}
              title={activeVm.name}
              style={{ width: '100%', height: '100%', border: 0 }}
              allow="autoplay; fullscreen; clipboard-read; clipboard-write; cross-origin-isolated"
            />
          )}

          {isFx && !fxState.booted && (
            <div style={{ position: 'absolute', inset: 0, background: 'rgba(8, 12, 20, 0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 10 }}>
              <div className="card" style={{ width: 'min(480px, 100%)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <strong style={{ fontSize: 15 }}>{fxState.progressPhase || 'Preparing Firefox WASM...'}</strong>
                  {fxState.percent && <span className="badge">{fxState.percent}</span>}
                </div>
                <div style={{ height: 6, borderRadius: 99, background: 'var(--bg-active)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: fxState.fillWidth || (fxState.ready ? '100%' : '18%'), background: 'var(--brand)', transition: 'width 200ms var(--ease)' }} />
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ink2)' }}>{fxState.status}</div>

                {(fxState.hasJspi === false || fxState.jspi || fxState.error) && (
                  <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.35)', color: 'var(--warn)', fontSize: 12.5, lineHeight: 1.5, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                    <div>
                      {fxState.error || fxState.jspi || 'WebAssembly JSPI (WebAssembly.Suspending) is required for Firefox WASM. Enable chrome://flags/#enable-experimental-webassembly-jspi to run.'}
                    </div>
                  </div>
                )}

                {fxState.logs && (
                  <details>
                    <summary style={{ fontSize: 12, color: 'var(--ink3)', cursor: 'pointer' }}>Console Output</summary>
                    <pre style={{ marginTop: 8, padding: 10, maxHeight: 140, overflow: 'auto', borderRadius: 8, background: '#111', border: '1px solid var(--line)', fontSize: 11, color: 'var(--ink2)', whiteSpace: 'pre-wrap' }}>
                      {fxState.logs}
                    </pre>
                  </details>
                )}

                {fxState.ready && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button type="button" className="btn btn--brand btn--sm" onClick={forceFirefoxLaunch}>
                      <Play size={13} /> Force Launch
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="page page--wide view-wrap">
      <div className="page-head">
        <div>
          <h1 className="serif">Archives</h1>
          <p>Boot real operating systems and sandboxed runtimes right inside your browser.</p>
        </div>
      </div>

      <div className="vm-grid">
        {VM_CATALOG.map(vm => {
          const Icon = vm.Icon;
          return (
            <button
              key={vm.id}
              type="button"
              className={`vm-card${vm.recommended ? ' vm-card--recommended' : ''}`}
              onClick={() => launchVm(vm)}
            >
              <div className="vm-card__icon">
                <Icon size={18} strokeWidth={1.6} />
              </div>
              <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 14.5, fontWeight: 600 }}>{vm.name}</span>
                  {vm.recommended && (
                    <span className="vm-rec-badge">Recommended</span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink3)', marginTop: 2 }}>{vm.sub}</div>
                <div style={{ fontSize: 12.5, color: 'var(--ink2)', marginTop: 6, lineHeight: 1.45 }}>{vm.desc}</div>
              </div>
              <Play size={15} style={{ color: vm.recommended ? 'var(--brand)' : 'var(--ink3)', flexShrink: 0 }} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
