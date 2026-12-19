import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function InstallPromptModal() {
  const { showInstallModal, installPrompt, triggerInstall, dismissInstall, showToast } = useApp();
  const [hint, setHint] = useState('');

  if (!showInstallModal) return null;

  const handleInstall = async () => {
    const ok = await triggerInstall();
    if (!ok) {
      setHint('In Chrome/Edge, click the Install icon in the address bar (top right), or open browser menu → Install Async.');
      showToast('Use your browser address bar Install icon if prompt is blocked.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={dismissInstall}>
      <div className="modal-box" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Install App">
        <button type="button" className="ibtn" style={{ position: 'absolute', top: 14, right: 14 }} onClick={dismissInstall} aria-label="Close">
          <X size={16} />
        </button>

        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
          <div style={{ width: 46, height: 46, borderRadius: 12, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            <Download size={22} />
          </div>
          <h2 className="serif" style={{ fontSize: 26, margin: 0 }}>Install Async as an App?</h2>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink2)' }}>
            Run Async in its own clean standalone window with faster launch and zero browser clutter.
          </p>

          {hint && (
            <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--line)', fontSize: 12.5, color: 'var(--ink2)', textAlign: 'left' }}>
              {hint}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, width: '100%', marginTop: 6 }}>
            <button type="button" className="btn" style={{ flex: 1 }} onClick={dismissInstall}>
              Not now
            </button>
            <button type="button" className="btn btn--brand" style={{ flex: 1 }} onClick={handleInstall}>
              <Download size={15} /> {installPrompt ? 'Install App' : 'Install Now'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
