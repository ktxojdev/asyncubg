/**
 * Midnight - Settings Controller
 */

const settingsPage = {
  creditsExpanded: false,

  THEMES: {
    default: { primary: '#8b5cf6', secondary: '#3b82f6', gradient: 'linear-gradient(135deg, #8b5cf6, #3b82f6)' },
    black:   { primary: '#a1a1aa', secondary: '#27272a', gradient: 'linear-gradient(135deg, #18181b, #09090b)' },
    white:   { primary: '#e5e5e5', secondary: '#94a3b8', gradient: 'linear-gradient(135deg, #f8fafc, #cbd5e1)' },
    red:     { primary: '#ef4444', secondary: '#dc2626', gradient: 'linear-gradient(135deg, #ef4444, #b91c1c)' },
    orange:  { primary: '#f97316', secondary: '#ea580c', gradient: 'linear-gradient(135deg, #f97316, #c2410c)' },
    yellow:  { primary: '#facc15', secondary: '#eab308', gradient: 'linear-gradient(135deg, #facc15, #ca8a04)' },
    green:   { primary: '#22c55e', secondary: '#16a34a', gradient: 'linear-gradient(135deg, #22c55e, #15803d)' },
    teal:    { primary: '#14b8a6', secondary: '#0d9488', gradient: 'linear-gradient(135deg, #14b8a6, #0f766e)' },
    blue:    { primary: '#3b82f6', secondary: '#2563eb', gradient: 'linear-gradient(135deg, #3b82f6, #1d4ed8)' },
    purple:  { primary: '#8b5cf6', secondary: '#7c3aed', gradient: 'linear-gradient(135deg, #8b5cf6, #6d28d9)' },
    pink:    { primary: '#ec4899', secondary: '#db2777', gradient: 'linear-gradient(135deg, #ec4899, #be185d)' }
  },

  BG_IDS: [
    'aurora', 'plasma', 'silk', 'threads',
    'galaxy', 'beams', 'prism', 'particles',
    'ghostfibers', 'fluxlines', 'lightpillar', 'none'
  ],

  init() {
    this.loadSavedPreferences();
  },

  normalizeThemeId(idOrHex) {
    if (!idOrHex) return 'default';
    const raw = String(idOrHex).trim().toLowerCase();
    if (this.THEMES[raw]) return raw;
    const legacyHexMap = {
      '#38bdf8': 'default',
      '#8b5cf6': 'purple',
      '#22c55e': 'green',
      '#f59e0b': 'orange',
      '#ef4444': 'red',
      '#ffffff': 'white',
      '#e5e5e5': 'white',
      '#000000': 'black',
      '#f97316': 'orange',
      '#facc15': 'yellow',
      '#14b8a6': 'teal',
      '#3b82f6': 'blue',
      '#ec4899': 'pink'
    };
    return legacyHexMap[raw] || 'default';
  },

  normalizeBgId(scene) {
    if (!scene) return 'aurora';
    const raw = String(scene).trim().toLowerCase();
    if (raw === 'gradient') return 'aurora';
    if (raw === 'lines') return 'threads';
    return this.BG_IDS.includes(raw) ? raw : 'aurora';
  },

  loadSavedPreferences() {
    const unfocused = localStorage.getItem('midnight_unfocused_cloak') === 'true';
    const unfocusedToggle = document.getElementById('unfocused-toggle');
    if (unfocusedToggle) unfocusedToggle.checked = unfocused;

    const panicKey = localStorage.getItem('midnight_panic_key') || '`';
    const panicDisplay = document.getElementById('panic-key-display');
    if (panicDisplay) panicDisplay.textContent = panicKey;

    const panicUrl = localStorage.getItem('midnight_redirect_url') || 'docs.google.com';
    const panicInput = document.getElementById('panic-url-input');
    if (panicInput) panicInput.value = panicUrl;

    const defaultTitle = 'Home - Classroom';
    const tabTitle = localStorage.getItem('midnight_tab_title') || defaultTitle;
    const tabTitleInput = document.getElementById('tab-title-input');
    if (tabTitleInput) {
      tabTitleInput.value = localStorage.getItem('midnight_tab_title') ? tabTitle : '';
    }
    document.title = tabTitle;

    const tabIcon = localStorage.getItem('midnight_tab_icon') || 'https://ssl.gstatic.com/classroom/favicon.png';
    this.applyFavicon(tabIcon, !localStorage.getItem('midnight_tab_icon'));

    const savedTheme = localStorage.getItem('midnight_theme_id') || localStorage.getItem('midnight_accent') || 'default';
    this.setThemeColor(savedTheme);

    const savedEngine = localStorage.getItem('midnight_search_engine') || 'https://www.google.com/search?q=%s';
    const engineLabels = {
      'https://www.google.com/search?q=%s': 'Google',
      'https://search.brave.com/search?q=%s': 'Brave',
      'https://duckduckgo.com/?q=%s': 'DuckDuckGo',
      'https://www.bing.com/search?q=%s': 'Bing'
    };
    const engineLabel = engineLabels[savedEngine] || 'Google';
    const searchLabelEl = document.getElementById('settings-search-label');
    if (searchLabelEl) searchLabelEl.textContent = engineLabel;
    const searchDropdown = document.getElementById('settings-search-dropdown');
    if (searchDropdown) {
      searchDropdown.querySelectorAll('.glass-dropdown-item').forEach(item => {
        item.classList.toggle('selected', item.textContent.trim() === engineLabel);
      });
    }

    const savedBg = localStorage.getItem('midnight_bg_scene') || 'aurora';
    this.setBackgroundScene(savedBg);

    const savedProxy = localStorage.getItem('midnight_proxy_engine') || 'uv';
    const proxyLabels = { uv: 'Ultraviolet', scramjet: 'Scramjet', rammerhead: 'Rammerhead' };
    const proxyLabel = proxyLabels[savedProxy] || 'Ultraviolet';
    const proxyLabelEl = document.getElementById('settings-proxy-label');
    if (proxyLabelEl) proxyLabelEl.textContent = proxyLabel;
    const proxyDropdown = document.getElementById('settings-proxy-dropdown');
    if (proxyDropdown) {
      proxyDropdown.querySelectorAll('.glass-dropdown-item').forEach(item => {
        item.classList.toggle('selected', item.textContent.trim() === proxyLabel);
      });
    }
  },

  setProxyEngine(engine, label) {
    const val = ['uv', 'scramjet', 'rammerhead'].includes(engine) ? engine : 'uv';
    localStorage.setItem('midnight_proxy_engine', val);
    const labelEl = document.getElementById('settings-proxy-label');
    const dropdown = document.getElementById('settings-proxy-dropdown');
    const displayLabel = label || ({ uv: 'Ultraviolet', scramjet: 'Scramjet', rammerhead: 'Rammerhead' }[val]);
    if (labelEl) labelEl.textContent = displayLabel;
    if (dropdown) {
      dropdown.querySelectorAll('.glass-dropdown-item').forEach(item => {
        item.classList.toggle('selected', item.textContent.trim() === displayLabel);
      });
      dropdown.classList.remove('open');
    }
  },

  setRammerheadUrl(val) {
    const cleaned = (val || '').trim().replace(/\/+$/, '');
    localStorage.setItem('midnight_rammerhead_url', cleaned);
    sessionStorage.removeItem('async_rh_session_id');
  },

  setSearchEngine(val, label) {
    localStorage.setItem('midnight_search_engine', val);
    const labelEl = document.getElementById('settings-search-label');
    const dropdown = document.getElementById('settings-search-dropdown');
    if (labelEl) labelEl.textContent = label || 'Google';
    if (dropdown) {
      dropdown.querySelectorAll('.glass-dropdown-item').forEach(item => {
        item.classList.toggle('selected', item.textContent.trim() === (label || 'Google'));
      });
      dropdown.classList.remove('open');
    }
  },

  toggleUnfocusedCloak(val) {
    localStorage.setItem('midnight_unfocused_cloak', val ? 'true' : 'false');
  },

  setThemeColor(idOrHex) {
    const themeId = this.normalizeThemeId(idOrHex);
    const theme = this.THEMES[themeId] || this.THEMES.default;
    const hex = theme.primary;
    localStorage.setItem('midnight_theme_id', themeId);
    localStorage.setItem('midnight_accent', hex);

    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--accent-color', hex);
    rootStyle.setProperty('--accent-secondary', theme.secondary);
    rootStyle.setProperty('--accent-gradient', theme.gradient);
    rootStyle.setProperty('--accent-glow', themeId === 'white' ? 'rgba(255,255,255,0.28)' : hex + '44');
    rootStyle.setProperty('--accent-soft', themeId === 'white' ? 'rgba(255,255,255,0.14)' : hex + '24');

    document.querySelectorAll('.theme-color-dot').forEach(d => {
      d.classList.toggle('active', d.getAttribute('data-theme') === themeId);
    });
  },

  setBackgroundScene(scene) {
    const normalized = this.normalizeBgId(scene);
    localStorage.setItem('midnight_bg_scene', normalized);

    if (typeof app !== 'undefined' && typeof app.setBackgroundMode === 'function') {
      app.setBackgroundMode(normalized);
    }

    const grid = document.getElementById('settings-bg-grid');
    if (grid) {
      grid.querySelectorAll('.bg-swatch-card').forEach(card => {
        card.classList.toggle('active', card.getAttribute('data-bg') === normalized);
      });
    }
  },

  setTabTitle(val) {
    const title = val.trim() || 'Home - Classroom';
    localStorage.setItem('midnight_tab_title', title);
    document.title = title;
  },

  applyFavicon(url, skipSave) {
    if (!skipSave) {
      localStorage.setItem('midnight_tab_icon', url);
    }
    let link = document.querySelector("link[rel*='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = url;

    document.querySelectorAll('.favicon-chip').forEach(c => {
      const img = c.querySelector('img');
      c.classList.toggle('active', img && img.src === url);
    });
  },

  changePanicKey() {
    const key = prompt('Press or enter the new Panic Key (default is `):', '`');
    if (key) {
      const safeKey = key.trim().slice(0, 1) || '`';
      localStorage.setItem('midnight_panic_key', safeKey);
      const display = document.getElementById('panic-key-display');
      if (display) display.textContent = safeKey;
    }
  },

  setRedirectUrl(val) {
    localStorage.setItem('midnight_redirect_url', val.trim() || 'docs.google.com');
  },

  clearAllData() {
    if (confirm('Reset all Async data, settings, and local preferences?')) {
      localStorage.clear();
      window.location.reload();
    }
  },

  openLegal(type) {
    const modal = document.getElementById('legal-modal');
    const titleEl = document.getElementById('legal-modal-title');
    const bodyEl = document.getElementById('legal-modal-body');
    if (!modal || !titleEl || !bodyEl) return;

    if (type === 'privacy') {
      titleEl.textContent = 'Privacy Policy';
      bodyEl.innerHTML = `
        <p><strong>1. Local-First Storage</strong><br>Async stores your preferences (theme accent, background mode, tab cloak, panic key, and game favorites) strictly in your browser's localStorage. We do not sell or share personal data.</p>
        <p><strong>2. Network Requests</strong><br>When you browse URLs, stream media, or query AI models, requests are proxied or routed directly to the requested service without persistent user tracking.</p>
        <p><strong>3. Clearing Data</strong><br>You can wipe all stored Async preferences at any time from Settings → Data → Reset all.</p>
      `;
    } else {
      titleEl.textContent = 'Terms of Service';
      bodyEl.innerHTML = `
        <p><strong>1. Acceptable Use</strong><br>Async is provided as a private web workspace for personal, educational, and entertainment use. You are responsible for complying with applicable laws and network policies.</p>
        <p><strong>2. Third-Party Content</strong><br>Games, media streams, and external sites accessed through Async remain the property of their respective owners and providers.</p>
        <p><strong>3. Availability</strong><br>Async is provided "as is" without warranty. Features and mirror links may be updated or changed at any time.</p>
      `;
    }

    modal.classList.add('open');
  },

  closeLegal() {
    const modal = document.getElementById('legal-modal');
    if (modal) modal.classList.remove('open');
  }
};
