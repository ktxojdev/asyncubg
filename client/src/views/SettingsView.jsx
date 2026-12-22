import { Check, Snowflake, Sparkles } from 'lucide-react';
import { CLOAK_PRESETS, openCloakedTab } from '../lib/api';
import { THEME_VARIANTS } from '../lib/themes';
import { useApp } from '../context/AppContext';

export default function SettingsView() {
  const {
    theme, setTheme,
    themeVariant, setThemeVariant,
    navMode, setNavMode,
    cloakId, setCloakId,
    panicKey, setPanicKey,
    domShield, setDomShield,
    crossSiteNotifs, setCrossSiteNotifs,
    setShowInstallModal,
    favorites, showToast
  } = useApp();

  const toggleCrossSite = async (checked) => {
    setCrossSiteNotifs(checked);
    if (checked && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') showToast('Browser notifications enabled');
      } catch {}
    } else {
      showToast(checked ? 'Notifications enabled' : 'Notifications muted');
    }
  };

  const resetAll = () => {
    try { localStorage.clear(); } catch {}
    showToast('Local data cleared.');
    window.location.reload();
  };

  return (
    <div className="page view-wrap">
      <div className="page-head">
        <div>
          <h1 className="serif">Settings</h1>
          <p>Tab disguise, appearance, privacy shield, panic key, and saved data.</p>
        </div>
      </div>

      <div className="grid-2">
        <div className="card span-2" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <h2 style={{ fontSize: 16, margin: 0 }}>Tab Disguise</h2>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ink2)' }}>Changes the browser tab title and favicon immediately.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 8 }}>
            {Object.values(CLOAK_PRESETS).map(preset => (
              <button
                key={preset.id}
                type="button"
                className="btn"
                style={{
                  justifyContent: 'flex-start',
                  background: cloakId === preset.id ? 'var(--brand-soft)' : 'var(--bg)',
                  borderColor: cloakId === preset.id ? 'var(--brand-border)' : 'var(--line)'
                }}
                onClick={() => { setCloakId(preset.id); showToast(`Tab disguised as ${preset.label}`); }}
              >
                <img src={preset.icon} alt="" style={{ width: 16, height: 16, borderRadius: 3 }} />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="card span-2" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <h2 style={{ fontSize: 16, margin: 0 }}>Themes &amp; Gradients</h2>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ink2)' }}>
              Every theme keeps the clean rounded Async layout and layers an animated ReactBits Aurora gradient, ambient effect, and accent palette on top.
            </p>
          </div>
          <div className="theme-grid">
            {THEME_VARIANTS.map(variant => {
              const active = themeVariant === variant.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  className={`theme-swatch${active ? ' on' : ''}`}
                  onClick={() => {
                    setThemeVariant(variant.id);
                    showToast(`${variant.name} theme applied`);
                  }}
                >
                  <div className="theme-swatch__preview" style={{ background: variant.preview }}>
                    {variant.tag && (
                      <span className="theme-swatch__tag">
                        {variant.snowfall ? <Snowflake size={11} /> : <Sparkles size={11} />} {variant.tag}
                      </span>
                    )}
                    {active && (
                      <span className="theme-swatch__check" aria-hidden="true">
                        <Check size={12} />
                      </span>
                    )}
                  </div>
                  <div className="theme-swatch__meta">
                    <strong>{variant.name}</strong>
                    <span>{variant.desc}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ fontSize: 16, margin: 0 }}>Appearance &amp; Navigation</h2>
          <div className="tog-row" style={{ borderTop: 0 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ display: 'block', fontSize: 13.5 }}>Light Mode</strong>
              <span style={{ fontSize: 12, color: 'var(--ink2)' }}>Bright ivory surface with light blue accents</span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={theme === 'light'}
              onChange={e => setTheme(e.target.checked ? 'light' : 'dark')}
            />
          </div>
          <div className="tog-row">
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ display: 'block', fontSize: 13.5 }}>Navigation Layout</strong>
              <span style={{ fontSize: 12, color: 'var(--ink2)' }}>Top navbar or left sidebar</span>
            </div>
            <div className="seg">
              <button type="button" className={navMode === 'top' ? 'on' : ''} onClick={() => setNavMode('top')}>Top</button>
              <button type="button" className={navMode === 'sidebar' ? 'on' : ''} onClick={() => setNavMode('sidebar')}>Sidebar</button>
            </div>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ fontSize: 16, margin: 0 }}>Privacy &amp; Notifications</h2>
          <div className="tog-row" style={{ borderTop: 0 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ display: 'block', fontSize: 13.5 }}>DOM Text Shield</strong>
              <span style={{ fontSize: 12, color: 'var(--ink2)' }}>Scrambles text nodes in DevTools Inspector while keeping visuals normal</span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={domShield}
              onChange={e => setDomShield(e.target.checked)}
            />
          </div>
          <div className="tog-row">
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ display: 'block', fontSize: 13.5 }}>Cross-Site Bottom-Right Alerts</strong>
              <span style={{ fontSize: 12, color: 'var(--ink2)' }}>Slide-in updates at bottom-right &amp; background alerts</span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={crossSiteNotifs}
              onChange={e => toggleCrossSite(e.target.checked)}
            />
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 16, margin: 0 }}>Panic Key</h2>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 5 }}>Panic Key (jumps to Khan Academy)</label>
            <input
              className="input"
              maxLength={12}
              value={panicKey}
              onChange={e => setPanicKey(e.target.value)}
              placeholder="e.g. ` or Escape"
            />
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ fontSize: 16, margin: 0 }}>App &amp; Cloaking</h2>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--ink2)' }}>Install Async as a standalone app or launch inside about:blank.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn--brand" onClick={() => setShowInstallModal(true)}>
              Install as App
            </button>
            <button type="button" className="btn" onClick={() => openCloakedTab()}>
              Launch Cloaked Tab
            </button>
            <button type="button" className="btn btn--danger" onClick={resetAll}>
              Reset Local Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
