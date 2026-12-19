/**
 * Midnight - Games Catalog Controller
 */

const gamesPage = {
  currentProvider: 'gnmath',
  cloudProvider: 'astra',
  currentMode: 'local',
  favoritesOnly: false,
  favorites: JSON.parse(localStorage.getItem('midnight_game_favs') || '[]'),
  localGames: [],
  cloudGames: [],
  searchQuery: '',
  displayLimit: 120,
  _currentRendered: [],

  init() {
    this.loadGames(this.currentProvider);
  },

  setMode(mode) {
    this.currentMode = mode === 'cloud' ? 'cloud' : 'local';
    document.querySelectorAll('.games-mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-mode') === this.currentMode);
    });
    this.updateProviderDropdownForMode();
    this.displayLimit = 120;
    if (this.currentMode === 'cloud' && this.cloudGames.length === 0) {
      this.loadCloudGames(this.cloudProvider);
    } else {
      this.render();
    }
  },

  updateProviderDropdownForMode() {
    const dropdown = document.getElementById('games-provider-dropdown');
    const labelEl = document.getElementById('games-provider-label');
    const menu = dropdown?.querySelector('.glass-dropdown-menu');
    if (!dropdown || !menu) return;

    if (this.currentMode === 'cloud') {
      const cLabels = { astra: 'Astra', nowgg: 'Now.gg', easyfun: 'EasyFun.gg' };
      if (labelEl) labelEl.textContent = cLabels[this.cloudProvider] || 'Astra';
      menu.innerHTML = `
        <button type="button" class="glass-dropdown-item ${this.cloudProvider === 'astra' ? 'selected' : ''}" onclick="gamesPage.switchCloudProvider('astra', 'Astra')">
          <i class="fa-solid fa-cloud"></i><span>Astra</span>
        </button>
        <button type="button" class="glass-dropdown-item ${this.cloudProvider === 'nowgg' ? 'selected' : ''}" onclick="gamesPage.switchCloudProvider('nowgg', 'Now.gg')">
          <i class="fa-solid fa-bolt"></i><span>Now.gg</span>
        </button>
        <button type="button" class="glass-dropdown-item ${this.cloudProvider === 'easyfun' ? 'selected' : ''}" onclick="gamesPage.switchCloudProvider('easyfun', 'EasyFun.gg')">
          <i class="fa-solid fa-gamepad"></i><span>EasyFun.gg</span>
        </button>
      `;
    } else {
      const labels = { gnmath: 'GN-Math', truffled: 'Truffled', velara: 'Velara' };
      if (labelEl) labelEl.textContent = labels[this.currentProvider] || 'GN-Math';
      menu.innerHTML = `
        <button type="button" class="glass-dropdown-item ${this.currentProvider === 'gnmath' ? 'selected' : ''}" onclick="gamesPage.switchProvider('gnmath', 'GN-Math')">
          <i class="fa-solid fa-gamepad"></i><span>GN-Math</span>
        </button>
        <button type="button" class="glass-dropdown-item ${this.currentProvider === 'truffled' ? 'selected' : ''}" onclick="gamesPage.switchProvider('truffled', 'Truffled')">
          <i class="fa-solid fa-gamepad"></i><span>Truffled</span>
        </button>
        <button type="button" class="glass-dropdown-item ${this.currentProvider === 'velara' ? 'selected' : ''}" onclick="gamesPage.switchProvider('velara', 'Velara')">
          <i class="fa-solid fa-gamepad"></i><span>Velara</span>
        </button>
      `;
    }
    dropdown.classList.remove('open');
  },

  async switchCloudProvider(prov, label) {
    const labelEl = document.getElementById('games-provider-label');
    const dropdown = document.getElementById('games-provider-dropdown');
    if (labelEl) labelEl.textContent = label || 'Astra';
    if (dropdown) {
      dropdown.querySelectorAll('.glass-dropdown-item').forEach(item => {
        item.classList.toggle('selected', item.textContent.trim() === (label || 'Astra'));
      });
      dropdown.classList.remove('open');
    }
    this.cloudProvider = prov;
    this.displayLimit = 120;
    await this.loadCloudGames(prov);
  },

  async loadCloudGames(prov = 'astra') {
    const grid = document.getElementById('games-grid');
    if (grid) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:rgba(255,255,255,0.45);"><p style="font-size:13px;">Loading cloud catalog...</p></div>`;
    }
    try {
      const res = await fetch(`/api/cloud/games?provider=${encodeURIComponent(prov)}`);
      const data = await res.json();
      this.cloudGames = Array.isArray(data.games) ? data.games : [];
    } catch {
      this.cloudGames = [];
    }
    this.render();
  },

  toggleFavoritesFilter() {
    this.favoritesOnly = !this.favoritesOnly;
    const btn = document.getElementById('games-fav-filter-btn');
    if (btn) btn.classList.toggle('active', this.favoritesOnly);
    this.displayLimit = 120;
    this.render();
  },

  toggleFavorite(name, event) {
    if (event) event.stopPropagation();
    const idx = this.favorites.indexOf(name);
    if (idx === -1) {
      this.favorites.push(name);
    } else {
      this.favorites.splice(idx, 1);
    }
    localStorage.setItem('midnight_game_favs', JSON.stringify(this.favorites));
    this.render();
  },

  async switchProvider(prov, label) {
    const labelEl = document.getElementById('games-provider-label');
    const dropdown = document.getElementById('games-provider-dropdown');

    if (labelEl) labelEl.textContent = label || prov.toUpperCase();
    if (dropdown) {
      dropdown.querySelectorAll('.glass-dropdown-item').forEach(item => {
        item.classList.toggle('selected', item.textContent.trim() === (label || prov.toUpperCase()));
      });
      dropdown.classList.remove('open');
    }

    if (this.currentProvider === prov && this.localGames.length > 0) return;
    this.currentProvider = prov;
    this.displayLimit = 120;
    this.searchQuery = '';
    const searchInput = document.getElementById('games-search-input');
    if (searchInput) searchInput.value = '';
    await this.loadGames(prov);
  },

  async loadGames(prov) {
    const grid = document.getElementById('games-grid');
    if (grid) {
      grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: rgba(255,255,255,0.45);">
          <p style="font-size: 13px;">Loading games...</p>
        </div>
      `;
    }

    try {
      const res = await fetch(`/api/games?provider=${encodeURIComponent(prov)}&limit=4000`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      this.localGames = Array.isArray(data) ? data : (data.items || data.games || []);
      this.render();
    } catch (err) {
      console.warn(`Local API fetch failed, trying static fallback for ${prov}:`, err);
      try {
        const fallbackUrl = `/data/${prov}_clean.json`;
        const res2 = await fetch(fallbackUrl);
        const data2 = await res2.json();
        this.localGames = Array.isArray(data2) ? data2 : (data2.items || data2.games || []);
        this.render();
      } catch (e2) {
        if (grid) {
          grid.innerHTML = `<p style="grid-column: 1/-1; text-align:center; color: #f87171; font-size: 13px;">Failed to load games catalog.</p>`;
        }
        this.updateCountLabel(0, 0);
      }
    }
  },

  updateCountLabel(shown, total) {
    const countEl = document.getElementById('games-count-label');
    if (countEl) {
      countEl.innerHTML = `<strong>${shown}</strong> of ${total}`;
    }
  },

  handleSearch(val) {
    this.searchQuery = (val || '').toLowerCase().trim();
    this.displayLimit = 120;
    this.render();
  },

  loadMore() {
    this.displayLimit += 120;
    this.render();
  },

  getFiltered() {
    const baseList = this.currentMode === 'cloud' ? this.cloudGames : this.localGames;
    return baseList.filter(g => {
      const name = (g.name || g.title || '');
      if (this.searchQuery && !name.toLowerCase().includes(this.searchQuery)) {
        return false;
      }
      if (this.favoritesOnly && !this.favorites.includes(name)) {
        return false;
      }
      return true;
    });
  },

  render() {
    const grid = document.getElementById('games-grid');
    const loadMoreWrap = document.getElementById('games-load-more-wrap');
    if (!grid) return;

    const filtered = this.getFiltered();
    this._currentRendered = filtered;
    const totalCount = this.currentMode === 'cloud' ? this.cloudGames.length : this.localGames.length;
    this.updateCountLabel(filtered.length, totalCount);

    if (filtered.length === 0) {
      const msg = this.favoritesOnly
        ? 'No favorite games yet.'
        : (this.searchQuery ? `No games found matching "${this.escape(this.searchQuery)}"` : 'No games available.');
      grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: rgba(255,255,255,0.45);">
          <p style="font-size: 13px;">${msg}</p>
        </div>
      `;
      if (loadMoreWrap) loadMoreWrap.style.display = 'none';
      return;
    }

    const items = filtered.slice(0, this.displayLimit);

    grid.innerHTML = items.map((g, idx) => {
      const rawName = g.name || g.title || 'Game';
      const safeName = this.escape(rawName);
      const jsSafeName = rawName.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      const imgSrc = this.resolveImage(g);
      const isFav = this.favorites.includes(rawName);
      const mediaHtml = imgSrc
        ? `<img src="${imgSrc}" class="game-tile-img" alt="${safeName}" loading="lazy" onerror="gamesPage.handleImageError(this)">`
        : `<div class="game-tile-placeholder"><i class="fa-solid fa-gamepad"></i></div>`;

      return `
        <div class="game-tile" onclick="gamesPage.launchByIndex(${idx})" title="${safeName}">
          ${mediaHtml}
          <button type="button" class="game-tile-fav ${isFav ? 'active' : ''}" onclick="gamesPage.toggleFavorite('${jsSafeName}', event)" title="Favorite">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
          </button>
          <div class="game-tile-overlay">
            <span class="game-tile-title">${safeName}</span>
          </div>
        </div>
      `;
    }).join('');

    if (loadMoreWrap) {
      loadMoreWrap.style.display = filtered.length > this.displayLimit ? 'flex' : 'none';
    }
  },

  launchByIndex(idx) {
    const list = this._currentRendered || this.getFiltered();
    const game = list[idx];
    if (game) {
      this.launchGame(game);
    }
  },

  launchGame(g) {
    const title = g.name || g.title || 'Game';
    const rawUrl = g.launch_url || g.url || g.link || '';
    if (!rawUrl && !g.embedId) return;

    const targetUrl = (this.currentMode === 'cloud' && g.embedId)
      ? `/embed/${encodeURIComponent(g.embedId)}`
      : ((rawUrl.startsWith('http://') || rawUrl.startsWith('https://'))
        ? `/api/proxy?url=${encodeURIComponent(rawUrl)}`
        : rawUrl);

    if (typeof app !== 'undefined' && app.openPlayer) {
      app.openPlayer(targetUrl, title);
    } else if (typeof app !== 'undefined' && app.navigateToUrl) {
      app.navigateToUrl(rawUrl);
    }
  },

  resolveImage(g) {
    if (g.img) return g.img;
    if (g.image) return g.image;
    if (g.icon) return g.icon;
    if (g.thumbnail) return g.thumbnail;
    return '';
  },

  handleImageError(imgEl) {
    imgEl.onerror = null;
    const holder = document.createElement('div');
    holder.className = 'game-tile-placeholder';
    holder.innerHTML = '<i class="fa-solid fa-gamepad"></i>';
    imgEl.replaceWith(holder);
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
