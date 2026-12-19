/**
 * Midnight - Virtual Workspaces
 */

const vmsPage = {
  state: 'idle', // 'idle' | 'live'
  embedUrl: '/firefox-vm/index.html',

  init() {
    this.renderStarting('Open the VM tab to boot Firefox in WebAssembly.');
  },

  onTabActivated() {
    if (this.state !== 'live') {
      this.renderLive(this.embedUrl);
    }
  },

  renderStarting(text) {
    const root = document.getElementById('view-vms');
    if (!root) return;
    this.statusText = text || 'Starting virtual machine...';

    root.innerHTML = `
      <div class="vms-page">
        <div class="vms-status">
          <div class="vms-status-art">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <rect width="20" height="14" x="2" y="3" rx="2"/>
              <line x1="8" x2="16" y1="21" y2="21"/>
              <line x1="12" x2="12" y1="17" y2="21"/>
            </svg>
          </div>
          <div class="vms-status-name">Virtual machine</div>
          <div class="vms-status-line">
            <div class="vms-spinner"></div>
            <span class="vms-status-text" id="vms-status-text">${this.escapeHtml(this.statusText)}</span>
          </div>
        </div>
      </div>
    `;
  },

  renderLive(url) {
    this.state = 'live';
    this.embedUrl = url;
    const root = document.getElementById('view-vms');
    if (!root) return;

    root.innerHTML = `
      <div class="vms-page-live">
        <iframe
          id="vms-live-frame"
          class="vms-frame"
          src="${this.escapeHtml(url)}"
          allow="autoplay; fullscreen; clipboard-read; clipboard-write; encrypted-media; gamepad; microphone; camera; pointer-lock; midi"
          allowfullscreen
        ></iframe>
      </div>
    `;
  },

  renderEnded(reason) {
    this.state = 'ended';
    const root = document.getElementById('view-vms');
    if (!root) return;

    root.innerHTML = `
      <div class="vms-page">
        <div class="vms-status vms-status-failed">
          <div class="vms-status-art">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <rect width="20" height="14" x="2" y="3" rx="2"/>
              <line x1="8" x2="16" y1="21" y2="21"/>
              <line x1="12" x2="12" y1="17" y2="21"/>
            </svg>
          </div>
          <div class="vms-status-name">Session ended</div>
          <div class="vms-status-error">${this.escapeHtml(reason || 'Your virtual machine session has ended.')}</div>
          <button type="button" class="vms-retry-btn" onclick="vmsPage.startHyperbeamVm()">Start a new VM</button>
        </div>
      </div>
    `;
  },

  renderError(msg) {
    this.state = 'failed';
    const root = document.getElementById('view-vms');
    if (!root) return;

    root.innerHTML = `
      <div class="vms-page">
        <div class="vms-status vms-status-failed">
          <div class="vms-status-art vms-status-art-failed">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" x2="12" y1="8" y2="12"/>
              <line x1="12" x2="12.01" y1="16" y2="16"/>
            </svg>
          </div>
          <div class="vms-status-name">Couldn't start VM</div>
          <div class="vms-status-error">${this.escapeHtml(msg || 'Failed to launch Hyperbeam cloud VM.')}</div>
          <button type="button" class="vms-retry-btn" onclick="vmsPage.startHyperbeamVm()">Try again</button>
        </div>
      </div>
    `;
  },

  async startHyperbeamVm() {
    this.state = 'starting';
    this.renderStarting('Starting virtual machine...');

    try {
      const res = await fetch('/api/vms/hyperbeam/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          start_url: 'https://www.google.com',
          tag: 'midnight-shared-vm'
        })
      });

      const data = await res.json().catch(() => ({}));
      const liveUrl = data.embed_url || data.url;

      if (!res.ok || !liveUrl) {
        this.renderError(data.error || `Server error (${res.status})`);
        return;
      }

      this.sessionId = data.session_id || null;
      this.renderLive(liveUrl);
    } catch (err) {
      this.renderError(err.message || 'Network error while starting Hyperbeam VM');
    }
  },

  async terminateVm() {
    try {
      if (this.sessionId) {
        await fetch(`/api/vms/hyperbeam/${encodeURIComponent(this.sessionId)}`, {
          method: 'DELETE'
        }).catch(() => {});
      } else {
        await fetch('/api/vms', { method: 'DELETE' }).catch(() => {});
      }
    } catch (e) {}

    this.sessionId = null;
    this.embedUrl = null;
    this.renderEnded('You deleted this virtual machine.');
  },

  escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
};

window.vmsPage = vmsPage;
