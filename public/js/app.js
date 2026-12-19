/**
 * Midnight - Core Application Controller
 */

const app = {
  activeTabId: 'home',
  tabs: [
    { id: 'home', title: 'Home', route: 'home', url: '', type: 'view', viewId: 'view-home' }
  ],
  sidebarCollapsed: false,
  bgMode: (() => {
    const raw = (localStorage.getItem('midnight_bg_scene') || 'aurora').toLowerCase();
    if (raw === 'lines') return 'threads';
    if (raw === 'gradient') return 'aurora';
    return raw;
  })(),
  _initializedViews: {},

  viewMeta: {
    home: { title: 'Home', viewId: 'view-home' },
    games: { title: 'Games', viewId: 'view-games' },
    movies: { title: 'Movies & TV', viewId: 'view-movies' },
    music: { title: 'Music', viewId: 'view-music' },
    ai: { title: 'AI', viewId: 'view-ai' },
    chat: { title: 'Chat', viewId: 'view-chat' },
    vms: { title: 'VM', viewId: 'view-vms' },
    linkgen: { title: 'Linkgen', viewId: 'view-linkgen' },
    settings: { title: 'Settings', viewId: 'view-settings' }
  },

  init() {
    this.renderTabs();
    this.initBackgroundCanvas();
    this.initPanicKey();
    this.initUnfocusedCloak();
    this.initDropdownDismiss();
    this.initLucide();

    if (typeof gamesPage !== 'undefined') gamesPage.init();
    if (typeof settingsPage !== 'undefined') settingsPage.init();

    if ('serviceWorker' in navigator) {
      this._uvSwPromise = navigator.serviceWorker.register('/net/u.sw.js', { scope: '/cdn/u/' })
        .catch(err => console.warn('Service worker registration failed:', err));
      this._sjSwPromise = navigator.serviceWorker.register('/net/s.sw.js', { scope: '/cdn/s/' })
        .catch(err => console.warn('Worker registration failed:', err));
    }
  },

  async ensureUvReady() {
    if (!('serviceWorker' in navigator)) return;
    if (!this._uvSwPromise) {
      this._uvSwPromise = navigator.serviceWorker.register('/net/u.sw.js', { scope: '/cdn/u/' });
    }
    const reg = await this._uvSwPromise;
    if (reg && !reg.active) {
      await new Promise((resolve) => {
        const sw = reg.installing || reg.waiting;
        if (!sw) return resolve();
        sw.addEventListener('statechange', () => {
          if (sw.state === 'activated') resolve();
        });
        setTimeout(resolve, 2500);
      });
    }
  },

  async ensureScramjetReady() {
    if (!('serviceWorker' in navigator)) return;
    if (!this._sjSwPromise) {
      this._sjSwPromise = navigator.serviceWorker.register('/net/s.sw.js', { scope: '/cdn/s/' });
    }
    const reg = await this._sjSwPromise;
    if (reg && !reg.active) {
      await new Promise((resolve) => {
        const sw = reg.installing || reg.waiting;
        if (!sw) return resolve();
        sw.addEventListener('statechange', () => {
          if (sw.state === 'activated') resolve();
        });
        setTimeout(resolve, 2500);
      });
    }
    if (!this._bareMuxReady && typeof BareMux !== 'undefined') {
      const conn = new BareMux.BareMuxConnection('/net/bm.worker.js');
      await conn.setTransport('/net/bm.mod.mjs', [location.origin + '/net/transport/']);
      this._bareMuxReady = true;
    }
    if (!this.scramjet && typeof $scramjetLoadController === 'function') {
      const { ScramjetController } = $scramjetLoadController();
      this.scramjet = new ScramjetController({
        prefix: '/cdn/s/',
        files: {
          wasm: '/net/s.wasm',
          all: '/net/s.all.js',
          sync: '/net/s.sync.js'
        }
      });
      await this.scramjet.init();
    }
  },

  initLucide() {
    if (typeof lucide !== 'undefined') {
      lucide.createIcons();
    }
  },

  // =========================================================================
  // DROPDOWN MANAGEMENT
  // =========================================================================

  initDropdownDismiss() {
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.glass-dropdown')) {
        document.querySelectorAll('.glass-dropdown.open').forEach(d => d.classList.remove('open'));
        document.querySelectorAll('.dropdown-host-open').forEach(h => h.classList.remove('dropdown-host-open'));
      }
    });
  },

  toggleDropdown(id) {
    const target = document.getElementById(id);
    if (!target) return;
    const isOpen = target.classList.contains('open');
    document.querySelectorAll('.glass-dropdown.open').forEach(d => d.classList.remove('open'));
    document.querySelectorAll('.dropdown-host-open').forEach(h => h.classList.remove('dropdown-host-open'));
    if (!isOpen) {
      target.classList.add('open');
      const host = target.closest('.settings-card, .linkgen-card, .ai-sidebar-footer');
      if (host) host.classList.add('dropdown-host-open');
    }
  },

  selectAiModel(modelId, label) {
    const labelEl = document.getElementById('ai-model-label');
    const selectEl = document.getElementById('ai-model-select');
    const dropdown = document.getElementById('ai-model-dropdown');

    if (labelEl) labelEl.textContent = label || modelId;
    if (selectEl) selectEl.value = modelId;
    if (dropdown) {
      dropdown.querySelectorAll('.glass-dropdown-item').forEach(item => {
        item.classList.toggle('selected', item.textContent.trim() === (label || modelId));
      });
      dropdown.classList.remove('open');
    }

    if (typeof aiPage !== 'undefined' && typeof aiPage.changeModel === 'function') {
      aiPage.changeModel(modelId);
    }
  },

  // =========================================================================
  // TAB & VIEW MANAGEMENT
  // =========================================================================

  getViewIconSvg(route) {
    const icons = {
      home: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
      games: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" x2="10" y1="12" y2="12"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="15" x2="15.01" y1="13" y2="13"/><line x1="18" x2="18.01" y1="11" y2="11"/><rect width="20" height="12" x="2" y="6" rx="2"/></svg>',
      movies: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>',
      music: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
      ai: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/></svg>',
      chat: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>',
      vms: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>',
      linkgen: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" x2="16" y1="12" y2="12"/></svg>',
      settings: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
    };
    return icons[route] || icons.home;
  },

  renderTabs() {
    const list = document.getElementById('sidebar-tabs-list');
    if (!list) return;

    list.innerHTML = '<div class="sidebar-tab-indicator" id="sidebar-tab-indicator"></div>';

    this.tabs.forEach((tab) => {
      const el = document.createElement('div');
      el.className = 'sidebar-tab-item' + (tab.id === this.activeTabId ? ' active' : '');
      el.onclick = () => this.selectTab(tab.id);

      let iconHtml = '';
      if (tab.type === 'browser' && tab.url) {
        const domain = this.formatUrlTitle(tab.url);
        iconHtml = `<span class="sidebar-tab-icon-wrap"><img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32" class="sidebar-tab-favicon" alt="" onerror="this.style.display='none';this.parentElement.innerHTML='<svg viewBox=\\'0 0 24 24\\' width=\\'13\\' height=\\'13\\' fill=\\'none\\' stroke=\\'currentColor\\' stroke-width=\\'2\\'><circle cx=\\'12\\' cy=\\'12\\' r=\\'10\\'/><path d=\\'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20\\'/><path d=\\'M2 12h20\\'/></svg>'"></span>`;
      } else {
        const route = tab.route || (tab.viewId ? tab.viewId.replace('view-', '') : 'home');
        iconHtml = `<span class="sidebar-tab-icon-wrap" data-route="${this.escape(route)}">${this.getViewIconSvg(route)}</span>`;
      }

      el.innerHTML = `
        ${iconHtml}
        <span class="sidebar-tab-title">${this.escape(tab.title)}</span>
        ${this.tabs.length > 1 ? `
          <button type="button" class="sidebar-tab-close-btn" onclick="event.stopPropagation(); app.closeTab('${tab.id}')" title="Close Tab">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        ` : ''}
      `;

      list.appendChild(el);
    });

    this.updateTabIndicator();
  },

  updateTabIndicator() {
    const list = document.getElementById('sidebar-tabs-list');
    const indicator = document.getElementById('sidebar-tab-indicator');
    if (!list || !indicator) return;

    const activeEl = list.querySelector('.sidebar-tab-item.active');
    if (activeEl) {
      indicator.style.transform = `translateY(${activeEl.offsetTop}px)`;
      indicator.style.height = `${activeEl.offsetHeight}px`;
      indicator.style.opacity = '1';
    } else {
      indicator.style.opacity = '0';
    }
  },

  selectTab(id) {
    const tab = this.tabs.find(t => t.id === id);
    if (!tab) return;

    this.activeTabId = id;
    this.renderTabs();

    if (tab.type === 'browser') {
      if (tab.url && this._currentBrowserTabId !== tab.id) {
        this._currentBrowserTabId = tab.id;
        this.navigateToUrl(tab.url);
      } else {
        this.showBrowserStage(tab.url);
      }
    } else {
      const route = tab.route || 'home';
      document.querySelectorAll('.sidebar-nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-route') === route);
      });
      this.hideBrowserStage();
      this.switchView(tab.viewId || 'view-home');
      this.activatePageController(route);
    }
  },

  createNewTab(url = '') {
    const newId = 'tab-' + Date.now();
    const newTab = {
      id: newId,
      title: url ? this.formatUrlTitle(url) : 'Home',
      route: 'home',
      url: url,
      type: url ? 'browser' : 'view',
      viewId: 'view-home'
    };

    this.tabs.push(newTab);
    if (url) {
      this._currentBrowserTabId = newId;
      this.activeTabId = newId;
      this.renderTabs();
      this.navigateToUrl(url);
    } else {
      this.selectTab(newId);
    }
  },

  closeTab(id) {
    const idx = this.tabs.findIndex(t => t.id === id);
    if (idx === -1) return;

    const closingTab = this.tabs[idx];
    this.tabs.splice(idx, 1);

    if (closingTab.type === 'browser' && this._currentBrowserTabId === id) {
      this._currentBrowserTabId = null;
      const iframe = document.getElementById('browser-iframe');
      if (iframe) iframe.src = 'about:blank';
    }

    if (this.tabs.length === 0) {
      this.createNewTab();
      return;
    }

    if (this.activeTabId === id) {
      const nextTab = this.tabs[Math.max(0, idx - 1)];
      this.selectTab(nextTab.id);
    } else {
      this.renderTabs();
    }
  },

  switchTab(route) {
    const meta = this.viewMeta[route] || this.viewMeta.home;
    const targetRoute = this.viewMeta[route] ? route : 'home';

    document.querySelectorAll('.sidebar-nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-route') === targetRoute);
    });

    let existingTab = this.tabs.find(t => t.type === 'view' && t.route === targetRoute);
    if (!existingTab) {
      existingTab = {
        id: 'tab-' + Date.now() + '-' + targetRoute,
        title: meta.title,
        route: targetRoute,
        url: '',
        type: 'view',
        viewId: meta.viewId
      };
      this.tabs.push(existingTab);
    }
    this.activeTabId = existingTab.id;
    this.renderTabs();

    this.hideBrowserStage();
    this.switchView(meta.viewId);
    this.activatePageController(targetRoute);
    if (window.innerWidth <= 768) this.toggleMobileSidebar(false);
  },

  toggleMobileSidebar(force) {
    const open = typeof force === 'boolean' ? force : !document.body.classList.contains('mobile-sidebar-open');
    document.body.classList.toggle('mobile-sidebar-open', open);
  },

  activatePageController(route) {
    if (route === 'movies' && typeof moviesPage !== 'undefined' && !this._initializedViews.movies) {
      this._initializedViews.movies = true;
      moviesPage.init?.();
    } else if (route === 'music' && typeof musicPage !== 'undefined' && !this._initializedViews.music) {
      this._initializedViews.music = true;
      musicPage.init?.();
    } else if (route === 'ai' && typeof aiPage !== 'undefined' && !this._initializedViews.ai) {
      this._initializedViews.ai = true;
      aiPage.init?.();
    } else if (route === 'chat' && typeof chatPage !== 'undefined') {
      chatPage.onActivated?.();
    } else if (route === 'vms' && typeof vmsPage !== 'undefined') {
      vmsPage.onTabActivated?.();
    } else if (route === 'linkgen' && typeof linkgenPage !== 'undefined') {
      linkgenPage.init?.();
    }
  },

  openShortcut(key) {
    const map = {
      yt: 'https://www.youtube.com',
      dc: 'https://discord.com/app',
      gg: 'https://www.google.com',
      sp: 'https://open.spotify.com',
      ig: 'https://www.instagram.com',
      tt: 'https://www.tiktok.com'
    };
    if (map[key]) this.openUrl(map[key]);
  },

  switchView(viewId) {
    document.querySelectorAll('.tab-view').forEach(view => {
      view.classList.toggle('active', view.id === viewId);
    });
  },

  // =========================================================================
  // OMNIBAR & PROXY BROWSER
  // =========================================================================

  handleOmnibarSubmit(e) {
    e.preventDefault();
    const input = document.getElementById('midnight-omnibar-input');
    if (!input || !input.value.trim()) return;
    this.openUrl(input.value.trim());
  },

  handleHomeSearch(e) {
    e.preventDefault();
    const input = document.getElementById('home-search-input');
    if (!input || !input.value.trim()) return;
    this.openUrl(input.value.trim());
  },

  openUrl(query) {
    if (!query) return;

    let targetUrl = query.trim();
    const searchEngine = localStorage.getItem('midnight_search_engine') || 'https://www.google.com/search?q=%s';
    const isUrl = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(:\d+)?(\/.*)?$/.test(targetUrl);

    if (isUrl) {
      if (!/^https?:\/\//i.test(targetUrl)) {
        targetUrl = 'https://' + targetUrl;
      }
    } else {
      targetUrl = searchEngine.replace('%s', encodeURIComponent(targetUrl));
    }

    const currentTab = this.tabs.find(t => t.id === this.activeTabId);
    if (currentTab) {
      currentTab.type = 'browser';
      currentTab.url = targetUrl;
      currentTab.title = this.formatUrlTitle(targetUrl);
      this.renderTabs();
    } else {
      this.createNewTab(targetUrl);
      return;
    }

    this.navigateToUrl(targetUrl);
  },

  async navigateToUrl(url) {
    const iframe = document.getElementById('browser-iframe');
    const omnibarInput = document.getElementById('midnight-omnibar-input');

    if (omnibarInput) omnibarInput.value = url;
    this.showBrowserStage(url);

    const engine = localStorage.getItem('midnight_proxy_engine') || 'uv';
    let proxiedUrl = '';

    try {
      if (engine === 'scramjet') {
        await this.ensureScramjetReady();
        if (this.scramjet) {
          proxiedUrl = this.scramjet.encodeUrl(url);
        }
      } else if (engine === 'rammerhead') {
        const rhBase = (localStorage.getItem('midnight_rammerhead_url') || 'https://rammerhead-production-aa71d494.up.railway.app').trim().replace(/\/+$/, '');
        let sid = sessionStorage.getItem('async_rh_session_id');
        if (!sid) {
          const r = await fetch(`/api/net/session?server=${encodeURIComponent(rhBase)}`);
          const data = await r.json().catch(() => ({}));
          sid = (data.sid || '').trim();
          if (sid) sessionStorage.setItem('async_rh_session_id', sid);
        }
        if (sid) {
          proxiedUrl = `${rhBase}/${sid}/${url}`;
        }
      }

      if (!proxiedUrl) {
        await this.ensureUvReady();
        if (typeof __uv$config !== 'undefined') {
          proxiedUrl = __uv$config.prefix + __uv$config.encodeUrl(url);
        }
      }
    } catch (err) {
      console.warn('Proxy navigation error:', err);
      await this.ensureUvReady().catch(() => {});
      if (typeof __uv$config !== 'undefined') {
        proxiedUrl = __uv$config.prefix + __uv$config.encodeUrl(url);
      }
    }

    if (iframe && proxiedUrl) {
      iframe.src = proxiedUrl;
    }
  },

  showBrowserStage(url) {
    const stage = document.getElementById('browser-stage');
    const viewport = document.getElementById('midnight-viewport');
    if (stage) {
      stage.classList.add('active');
      stage.style.display = 'block';
    }
    if (viewport) viewport.style.display = 'none';

    const omnibarInput = document.getElementById('midnight-omnibar-input');
    if (omnibarInput && url) omnibarInput.value = url;
  },

  hideBrowserStage() {
    const stage = document.getElementById('browser-stage');
    const viewport = document.getElementById('midnight-viewport');
    if (stage) {
      stage.classList.remove('active');
      stage.style.display = 'none';
    }
    if (viewport) viewport.style.display = 'block';

    const omnibarInput = document.getElementById('midnight-omnibar-input');
    if (omnibarInput) omnibarInput.value = '';
  },

  formatUrlTitle(url) {
    try {
      const parsed = new URL(url);
      return parsed.hostname.replace('www.', '');
    } catch {
      return url.slice(0, 16);
    }
  },

  historyBack() {
    const iframe = document.getElementById('browser-iframe');
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.history.back();
    }
  },

  historyForward() {
    const iframe = document.getElementById('browser-iframe');
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.history.forward();
    }
  },

  reloadPage() {
    const iframe = document.getElementById('browser-iframe');
    if (iframe && iframe.src) {
      iframe.src = iframe.src;
    }
  },

  openAboutBlank() {
    const url = window.location.href;
    const win = window.open('about:blank', '_blank');
    if (!win) return;

    win.document.open();
    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head><title>Home - Classroom</title><link rel="icon" type="image/png" href="https://ssl.gstatic.com/classroom/favicon.png"><style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:none;overflow:hidden;}</style></head>
      <body><iframe src="${this.escape(url)}" allowfullscreen></iframe></body>
      </html>
    `);
    win.document.close();
  },

  // =========================================================================
  // FULLSCREEN MEDIA / GAME MODAL
  // =========================================================================

  openPlayer(url, title = 'Player') {
    const modal = document.getElementById('midnight-player-modal');
    const frame = document.getElementById('player-frame');
    const titleEl = document.getElementById('player-modal-title');

    if (titleEl) titleEl.textContent = title;
    if (frame) frame.src = url;
    if (modal) modal.classList.add('active');
  },

  openMediaModal(title, url, opts = {}) {
    this.openPlayer(url, title || 'Player');
  },

  closePlayer() {
    const modal = document.getElementById('midnight-player-modal');
    const frame = document.getElementById('player-frame');
    if (frame) frame.src = 'about:blank';
    if (modal) modal.classList.remove('active');
  },

  reloadPlayer() {
    const frame = document.getElementById('player-frame');
    if (frame && frame.src) frame.src = frame.src;
  },

  toggleFullscreen() {
    const frame = document.getElementById('player-frame');
    if (!frame) return;
    if (!document.fullscreenElement) {
      frame.requestFullscreen?.() || frame.webkitRequestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  },

  // =========================================================================
  // SIDEBAR
  // =========================================================================

  toggleSidebar() {
    const sidebar = document.getElementById('midnight-sidebar');
    const icon = document.getElementById('sidebar-collapse-icon');
    if (!sidebar) return;

    this.sidebarCollapsed = !this.sidebarCollapsed;
    sidebar.classList.toggle('collapsed', this.sidebarCollapsed);
    document.body.classList.toggle('sidebar-collapsed', this.sidebarCollapsed);

    if (icon) {
      icon.setAttribute('data-lucide', this.sidebarCollapsed ? 'chevron-right' : 'chevron-left');
      this.initLucide();
    }

    this.updateTabIndicator();
  },

  // =========================================================================
  // PANIC KEY & UNFOCUSED CLOAK
  // =========================================================================

  initPanicKey() {
    window.addEventListener('keydown', (e) => {
      const panicKey = localStorage.getItem('midnight_panic_key') || '`';
      const redirectUrl = localStorage.getItem('midnight_redirect_url') || 'https://docs.google.com';

      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

      if (e.key === panicKey) {
        window.location.replace(redirectUrl.startsWith('http') ? redirectUrl : 'https://' + redirectUrl);
      }
    });
  },

  initUnfocusedCloak() {
    const customTitle = localStorage.getItem('midnight_tab_title') || 'Home - Classroom';
    const customIcon = localStorage.getItem('midnight_tab_icon') || 'https://ssl.gstatic.com/classroom/favicon.png';
    document.title = customTitle;
    const link = document.querySelector("link[rel*='icon']");
    if (link) link.href = customIcon;
  },

  // =========================================================================
  // BACKGROUND ENGINE (12 ACHROMA ANIMATED SHADERS)
  // =========================================================================

  setBackgroundMode(mode) {
    const raw = String(mode || 'aurora').toLowerCase();
    this.bgMode = raw === 'gradient' ? 'aurora' : (raw === 'lines' ? 'threads' : raw);
    localStorage.setItem('midnight_bg_scene', this.bgMode);
  },

  getThemePalette() {
    const palettes = {
      default: { c1: [139, 92, 246],  c2: [59, 130, 246],  c3: [192, 132, 252] },
      black:   { c1: [161, 161, 170], c2: [63, 63, 70],    c3: [228, 228, 231] },
      white:   { c1: [229, 229, 229], c2: [148, 163, 184], c3: [255, 255, 255] },
      red:     { c1: [239, 68, 68],   c2: [185, 28, 28],   c3: [248, 113, 113] },
      orange:  { c1: [249, 115, 22],  c2: [234, 88, 12],   c3: [251, 146, 60]  },
      yellow:  { c1: [250, 204, 21],  c2: [202, 138, 4],   c3: [253, 224, 71]  },
      green:   { c1: [34, 197, 94],   c2: [22, 163, 74],   c3: [74, 222, 128]  },
      teal:    { c1: [20, 184, 166],  c2: [13, 148, 136],  c3: [45, 212, 191]  },
      blue:    { c1: [59, 130, 246],  c2: [37, 99, 235],   c3: [96, 165, 250]  },
      purple:  { c1: [139, 92, 246],  c2: [109, 40, 217],  c3: [167, 139, 250] },
      pink:    { c1: [236, 72, 153],  c2: [190, 24, 93],   c3: [244, 114, 182] }
    };
    const themeId = localStorage.getItem('midnight_theme_id') || 'default';
    return palettes[themeId] || palettes.default;
  },

  initBackgroundCanvas() {
    const canvas = document.getElementById('bg-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    window.addEventListener('resize', () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    });

    const stars = Array.from({ length: 110 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.5 + Math.random() * 1.4,
      p: Math.random() * Math.PI * 2,
      s: 0.4 + Math.random() * 1.4
    }));

    const parts = Array.from({ length: 58 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.0005,
      vy: (Math.random() - 0.5) * 0.0005,
      r: 1.1 + Math.random() * 2.1
    }));

    let step = 0;
    const self = this;
    let lastDraw = 0;

    const rgba = (rgb, a) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;

    function render(now) {
      requestAnimationFrame(render);
      if (now && now - lastDraw < 33) return;
      lastDraw = now || 0;
      step += 0.016;

      const pal = self.getThemePalette();
      const mode = self.bgMode || 'aurora';

      ctx.clearRect(0, 0, width, height);
      const baseGrad = ctx.createLinearGradient(0, 0, width, height);
      baseGrad.addColorStop(0, '#03050a');
      baseGrad.addColorStop(0.55, '#050812');
      baseGrad.addColorStop(1, '#020307');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, width, height);

      if (mode === 'none') {
        const g = ctx.createRadialGradient(width * 0.72, height * 0.75, 10, width * 0.72, height * 0.75, Math.max(width, height) * 0.6);
        g.addColorStop(0, rgba(pal.c1, 0.1));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      } else if (mode === 'aurora') {
        const bands = [
          { col: [59, 29, 143], y: 0.24, amp: 55, spd: 0.9, w: 220 },
          { col: pal.c1,        y: 0.36, amp: 70, spd: 0.7, w: 200 },
          { col: pal.c2,        y: 0.48, amp: 60, spd: 1.1, w: 190 }
        ];
        bands.forEach((b, bi) => {
          const g = ctx.createLinearGradient(0, height * (b.y - 0.18), 0, height * (b.y + 0.22));
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.45, rgba(b.col, 0.28));
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(0, height);
          for (let x = 0; x <= width; x += 44) {
            const y = height * b.y + Math.sin(x * 0.0024 + step * b.spd + bi) * b.amp + Math.cos(x * 0.0012 - step * 0.6) * 28;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(width, height);
          ctx.closePath();
          ctx.fill();
        });
      } else if (mode === 'plasma') {
        const orbs = [
          { cx: 0.3 + Math.sin(step * 0.7) * 0.15, cy: 0.35 + Math.cos(step * 0.6) * 0.15, col: pal.c3, a: 0.26, rad: 0.52 },
          { cx: 0.7 + Math.cos(step * 0.5) * 0.16, cy: 0.62 + Math.sin(step * 0.8) * 0.14, col: pal.c1, a: 0.24, rad: 0.56 },
          { cx: 0.5 + Math.sin(step * 0.4 + 2) * 0.2, cy: 0.48 + Math.cos(step * 0.5) * 0.18, col: pal.c2, a: 0.2, rad: 0.48 }
        ];
        orbs.forEach(o => {
          const r = Math.max(width, height) * o.rad;
          const g = ctx.createRadialGradient(width * o.cx, height * o.cy, 8, width * o.cx, height * o.cy, r);
          g.addColorStop(0, rgba(o.col, o.a));
          g.addColorStop(0.55, rgba(o.col, o.a * 0.3));
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, width, height);
        });
      } else if (mode === 'silk') {
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.lineWidth = 52;
          ctx.strokeStyle = rgba(i % 2 === 0 ? pal.c1 : pal.c3, 0.085);
          const y0 = height * (0.2 + i * 0.12);
          ctx.moveTo(-40, y0 + Math.sin(step * 0.6 + i) * 60);
          ctx.bezierCurveTo(
            width * 0.33, y0 + Math.cos(step * 0.7 + i * 0.8) * 110,
            width * 0.66, y0 - Math.sin(step * 0.6 + i * 1.1) * 110,
            width + 40, y0 + Math.cos(step * 0.5 + i) * 70
          );
          ctx.stroke();
        }
      } else if (mode === 'threads') {
        const lines = 22;
        for (let i = 0; i < lines; i++) {
          ctx.beginPath();
          ctx.lineWidth = 1.2;
          const alpha = Math.max(0.05, Math.sin((i / lines) * Math.PI) * 0.34);
          ctx.strokeStyle = rgba(i % 3 === 0 ? pal.c2 : pal.c1, alpha);
          const yOffset = (height / lines) * i;
          for (let x = 0; x <= width; x += 48) {
            const y = yOffset + Math.sin(x * 0.003 + step * 0.9 + i * 0.15) * 45 + Math.cos(x * 0.002 - step * 0.7) * 25;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (mode === 'galaxy') {
        const neb = ctx.createRadialGradient(width * 0.6, height * 0.42, 12, width * 0.6, height * 0.42, Math.max(width, height) * 0.65);
        neb.addColorStop(0, rgba(pal.c3, 0.18));
        neb.addColorStop(0.4, rgba(pal.c2, 0.14));
        neb.addColorStop(1, 'rgba(5, 5, 16, 0)');
        ctx.fillStyle = neb;
        ctx.fillRect(0, 0, width, height);
        stars.forEach(s => {
          const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(step * s.s * 2 + s.p));
          ctx.fillStyle = `rgba(255, 255, 255, ${tw})`;
          ctx.beginPath();
          ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (mode === 'beams') {
        for (let i = 0; i < 7; i++) {
          const xBase = width * ((i / 6) * 0.9 + 0.05) + Math.sin(step * 0.4 + i) * 55;
          const g = ctx.createLinearGradient(xBase - 120, 0, xBase + 160, height);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.5, rgba(i % 2 === 0 ? pal.c3 : pal.c1, 0.12));
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(xBase - 90, 0);
          ctx.lineTo(xBase + 40, 0);
          ctx.lineTo(xBase + 220, height);
          ctx.lineTo(xBase + 60, height);
          ctx.closePath();
          ctx.fill();
        }
      } else if (mode === 'prism') {
        const a = step * 0.35;
        const gx = width * 0.5 + Math.cos(a) * width * 0.35;
        const gy = height * 0.5 + Math.sin(a) * height * 0.35;
        const g = ctx.createLinearGradient(width - gx, height - gy, gx, gy);
        g.addColorStop(0, rgba(pal.c1, 0.22));
        g.addColorStop(0.5, rgba(pal.c2, 0.16));
        g.addColorStop(1, rgba(pal.c3, 0.22));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      } else if (mode === 'particles') {
        const pts = parts.map(p => {
          p.x = (p.x + p.vx + 1) % 1;
          p.y = (p.y + p.vy + 1) % 1;
          return { x: p.x * width, y: p.y * height, r: p.r };
        });
        ctx.lineWidth = 0.8;
        for (let i = 0; i < pts.length; i++) {
          ctx.fillStyle = rgba(i % 2 === 0 ? pal.c3 : pal.c1, 0.72);
          ctx.beginPath();
          ctx.arc(pts[i].x, pts[i].y, pts[i].r, 0, Math.PI * 2);
          ctx.fill();
          for (let j = i + 1; j < pts.length; j++) {
            const dx = pts[i].x - pts[j].x;
            const dy = pts[i].y - pts[j].y;
            const d2 = dx * dx + dy * dy;
            if (d2 < 14400) {
              ctx.strokeStyle = rgba(pal.c1, (1 - d2 / 14400) * 0.18);
              ctx.beginPath();
              ctx.moveTo(pts[i].x, pts[i].y);
              ctx.lineTo(pts[j].x, pts[j].y);
              ctx.stroke();
            }
          }
        }
      } else if (mode === 'ghostfibers') {
        for (let i = 0; i < 16; i++) {
          const xBase = width * ((i + 0.5) / 16);
          ctx.beginPath();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = rgba(i % 2 === 0 ? pal.c1 : pal.c2, 0.2);
          for (let y = 0; y <= height; y += 36) {
            const x = xBase + Math.sin(y * 0.008 + step + i * 0.5) * 38;
            if (y === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (mode === 'fluxlines') {
        const cx = width * 0.5;
        const cy = height * 1.12;
        const maxR = Math.hypot(width, height);
        for (let i = 0; i < 18; i++) {
          const r = ((i * 55 + step * 34) % maxR) + 40;
          ctx.beginPath();
          ctx.lineWidth = 1.3;
          ctx.strokeStyle = rgba(i % 2 === 0 ? pal.c1 : pal.c2, Math.max(0.04, 0.28 * (1 - r / maxR)));
          ctx.arc(cx, cy, r, Math.PI, Math.PI * 2);
          ctx.stroke();
        }
      } else if (mode === 'lightpillar') {
        const cx = width * (0.5 + Math.sin(step * 0.35) * 0.05);
        const pillar = ctx.createLinearGradient(cx - 180, 0, cx + 180, 0);
        pillar.addColorStop(0, 'rgba(0,0,0,0)');
        pillar.addColorStop(0.5, rgba(pal.c1, 0.3));
        pillar.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pillar;
        ctx.fillRect(cx - 180, 0, 360, height);
        const flare = ctx.createLinearGradient(0, 0, 0, height);
        flare.addColorStop(0, 'rgba(82, 39, 255, 0.2)');
        flare.addColorStop(0.55, rgba(pal.c3, 0.14));
        flare.addColorStop(1, 'rgba(255, 159, 252, 0.16)');
        ctx.fillStyle = flare;
        ctx.fillRect(0, 0, width, height);
      }
    }

    requestAnimationFrame(render);
  },

  escape(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
};

window.app = app;
function initApp() {
  if (app._booted) return;
  app._booted = true;
  app.init();
  setInterval(() => {
    const token = localStorage.getItem('async_chat_token');
    if (!token || document.hidden) return;
    const activeTab = document.querySelector('.tab-view.active')?.id;
    const type = activeTab === 'view-games' ? 'games' : (activeTab === 'view-movies' ? 'movies' : null);
    if (!type) return;
    fetch('/api/async-chat/economy/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ type })
    }).then(r => r.ok ? r.json() : null).then(d => {
      if (d && d.reward > 0 && window.chatPage && window.chatPage.user) {
        window.chatPage.user.coins = d.coins;
        window.chatPage.renderUserBar();
      }
    }).catch(() => {});
  }, 5 * 60 * 1000);
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
