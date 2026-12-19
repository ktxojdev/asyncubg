/**
 * Async AI Workspace Module
 * Features Fast / Thinking / Pro tiers backed by real OpenRouter models,
 * honest underlying model attribution, full Markdown tables, and collapsible thought traces.
 */
(function () {
  const CHATS_KEY = 'async_ai_chats';
  const ACTIVE_KEY = 'async_ai_active_chat';

  const FALLBACK_TIERS = [
    {
      id: 'fast',
      tier: 'Fast',
      name: 'Fast',
      modelId: 'google/gemma-4-26b-a4b-it:free',
      modelLabel: 'Gemma 4 26B',
      description: 'Low-latency everyday responses',
      thinking: false
    },
    {
      id: 'thinking',
      tier: 'Thinking',
      name: 'Thinking',
      modelId: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
      modelLabel: 'Nemotron 3 Nano Reasoning',
      description: 'Step-by-step reasoning for code & math',
      thinking: true
    },
    {
      id: 'pro',
      tier: 'Pro',
      name: 'Pro',
      modelId: 'google/gemma-4-31b-it:free',
      modelLabel: 'Gemma 4 31B',
      description: 'Flagship dense model for complex tasks',
      thinking: false
    }
  ];

  const ICONS = {
    plus: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14"/><path d="M5 12h14"/></svg>',
    trash: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>',
    side: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/></svg>',
    img: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>',
    send: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
    spark: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>',
    chat: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>',
    copy: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>'
  };

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function isValidTier(id) {
    return id === 'fast' || id === 'thinking' || id === 'pro';
  }

  const AsyncAI = {
    initialized: false,
    tiers: FALLBACK_TIERS,
    currentTier: 'fast',
    activeModelLabel: FALLBACK_TIERS[0].modelLabel,
    chats: [],
    currentChatId: null,
    messages: [],
    attachedImage: null,
    isGenerating: false,

    getTierObj(tierId) {
      return this.tiers.find(t => t.id === (tierId || this.currentTier)) || this.tiers[0];
    },

    async activate() {
      if (!this.initialized) {
        this.initialized = true;
        this.loadChats();
        this.renderShell();
        await this.fetchModels();
      }
      this.renderSidebar();
      this.renderMessages();
    },

    async fetchModels() {
      try {
        const res = await fetch('/api/ai/models');
        const data = await res.json();
        const list = Array.isArray(data.models) ? data.models : (Array.isArray(data.tiers) ? data.tiers : []);
        if (list.length) {
          const validTiers = list.filter(m => isValidTier(m.id));
          if (validTiers.length) {
            this.tiers = validTiers;
            this.activeModelLabel = this.getTierObj(this.currentTier).modelLabel;
            this.updateTierUi();
            this.thinkingLevel = localStorage.getItem('async_ai_think') || 'off';
      document.querySelectorAll('#aiThinkSeg [data-think]').forEach(x => x.classList.toggle('on', x.dataset.think === this.thinkingLevel));
      document.getElementById('aiThinkSeg')?.addEventListener('click', e => {
        const b = e.target.closest('[data-think]');
        if (!b) return;
        this.thinkingLevel = b.dataset.think;
        localStorage.setItem('async_ai_think', this.thinkingLevel);
        document.querySelectorAll('#aiThinkSeg [data-think]').forEach(x => x.classList.toggle('on', x.dataset.think === this.thinkingLevel));
      });
      this.fetchUsage();
      this.renderUsageCard();
          }
        }
      } catch {}
    },

    loadChats() {
      try {
        const raw = localStorage.getItem(CHATS_KEY) || localStorage.getItem('midnight_ai_chats');
        this.chats = raw ? (JSON.parse(raw) || []) : [];
        const activeId = localStorage.getItem(ACTIVE_KEY);
        const active = this.chats.find(c => c.id === activeId) || this.chats[0];
        if (active) {
          this.currentChatId = active.id;
          this.messages = active.messages || [];
          this.currentTier = isValidTier(active.model) ? active.model : 'fast';
          this.activeModelLabel = this.getTierObj(this.currentTier).modelLabel;
        }
      } catch {
        this.chats = [];
        this.messages = [];
        this.currentTier = 'fast';
      }
    },

    saveChats() {
      try {
        localStorage.setItem(CHATS_KEY, JSON.stringify(this.chats));
        if (this.currentChatId) localStorage.setItem(ACTIVE_KEY, this.currentChatId);
      } catch {}
    },

    updateTierUi() {
      const box = document.getElementById('aiTiers');
      if (box) {
        box.querySelectorAll('.ai-tier').forEach(b => b.classList.toggle('on', b.dataset.tier === this.currentTier));
      }
      const tag = document.getElementById('aiModelBadge');
      if (tag) {
        const tierObj = this.getTierObj(this.currentTier);
        const label = this.activeModelLabel || tierObj.modelLabel;
        tag.innerHTML = `<i></i><span>${esc(label)}</span>`;
        tag.title = `${tierObj.name} · ${tierObj.description} (${label})`;
      }
      this.thinkingLevel = localStorage.getItem('async_ai_think') || 'off';
      document.querySelectorAll('#aiThinkSeg [data-think]').forEach(x => x.classList.toggle('on', x.dataset.think === this.thinkingLevel));
      document.getElementById('aiThinkSeg')?.addEventListener('click', e => {
        const b = e.target.closest('[data-think]');
        if (!b) return;
        this.thinkingLevel = b.dataset.think;
        localStorage.setItem('async_ai_think', this.thinkingLevel);
        document.querySelectorAll('#aiThinkSeg [data-think]').forEach(x => x.classList.toggle('on', x.dataset.think === this.thinkingLevel));
      });
      this.fetchUsage();
      this.renderUsageCard();
    },

    getAuthHeader() {
      const tok = localStorage.getItem('async_chat_token') || '';
      return tok ? { Authorization: `Bearer ${tok}` } : {};
    },

    async fetchUsage() {
      try {
        const res = await fetch('/api/ai/usage', { headers: this.getAuthHeader() });
        if (res.ok) {
          const d = await res.json();
          this.serverUsage = { used: Number(d.used) || 0, limit: Number(d.limit) || 50, tier: d.tier || 'free' };
          this.thinkingLevel = localStorage.getItem('async_ai_think') || 'off';
      document.querySelectorAll('#aiThinkSeg [data-think]').forEach(x => x.classList.toggle('on', x.dataset.think === this.thinkingLevel));
      document.getElementById('aiThinkSeg')?.addEventListener('click', e => {
        const b = e.target.closest('[data-think]');
        if (!b) return;
        this.thinkingLevel = b.dataset.think;
        localStorage.setItem('async_ai_think', this.thinkingLevel);
        document.querySelectorAll('#aiThinkSeg [data-think]').forEach(x => x.classList.toggle('on', x.dataset.think === this.thinkingLevel));
      });
      this.fetchUsage();
      this.renderUsageCard();
        }
      } catch {}
    },

    getUsageStats() {
      const todayKey = new Date().toISOString().slice(0, 10);
      let st = { date: todayKey, used: 0, limit: 50, tier: 'free' };
      if (this.serverUsage) {
        st.used = this.serverUsage.used;
        st.limit = this.serverUsage.limit;
        st.tier = this.serverUsage.tier;
      } else {
        try {
          const raw = JSON.parse(localStorage.getItem('async_ai_usage') || 'null');
          if (raw && raw.date === todayKey) st.used = Number(raw.used) || 0;
        } catch {}
      }
      const now = new Date();
      const nextReset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
      const diffMin = Math.max(1, Math.round((nextReset - now.getTime()) / 60000));
      const h = Math.floor(diffMin / 60);
      const m = diffMin % 60;
      st.resetText = h > 0 ? `${h}h ${m}m` : `${m}m`;
      return st;
    },

    bumpUsage() {
      const st = this.getUsageStats();
      st.used += 1;
      if (this.serverUsage) this.serverUsage.used = st.used;
      try { localStorage.setItem('async_ai_usage', JSON.stringify({ date: st.date, used: st.used })); } catch {}
      this.thinkingLevel = localStorage.getItem('async_ai_think') || 'off';
      document.querySelectorAll('#aiThinkSeg [data-think]').forEach(x => x.classList.toggle('on', x.dataset.think === this.thinkingLevel));
      document.getElementById('aiThinkSeg')?.addEventListener('click', e => {
        const b = e.target.closest('[data-think]');
        if (!b) return;
        this.thinkingLevel = b.dataset.think;
        localStorage.setItem('async_ai_think', this.thinkingLevel);
        document.querySelectorAll('#aiThinkSeg [data-think]').forEach(x => x.classList.toggle('on', x.dataset.think === this.thinkingLevel));
      });
      this.fetchUsage();
      this.renderUsageCard();
    },

    renderUsageCard() {
      const el = document.getElementById('aiUsageCard');
      if (!el) return;
      const st = this.getUsageStats();
      const tierObj = this.getTierObj(this.currentTier);
      const pct = Math.min(100, Math.round((st.used / st.limit) * 100));
      el.innerHTML = `
        <div class="ai-usage__row"><b style="color:#fff;">AI Usage &amp; Quota</b><span>${st.used} / ${st.limit}</span></div>
        <div class="ai-usage__bar"><i style="width:${pct}%"></i></div>
        <div class="ai-usage__row"><span>Plan</span><span style="color:#7dd3fc;">${st.tier === 'plus' ? 'Async+ (1,500/day)' : 'Free · Reset in ' + st.resetText}</span></div>
        <div class="ai-usage__row"><span>Active Tier</span><span style="color:#fff;">${esc(tierObj.name)} · ${esc(tierObj.modelLabel)}</span></div>
        ${st.tier !== 'plus' ? '<button class="ai-plus-up" id="aiUpgradePlusBtn" type="button">Upgrade to Async+ (1,500/day)</button>' : ''}
      `;
      document.getElementById('aiUpgradePlusBtn')?.addEventListener('click', () => {
        if (typeof window.goView === 'function') {
          window.goView('plus');
        } else {
          const m = document.getElementById('asyncPlusModal');
          if (m) m.hidden = false;
        }
      });
    },

    setTier(tierId) {
      if (!isValidTier(tierId)) return;
      this.currentTier = tierId;
      this.activeModelLabel = this.getTierObj(tierId).modelLabel;
      const active = this.chats.find(c => c.id === this.currentChatId);
      if (active) active.model = tierId;
      this.saveChats();
      this.updateTierUi();
    },

    renderShell() {
      const root = document.getElementById('aiRoot');
      if (!root) return;
      const tierObj = this.getTierObj(this.currentTier);
      root.innerHTML = `
        <aside class="ai-side" id="aiSide">
          <button class="btn btn--solid btn--sm" id="aiNewBtn" type="button" style="width:100%;">
            ${ICONS.plus}
            <span>New Chat</span>
          </button>
          <div class="ai-chats" id="aiChatsList"></div>
          <div class="ai-usage" id="aiUsageCard"></div>
        </aside>
        <div class="ai-main">
          <div class="ai-top">
            <div class="ai-top__l">
              <button class="ibtn" id="aiSideToggle" type="button" aria-label="Toggle History" title="Toggle History">${ICONS.side}</button>
              <div class="ai-mode-seg" id="aiModeSwitch" role="tablist" aria-label="AI Mode">
                <button class="ai-mode-btn on" type="button" data-mode="chat"><i class="fa-regular fa-comment"></i> Chat</button>
                <button class="ai-mode-btn" type="button" data-mode="work"><i class="fa-solid fa-layer-group"></i> Work</button>
              </div>
              <div class="ai-tiers" id="aiTiers" role="tablist" aria-label="AI Tier">
                ${this.tiers.map(t => `<button class="ai-tier${t.id === this.currentTier ? ' on' : ''}" type="button" data-tier="${esc(t.id)}" title="${esc(t.description)}">${esc(t.name)}</button>`).join('')}
              </div>
            </div>
            <div class="ai-top__r">
              <div class="ai-tiers ai-think-seg" id="aiThinkSeg" role="tablist" aria-label="Reasoning Level" title="Thinking Effort">
                <button class="ai-tier on" type="button" data-think="off">Off</button>
                <button class="ai-tier" type="button" data-think="low">Low</button>
                <button class="ai-tier" type="button" data-think="med">Med</button>
                <button class="ai-tier" type="button" data-think="high">High</button>
              </div>
              <span class="ai-model-tag" id="aiModelBadge" title="${esc(tierObj.modelLabel)}"><i></i><span>${esc(tierObj.modelLabel)}</span></span>
            </div>
          </div>

          <div class="ai-split" id="aiSplit">
            <div class="ai-chat-col">
              <div class="ai-feed" id="aiFeed"></div>

              <div class="ai-comp-wrap">
                <div class="ai-attach-prev" id="aiAttachPrev" hidden></div>
                <form class="ai-pill-bar" id="aiForm" autocomplete="off">
                  <input type="file" id="aiFileIn" accept="image/*" hidden>
                  <button class="ibtn" id="aiImgBtn" type="button" aria-label="Attach Image" title="Attach Image">${ICONS.img}</button>
                  <input type="text" id="aiInput" placeholder="Ask Aiden anything or type /image ..." autocomplete="off">
                  <button class="btn btn--solid btn--sm" id="aiSendBtn" type="submit">
                    <span>Send</span>
                    ${ICONS.send}
                  </button>
                </form>
              </div>
            </div>

            <aside class="ai-work-pane" id="aiWorkPane" hidden>
              <div class="ai-work-head">
                <div class="ai-work-tabs" id="aiWorkTabs">
                  <button class="ai-work-tab on" type="button" data-wtab="preview"><i class="fa-solid fa-globe"></i> Preview</button>
                  <button class="ai-work-tab" type="button" data-wtab="vm"><i class="fa-solid fa-cloud"></i> XCloud VM</button>
                  <button class="ai-work-tab" type="button" data-wtab="log"><i class="fa-solid fa-list-check"></i> Steps</button>
                </div>
                <span class="ai-work-status" id="aiWorkStatus">Ready</span>
              </div>
              <div class="ai-work-body">
                <iframe class="ai-work-frame" id="aiWorkFrame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>
                <div class="ai-wasm-wrap" id="aiWorkVmWrap" hidden style="display:flex;flex-direction:column;height:100%;">
                  <div class="ai-wasm-bar" style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;border-bottom:1px solid var(--line);">
                    <span class="ai-wasm-pill" id="aiWasmState"><i class="fa-solid fa-cloud" style="color:var(--accent-hi);margin-right:6px;"></i>XCloud VM Ready</span>
                    <button class="btn btn--solid btn--sm" id="aiLaunchXcloudBtn" type="button">Launch XCloud VM</button>
                  </div>
                  <iframe class="ai-work-frame" id="aiWorkVmFrame" allow="clipboard-read *; clipboard-write *; autoplay *; fullscreen *; display-capture *; microphone *; gamepad *"></iframe>
                </div>
                <div class="ai-work-log" id="aiWorkLog" hidden>
                  <div class="ai-work-empty">Give Async Work a task — e.g. "Search today's space news and summarize it", "Use Python WASM to calculate the first 25 primes", or "Build an interactive weather app".</div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      `;

      this.aiMode = localStorage.getItem('async_ai_mode') === 'work' ? 'work' : 'chat';
      this.workTab = 'preview';
      this.workSteps = [];
      const syncModeUi = () => {
        const isWork = this.aiMode === 'work';
        document.querySelectorAll('#aiModeSwitch .ai-mode-btn').forEach(b => b.classList.toggle('on', b.dataset.mode === this.aiMode));
        const pane = document.getElementById('aiWorkPane');
        const split = document.getElementById('aiSplit');
        const inp = document.getElementById('aiInput');
        if (pane) pane.hidden = !isWork;
        if (split) split.classList.toggle('work-on', isWork);
        if (inp) inp.placeholder = isWork ? 'Give an agentic task (browse, build, research)...' : 'Ask anything or type /image ...';
      };
      syncModeUi();
      document.getElementById('aiModeSwitch')?.addEventListener('click', e => {
        const b = e.target.closest('.ai-mode-btn[data-mode]');
        if (!b) return;
        this.aiMode = b.dataset.mode;
        localStorage.setItem('async_ai_mode', this.aiMode);
        syncModeUi();
      });
      document.getElementById('aiWorkTabs')?.addEventListener('click', e => {
        const b = e.target.closest('.ai-work-tab[data-wtab]');
        if (!b) return;
        this.setWorkTab(b.dataset.wtab);
      });

      document.getElementById('aiTiers')?.addEventListener('click', e => {
        const b = e.target.closest('.ai-tier[data-tier]');
        if (b) this.setTier(b.dataset.tier);
      });
      document.getElementById('aiNewBtn')?.addEventListener('click', () => this.startNewChat());
      document.getElementById('aiSideToggle')?.addEventListener('click', () => {
        document.getElementById('aiSide')?.classList.toggle('collapsed');
      });
      document.getElementById('aiImgBtn')?.addEventListener('click', () => document.getElementById('aiFileIn')?.click());
      document.getElementById('aiFileIn')?.addEventListener('change', e => this.handleFile(e.target.files?.[0]));
      document.getElementById('aiForm')?.addEventListener('submit', e => { e.preventDefault(); this.submitPrompt(); });
      document.getElementById('aiLaunchXcloudBtn')?.addEventListener('click', async () => {
        const st = document.getElementById('aiWasmState');
        const fr = document.getElementById('aiWorkVmFrame');
        const btn = document.getElementById('aiLaunchXcloudBtn');
        if (!fr) return;
        if (btn) btn.disabled = true;
        if (st) st.innerHTML = '<i class="fa-solid fa-cloud" style="color:var(--accent-hi);margin-right:6px;"></i>Provisioning XCloud VM…';
        try {
          const headers = { 'Content-Type': 'application/json' };
          try { const k = localStorage.getItem('async_xcloud_key'); if (k) headers['x-xcloud-key'] = k; } catch {}
          const r = await fetch('/api/xcloud/create', { method: 'POST', headers, body: JSON.stringify({ os: 'linux', gpu: true }) });
          const d = await r.json();
          const url = d.url || (d.connect_code ? `https://xcloud.inknetworks.site/vm/${d.connect_code}/` : '');
          if (url) {
            fr.src = url.endsWith('/') ? url : `${url}/`;
            if (st) st.innerHTML = '<i class="fa-solid fa-cloud" style="color:#4ade80;margin-right:6px;"></i>XCloud VM Running';
            this.logWorkStep('Connected to XCloud VM', url);
          } else {
            if (st) st.textContent = d.error || d.message || 'Queued or unavailable';
          }
        } catch (err) {
          if (st) st.textContent = err.message || 'Failed to launch XCloud VM';
        } finally {
          if (btn) btn.disabled = false;
        }
      });
      this.thinkingLevel = localStorage.getItem('async_ai_think') || 'off';
      document.querySelectorAll('#aiThinkSeg [data-think]').forEach(x => x.classList.toggle('on', x.dataset.think === this.thinkingLevel));
      document.getElementById('aiThinkSeg')?.addEventListener('click', e => {
        const b = e.target.closest('[data-think]');
        if (!b) return;
        this.thinkingLevel = b.dataset.think;
        localStorage.setItem('async_ai_think', this.thinkingLevel);
        document.querySelectorAll('#aiThinkSeg [data-think]').forEach(x => x.classList.toggle('on', x.dataset.think === this.thinkingLevel));
      });
      this.fetchUsage();
      this.renderUsageCard();
    },

    setWorkTab(tab) {
      this.workTab = tab;
      document.querySelectorAll('#aiWorkTabs .ai-work-tab').forEach(b => b.classList.toggle('on', b.dataset.wtab === tab));
      const fPrev = document.getElementById('aiWorkFrame');
      const fVmWrap = document.getElementById('aiWorkVmWrap');
      const fLog = document.getElementById('aiWorkLog');
      if (fPrev) fPrev.hidden = tab !== 'preview';
      if (fVmWrap) fVmWrap.hidden = tab !== 'vm';
      if (fLog) fLog.hidden = tab !== 'log';
    },

    appendWasmLine(text, kind = 'out') {
      const box = document.getElementById('aiWasmOut');
      if (!box) return;
      const div = document.createElement('div');
      div.className = `ai-wasm-line ai-wasm-line--${kind}`;
      div.textContent = text;
      box.appendChild(div);
      box.scrollTop = box.scrollHeight;
    },

    async ensurePyodide() {
      if (this._pyodide) return this._pyodide;
      const st = document.getElementById('aiWasmState');
      if (st) st.textContent = 'Booting Python WASM...';
      this.appendWasmLine('Loading Python 3.12 WebAssembly runtime on your CPU (first run ~2s)...', 'sys');
      if (!window.loadPyodide) {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';
          s.crossOrigin = 'anonymous';
          s.onload = resolve;
          s.onerror = () => reject(new Error('Failed to load Pyodide WASM CDN'));
          document.head.appendChild(s);
        });
      }
      this._pyodide = await window.loadPyodide({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/' });
      if (st) st.textContent = 'Python 3.12 WASM · Live';
      this.appendWasmLine('Python 3.12 WASM ready.', 'sys');
      return this._pyodide;
    },

    async runWasmPython(code) {
      this.setWorkTab('vm');
      this.appendWasmLine('$ python3 -c ...', 'cmd');
      try {
        const py = await this.ensurePyodide();
        let out = '';
        py.setStdout({ batched: s => { out += s + '\n'; } });
        py.setStderr({ batched: s => { out += '[stderr] ' + s + '\n'; } });
        const val = await py.runPythonAsync(code);
        const res = (out + (val !== undefined && val !== null && !out ? String(val) : '')).trim() || '(no output)';
        this.appendWasmLine(res, 'out');
        return res.slice(0, 3500);
      } catch (err) {
        const msg = 'Python error: ' + (err.message || err);
        this.appendWasmLine(msg, 'err');
        return msg;
      }
    },

    async runWasmCommand(cmd) {
      this.appendWasmLine('$ ' + cmd, 'cmd');
      const [head, ...rest] = cmd.split(/\s+/);
      const arg = rest.join(' ');
      if (head === 'clear') { const b = document.getElementById('aiWasmOut'); if (b) b.innerHTML = ''; return; }
      if (head === 'help') {
        this.appendWasmLine('Commands: python <code> | ls | cat <file> | write <file> <text> | rm <file> | search <query> | fetch <url> | clear', 'sys');
        return;
      }
      if (head === 'ls') { this.appendWasmLine(Object.keys(this.wasmFs).join('  ') || '(empty)'); return; }
      if (head === 'cat') { this.appendWasmLine(this.wasmFs[arg] ?? `No such file: ${arg}`); return; }
      if (head === 'write') {
        const [fn, ...txt] = rest;
        if (!fn) { this.appendWasmLine('Usage: write <file> <text>', 'err'); return; }
        this.wasmFs[fn] = txt.join(' ');
        this.appendWasmLine(`Saved ${fn} (${this.wasmFs[fn].length} bytes)`);
        return;
      }
      if (head === 'rm') { delete this.wasmFs[arg]; this.appendWasmLine(`Removed ${arg}`); return; }
      if (head === 'search') {
        const r = await fetch('/api/ai/search?q=' + encodeURIComponent(arg)).then(x => x.json()).catch(() => ({ results: [] }));
        this.appendWasmLine((r.results || []).map((x, i) => `${i + 1}. ${x.title} — ${x.url}`).join('\n') || 'No results.');
        return;
      }
      if (head === 'fetch') {
        const r = await fetch('/api/ai/fetch?url=' + encodeURIComponent(arg)).then(x => x.json()).catch(() => ({ error: 'Fetch failed' }));
        this.appendWasmLine(r.error ? r.error : `${r.title}\n${(r.text || '').slice(0, 700)}`);
        return;
      }
      if (head === 'python' || head === 'py' || head === 'python3') {
        await this.runWasmPython(arg || 'import sys; print(sys.version)');
        return;
      }
      await this.runWasmPython(cmd);
    },

    async runAgentToolCall(replyText) {
      if (this.aiMode !== 'work' || !replyText) return null;
      const searchM = replyText.match(/\[SEARCH:\s*([^\]]+)\]/i);
      if (searchM) {
        const q = searchM[1].trim();
        this.logWorkStep('Web Search', q);
        const d = await fetch('/api/ai/search?q=' + encodeURIComponent(q)).then(r => r.json()).catch(() => ({ results: [] }));
        const out = (d.results || []).map((x, i) => `${i + 1}. ${x.title}\nURL: ${x.url}\n${x.snippet}`).join('\n\n') || 'No search results found.';
        return `[TOOL RESULT - SEARCH "${q}"]\n${out}`;
      }
      const fetchM = replyText.match(/\[FETCH:\s*(https?:\/\/[^\]\s]+)\]/i);
      if (fetchM) {
        const u = fetchM[1].trim();
        this.logWorkStep('Reading Web Page', u);
        const d = await fetch('/api/ai/fetch?url=' + encodeURIComponent(u)).then(r => r.json()).catch(() => ({ error: 'Fetch failed' }));
        return d.error ? `[TOOL RESULT - FETCH ERROR] ${d.error}` : `[TOOL RESULT - PAGE "${d.title}"]\n${d.text}`;
      }
      const pyM = replyText.match(/\[WASM_PY:\s*([\s\S]*?)\]/i);
      if (pyM) {
        const code = pyM[1].trim();
        this.logWorkStep('Running Python WASM', code.slice(0, 80));
        const out = await this.runWasmPython(code);
        return `[TOOL RESULT - PYTHON WASM STDOUT]\n${out}`;
      }
      return null;
    },

    logWorkStep(label, detail) {
      this.workSteps.push({ time: new Date().toLocaleTimeString(), label, detail });
      const box = document.getElementById('aiWorkLog');
      const st = document.getElementById('aiWorkStatus');
      if (st) st.textContent = label;
      if (box) {
        box.innerHTML = this.workSteps.map(s => `
          <div class="ai-step-row">
            <span class="ai-step-dot"></span>
            <div><b>${esc(s.label)}</b><small>${esc(s.detail || s.time)}</small></div>
          </div>
        `).join('');
      }
    },

    extractPreviewHtml(text) {
      if (!text) return '';
      const closed = text.match(/```(?:html)?\s*((?:<!doctype|<html|<div|<style|<script)[\s\S]*?)```/i);
      if (closed) return closed[1].trim();
      const unclosed = text.match(/```(?:html)?\s*((?:<!doctype|<html)[\s\S]*)$/i);
      if (unclosed && unclosed[1].length > 120) return unclosed[1].trim();
      const raw = text.match(/(<!doctype\s+html[\s\S]*)/i);
      if (raw && raw[1].length > 120) return raw[1].replace(/```\s*$/, '').trim();
      return '';
    },

    executeWorkActions(replyText, isStreaming = false) {
      if (this.aiMode !== 'work' || !replyText) return;
      const navMatch = replyText.match(/\[NAVIGATE:\s*(https?:\/\/[^\]\s]+)\]/i);
      const htmlCode = this.extractPreviewHtml(replyText);
      const fPrev = document.getElementById('aiWorkFrame');
      if (navMatch && fPrev && !isStreaming) {
        const target = navMatch[1];
        this.logWorkStep('Navigated Workspace', target);
        this.setWorkTab('preview');
        fPrev.removeAttribute('srcdoc');
        fPrev.src = '/api/proxy?url=' + encodeURIComponent(target);
      } else if (htmlCode && fPrev) {
        this.setWorkTab('preview');
        fPrev.removeAttribute('src');
        fPrev.srcdoc = htmlCode;
        const st = document.getElementById('aiWorkStatus');
        if (st) st.textContent = isStreaming ? 'Rendering live...' : 'Live Preview Ready';
        if (!isStreaming) this.logWorkStep('Rendered Live App Preview', 'Executed generated HTML/CSS/JS');
      } else if (!isStreaming && /\[VM\]|\bfirefox\b|\bwasm\s*vm\b/i.test(replyText)) {
        this.logWorkStep('Connected to WASM VM', 'Switched to live Firefox WASM OS');
        this.setWorkTab('vm');
      }
    },

    handleFile(file) {
      if (!file || !file.type?.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        this.attachedImage = { name: file.name, dataUrl: reader.result };
        this.renderAttach();
      };
      reader.readAsDataURL(file);
    },

    renderAttach() {
      const box = document.getElementById('aiAttachPrev');
      if (!box) return;
      if (!this.attachedImage) { box.hidden = true; box.innerHTML = ''; return; }
      box.hidden = false;
      box.innerHTML = `<span class="ai-attach-chip"><img src="${this.attachedImage.dataUrl}" alt=""><span>${esc(this.attachedImage.name)}</span><button type="button" id="aiClearImg">&times;</button></span>`;
      document.getElementById('aiClearImg')?.addEventListener('click', () => {
        this.attachedImage = null;
        this.renderAttach();
      });
    },

    startNewChat() {
      const chat = { id: 'chat_' + Date.now(), title: 'New Chat', messages: [], model: this.currentTier, updatedAt: Date.now() };
      this.chats.unshift(chat);
      this.currentChatId = chat.id;
      this.messages = [];
      this.activeModelLabel = this.getTierObj(this.currentTier).modelLabel;
      this.saveChats();
      this.updateTierUi();
      this.renderSidebar();
      this.renderMessages();
    },

    selectChat(id) {
      const c = this.chats.find(x => x.id === id);
      if (!c) return;
      this.currentChatId = c.id;
      this.messages = c.messages || [];
      this.currentTier = isValidTier(c.model) ? c.model : 'fast';
      this.activeModelLabel = this.getTierObj(this.currentTier).modelLabel;
      this.saveChats();
      this.updateTierUi();
      this.renderSidebar();
      this.renderMessages();
    },

    deleteChat(id, ev) {
      ev?.stopPropagation();
      this.chats = this.chats.filter(c => c.id !== id);
      if (this.currentChatId === id) {
        const next = this.chats[0];
        this.currentChatId = next ? next.id : null;
        this.messages = next ? (next.messages || []) : [];
      }
      this.saveChats();
      this.renderSidebar();
      this.renderMessages();
    },

    renderSidebar() {
      const box = document.getElementById('aiChatsList');
      if (!box) return;
      if (!this.chats.length) {
        box.innerHTML = '<div style="padding:18px 10px;text-align:center;font-size:12.5px;color:var(--ink-3);">No previous chats yet.</div>';
        return;
      }
      box.innerHTML = this.chats.map(c => `
        <button class="ai-chat-item${c.id === this.currentChatId ? ' on' : ''}" type="button" data-cid="${esc(c.id)}">
          ${ICONS.chat}
          <span class="ai-chat-item__t">${esc(c.title || 'New Chat')}</span>
          <span class="ai-chat-del" data-del="${esc(c.id)}" title="Delete">${ICONS.trash}</span>
        </button>
      `).join('');

      box.querySelectorAll('.ai-chat-item').forEach(btn => {
        btn.addEventListener('click', () => this.selectChat(btn.dataset.cid));
      });
      box.querySelectorAll('[data-del]').forEach(del => {
        del.addEventListener('click', e => this.deleteChat(del.dataset.del, e));
      });
    },

    extractThink(raw) {
      const s = String(raw || '');
      const closed = [];
      let visible = s.replace(/<think>([\s\S]*?)<\/think>/gi, (_, inner) => {
        if (inner && inner.trim()) closed.push(inner.trim());
        return '';
      });
      const unclosedMatch = visible.match(/<think>([\s\S]*)$/i);
      const isThinkingOpen = Boolean(unclosedMatch);
      visible = visible.replace(/<think>[\s\S]*$/gi, '').trim();
      return {
        visible,
        thought: closed.join('\n\n'),
        isThinkingOpen
      };
    },

    renderInline(escapedStr) {
      return escapedStr
        .replace(/`([^`]+)`/g, '<code class="inline">$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;color:#93c5fd;">$1</a>');
    },

    formatMarkdown(raw, { showThoughtBox = false } = {}) {
      const { visible, thought } = this.extractThink(raw);
      let text = visible || String(raw || '').replace(/<\/?think>/gi, '').trim();

      const blocks = [];
      text = text.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
        const i = blocks.length;
        blocks.push(`<div class="ai-code"><div class="ai-code__h"><span>${esc(lang || 'code')}</span><button type="button" class="link" data-copy-code>${ICONS.copy} Copy</button></div><pre><code>${esc(code)}</code></pre></div>`);
        return `@@CODE_${i}@@`;
      });

      const imgs = [];
      text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, url) => {
        const i = imgs.length;
        imgs.push(`<img src="${esc(url)}" alt="${esc(alt)}" style="max-width:100%;max-height:420px;border-radius:16px;margin:8px 0;display:block;">`);
        return `@@IMG_${i}@@`;
      });

      const tables = [];
      {
        const lines = text.replace(/\r\n/g, '\n').split('\n');
        const out = [];
        const parseCells = line => {
          let s = line.trim();
          if (s.startsWith('|')) s = s.slice(1);
          if (s.endsWith('|')) s = s.slice(0, -1);
          return s.split('|').map(c => this.renderInline(esc(c.trim())));
        };
        const isSep = line => {
          const t = line.trim();
          return t.includes('|') && /-/.test(t) && /^[\s|:|-]+$/.test(t);
        };
        let i = 0;
        while (i < lines.length) {
          if (i + 1 < lines.length && lines[i].includes('|') && isSep(lines[i + 1])) {
            const headers = parseCells(lines[i]);
            const rows = [];
            let j = i + 2;
            while (j < lines.length) {
              const rowLine = lines[j].trim();
              if (!rowLine) break;
              const looksLikeRow = rowLine.startsWith('|') || (!rowLine.startsWith('#') && rowLine.split('|').length >= headers.length);
              if (!looksLikeRow) break;
              rows.push(parseCells(rowLine));
              j++;
            }
            const thead = `<thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>`;
            const tbody = `<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>`;
            const idx = tables.length;
            tables.push(`<div class="ai-table-wrap"><table class="ai-table">${thead}${tbody}</table></div>`);
            out.push(`@@TABLE_${idx}@@`);
            i = j;
            continue;
          }
          out.push(lines[i]);
          i++;
        }
        text = out.join('\n');
      }

      const lists = [];
      text = text.replace(/(?:^|\n)((?:[-*] .+(?:\n|$))+)/g, (_, block) => {
        const items = block.trim().split('\n').map(l => `<li>${this.renderInline(esc(l.replace(/^[-*]\s+/, '')))}</li>`).join('');
        const idx = lists.length;
        lists.push(`<ul>${items}</ul>`);
        return `\n@@LIST_${idx}@@\n`;
      });
      text = text.replace(/(?:^|\n)((?:\d+\. .+(?:\n|$))+)/g, (_, block) => {
        const items = block.trim().split('\n').map(l => `<li>${this.renderInline(esc(l.replace(/^\d+\.\s+/, '')))}</li>`).join('');
        const idx = lists.length;
        lists.push(`<ol>${items}</ol>`);
        return `\n@@LIST_${idx}@@\n`;
      });

      text = esc(text);
      text = this.renderInline(text)
        .replace(/^### (.+)$/gm, '<h4>$1</h4>')
        .replace(/^## (.+)$/gm, '<h3>$1</h3>')
        .replace(/^# (.+)$/gm, '<h2>$1</h2>')
        .replace(/\n\n+/g, '</p><p>')
        .replace(/\n/g, '<br>');

      text = `<p>${text}</p>`.replace(/<p>\s*(@@(?:TABLE|LIST|CODE|IMG)_\d+@@)\s*<\/p>/g, '$1');
      imgs.forEach((html, i) => { text = text.replace(`@@IMG_${i}@@`, html); });
      blocks.forEach((html, i) => { text = text.replace(`@@CODE_${i}@@`, html); });
      tables.forEach((html, i) => { text = text.replace(`@@TABLE_${i}@@`, html); });
      lists.forEach((html, i) => { text = text.replace(`@@LIST_${i}@@`, html); });

      if (showThoughtBox && thought) {
        return `<details class="ai-think-box"><summary>Thought process</summary><div class="ai-think-box__body">${esc(thought)}</div></details>${text}`;
      }
      return text;
    },

    renderMessages() {
      const feed = document.getElementById('aiFeed');
      if (!feed) return;
      if (!this.messages.length) {
        feed.innerHTML = `
          <div class="ai-welcome">
            <span class="dc__glyph dc__glyph--mono">${ICONS.spark}</span>
            <h2>Aiden</h2>
            <p>Async&rsquo;s Intelligent Assistant &mdash; pick <b>Fast</b>, <b>Thinking</b>, or <b>Pro</b> above, or generate images with <code>/image</code>.</p>
            <div class="ai-prompts">
              <button class="ai-prompt" type="button" data-p="Compare WebSockets, SSE, and Long Polling in a clean Markdown table.">
                <b>Compare Protocols</b>
                <span>Clean Markdown comparison table</span>
              </button>
              <button class="ai-prompt" type="button" data-p="Write a clean dark-mode Pomodoro timer in single-file HTML/CSS/JS.">
                <b>Build a Mini App</b>
                <span>Single-file HTML Pomodoro focus timer</span>
              </button>
              <button class="ai-prompt" type="button" data-p="/image minimalist dark blue obsidian glass wallpaper, volumetric soft light">
                <b>Generate Art</b>
                <span>Dark blue obsidian glass wallpaper</span>
              </button>
              <button class="ai-prompt" type="button" data-p="What exact underlying model are you running right now?">
                <b>Inspect Active Model</b>
                <span>Verify honest underlying model identity</span>
              </button>
            </div>
          </div>
        `;
        feed.querySelectorAll('.ai-prompt').forEach(b => {
          b.addEventListener('click', () => this.submitPrompt(b.dataset.p));
        });
        return;
      }

      feed.innerHTML = this.messages.map((m, idx) => {
        const parsed = this.extractThink(m.content);
        const showLoader = m.loading || (m.streaming && !parsed.visible);
        const showThought = Boolean(parsed.thought);
        const cleanModelLabel = m.modelLabel ? String(m.modelLabel).replace(/pollinations.*/i, 'Async AI') : '';
        const meta = m.role === 'assistant' && cleanModelLabel
          ? `<div class="ai-msg-meta"><span>${esc(m.tier ? m.tier.toUpperCase() + ' · ' : '')}${esc(cleanModelLabel)}</span></div>`
          : '';
        const actions = showLoader ? '' : `
          <div class="ai-msg-actions">
            <button type="button" class="ai-msg-act" data-ai-copy="${idx}" title="Copy"><i class="fa-regular fa-copy"></i> Copy</button>
            ${m.role === 'user' ? `<button type="button" class="ai-msg-act" data-ai-edit="${idx}" title="Edit &amp; Resend"><i class="fa-solid fa-pen"></i> Edit</button>` : ''}
            <button type="button" class="ai-msg-act" data-ai-del="${idx}" title="Delete"><i class="fa-solid fa-trash"></i> Delete</button>
          </div>`;
        return `
        <div class="ai-row ${m.role === 'user' ? 'ai-row--user' : 'ai-row--bot'}">
          <div class="ai-bubble">
            ${meta}
            ${m.image ? `<img src="${m.image}" alt="" style="max-width:240px;border-radius:14px;display:block;margin-bottom:8px;">` : ''}
            ${showLoader
              ? `<div class="ai-dots"><i></i><i></i><i></i><span>${m.isImage ? 'Generating image...' : (parsed.isThinkingOpen ? 'Reasoning...' : 'Thinking...')}</span></div>`
              : this.formatMarkdown(m.content || '', { showThoughtBox: showThought })
            }
            ${actions}
          </div>
        </div>`;
      }).join('');

      feed.querySelectorAll('[data-ai-copy]').forEach(btn => {
        btn.addEventListener('click', () => {
          const msg = this.messages[Number(btn.dataset.aiCopy)];
          if (!msg) return;
          navigator.clipboard?.writeText(msg.content || '').then(() => {
            btn.innerHTML = '<i class="fa-solid fa-check"></i> Copied';
            setTimeout(() => { btn.innerHTML = '<i class="fa-regular fa-copy"></i> Copy'; }, 1200);
          });
        });
      });
      feed.querySelectorAll('[data-ai-edit]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.aiEdit);
          const msg = this.messages[idx];
          if (!msg) return;
          const inp = document.getElementById('aiInput');
          if (inp) {
            inp.value = msg.content || '';
            inp.focus();
          }
          this.messages.splice(idx);
          this.saveChats();
          this.renderMessages();
        });
      });
      feed.querySelectorAll('[data-ai-del]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.aiDel);
          this.messages.splice(idx, 1);
          this.saveChats();
          this.renderMessages();
        });
      });

      feed.querySelectorAll('[data-copy-code]').forEach(btn => {
        btn.addEventListener('click', () => {
          const pre = btn.closest('.ai-code')?.querySelector('code');
          if (!pre) return;
          navigator.clipboard?.writeText(pre.textContent || '').then(() => {
            btn.textContent = 'Copied';
            setTimeout(() => { btn.innerHTML = `${ICONS.copy} Copy`; }, 1500);
          });
        });
      });

      feed.scrollTop = feed.scrollHeight;
    },

    async submitPrompt(overrideText) {
      if (this.isGenerating) return;
      const input = document.getElementById('aiInput');
      const text = String(overrideText ?? input?.value ?? '').trim();
      const attached = this.attachedImage;
      if (!text && !attached) return;
      if (input && overrideText === undefined) input.value = '';

      this.attachedImage = null;
      this.renderAttach();
      if (this.aiMode === 'work') {
        this.logWorkStep('Planning task', text.slice(0, 60));
      }

      if (!this.currentChatId) {
        const chat = { id: 'chat_' + Date.now(), title: text.slice(0, 34) || 'New Chat', messages: [], model: this.currentTier, updatedAt: Date.now() };
        this.chats.unshift(chat);
        this.currentChatId = chat.id;
      } else {
        const active = this.chats.find(c => c.id === this.currentChatId);
        if (active && (!active.messages || !active.messages.length)) active.title = text.slice(0, 34) || 'Chat';
      }

      const tierObj = this.getTierObj(this.currentTier);
      this.messages.push({ role: 'user', content: text || '[Image]', image: attached?.dataUrl || null });
      const isImg = /^\/image\b/i.test(text);
      const botMsg = {
        role: 'assistant',
        content: '',
        loading: true,
        streaming: false,
        isImage: isImg,
        tier: this.currentTier,
        modelLabel: isImg ? 'Async Imagine' : tierObj.modelLabel
      };
      this.messages.push(botMsg);
      this.isGenerating = true;
      this.bumpUsage();
      this.renderSidebar();
      this.renderMessages();

      try {
        if (isImg) {
          const prompt = text.replace(/^\/image\s*/i, '').trim() || 'minimalist dark blue obsidian glass render';
          let imgUrl = '';
          try {
            const r = await fetch('/api/ai/image', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ prompt })
            });
            if (r.ok) { const d = await r.json(); imgUrl = d.imageUrl || ''; }
          } catch {}
          if (!imgUrl) {
            imgUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true&seed=${Math.floor(Math.random() * 999999)}`;
          }
          botMsg.loading = false;
          botMsg.content = `![${prompt}](${imgUrl})`;
        } else {
          let reply = '';
          const attachments = attached ? [{ name: attached.name, type: 'image/png', url: attached.dataUrl }] : [];
          const rawMsgs = this.messages.filter(m => !m.loading && m !== botMsg).slice(-8);
          const baseMsgs = rawMsgs.map((m, idx) => {
            let c = String(m.content || '');
            // Compact huge HTML/code blocks in older turns so follow-ups never hit upstream payload limits
            if (idx < rawMsgs.length - 1 && c.length > 900) {
              c = c.replace(/```html[\s\S]*?(?:```|$)/gi, '[Previously rendered interactive HTML app]').slice(0, 900);
            }
            return { role: m.role, content: c };
          });
          const workSys = this.aiMode === 'work'
            ? [{ role: 'system', content: 'You are Async Work, an agentic AI with real tools running on the user\'s browser and Vercel:\n- [SEARCH: query] to search the live web and receive real results\n- [FETCH: https://url] to read a live webpage\'s text\n- [WASM_PY: python_code] to execute real Python 3 in the user\'s local Pyodide WASM VM and receive stdout\n- [NAVIGATE: https://url] to open a site in the live Preview pane\n- ```html ... ``` to build & render an interactive web app live in the Preview pane\nUse at most one tool tag ([SEARCH], [FETCH], or [WASM_PY]) per step when you need live data or computation; after receiving the tool result, give a concise final answer or live HTML app.' }]
            : [];
          const reqMsgs = [...workSys, ...baseMsgs];
          try {
            const response = await fetch('/api/ai/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...this.getAuthHeader() },
              body: JSON.stringify({
                model: this.currentTier,
                tier: this.currentTier,
                stream: true,
                attachments,
                messages: reqMsgs,
                thinking: Boolean(tierObj.thinking || (this.thinkingLevel && this.thinkingLevel !== 'off')),
                thinkingLevel: this.thinkingLevel || (tierObj.thinking ? 'med' : 'off'),
                webSearch: false
              })
            });
            if (response.status === 429) {
              const errJ = await response.json().catch(() => ({}));
              reply = errJ.error || 'Daily AI limit reached. Upgrade to Async+ for 1,500 messages/day.';
              const m = document.getElementById('asyncPlusModal');
              if (m) m.hidden = false;
            } else if (response.ok) {
              const ctype = response.headers.get('content-type') || '';
              if (ctype.includes('text/event-stream') && response.body) {
                botMsg.streaming = true;
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buf = '';
                while (true) {
                  const { value, done } = await reader.read();
                  if (done) break;
                  buf += decoder.decode(value, { stream: true });
                  const lines = buf.split('\n');
                  buf = lines.pop() || '';
                  for (const line of lines) {
                    const tr = line.trim();
                    if (!tr.startsWith('data:')) continue;
                    const payload = tr.slice(5).trim();
                    if (!payload || payload === '[DONE]') continue;
                    try {
                      const p = JSON.parse(payload);
                      if (p.modelLabel) {
                        botMsg.modelLabel = p.modelLabel;
                        this.activeModelLabel = p.modelLabel;
                        this.updateTierUi();
                      }
                      if (p.delta) {
                        reply += p.delta;
                        botMsg.loading = false;
                        botMsg.content = reply;
                        this.renderMessages();
                        if (this.aiMode === 'work') {
                          const now = Date.now();
                          if (!this._lastPrevAt || now - this._lastPrevAt > 650) {
                            this._lastPrevAt = now;
                            this.executeWorkActions(reply, true);
                          }
                        }
                      }
                    } catch {}
                  }
                }
              } else {
                const json = await response.json();
                reply = json.content || json.choices?.[0]?.message?.content || '';
                if (json.modelLabel) {
                  botMsg.modelLabel = json.modelLabel;
                  this.activeModelLabel = json.modelLabel;
                  this.updateTierUi();
                }
              }
            }
          } catch {}

          if (!reply || reply.startsWith('I could not reach')) {
            try {
              const fallback = await fetch('https://text.pollinations.ai/openai/chat/completions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  model: 'openai',
                  messages: [
                    { role: 'system', content: this.aiMode === 'work'
                      ? 'You are Async Work, an agentic workspace AI. Include [NAVIGATE: https://url] to open a site in the live preview pane, or a ```html ... ``` block to render an interactive app live.'
                      : 'You are an AI assistant running inside Async. Answer honestly and format with clean Markdown.' },
                    ...baseMsgs
                  ]
                })
              });
              if (fallback.ok) {
                const d = await fallback.json();
                const c = d?.choices?.[0]?.message?.content;
                if (c) {
                  reply = c;
                  botMsg.modelLabel = tierObj.modelLabel || 'Async AI';
                  this.activeModelLabel = botMsg.modelLabel;
                  this.updateTierUi();
                }
              }
            } catch {}
          }

          botMsg.loading = false;
          botMsg.content = reply || 'Could not reach an upstream model right now. Please try another tier.';
          if (this.aiMode === 'work' && reply) {
            // Autonomous multi-step agentic tool loop (up to 3 tool calls per user prompt)
            let loopMsgs = [...reqMsgs, { role: 'assistant', content: reply }];
            for (let step = 0; step < 3; step++) {
              const toolOut = await this.runAgentToolCall(reply);
              if (!toolOut) break;
              loopMsgs.push({ role: 'user', content: toolOut + '\nNow continue and provide the final answer or live ```html``` preview.' });
              botMsg.content = reply + '\n\n*Running agentic tool step...*';
              this.renderMessages();
              try {
                const r2 = await fetch('/api/ai/chat', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ model: this.currentTier, stream: false, messages: loopMsgs })
                });
                if (!r2.ok) break;
                const j2 = await r2.json();
                const nextReply = j2.content || j2.reply || j2.choices?.[0]?.message?.content || '';
                if (!nextReply) break;
                reply = nextReply;
                botMsg.content = reply;
                loopMsgs.push({ role: 'assistant', content: reply });
                this.renderMessages();
              } catch { break; }
            }
            this.executeWorkActions(reply, false);
          }
        }
      } catch (err) {
        botMsg.loading = false;
        botMsg.content = `Request failed: ${err.message || 'Unknown error'}`;
      } finally {
        botMsg.streaming = false;
        this.isGenerating = false;
        const active = this.chats.find(c => c.id === this.currentChatId);
        if (active) {
          active.messages = [...this.messages];
          active.updatedAt = Date.now();
        }
        this.saveChats();
        this.renderSidebar();
        this.renderMessages();
      }
    }
  };

  window.AsyncAI = AsyncAI;
})();
