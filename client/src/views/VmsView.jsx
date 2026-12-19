import { useState } from 'react';
import { ExternalLink, Monitor, Power, RefreshCw } from 'lucide-react';
import { apiUrl } from '../lib/api';

// Our own Firefox-in-WASM VM, served by this site's Node server at /firefox-vm/.
// It boots as soon as the page opens — no sign-in, no cloud VM session, no third-party embed.
const VM_PATH = '/firefox-vm/index.html';

export default function VmsView() {
  const [open, setOpen] = useState(true);
  const [runId, setRunId] = useState(1);
  const vmUrl = apiUrl(VM_PATH);

  const restart = () => setRunId(id => id + 1);

  return (
    <div className="page page--wide view-wrap social-vm-page">
      <div className="page-head">
        <div><h1 className="serif">VMs</h1><p>Firefox, compiled to WebAssembly and running in your browser</p></div>
        {open && (
          <div className="page-head__actions">
            <button type="button" className="btn" onClick={restart}><RefreshCw size={14} /> Restart</button>
            <button type="button" className="btn" onClick={() => setOpen(false)}><Power size={14} /> Close</button>
          </div>
        )}
      </div>

      {open ? (
        <div className="social-vm-frame-wrap">
          <div className="social-vm-toolbar">
            <span><i /> Firefox in WebAssembly</span>
            <em className="social-vm-toolbar__note" title="Runs entirely in this browser tab; the first boot downloads ~50 MB of engine files (cached afterwards).">WASM</em>
            <a href={vmUrl} target="_blank" rel="noopener noreferrer">Open separately <ExternalLink size={13} /></a>
          </div>
          <iframe
            key={runId}
            className="social-vm-frame"
            src={vmUrl}
            title="Async Firefox VM"
            allow="autoplay; fullscreen; clipboard-read; clipboard-write; gamepad; microphone; camera; pointer-lock"
            allowFullScreen
          />
        </div>
      ) : (
        <div className="social-vm-frame-wrap">
          <div className="social-vm-toolbar"><span><i /> Session ended</span></div>
          <div className="social-vm-loading">
            <div className="social-vm-icon"><Monitor size={25} /></div>
            <p>Boot Firefox in WebAssembly.</p>
            <button type="button" className="btn btn--brand" onClick={() => { setRunId(id => id + 1); setOpen(true); }}>Start VM</button>
          </div>
        </div>
      )}
    </div>
  );
}
