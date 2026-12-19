/**
 * Async Movies & TV Explorer — Movy.sx-inspired UI + Vidy.st Streaming
 */
(function () {
  const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LIST_KEY = 'async_mov_watchlist';
  const ACCENT_HEX = '7DD3FC';

  function getWatchlist() {
    try {
      const arr = JSON.parse(localStorage.getItem(LIST_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function saveWatchlist(arr) {
    try { localStorage.setItem(LIST_KEY, JSON.stringify(arr.slice(0, 60))); } catch {}
  }

  function vidyUrl(type, id, season, ep) {
    if (type === 'tv') {
      const s = Number(season) || 1;
      const e = Number(ep) || 1;
      return `https://www.vidy.st/tv/${encodeURIComponent(id)}/${s}/${e}?color=${ACCENT_HEX}&autoplay=true&nextEpisode=true&episodeSelector=true&autoplayNextEpisode=true`;
    }
    return `https://www.vidy.st/movie/${encodeURIComponent(id)}?color=${ACCENT_HEX}&autoplay=true`;
  }

  const AsyncMovies = {
    initialized: false,
    tab: 'home',
    sortBy: 'popular',
    heroIdx: 0,
    heroTimer: null,
    data: { hero: null, trending: [], movies: [], shows: [], anime: [] },
    searchItems: null,

    async activate() {
      if (!this.initialized) {
        this.initialized = true;
        this.renderShell();
        await this.loadHome();
      }
    },

    isSaved(type, id) {
      return getWatchlist().some(x => String(x.id) === String(id) && x.rawType === type);
    },

    toggleSaved(item) {
      if (!item || !item.id) return false;
      const list = getWatchlist();
      const idx = list.findIndex(x => String(x.id) === String(item.id) && x.rawType === item.rawType);
      let added = false;
      if (idx >= 0) list.splice(idx, 1);
      else { list.unshift(item); added = true; }
      saveWatchlist(list);
      if (this.tab === 'list') this.renderMain();
      return added;
    },

    renderShell() {
      const root = document.getElementById('moviesRoot');
      if (!root) return;
      root.innerHTML = `
        <header class="mv-nav">
          <div class="mv-nav__brand">
            <span class="dock-ico dock-ico--cyan" style="width:30px;height:30px;border-radius:9px;">
              <svg class="ic" style="width:16px;height:16px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="3"/>
                <polygon points="10,9.5 16,12 10,14.5" fill="currentColor" stroke="none"/>
              </svg>
            </span>
            <span class="mv-brand-t">Movies &amp; TV</span>
          </div>
          <nav class="mv-pill" id="movTabs" aria-label="Movies navigation">
            <button class="mv-pill__b on" type="button" data-cat="home">Home</button>
            <button class="mv-pill__b" type="button" data-cat="movies">Movies</button>
            <button class="mv-pill__b" type="button" data-cat="shows">Shows</button>
            <button class="mv-pill__b" type="button" data-cat="anime">Anime</button>
            <button class="mv-pill__b" type="button" data-cat="list">My List</button>
          </nav>
          <form class="mv-search" id="movSearchForm" autocomplete="off">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input id="movQ" type="search" placeholder="Search movies, shows, and anime">
          </form>
        </header>
        <div id="movContent" class="mv-content">
          <div style="text-align:center;padding:80px 20px;color:var(--ink-3);">Loading Movy catalog...</div>
        </div>
      `;

      document.getElementById('movTabs')?.addEventListener('click', e => {
        const b = e.target.closest('.mv-pill__b[data-cat]');
        if (!b) return;
        this.searchItems = null;
        if (document.getElementById('movQ')) document.getElementById('movQ').value = '';
        this.tab = b.dataset.cat;
        document.querySelectorAll('#movTabs .mv-pill__b').forEach(x => x.classList.toggle('on', x === b));
        this.renderMain();
      });

      document.getElementById('movSearchForm')?.addEventListener('submit', async e => {
        e.preventDefault();
        const q = (document.getElementById('movQ')?.value || '').trim();
        if (!q) { this.searchItems = null; return this.renderMain(); }
        await this.search(q);
      });
    },

    async loadHome() {
      try {
        const r = await fetch('/api/tmdb/home');
        const d = await r.json();
        this.data = d || this.data;
        this.renderMain();
      } catch {
        const box = document.getElementById('movContent');
        if (box) box.innerHTML = '<div style="text-align:center;padding:80px 20px;color:#ff9e9e;">Could not load catalog right now.</div>';
      }
    },

    async search(q) {
      const box = document.getElementById('movContent');
      if (box) box.innerHTML = '<div style="text-align:center;padding:80px 20px;color:var(--ink-3);">Searching titles...</div>';
      try {
        const r = await fetch('/api/tmdb/search?q=' + encodeURIComponent(q));
        const d = await r.json();
        this.searchItems = Array.isArray(d.items) ? d.items : [];
        this.renderMain();
      } catch {
        this.searchItems = [];
        this.renderMain();
      }
    },

    renderHeroMarkup(slides) {
      if (!slides.length) return '';
      const h = slides[this.heroIdx % slides.length];
      const saved = this.isSaved(h.rawType, h.id);
      return `
        <section class="mv-hero" aria-roledescription="carousel">
          <img class="mv-hero__bg" src="${esc(h.backdrop || h.backdropCard || h.poster)}" alt="${esc(h.title)}">
          <div class="mv-hero__fade"></div>
          <div class="mv-hero__body">
            <div class="mv-hero__badges">
              <span class="mv-top-badge">TOP 10</span>
              <span class="mv-rank-txt">#${(this.heroIdx % slides.length) + 1} Trending</span>
            </div>
            <h1 class="mv-hero__title">${esc(h.title)}</h1>
            <div class="mv-hero__meta">
              <span class="mv-star"><i class="fa-solid fa-star"></i> ${esc(h.rating)}</span>
              ${h.year ? `<span>&middot; ${esc(h.year)}</span>` : ''}
              <span>&middot; ${esc(h.type)}</span>
            </div>
            <p class="mv-hero__ov">${esc(h.overview)}</p>
            <div class="mv-hero__acts">
              <button class="mv-btn mv-btn--primary" type="button" data-play-type="${esc(h.rawType)}" data-play-id="${esc(h.id)}" data-play-title="${esc(h.title)}">
                <i class="fa-solid fa-play"></i><span>Play</span>
              </button>
              <button class="mv-btn mv-btn--glass" type="button" data-info-type="${esc(h.rawType)}" data-info-id="${esc(h.id)}">
                <i class="fa-solid fa-circle-info"></i><span>More info</span>
              </button>
              <button class="mv-btn mv-btn--glass mv-btn--icon" type="button" data-save-hero="1" title="${saved ? 'Remove from List' : 'Add to List'}">
                <i class="fa-solid ${saved ? 'fa-check' : 'fa-plus'}"></i>
              </button>
            </div>
          </div>
          <div class="mv-hero__dots">
            ${slides.map((_, i) => `<button type="button" class="mv-hero__dot${i === (this.heroIdx % slides.length) ? ' on' : ''}" data-hero-idx="${i}" aria-label="Slide ${i + 1}"></button>`).join('')}
          </div>
        </section>
      `;
    },

    renderLandscapeCard(it, badge) {
      const img = it.backdropCard || it.backdrop || it.poster;
      return `
        <article class="mv-card" data-info-type="${esc(it.rawType)}" data-info-id="${esc(it.id)}">
          <div class="mv-card__media">
            <img src="${esc(img)}" alt="${esc(it.title)}" loading="lazy">
            ${badge ? `<span class="mv-card__badge">${esc(badge)}</span>` : ''}
            <button class="mv-card__play" type="button" data-play-type="${esc(it.rawType)}" data-play-id="${esc(it.id)}" data-play-title="${esc(it.title)}" aria-label="Play ${esc(it.title)}">
              <i class="fa-solid fa-play"></i>
            </button>
          </div>
          <div class="mv-card__t">${esc(it.title)}</div>
          <div class="mv-card__m">
            <span class="mv-star"><i class="fa-solid fa-star"></i> ${esc(it.rating)}</span>
            ${it.year ? `<span>&middot; ${esc(it.year)}</span>` : ''}
            <span>&middot; ${esc(it.type)}</span>
          </div>
        </article>
      `;
    },

    renderTop10Rail(items) {
      if (!items.length) return '';
      return `
        <section class="mv-rail">
          <div class="mv-rail__hd"><h2>TOP 10 on Async</h2></div>
          <div class="mv-rail__track mv-rail__track--top10">
            ${items.slice(0, 10).map((it, idx) => `
              <article class="mv-top10" data-info-type="${esc(it.rawType)}" data-info-id="${esc(it.id)}">
                <img class="mv-top10__bg" src="${esc(it.backdropCard || it.backdrop || it.poster)}" alt="${esc(it.title)}" loading="lazy">
                <div class="mv-top10__fade"></div>
                <span class="mv-top-badge mv-top10__rank">Top ${idx + 1}</span>
                <div class="mv-top10__in">
                  <h3>${esc(it.title)}</h3>
                  <p>${esc(it.overview)}</p>
                  <div class="mv-top10__acts">
                    <button class="mv-btn mv-btn--primary mv-btn--sm" type="button" data-play-type="${esc(it.rawType)}" data-play-id="${esc(it.id)}" data-play-title="${esc(it.title)}">
                      <i class="fa-solid fa-play"></i><span>Play</span>
                    </button>
                    <button class="mv-btn mv-btn--glass mv-btn--sm" type="button" data-info-type="${esc(it.rawType)}" data-info-id="${esc(it.id)}">Details</button>
                  </div>
                </div>
              </article>
            `).join('')}
          </div>
        </section>
      `;
    },

    renderRail(title, items, badge) {
      if (!items || !items.length) return '';
      return `
        <section class="mv-rail">
          <div class="mv-rail__hd"><h2>${esc(title)}</h2></div>
          <div class="mv-rail__track">
            ${items.map(it => this.renderLandscapeCard(it, badge)).join('')}
          </div>
        </section>
      `;
    },

    sortItems(arr) {
      const list = [...arr];
      if (this.sortBy === 'rating') list.sort((a, b) => parseFloat(b.rating || 0) - parseFloat(a.rating || 0));
      else if (this.sortBy === 'az') list.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
      return list;
    },

    renderMain() {
      const box = document.getElementById('movContent');
      if (!box) return;
      if (this.heroTimer) { clearInterval(this.heroTimer); this.heroTimer = null; }

      if (this.searchItems !== null) {
        const list = this.sortItems(this.searchItems);
        box.innerHTML = `
          <div class="mv-browse-hd">
            <div><h1>Search Results</h1><p>${list.length} titles found</p></div>
            <select class="mv-sort" id="movSortSel">
              <option value="popular"${this.sortBy === 'popular' ? ' selected' : ''}>Most popular</option>
              <option value="rating"${this.sortBy === 'rating' ? ' selected' : ''}>Top rated</option>
              <option value="az"${this.sortBy === 'az' ? ' selected' : ''}>Name (A-Z)</option>
            </select>
          </div>
          ${list.length ? `<div class="mv-grid">${list.map(it => this.renderLandscapeCard(it)).join('')}</div>` : '<div style="text-align:center;padding:60px 20px;color:var(--ink-3);">No matching movies or shows.</div>'}
        `;
        this.bindContent(box, []);
        return;
      }

      if (this.tab === 'home') {
        const slides = (this.data.trending || []).filter(x => x.backdrop || x.backdropCard).slice(0, 5);
        const myList = getWatchlist();
        box.innerHTML = `
          ${this.renderHeroMarkup(slides)}
          ${this.renderTop10Rail(this.data.trending || [])}
          ${myList.length ? this.renderRail('My List', myList, 'Saved') : ''}
          ${this.renderRail('Trending This Week', this.data.trending || [])}
          ${this.renderRail('Popular Movies', this.data.movies || [], 'HD')}
          ${this.renderRail('Popular TV Shows', this.data.shows || [])}
          ${this.renderRail('Anime', this.data.anime || [])}
        `;
        this.bindContent(box, slides);
        if (slides.length > 1) {
          this.heroTimer = setInterval(() => {
            if (!document.getElementById('v-movies')?.classList.contains('on')) return;
            this.heroIdx = (this.heroIdx + 1) % slides.length;
            const curHero = box.querySelector('.mv-hero');
            if (curHero) {
              curHero.outerHTML = this.renderHeroMarkup(slides);
              this.bindHeroControls(box, slides);
            }
          }, 7000);
        }
        return;
      }

      const labels = {
        movies: ['Movies', 'Discover popular & latest films'],
        shows: ['TV Shows', 'Binge-worthy series streaming now'],
        anime: ['Anime', 'Popular Japanese animation series'],
        list: ['My List', 'Your saved movies & shows']
      };
      const [heading, sub] = labels[this.tab] || ['Browse', ''];
      const raw = this.tab === 'list' ? getWatchlist() : (this.data[this.tab] || []);
      const list = this.sortItems(raw);
      box.innerHTML = `
        <div class="mv-browse-hd">
          <div><h1>${esc(heading)}</h1><p>${esc(sub)}</p></div>
          <select class="mv-sort" id="movSortSel">
            <option value="popular"${this.sortBy === 'popular' ? ' selected' : ''}>Most popular</option>
            <option value="rating"${this.sortBy === 'rating' ? ' selected' : ''}>Top rated</option>
            <option value="az"${this.sortBy === 'az' ? ' selected' : ''}>Name (A-Z)</option>
          </select>
        </div>
        ${list.length ? `<div class="mv-grid">${list.map(it => this.renderLandscapeCard(it)).join('')}</div>` : '<div style="text-align:center;padding:60px 20px;color:var(--ink-3);">Nothing here yet.</div>'}
      `;
      this.bindContent(box, []);
    },

    bindHeroControls(box, slides) {
      box.querySelectorAll('[data-hero-idx]').forEach(dot => {
        dot.addEventListener('click', () => {
          this.heroIdx = Number(dot.dataset.heroIdx) || 0;
          const curHero = box.querySelector('.mv-hero');
          if (curHero) {
            curHero.outerHTML = this.renderHeroMarkup(slides);
            this.bindHeroControls(box, slides);
          }
        });
      });
      box.querySelector('[data-save-hero]')?.addEventListener('click', () => {
        const h = slides[this.heroIdx % slides.length];
        if (!h) return;
        const added = this.toggleSaved(h);
        const btn = box.querySelector('[data-save-hero] i');
        if (btn) btn.className = `fa-solid ${added ? 'fa-check' : 'fa-plus'}`;
      });
    },

    bindContent(box, slides) {
      this.bindHeroControls(box, slides);
      document.getElementById('movSortSel')?.addEventListener('change', e => {
        this.sortBy = e.target.value;
        this.renderMain();
      });
      box.addEventListener('click', e => {
        const playBtn = e.target.closest('[data-play-id]');
        if (playBtn) {
          e.stopPropagation();
          this.openPlayer(playBtn.dataset.playType || 'movie', playBtn.dataset.playId, playBtn.dataset.playTitle || 'Watch');
          return;
        }
        const infoEl = e.target.closest('[data-info-id]');
        if (infoEl) {
          this.openDetails(infoEl.dataset.infoType || 'movie', infoEl.dataset.infoId);
        }
      });
    },

    async openPlayer(type, id, title, season = 1, ep = 1) {
      const modal = document.getElementById('movieModal');
      const body = document.getElementById('movieModalBody');
      if (!modal || !body) return;
      modal.hidden = false;
      document.documentElement.classList.add('locked');
      const close = () => { modal.hidden = true; body.innerHTML = ''; document.documentElement.classList.remove('locked'); };
      document.getElementById('movieScrim')?.addEventListener('click', close, { once: true });

      const rawSrc = vidyUrl(type, id, season, ep);
      let useProxy = typeof window.encodeProxyUrl === 'function';
      const resolveSrc = async () => (useProxy && typeof window.encodeProxyUrl === 'function')
        ? await window.encodeProxyUrl(rawSrc)
        : rawSrc;
      const src = await resolveSrc();
      const epTag = type === 'tv' ? ` &middot; S${Number(season) || 1}:E${Number(ep) || 1}` : '';
      body.innerHTML = `
        <div class="mv-player">
          <div class="mv-player__bar floating-win__drag" id="movPlayerDragBar">
            <button class="mv-btn mv-btn--glass mv-btn--sm" id="movPlayerBack" type="button"><i class="fa-solid fa-arrow-left"></i><span>Back</span></button>
            <div class="mv-player__title">${esc(title)}${epTag}</div>
            <div style="display:flex;align-items:center;gap:8px;">
              <button class="mv-btn mv-btn--glass mv-btn--sm" id="movPlayerProxy" type="button" title="Toggle Proxy">${useProxy ? 'Proxied' : 'Direct'}</button>
              <a class="mv-btn mv-btn--glass mv-btn--sm" href="${esc(rawSrc)}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-up-right-from-square"></i><span>New Tab</span></a>
              <button class="mv-btn mv-btn--glass mv-btn--sm" id="movPlayerInfo" type="button"><i class="fa-solid fa-circle-info"></i><span>Details</span></button>
            </div>
          </div>
          <iframe class="mv-player__frame" id="movPlayerFrame" credentialless src="${esc(src)}" title="${esc(title)}" allow="encrypted-media; autoplay *; fullscreen *" allowfullscreen></iframe>
        </div>
      `;
      if (typeof window.makeDraggable === 'function') window.makeDraggable(body, document.getElementById('movPlayerDragBar'));
      document.getElementById('movPlayerProxy')?.addEventListener('click', async (ev) => {
        useProxy = !useProxy;
        ev.currentTarget.textContent = useProxy ? 'Proxied' : 'Direct';
        const fr = document.getElementById('movPlayerFrame');
        if (fr) fr.src = await resolveSrc();
      });
      document.getElementById('movPlayerBack')?.addEventListener('click', close);
      document.getElementById('movPlayerInfo')?.addEventListener('click', () => this.openDetails(type, id));
    },

    async openDetails(type, id) {
      const modal = document.getElementById('movieModal');
      const body = document.getElementById('movieModalBody');
      if (!modal || !body) return;
      modal.hidden = false;
      document.documentElement.classList.add('locked');
      body.innerHTML = '<div style="padding:48px;text-align:center;color:var(--ink-3);">Loading details...</div>';

      const close = () => { modal.hidden = true; body.innerHTML = ''; document.documentElement.classList.remove('locked'); };
      document.getElementById('movieScrim')?.addEventListener('click', close, { once: true });

      try {
        const r = await fetch(`/api/tmdb/details/${encodeURIComponent(type || 'movie')}/${encodeURIComponent(id)}`);
        const d = await r.json();
        const rawType = type === 'tv' || d.rawType === 'tv' || Array.isArray(d.seasons) ? 'tv' : 'movie';
        const bgUrl = d.backdrop || d.backdropCard || d.poster || '';
        const genreLine = Array.isArray(d.genres) && d.genres.length ? d.genres.join(' · ') : d.type;
        const saved = this.isSaved(rawType, id);

        body.innerHTML = `
          <div class="mov-cin">
            <div class="mov-cin__hero" style="${bgUrl ? `background-image:url('${esc(bgUrl)}')` : ''}">
              <button class="mov-cin__x" id="movCloseBtn" type="button" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
              <div class="mov-cin__fade"></div>
              <div class="mov-cin__head">
                <h2 class="mov-cin__title">${esc(d.title)}</h2>
                <div class="mov-cin__actions">
                  <button class="mv-btn mv-btn--primary" id="movStreamBtn" type="button"><i class="fa-solid fa-play"></i><span>Play</span></button>
                  <button class="mv-btn mv-btn--glass" id="movListBtn" type="button"><i class="fa-solid ${saved ? 'fa-check' : 'fa-plus'}"></i><span>${saved ? 'In List' : 'Add to List'}</span></button>
                  ${d.trailerKey ? `<button class="mv-btn mv-btn--glass" id="movPlayTrailerBtn" type="button"><i class="fa-solid fa-film"></i><span>Trailer</span></button>` : ''}
                </div>
                <div class="mov-cin__meta">
                  <span class="mv-star"><i class="fa-solid fa-star"></i> ${esc(d.rating)}</span>
                  ${d.year ? `<span>&middot; ${esc(d.year)}</span>` : ''}
                  ${d.runtime ? `<span>&middot; ${Math.floor(d.runtime / 60) ? Math.floor(d.runtime / 60) + 'h ' : ''}${d.runtime % 60}m</span>` : ''}
                </div>
                <div class="mov-cin__genres">${esc(genreLine)}</div>
              </div>
            </div>
            <div class="mov-cin__body">
              <div id="movTrailerMount" hidden>
                ${d.trailerKey ? `<iframe class="mov-trailer" credentialless src="https://www.youtube-nocookie.com/embed/${esc(d.trailerKey)}?rel=0" title="${esc(d.title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>` : ''}
              </div>
              <p class="mov-cin__ov">${esc(d.overview)}</p>
              ${Array.isArray(d.cast) && d.cast.length ? `
                <div class="mov-cin__cast">
                  ${d.cast.slice(0, 6).map(c => `
                    <div class="mov-cast-card">
                      ${c.photo ? `<img src="${esc(c.photo)}" alt="${esc(c.name)}" loading="lazy">` : `<div class="mov-cast-ph"><i class="fa-solid fa-user"></i></div>`}
                      <span>${esc(c.name)}</span>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
              ${Array.isArray(d.seasons) && d.seasons.length ? `
                <div style="margin-top:18px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;">
                    <strong style="font-size:15px;color:#fff;">Episodes</strong>
                    <select class="mov-season-sel" id="movSeasonSel">
                      ${d.seasons.map(s => `<option value="${s.number || s.season_number}">${esc(s.name)} (${s.episodes || s.episode_count})</option>`).join('')}
                    </select>
                  </div>
                  <div class="mov-ep-grid" id="movEpList"></div>
                </div>
              ` : ''}
            </div>
          </div>
        `;
        document.getElementById('movCloseBtn')?.addEventListener('click', close);
        document.getElementById('movStreamBtn')?.addEventListener('click', () => {
          const sn = document.getElementById('movSeasonSel')?.value || 1;
          this.openPlayer(rawType, id, d.title, sn, 1);
        });
        document.getElementById('movListBtn')?.addEventListener('click', () => {
          const added = this.toggleSaved({
            id, rawType,
            type: rawType === 'tv' ? 'TV Series' : 'Movie',
            title: d.title, overview: d.overview, year: d.year, rating: d.rating,
            poster: d.poster, backdrop: d.backdrop, backdropCard: d.backdropCard
          });
          const lb = document.getElementById('movListBtn');
          if (lb) lb.innerHTML = `<i class="fa-solid ${added ? 'fa-check' : 'fa-plus'}"></i><span>${added ? 'In List' : 'Add to List'}</span>`;
        });
        document.getElementById('movPlayTrailerBtn')?.addEventListener('click', () => {
          const tm = document.getElementById('movTrailerMount');
          if (tm) tm.hidden = !tm.hidden;
        });

        const seasonSel = document.getElementById('movSeasonSel');
        if (seasonSel) {
          const loadSeason = async sn => {
            const list = document.getElementById('movEpList');
            if (list) list.innerHTML = '<span style="color:var(--ink-3);font-size:12.5px;">Loading episodes...</span>';
            try {
              const sr = await fetch(`/api/tmdb/tv/${encodeURIComponent(id)}/season/${encodeURIComponent(sn)}`);
              const sd = await sr.json();
              if (list) {
                list.innerHTML = (sd.episodes || []).map((ep, idx) => {
                  const epNum = ep.episode_number ?? ep.number ?? (idx + 1);
                  return `
                  <div class="mov-ep-card" data-ep-num="${epNum}" style="cursor:pointer;">
                    <div class="mov-ep-thumb">
                      ${ep.still ? `<img src="${esc(ep.still)}" alt="Episode ${epNum}" loading="lazy">` : `<div class="mov-ep-ph"><i class="fa-solid fa-film"></i></div>`}
                      <span class="mov-ep-num">E${epNum}</span>
                      ${ep.runtime ? `<span class="mov-ep-rt">${ep.runtime}m</span>` : ''}
                    </div>
                    <div class="mov-ep-info">
                      <div class="mov-ep-t">${esc(epNum + '. ' + (ep.name || 'Episode ' + epNum))}</div>
                      ${ep.overview ? `<div class="mov-ep-ov">${esc(ep.overview)}</div>` : ''}
                    </div>
                  </div>`;
                }).join('');
                list.querySelectorAll('[data-ep-num]').forEach(card => {
                  card.addEventListener('click', () => this.openPlayer('tv', id, d.title, sn, card.dataset.epNum));
                });
              }
            } catch {}
          };
          loadSeason(seasonSel.value);
          seasonSel.addEventListener('change', () => loadSeason(seasonSel.value));
        }
      } catch {
        body.innerHTML = '<div style="padding:32px;text-align:center;">Could not load details.<br><button class="btn btn--sm" id="movCloseBtn" type="button" style="margin-top:12px;">Close</button></div>';
        document.getElementById('movCloseBtn')?.addEventListener('click', close);
      }
    }
  };

  window.AsyncMovies = AsyncMovies;
})();
