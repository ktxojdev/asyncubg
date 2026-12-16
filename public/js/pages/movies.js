/**
 * Midnight - Cinema & Video Streaming
 */
const moviesPage = {
  loaded: false,
  currentTab: 'home',
  heroItem: null,
  homeData: {
    trending: [
      { id: 157336, title: 'Interstellar', type: 'Movie', rawType: 'movie', year: '2014', rating: '8.7', maturity: 'PG-13', genres: ['Sci-Fi', 'Adventure'], overview: 'When Earth becomes uninhabitable, a team of researchers travels through a wormhole in space in an attempt to ensure humanity\'s survival.', backdrop: 'https://image.tmdb.org/t/p/original/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg', poster: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg' },
      { id: 27205, title: 'Inception', type: 'Movie', rawType: 'movie', year: '2010', rating: '8.8', maturity: 'PG-13', genres: ['Action', 'Sci-Fi'], overview: 'Cobb steals information from his targets by entering their dreams.', backdrop: 'https://image.tmdb.org/t/p/original/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg', poster: 'https://image.tmdb.org/t/p/w500/edv5CZvWj09upOsy2Y6IwDhK8bt.jpg' },
      { id: 155, title: 'The Dark Knight', type: 'Movie', rawType: 'movie', year: '2008', rating: '9.0', maturity: 'PG-13', genres: ['Action', 'Crime'], overview: 'Batman raises the stakes in his war on crime with the help of Lt. Jim Gordon and District Attorney Harvey Dent.', backdrop: 'https://image.tmdb.org/t/p/original/dqK9Hag1054tghRQSqLSfrkvQnA.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/dqK9Hag1054tghRQSqLSfrkvQnA.jpg', poster: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg' },
      { id: 671, title: 'Harry Potter', type: 'Movie', rawType: 'movie', year: '2001', rating: '7.9', maturity: 'PG', genres: ['Adventure', 'Fantasy'], overview: 'An orphaned boy enrolls in a school of wizardry, where he learns the truth about himself, his family and the terrible evil that haunts the magical world.', backdrop: 'https://image.tmdb.org/t/p/original/5rrGVmRUmiNZiWD3Y4ke2Ez4U0.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/5rrGVmRUmiNZiWD3Y4ke2Ez4U0.jpg', poster: 'https://image.tmdb.org/t/p/w500/wuMc08IPKEatv9rnMNXvIDJJi40.jpg' },
      { id: 1399, title: 'Game of Thrones', type: 'TV Series', rawType: 'tv', year: '2011', rating: '8.4', maturity: 'TV-MA', genres: ['Sci-Fi & Fantasy', 'Drama'], overview: 'Nine noble families fight for control over the lands of Westeros, while an ancient enemy returns after being dormant for millennia.', backdrop: 'https://image.tmdb.org/t/p/original/2OMB0ynKlyIenMJWI2Dy9IWT4c.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/2OMB0ynKlyIenMJWI2Dy9IWT4c.jpg', poster: 'https://image.tmdb.org/t/p/w500/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg' },
      { id: 66732, title: 'Stranger Things', type: 'TV Series', rawType: 'tv', year: '2016', rating: '8.6', maturity: 'TV-14', genres: ['Sci-Fi & Fantasy', 'Drama'], overview: 'When a young boy vanishes, a small town uncovers a mystery involving secret experiments, terrifying supernatural forces and one strange little girl.', backdrop: 'https://image.tmdb.org/t/p/original/56v2KjBlU4XaOv9rVYEQypROD7P.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/56v2KjBlU4XaOv9rVYEQypROD7P.jpg', poster: 'https://image.tmdb.org/t/p/w500/49WJfeN0moxb9IPfGn8AIqMGskD.jpg' }
    ],
    movies: [
      { id: 157336, title: 'Interstellar', type: 'Movie', rawType: 'movie', year: '2014', rating: '8.7', maturity: 'PG-13', genres: ['Sci-Fi', 'Adventure'], overview: 'A team of explorers travel through a wormhole in space in an attempt to ensure humanity\'s survival.', backdrop: 'https://image.tmdb.org/t/p/original/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg', poster: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg' },
      { id: 27205, title: 'Inception', type: 'Movie', rawType: 'movie', year: '2010', rating: '8.8', maturity: 'PG-13', genres: ['Action', 'Sci-Fi'], overview: 'A thief who steals corporate secrets through the use of dream-sharing technology.', backdrop: 'https://image.tmdb.org/t/p/original/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg', poster: 'https://image.tmdb.org/t/p/w500/edv5CZvWj09upOsy2Y6IwDhK8bt.jpg' },
      { id: 155, title: 'The Dark Knight', type: 'Movie', rawType: 'movie', year: '2008', rating: '9.0', maturity: 'PG-13', genres: ['Action', 'Crime'], overview: 'When the menace known as the Joker wreaks havoc and chaos on the people of Gotham.', backdrop: 'https://image.tmdb.org/t/p/original/dqK9Hag1054tghRQSqLSfrkvQnA.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/dqK9Hag1054tghRQSqLSfrkvQnA.jpg', poster: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg' },
      { id: 299536, title: 'Avengers: Infinity War', type: 'Movie', rawType: 'movie', year: '2018', rating: '8.3', maturity: 'PG-13', genres: ['Action', 'Adventure'], overview: 'The Avengers and their allies must be willing to sacrifice all in an attempt to defeat the powerful Thanos.', backdrop: 'https://image.tmdb.org/t/p/original/mDfJG3LC3Dqb67GL5P7Ukba0RZT.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/mDfJG3LC3Dqb67GL5P7Ukba0RZT.jpg', poster: 'https://image.tmdb.org/t/p/w500/7WsyChQLEftFiDOVTGkv3hFpyyt.jpg' },
      { id: 550, title: 'Fight Club', type: 'Movie', rawType: 'movie', year: '1999', rating: '8.4', maturity: 'R', genres: ['Drama'], overview: 'An insomniac office worker looking for a way to change his life crosses paths with a devil-may-care soap maker.', backdrop: 'https://image.tmdb.org/t/p/original/hZkgoQYus5vegHoetLkCJzb17zJ.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/hZkgoQYus5vegHoetLkCJzb17zJ.jpg', poster: 'https://image.tmdb.org/t/p/w500/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg' }
    ],
    shows: [
      { id: 1399, title: 'Game of Thrones', type: 'TV Series', rawType: 'tv', year: '2011', rating: '8.4', maturity: 'TV-MA', genres: ['Sci-Fi & Fantasy', 'Drama'], overview: 'Nine noble families fight for control over the lands of Westeros.', backdrop: 'https://image.tmdb.org/t/p/original/2OMB0ynKlyIenMJWI2Dy9IWT4c.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/2OMB0ynKlyIenMJWI2Dy9IWT4c.jpg', poster: 'https://image.tmdb.org/t/p/w500/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg' },
      { id: 66732, title: 'Stranger Things', type: 'TV Series', rawType: 'tv', year: '2016', rating: '8.6', maturity: 'TV-14', genres: ['Sci-Fi & Fantasy', 'Drama'], overview: 'When a young boy vanishes, a small town uncovers a mystery involving secret experiments.', backdrop: 'https://image.tmdb.org/t/p/original/56v2KjBlU4XaOv9rVYEQypROD7P.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/56v2KjBlU4XaOv9rVYEQypROD7P.jpg', poster: 'https://image.tmdb.org/t/p/w500/49WJfeN0moxb9IPfGn8AIqMGskD.jpg' },
      { id: 1396, title: 'Breaking Bad', type: 'TV Series', rawType: 'tv', year: '2008', rating: '8.9', maturity: 'TV-MA', genres: ['Drama', 'Crime'], overview: 'A chemistry teacher diagnosed with terminal lung cancer turns to manufacturing and selling methamphetamine.', backdrop: 'https://image.tmdb.org/t/p/original/tsRy63Mu5cu8etL1X7ZLyf7UP1M.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/tsRy63Mu5cu8etL1X7ZLyf7UP1M.jpg', poster: 'https://image.tmdb.org/t/p/w500/ggFHVNu6YYI5L9pCfOacjizRGt.jpg' },
      { id: 94605, title: 'Arcane', type: 'TV Series', rawType: 'tv', year: '2021', rating: '8.8', maturity: 'TV-14', genres: ['Animation', 'Sci-Fi & Fantasy'], overview: 'Set in the utopian region of Piltover and the oppressed underground of Zaun.', backdrop: 'https://image.tmdb.org/t/p/original/fqldfq2t8mdgnX9ZPu5vN2mXjHk.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/fqldfq2t8mdgnX9ZPu5vN2mXjHk.jpg', poster: 'https://image.tmdb.org/t/p/w500/fqldfq2t8mdgnX9ZPu5vN2mXjHk.jpg' }
    ],
    anime: [
      { id: 1429, title: 'Attack on Titan', type: 'Anime', rawType: 'tv', year: '2013', rating: '8.7', maturity: 'TV-MA', genres: ['Animation', 'Action'], overview: 'After his hometown is destroyed and his mother is killed, young Eren Jaeger vows to cleanse the earth of the giant humanoid Titans.', backdrop: 'https://image.tmdb.org/t/p/original/hPqmXwWv09gBqR1b27k5jFjC0lY.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/hPqmXwWv09gBqR1b27k5jFjC0lY.jpg', poster: 'https://image.tmdb.org/t/p/w500/hPqmXwWv09gBqR1b27k5jFjC0lY.jpg' },
      { id: 85937, title: 'Demon Slayer', type: 'Anime', rawType: 'tv', year: '2019', rating: '8.7', maturity: 'TV-14', genres: ['Animation', 'Action'], overview: 'A youth who sells charcoal discovers that his entire family was slaughtered by a demon.', backdrop: 'https://image.tmdb.org/t/p/original/nTvM4mhqZlHIvUkIvdikWstvgTG.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/nTvM4mhqZlHIvUkIvdikWstvgTG.jpg', poster: 'https://image.tmdb.org/t/p/w500/xUfRZu2mi8jH6SzQEJGP6tjBuYj.jpg' },
      { id: 95479, title: 'Jujutsu Kaisen', type: 'Anime', rawType: 'tv', year: '2020', rating: '8.6', maturity: 'TV-14', genres: ['Animation', 'Action'], overview: 'A boy swallows a cursed talisman - the finger of a demon - and becomes cursed himself.', backdrop: 'https://image.tmdb.org/t/p/original/gmECEd1AsJO4Az5Fsg4tYSD6oB.jpg', backdropCard: 'https://image.tmdb.org/t/p/w780/gmECEd1AsJO4Az5Fsg4tYSD6oB.jpg', poster: 'https://image.tmdb.org/t/p/w500/hD8pZgL2d0t23Wn3kL12iZfW99c.jpg' }
    ]
  },
  activePlayback: {
    item: null,
    server: 'cinesrc',
    season: 1,
    episode: 1,
    seasonsList: []
  },
  watchlist: JSON.parse(localStorage.getItem('midnight_watchlist') || '[]'),
  itemsMap: {},
  ytFilter: 'all',
  ytQuery: '',
  ytData: { videos: [], shorts: [], channels: [] },
  ytFeedLoaded: false,

  safeImg(url) {
    if (!url) return 'https://image.tmdb.org/t/p/w500/hPqmXwWv09gBqR1b27k5jFjC0lY.jpg';
    if (url.includes('wsrv.nl/?url=')) {
      try {
        const decoded = decodeURIComponent(url.split('wsrv.nl/?url=')[1]);
        if (decoded.includes('image.tmdb.org')) return decoded;
      } catch (e) {}
    }
    return url;
  },

  async init() {
    this.heroItem = this.homeData.trending[0];
    this.updateHero(this.heroItem);
    this.renderHomeCarousels();
    this.bindSearchEvents();
    await this.loadHome();
  },

  bindSearchEvents() {
    const wrap = document.getElementById('cinema-search-wrap');
    const input = document.getElementById('movies-search-input');
    if (!input || input.dataset.bound) return;
    input.dataset.bound = '1';

    input.placeholder = 'Search movies, TV & anime...';

    input.addEventListener('input', () => {
      if (wrap) {
        wrap.classList.toggle('has-value', Boolean(input.value.trim()));
      }
    });

    input.addEventListener('blur', () => {
      if (!input.value.trim() && wrap) {
        wrap.classList.remove('expanded');
        wrap.classList.remove('has-value');
      }
    });
  },

  async loadHome() {
    try {
      const res = await fetch('/api/tmdb/home');
      const data = await res.json();
      if (data && (data.trending?.length || data.movies?.length)) {
        this.loaded = true;
        this.homeData = {
          trending: data.trending || this.homeData.trending,
          movies: data.movies || this.homeData.movies,
          shows: data.shows || this.homeData.shows,
          anime: data.anime || this.homeData.anime
        };
        this.heroItem = data.hero || this.homeData.trending[0] || this.homeData.movies[0];
        this.updateHero(this.heroItem);
        this.renderHomeCarousels();
      }
    } catch (err) {
      console.warn('TMDB live fetch fallback to local catalog:', err);
    }
  },

  switchNav(tab) {
    this.currentTab = tab;
    document.querySelectorAll('.cinema-nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
    });

    const rowsEl = document.getElementById('movies-rows-container');
    const gridSec = document.getElementById('movies-grid-section');
    const heroEl = document.getElementById('movies-hero');
    const ytSec = document.getElementById('media-youtube-section');
    const searchInput = document.getElementById('movies-search-input');

    if (searchInput) {
      if (tab === 'youtube') searchInput.placeholder = 'Search YouTube...';
      else if (tab === 'movies') searchInput.placeholder = 'Search movies...';
      else if (tab === 'shows') searchInput.placeholder = 'Search TV shows...';
      else if (tab === 'anime') searchInput.placeholder = 'Search anime...';
      else searchInput.placeholder = 'Search movies, TV & anime...';
    }

    if (tab === 'youtube') {
      if (heroEl) heroEl.style.display = 'flex';
      if (rowsEl) rowsEl.style.display = 'none';
      if (gridSec) gridSec.style.display = 'none';
      if (ytSec) ytSec.style.display = 'block';
      if (!this.ytFeedLoaded) {
        this.loadYouTubeFeed();
      } else if (this.ytData && this.ytData.videos && this.ytData.videos.length > 0) {
        this.updateYtHero(this.ytData.videos[0]);
      }
      return;
    }

    if (ytSec) ytSec.style.display = 'none';
    if (heroEl) heroEl.style.display = 'flex';

    if (tab === 'home') {
      if (rowsEl) rowsEl.style.display = 'flex';
      if (gridSec) gridSec.style.display = 'none';
      if (this.homeData.trending.length > 0) {
        this.updateHero(this.homeData.trending[0]);
        this.renderHomeCarousels();
      } else {
        this.loadHome();
      }
      return;
    }

    if (rowsEl) rowsEl.style.display = 'none';
    if (gridSec) gridSec.style.display = 'block';

    if (tab === 'movies') {
      this.loadCategory('/api/tmdb/movies', 'Popular Movies');
    } else if (tab === 'shows') {
      this.loadCategory('/api/tmdb/shows', 'Popular TV Series');
    } else if (tab === 'anime') {
      this.loadCategory('/api/tmdb/anime', 'Trending Anime');
    }
  },

  async loadCategory(endpoint, title) {
    const heading = document.getElementById('movies-grid-heading');
    const grid = document.getElementById('movies-grid');
    if (heading) heading.textContent = title;
    if (grid) grid.innerHTML = `<div style="padding:40px;color:var(--text-muted);">Loading ${title}...</div>`;

    try {
      const res = await fetch(endpoint);
      const data = await res.json();
      const items = data.items || [];
      if (items.length > 0) {
        this.updateHero(items[0]);
      }
      this.renderLandscapeGrid(items);
    } catch (e) {
      if (grid) grid.innerHTML = `<div style="padding:40px;color:var(--text-muted);">Failed to load ${title}.</div>`;
    }
  },

  updateHero(item) {
    if (!item) return;
    this.heroItem = item;

    const heroEl = document.getElementById('movies-hero');
    const eyebrowEl = document.getElementById('hero-eyebrow');
    const titleEl = document.getElementById('hero-title');
    const yearEl = document.getElementById('hero-year');
    const ratingEl = document.getElementById('hero-rating');
    const maturityEl = document.getElementById('hero-maturity');
    const genresEl = document.getElementById('hero-genres');
    const descEl = document.getElementById('hero-desc');

    if (heroEl && item.backdrop) {
      heroEl.style.backgroundImage = `url('${this.safeImg(item.backdrop)}')`;
    }
    if (eyebrowEl) {
      eyebrowEl.style.display = 'none';
      eyebrowEl.textContent = '';
    }
    if (titleEl) titleEl.textContent = item.title;
    if (yearEl) yearEl.textContent = item.year || '2025';
    if (ratingEl) {
      ratingEl.innerHTML = `<i data-lucide="star" style="width: 14px; height: 14px; fill: #facc15; stroke: #facc15; display: inline-block; vertical-align: -2px; margin-right: 4px;"></i>${this.escape(item.rating || '8.5')}`;
    }
    if (maturityEl) maturityEl.textContent = item.maturity || (item.rawType === 'tv' ? 'TV-14' : 'PG-13');
    if (genresEl) {
      const genres = Array.isArray(item.genres) ? item.genres : ['Drama', 'Sci-Fi'];
      genresEl.innerHTML = genres.map(g => `<span class="hero-genre-pill">${this.escape(g)}</span>`).join('');
    }
    if (descEl) descEl.textContent = item.overview || '';
  },

  renderHomeCarousels() {
    const container = document.getElementById('movies-rows-container');
    if (!container) return;

    const sections = [
      { id: 'row-trending', title: 'Trending Now', items: this.homeData.trending },
      { id: 'row-movies', title: 'Popular Movies', items: this.homeData.movies },
      { id: 'row-shows', title: 'Top TV Series', items: this.homeData.shows },
      { id: 'row-anime', title: 'Trending Anime', items: this.homeData.anime }
    ];

    container.innerHTML = sections.map(sec => `
      <div class="movies-row-section">
        <div class="movies-row-header">
          <h3 class="movies-row-title">${sec.title}</h3>
          <div class="movies-row-arrows">
            <button type="button" class="carousel-arrow-btn" onclick="moviesPage.scrollRow('${sec.id}', -620)" title="Scroll Left">
              <i data-lucide="chevron-left" style="width: 16px; height: 16px;"></i>
            </button>
            <button type="button" class="carousel-arrow-btn" onclick="moviesPage.scrollRow('${sec.id}', 620)" title="Scroll Right">
              <i data-lucide="chevron-right" style="width: 16px; height: 16px;"></i>
            </button>
          </div>
        </div>
        <div class="movies-carousel-track" id="${sec.id}">
          ${(sec.items || []).map(item => this.renderCardHtml(item)).join('')}
        </div>
      </div>
    `).join('');

    if (window.lucide) lucide.createIcons();
  },

  renderLandscapeGrid(items) {
    const grid = document.getElementById('movies-grid');
    if (!grid) return;

    if (!items || items.length === 0) {
      grid.innerHTML = `<div style="grid-column:1/-1;padding:48px;text-align:center;color:var(--text-muted);">No titles found.</div>`;
      return;
    }

    grid.innerHTML = items.map(item => this.renderCardHtml(item)).join('');
    if (window.lucide) lucide.createIcons();
  },

  renderCardHtml(item) {
    if (!item) return '';
    const key = `${item.rawType || 'movie'}_${item.id}`;
    this.itemsMap[key] = item;
    const rawImg = item.backdropCard || item.backdrop || item.poster || '';
    const img = this.safeImg(rawImg);
    const fallback = this.safeImg(item.poster || '');
    return `
      <div class="movie-landscape-card" onclick="moviesPage.openItemById('${key}')" role="button" tabindex="0">
        <img src="${img}" alt="${this.escape(item.title)}" loading="lazy" onerror="if(!this.dataset.p){this.dataset.p='1';this.src='${fallback}';}else{this.src='https://images.unsplash.com/photo-1534447677768-be436bb09401?w=500';}">
        <div class="movie-landscape-overlay">
          <div class="movie-landscape-title">${this.escape(item.title)}</div>
          <div class="movie-landscape-meta">
            <span style="color:#facc15;font-weight:700;display:inline-flex;align-items:center;gap:3px;"><i data-lucide="star" style="width:12px;height:12px;fill:#facc15;stroke:#facc15;"></i>${item.rating || '8.5'}</span>
            <span>•</span>
            <span>${item.year || '2025'}</span>
            <span>•</span>
            <span>${item.type || 'Movie'}</span>
          </div>
        </div>
      </div>
    `;
  },

  scrollRow(rowId, delta) {
    const el = document.getElementById(rowId);
    if (el) el.scrollBy({ left: delta, behavior: 'smooth' });
  },

  toggleSearchInput() {
    const wrap = document.getElementById('cinema-search-wrap');
    const input = document.getElementById('movies-search-input');
    if (!wrap || !input) return;
    if (wrap.classList.contains('expanded')) {
      if (input.value.trim()) {
        this.handleSearchKey({ key: 'Enter', preventDefault: () => {}, target: input });
      } else {
        wrap.classList.remove('expanded');
        wrap.classList.remove('has-value');
      }
      return;
    }
    wrap.classList.add('expanded');
    input.focus();
  },

  handleSearchKey(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = (e.target.value || '').trim();
      if (!q) return;
      if (this.currentTab === 'youtube') {
        this.handleYtSearch(q);
      } else {
        this.searchTMDB(q);
      }
    }
  },

  async searchTMDB(query) {
    if (!query || !query.trim()) return;
    const rowsEl = document.getElementById('movies-rows-container');
    const gridSec = document.getElementById('movies-grid-section');
    const heading = document.getElementById('movies-grid-heading');

    if (rowsEl) rowsEl.style.display = 'none';
    if (gridSec) gridSec.style.display = 'block';
    if (heading) heading.textContent = `Search Results for "${query.trim()}"`;

    try {
      const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(query.trim())}`);
      const data = await res.json();
      const items = data.items || [];
      if (items.length > 0) this.updateHero(items[0]);
      this.renderLandscapeGrid(items);
    } catch (err) {
      console.error('TMDB search error:', err);
    }
  },

  openItemById(key) {
    const item = this.itemsMap[key];
    if (item) {
      this.heroItem = item;
      this.showHeroInfo();
    }
  },

  openStreamFromEncoded(encoded) {
    try {
      const item = JSON.parse(decodeURIComponent(encoded));
      this.openStreamModal(item);
    } catch (e) {}
  },

  playHeroMovie() {
    if (!this.heroItem) return;
    if (this.currentTab === 'youtube' && this.heroItem.ytId) {
      this.playYtVideo(this.heroItem.ytId, this.heroItem.title);
      return;
    }
    this.openStreamModal(this.heroItem);
  },

  async openStreamModal(item) {
    if (!item) return;
    this.activePlayback.item = item;
    this.activePlayback.season = 1;
    this.activePlayback.episode = 1;
    this.activePlayback.seasonsList = [{ season_number: 1, episode_count: 24 }];
    this.activePlayback.episodesList = [];

    const isTv = item.rawType === 'tv';
    if (!this.activePlayback.server) this.activePlayback.server = 'vidlink';
    const streamUrl = this.buildStreamUrl(item.id, item.rawType, this.activePlayback.server, 1, 1);
    this.highlightServerPill(this.activePlayback.server);

    const modalTitle = isTv ? `${item.title} — Season 1` : item.title;

    if (window.app) {
      window.app.openMediaModal(modalTitle, streamUrl, { isCinema: true, isTv, isDirectEmbed: true });
    }
    this.startFailoverWatchdog('stream');

    // Populate TV season/episode dropdowns with real names
    if (isTv) {
      this.populateSeasonDropdown(this.activePlayback.seasonsList, 1);
      this.loadSeasonEpisodes(item.id, 1, 1);

      // Fetch exact season count in background
      fetch(`/api/tmdb/details/tv/${item.id}`)
        .then(r => r.json())
        .then(details => {
          if (details && Array.isArray(details.seasons) && details.seasons.length > 0) {
            this.activePlayback.seasonsList = details.seasons;
            this.populateSeasonDropdown(details.seasons, this.activePlayback.season);
          }
        })
        .catch(() => {});
    }
  },

  populateSeasonDropdown(seasons, selectedSeason) {
    const seasonSel = document.getElementById('media-season-select');
    if (!seasonSel) return;
    seasonSel.innerHTML = seasons.map(s =>
      `<option value="${s.season_number}" ${Number(s.season_number) === Number(selectedSeason) ? 'selected' : ''}>Season ${s.season_number}</option>`
    ).join('');
  },

  async loadSeasonEpisodes(showId, seasonNum, selectedEp = 1) {
    const epSel = document.getElementById('media-episode-select');
    const titleEl = document.getElementById('media-modal-title');
    const showTitle = this.activePlayback.item?.title || 'Series';

    if (titleEl) {
      titleEl.textContent = `${showTitle} — Season ${seasonNum}`;
    }

    if (epSel) {
      epSel.innerHTML = `<option value="${selectedEp}">Loading episodes...</option>`;
    }

    try {
      const res = await fetch(`/api/tmdb/tv/${showId}/season/${seasonNum}`);
      const data = await res.json();
      if (data && Array.isArray(data.episodes) && data.episodes.length > 0) {
        this.activePlayback.episodesList = data.episodes;
        if (epSel) {
          epSel.innerHTML = data.episodes.map(ep => `
            <option value="${ep.episode_number}" ${Number(ep.episode_number) === Number(selectedEp) ? 'selected' : ''}>
              ${ep.episode_number}. ${this.escape(ep.name)}
            </option>
          `).join('');
        }
        return;
      }
    } catch (e) {}

    // Fallback if network fails
    if (epSel) {
      const currentSeasonObj = (this.activePlayback.seasonsList || []).find(s => Number(s.season_number) === Number(seasonNum)) || { episode_count: 12 };
      const count = Math.max(1, Math.min(100, currentSeasonObj.episode_count || 12));
      let epHtml = '';
      for (let i = 1; i <= count; i++) {
        epHtml += `<option value="${i}" ${i === Number(selectedEp) ? 'selected' : ''}>Episode ${i}</option>`;
      }
      epSel.innerHTML = epHtml;
    }
  },

  onSeasonChange(seasonNum) {
    this.activePlayback.season = parseInt(seasonNum, 10) || 1;
    this.activePlayback.episode = 1;
    const showTitle = this.activePlayback.item?.title || 'Series';
    const titleEl = document.getElementById('media-modal-title');
    if (titleEl) {
      titleEl.textContent = `${showTitle} — Season ${this.activePlayback.season}`;
    }
    this.loadSeasonEpisodes(this.activePlayback.item.id, this.activePlayback.season, 1);
    this.reloadActiveStream();
  },

  onEpisodeChange(epNum) {
    this.activePlayback.episode = parseInt(epNum, 10) || 1;
    this.reloadActiveStream();
  },

  STREAM_SERVERS: ['cinesrc'],
  YT_SERVERS: ['direct'],
  currentYtServer: 'direct',
  activeYtItem: null,
  failoverTimer: null,

  stopFailoverWatchdog() {
    if (this.failoverTimer) {
      clearTimeout(this.failoverTimer);
      this.failoverTimer = null;
    }
  },

  startFailoverWatchdog() {
    // Disabled watchdog status badges per design requirements
    this.stopFailoverWatchdog();
  },

  switchServer(serverKey) {
    this.activePlayback.server = 'cinesrc';
    this.reloadActiveStream();
  },

  tryNextServer() {
    this.reloadActiveStream();
  },

  highlightServerPill(serverKey) {
    // Single provider: cinesrc
  },

  highlightYtServerPill(serverKey) {},

  switchYtServer(serverKey) {
    this.currentYtServer = 'direct';
    if (this.activeYtItem && this.activeYtItem.id) {
      const iframe = document.getElementById('media-modal-iframe');
      if (iframe) {
        iframe.src = this.buildYtEmbedUrl(this.activeYtItem.id);
      }
    }
  },

  tryNextYtServer() {},

  buildYtEmbedUrl(videoId) {
    return `/stream/yt/${encodeURIComponent(videoId)}`;
  },

  reloadActiveStream() {
    const { item, season, episode } = this.activePlayback;
    if (!item) return;
    const iframe = document.getElementById('media-modal-iframe');
    if (iframe) {
      const rawUrl = this.buildStreamUrl(item.id, item.rawType, 'cinesrc', season, episode);
      iframe.src = rawUrl;
    }
  },

  buildStreamUrl(id, rawType, server = 'cinesrc', season = 1, episode = 1) {
    const isTv = rawType === 'tv';
    return isTv
      ? `/stream/tv/${encodeURIComponent(id)}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}`
      : `/stream/movie/${encodeURIComponent(id)}`;
  },

  async showHeroInfo() {
    if (!this.heroItem) return;
    if (this.currentTab === 'youtube' && this.heroItem.ytId) {
      this.playYtVideo(this.heroItem.ytId, this.heroItem.title);
      return;
    }
    return this.showItemInfo(this.heroItem);
  },

  async showItemInfo(item) {
    if (!item) return;
    const modal = document.getElementById('movie-info-modal');
    const body = document.getElementById('movie-info-modal-body');
    if (!modal || !body) return;

    modal.style.display = 'flex';
    modal.classList.add('open');

    const renderModal = (info) => {
      const mediaType = (info.type || info.media_type || 'movie').toUpperCase();
      const backdropUrl = info.backdrop || info.poster || '';
      const rating = info.rating || info.vote_average ? Number(info.rating || info.vote_average).toFixed(1) : 'N/A';
      const year = info.year || (info.release_date || info.first_air_date || '').slice(0, 4) || '—';
      const maturity = info.maturity || (mediaType === 'TV' ? 'TV-14' : 'PG-13');
      const genres = Array.isArray(info.genres)
        ? info.genres.map(g => (typeof g === 'string' ? g : g.name)).filter(Boolean).join(', ')
        : '';
      const extraMeta = info.number_of_seasons
        ? `${info.number_of_seasons} Season${info.number_of_seasons > 1 ? 's' : ''}`
        : (info.runtime ? `${info.runtime} min` : '');
      const overview = (info.overview || '').trim() || 'No overview available for this title.';

      body.innerHTML = `
        <div style="position:relative;min-height:210px;display:flex;align-items:flex-end;padding:56px 24px 16px;background:${backdropUrl ? `url('${backdropUrl}') center/cover` : 'rgba(18,24,38,1)'};">
          <div style="position:absolute;inset:0;background:linear-gradient(to top, rgba(14,18,28,0.98) 6%, rgba(14,18,28,0.45) 60%, rgba(14,18,28,0.25) 100%);"></div>
          <button type="button" class="icon-btn" onclick="moviesPage.closeInfoModal()" style="position:absolute;top:14px;right:14px;z-index:2;background:rgba(0,0,0,0.6);color:#fff;border-radius:50%;width:34px;height:34px;">
            <i data-lucide="x"></i>
          </button>
          <div style="position:relative;z-index:1;width:100%;">
            <div style="font-size:11px;font-weight:700;color:var(--accent-blue);letter-spacing:0.12em;text-transform:uppercase;margin-bottom:4px;">${this.escape(mediaType)}</div>
            <h2 style="font-size:clamp(22px,3vw,28px);font-weight:800;line-height:1.2;color:#fff;margin:0;">${this.escape(info.title || info.name || 'Untitled')}</h2>
          </div>
        </div>
        <div style="padding:8px 24px 24px;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;font-size:13px;color:var(--text-muted);">
            <span style="color:#facc15;font-weight:700;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="star" style="width:13px;height:13px;fill:#facc15;stroke:#facc15;"></i>${this.escape(rating)}</span>
            <span>•</span>
            <span>${this.escape(year)}</span>
            <span>•</span>
            <span class="hero-maturity-badge">${this.escape(maturity)}</span>
            ${extraMeta ? `<span>•</span><span>${this.escape(extraMeta)}</span>` : ''}
            ${genres ? `<span>•</span><span>${this.escape(genres)}</span>` : ''}
          </div>
          <p style="font-size:14px;line-height:1.65;color:#e2e8f0;margin:0;">${this.escape(overview)}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:4px;">
            <button type="button" class="cinema-btn-play" onclick="moviesPage.closeInfoModal(); moviesPage.playItem(${JSON.stringify({ id: info.id, title: info.title || info.name, type: (info.type || info.media_type || 'movie').toLowerCase(), poster: info.poster || '', backdrop: info.backdrop || '' }).replace(/"/g, '&quot;')});">
              <i data-lucide="play" style="fill:currentColor;width:16px;height:16px;"></i>
              <span>Watch Now</span>
            </button>
            <button type="button" class="cinema-btn-info" onclick="moviesPage.closeInfoModal()">Close</button>
          </div>
        </div>
      `;
      if (window.lucide) lucide.createIcons();
    };

    renderModal(item);

    // Enrich missing details (genres, runtime/seasons, full overview) from TMDB details API
    const kind = (item.type || item.media_type || 'movie').toLowerCase() === 'tv' ? 'tv' : 'movie';
    if (item.id && (!item.overview || !item.genres?.length || (kind === 'tv' && !item.number_of_seasons))) {
      try {
        const res = await fetch(`/api/tmdb/details/${kind}/${encodeURIComponent(item.id)}`);
        if (res.ok) {
          const details = await res.json();
          if (details && !details.error) {
            renderModal({ ...item, ...details, type: kind });
          }
        }
      } catch {}
    }
  },

  closeInfoModal() {
    const modal = document.getElementById('movie-info-modal');
    if (modal) {
      modal.classList.remove('open');
      modal.style.display = 'none';
    }
  },

  toggleWatchlistHero() {
    if (!this.heroItem) return;
    const exists = this.watchlist.some(i => i.id === this.heroItem.id);
    if (exists) {
      this.watchlist = this.watchlist.filter(i => i.id !== this.heroItem.id);
    } else {
      this.watchlist.unshift(this.heroItem);
    }
    localStorage.setItem('midnight_watchlist', JSON.stringify(this.watchlist));
    localStorage.setItem('midnight_movies_watchlist', JSON.stringify(this.watchlist));
    if (window.app?.triggerAutoSync) window.app.triggerAutoSync();
  },

  showWatchlist() {
    const rowsEl = document.getElementById('movies-rows-container');
    const gridSec = document.getElementById('movies-grid-section');
    const heading = document.getElementById('movies-grid-heading');
    if (rowsEl) rowsEl.style.display = 'none';
    if (gridSec) gridSec.style.display = 'block';
    if (heading) heading.textContent = 'My Saved Watchlist';
    this.renderLandscapeGrid(this.watchlist);
  },

  // ==================== YOUTUBE NATIVE CINEMA ENGINE ====================
  updateYtHero(v) {
    if (!v) return;
    this.heroItem = {
      id: v.id,
      ytId: v.id,
      title: v.title,
      backdrop: v.thumbnail || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
      year: v.publishedTime || 'Trending',
      rating: v.views || 'YouTube',
      maturity: 'HD',
      genres: [v.channelTitle || 'YouTube Creator', 'Trending Now'],
      overview: v.description || 'Watch trending YouTube videos with proxied ad-free streaming on Midnight Cinema.'
    };

    const heroEl = document.getElementById('movies-hero');
    const titleEl = document.getElementById('hero-title');
    const yearEl = document.getElementById('hero-year');
    const ratingEl = document.getElementById('hero-rating');
    const maturityEl = document.getElementById('hero-maturity');
    const genresEl = document.getElementById('hero-genres');
    const descEl = document.getElementById('hero-desc');

    if (heroEl && this.heroItem.backdrop) {
      heroEl.style.backgroundImage = `url('${this.heroItem.backdrop}')`;
    }
    if (titleEl) titleEl.textContent = this.heroItem.title;
    if (yearEl) yearEl.textContent = this.heroItem.year;
    if (ratingEl) {
      ratingEl.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="#ef4444" style="display:inline-block; vertical-align:-2px; margin-right:4px;"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>${this.escape(this.heroItem.rating)}`;
    }
    if (maturityEl) maturityEl.textContent = 'YouTube';
    if (genresEl) {
      genresEl.innerHTML = this.heroItem.genres.map(g => `<span class="hero-genre-pill">${this.escape(g)}</span>`).join('');
    }
    if (descEl) descEl.textContent = this.heroItem.overview;
    if (window.lucide) lucide.createIcons();
  },

  async loadYouTubeFeed() {
    this.ytQuery = '';
    const feedContainer = document.getElementById('yt-feed-container');
    if (feedContainer) {
      feedContainer.innerHTML = `<div style="padding: 40px; color: var(--text-muted); text-align: center;">Loading trending YouTube videos &amp; shorts...</div>`;
    }

    try {
      const res = await fetch('/api/youtube/trending');
      const data = await res.json();
      this.ytData = {
        videos: data.videos || [],
        shorts: data.shorts || [],
        channels: data.channels || []
      };
      this.ytFeedLoaded = true;
      if (this.ytData.videos.length > 0) {
        this.updateYtHero(this.ytData.videos[0]);
      }
      this.renderYouTubeResults();
    } catch (e) {
      if (feedContainer) {
        feedContainer.innerHTML = `<div style="padding: 40px; color: var(--text-muted); text-align: center;">Could not load YouTube feed right now.</div>`;
      }
    }
  },

  async handleYtSearch(queryOrEvent) {
    let query = '';
    if (typeof queryOrEvent === 'string') {
      query = queryOrEvent.trim();
    } else {
      if (queryOrEvent && queryOrEvent.preventDefault) queryOrEvent.preventDefault();
      const input = document.getElementById('movies-search-input');
      query = input ? input.value.trim() : '';
    }

    if (!query) {
      this.loadYouTubeFeed();
      return;
    }

    this.ytQuery = query;
    this.closeChannelView();

    const feedContainer = document.getElementById('yt-feed-container');
    if (feedContainer) {
      feedContainer.innerHTML = `<div style="padding: 48px; color: var(--text-muted); text-align: center;">Searching YouTube videos, shorts &amp; channels for "${this.escape(query)}"...</div>`;
    }

    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      this.ytData = {
        videos: data.videos || [],
        shorts: data.shorts || [],
        channels: data.channels || []
      };
      if (this.ytData.videos.length > 0) {
        this.updateYtHero(this.ytData.videos[0]);
      }
      this.renderYouTubeResults();
    } catch (err) {
      if (feedContainer) {
        feedContainer.innerHTML = `<div style="padding: 40px; color: var(--text-muted); text-align: center;">Search failed. Please try again.</div>`;
      }
    }
  },

  clearYtSearch() {
    this.ytQuery = '';
    const searchInput = document.getElementById('movies-search-input');
    if (searchInput) searchInput.value = '';
    const wrap = document.getElementById('cinema-search-wrap');
    if (wrap) {
      wrap.classList.remove('has-value');
      wrap.classList.remove('expanded');
    }
    this.loadYouTubeFeed();
  },

  setYtFilter(filter) {
    this.ytFilter = filter;
    document.querySelectorAll('.yt-filter-pill').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-filter') === filter);
    });
    this.renderYouTubeResults();
  },

  renderYouTubeResults() {
    const feedContainer = document.getElementById('yt-feed-container');
    if (!feedContainer) return;

    const showAll = this.ytFilter === 'all';
    const showVideos = showAll || this.ytFilter === 'videos';
    const showShorts = showAll || this.ytFilter === 'shorts';
    const showChannels = showAll || this.ytFilter === 'channels';

    const videos = this.ytData.videos || [];
    const shorts = this.ytData.shorts || [];
    const channels = this.ytData.channels || [];

    // Search query active mode
    if (this.ytQuery) {
      feedContainer.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; flex-wrap: wrap; gap: 10px;">
          <h2 style="font-size: 20px; font-weight: 700; color: #fff;">Search Results for "${this.escape(this.ytQuery)}" (${videos.length})</h2>
          <button type="button" class="theme-btn" onclick="moviesPage.clearYtSearch()">Clear Search &amp; Back to Trending</button>
        </div>
        ${channels.length > 0 && showChannels ? `
          <div class="movies-row-section" style="margin-bottom: 28px;">
            <div class="movies-row-header">
              <h3 class="movies-row-title">Channels</h3>
            </div>
            <div class="movies-carousel-track" id="yt-search-channels">
              ${channels.map(c => this.renderYtChannelCardHtml(c)).join('')}
            </div>
          </div>
        ` : ''}
        ${shorts.length > 0 && showShorts ? `
          <div class="movies-row-section" style="margin-bottom: 28px;">
            <div class="movies-row-header">
              <h3 class="movies-row-title">Matching Shorts</h3>
            </div>
            <div class="movies-carousel-track" id="yt-search-shorts">
              ${shorts.map(s => this.renderYtShortCardHtml(s)).join('')}
            </div>
          </div>
        ` : ''}
        ${videos.length === 0 ? `
          <div style="padding: 48px; text-align: center; color: var(--text-muted);">No matching YouTube videos found.</div>
        ` : `
          <div class="movies-landscape-grid">
            ${videos.map(v => this.renderYtVideoCardHtml(v)).join('')}
          </div>
        `}
      `;
      if (window.lucide) lucide.createIcons();
      return;
    }

    // Browsing Trending / Filter Mode
    let sectionsHtml = '';

    // 1. Trending Videos Carousel (if showVideos)
    if (showVideos && videos.length > 0) {
      sectionsHtml += `
        <div class="movies-row-section">
          <div class="movies-row-header">
            <h3 class="movies-row-title">Trending on YouTube</h3>
            <div class="movies-row-arrows">
              <button type="button" class="carousel-arrow-btn" onclick="moviesPage.scrollRow('yt-videos-carousel', -620)" title="Scroll Left">
                <i data-lucide="chevron-left" style="width: 16px; height: 16px;"></i>
              </button>
              <button type="button" class="carousel-arrow-btn" onclick="moviesPage.scrollRow('yt-videos-carousel', 620)" title="Scroll Right">
                <i data-lucide="chevron-right" style="width: 16px; height: 16px;"></i>
              </button>
            </div>
          </div>
          <div class="movies-carousel-track" id="yt-videos-carousel">
            ${videos.slice(0, 12).map(v => this.renderYtVideoCardHtml(v)).join('')}
          </div>
        </div>
      `;
    }

    // 2. Shorts Carousel (if showShorts)
    if (showShorts && shorts.length > 0) {
      sectionsHtml += `
        <div class="movies-row-section">
          <div class="movies-row-header">
            <h3 class="movies-row-title">Trending Shorts</h3>
            <div class="movies-row-arrows">
              <button type="button" class="carousel-arrow-btn" onclick="moviesPage.scrollRow('yt-shorts-carousel', -420)" title="Scroll Left">
                <i data-lucide="chevron-left" style="width: 16px; height: 16px;"></i>
              </button>
              <button type="button" class="carousel-arrow-btn" onclick="moviesPage.scrollRow('yt-shorts-carousel', 420)" title="Scroll Right">
                <i data-lucide="chevron-right" style="width: 16px; height: 16px;"></i>
              </button>
            </div>
          </div>
          <div class="movies-carousel-track" id="yt-shorts-carousel">
            ${shorts.map(s => this.renderYtShortCardHtml(s)).join('')}
          </div>
        </div>
      `;
    }

    // 3. Featured Channels (if showChannels)
    if (showChannels && channels.length > 0) {
      sectionsHtml += `
        <div class="movies-row-section">
          <div class="movies-row-header">
            <h3 class="movies-row-title">Featured Creators &amp; Channels</h3>
            <div class="movies-row-arrows">
              <button type="button" class="carousel-arrow-btn" onclick="moviesPage.scrollRow('yt-channels-carousel', -500)" title="Scroll Left">
                <i data-lucide="chevron-left" style="width: 16px; height: 16px;"></i>
              </button>
              <button type="button" class="carousel-arrow-btn" onclick="moviesPage.scrollRow('yt-channels-carousel', 500)" title="Scroll Right">
                <i data-lucide="chevron-right" style="width: 16px; height: 16px;"></i>
              </button>
            </div>
          </div>
          <div class="movies-carousel-track" id="yt-channels-carousel">
            ${channels.map(c => this.renderYtChannelCardHtml(c)).join('')}
          </div>
        </div>
      `;
    }

    // 4. More Recommended Videos (Grid)
    if (showVideos && videos.length > 6) {
      sectionsHtml += `
        <div class="movies-row-section" style="margin-top: 10px;">
          <div class="movies-row-header">
            <h3 class="movies-row-title">Recommended Videos</h3>
          </div>
          <div class="movies-landscape-grid" id="yt-videos-grid">
            ${videos.slice(6).map(v => this.renderYtVideoCardHtml(v)).join('')}
          </div>
        </div>
      `;
    }

    feedContainer.innerHTML = sectionsHtml || `<div style="padding: 40px; color: var(--text-muted); text-align: center;">No YouTube content found for this filter.</div>`;
    if (window.lucide) lucide.createIcons();
  },

  renderYtVideoCardHtml(v) {
    if (!v) return '';
    const thumb = v.thumbnail || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;
    return `
      <div class="movie-landscape-card yt-cinema-card" onclick="moviesPage.playYtVideo('${v.id}', '${this.escapeAttr(v.title)}')">
        <img src="${thumb}" alt="" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=500'">
        ${v.duration ? `<span class="yt-duration-badge">${this.escape(v.duration)}</span>` : ''}
        <div class="yt-video-hover-play">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><polygon points="5 3 19 12 5 21 5 3"/></svg>
        </div>
        <div class="movie-landscape-overlay">
          <div class="movie-landscape-title" title="${this.escape(v.title)}">${this.escape(v.title)}</div>
          <div class="movie-landscape-meta">
            ${v.channelAvatar ? `<img src="${v.channelAvatar}" class="yt-author-micro-avatar" alt="" onerror="this.style.display='none'">` : ''}
            <span class="yt-author-name" onclick="event.stopPropagation(); moviesPage.openChannel('${v.channelId}')">${this.escape(v.channelTitle || 'YouTube')}</span>
            ${v.views ? `<span>• ${this.escape(v.views)}</span>` : ''}
            ${v.publishedTime ? `<span>• ${this.escape(v.publishedTime)}</span>` : ''}
          </div>
        </div>
      </div>
    `;
  },

  renderYtShortCardHtml(s) {
    if (!s) return '';
    return `
      <div class="yt-short-cinema-card" onclick="moviesPage.playYtShort('${s.id}', '${this.escapeAttr(s.title)}')">
        <img src="${s.thumbnail || ''}" alt="" loading="lazy">
        <div class="yt-short-badge">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M17.77 10.32l-1.2-.5L18 9.06a4.2 4.2 0 0 0-5.83-5.83L6.44 6.77A4.2 4.2 0 0 0 6 12.68l1.2.5L6 13.94a4.2 4.2 0 0 0 5.83 5.83l5.73-3.54a4.2 4.2 0 0 0 .21-5.91zM10 14.5v-5l4.5 2.5-4.5 2.5z"/></svg>
          <span>Shorts</span>
        </div>
        <div class="movie-landscape-overlay">
          <div class="yt-video-hover-play">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><polygon points="5 3 19 12 5 21 5 3"/></svg>
          </div>
          <div class="movie-landscape-title" title="${this.escape(s.title)}">${this.escape(s.title || 'YouTube Short')}</div>
          <div class="movie-landscape-meta">
            <span>${this.escape(s.views || 'Short')}</span>
          </div>
        </div>
      </div>
    `;
  },

  renderYtChannelCardHtml(c) {
    if (!c) return '';
    return `
      <div class="yt-channel-cinema-card" onclick="moviesPage.openChannel('${c.id}')">
        <img class="yt-channel-cinema-avatar" src="${c.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=160'}" alt="" onerror="this.src='https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=160'">
        <div class="yt-channel-cinema-title">${this.escape(c.title)}</div>
        <div class="yt-channel-cinema-sub">${this.escape(c.subscribers || c.handle || 'Creator')}</div>
        <button type="button" class="theme-btn" style="height: 26px; font-size: 11px; padding: 0 10px; margin-top: 4px;" onclick="event.stopPropagation(); moviesPage.openChannel('${c.id}')">
          <span>View</span>
        </button>
      </div>
    `;
  },

  async openChannel(channelId) {
    if (!channelId) return;
    const headerEl = document.getElementById('yt-channel-header');
    const videosGrid = document.getElementById('yt-channel-videos-grid');
    const channelView = document.getElementById('yt-channel-view');
    const feedContainer = document.getElementById('yt-feed-container');

    if (channelView) channelView.style.display = 'block';
    if (feedContainer) feedContainer.style.display = 'none';

    if (headerEl) {
      headerEl.innerHTML = `<div style="padding: 40px; text-align: center; color: var(--text-muted);">Loading channel profile...</div>`;
    }
    if (videosGrid) {
      videosGrid.innerHTML = '';
    }

    try {
      const res = await fetch(`/api/youtube/channel?id=${encodeURIComponent(channelId)}`);
      const data = await res.json();

      if (headerEl) {
        headerEl.innerHTML = `
          ${data.banner ? `<div class="yt-channel-banner" style="background-image: url('${data.banner}');"></div>` : '<div class="yt-channel-banner-fallback"></div>'}
          <div class="yt-channel-profile-row">
            <img class="yt-channel-large-avatar" src="${data.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200'}" alt="${this.escape(data.title)}">
            <div class="yt-channel-profile-details">
              <h1 class="yt-channel-profile-title">${this.escape(data.title || 'Channel')}</h1>
              <div class="yt-channel-profile-sub">${data.videos ? `${data.videos.length} Videos Loaded` : ''} • Channel ID: ${this.escape(data.id || channelId)}</div>
              ${data.description ? `<p class="yt-channel-profile-bio">${this.escape(data.description)}</p>` : ''}
            </div>
          </div>
        `;
      }

      if (videosGrid) {
        const vids = data.videos || [];
        if (vids.length === 0) {
          videosGrid.innerHTML = `<div style="padding: 30px; color: var(--text-muted);">No videos found on this channel.</div>`;
        } else {
          videosGrid.innerHTML = vids.map(v => this.renderYtVideoCardHtml(v)).join('');
        }
      }

      if (window.lucide) lucide.createIcons();
    } catch (e) {
      if (headerEl) {
        headerEl.innerHTML = `<div style="padding: 30px; text-align: center; color: var(--text-muted);">Failed to load channel details.</div>`;
      }
    }
  },

  closeChannelView() {
    const channelView = document.getElementById('yt-channel-view');
    const feedContainer = document.getElementById('yt-feed-container');
    if (channelView) channelView.style.display = 'none';
    if (feedContainer) feedContainer.style.display = 'block';
  },

  audioOnlyMode: false,
  ytPlaylists: JSON.parse(localStorage.getItem('midnight_yt_playlists') || '[]'),
  ytWatchHistory: JSON.parse(localStorage.getItem('midnight_yt_watch_history') || '[]'),

  toggleAudioOnly() {
    this.audioOnlyMode = !this.audioOnlyMode;
    const btn = document.getElementById('yt-audio-only-toggle');
    const text = document.getElementById('yt-audio-text');
    if (btn) btn.classList.toggle('active', this.audioOnlyMode);
    if (text) text.textContent = this.audioOnlyMode ? 'Audio Only (ON)' : 'Audio Mode';
    if (window.app?.showToast) {
      window.app.showToast(this.audioOnlyMode ? 'Background audio listening mode enabled.' : 'Standard video playback mode restored.');
    }
  },

  playYtVideo(videoId, title) {
    if (!videoId) return;
    if (!title && this.ytData && this.ytData.videos) {
      const found = this.ytData.videos.find(v => v.id === videoId);
      if (found) title = found.title;
    }
    const videoTitle = title || 'YouTube Video';
    this.activeYtItem = { id: videoId, title: videoTitle };

    // Track in watch history
    this.ytWatchHistory = [{ id: videoId, title: videoTitle, watchedAt: Date.now() }, ...this.ytWatchHistory.filter(v => v.id !== videoId)].slice(0, 50);
    localStorage.setItem('midnight_yt_watch_history', JSON.stringify(this.ytWatchHistory));
    if (window.app?.triggerAutoSync) window.app.triggerAutoSync();

    this.currentYtServer = 'direct';
    this.highlightYtServerPill('direct');
    const directUrl = this.buildYtEmbedUrl(videoId, 'direct');
    if (window.app && window.app.openMediaModal) {
      window.app.openMediaModal(videoTitle, directUrl, { isCinema: false, isTv: false, isYt: true, isDirectEmbed: true });
    }
    this.startFailoverWatchdog('yt');
  },

  playYtShort(shortId, title) {
    if (!shortId) return;
    if (!title && this.ytData && this.ytData.shorts) {
      const found = this.ytData.shorts.find(s => s.id === shortId);
      if (found) title = found.title;
    }
    const shortTitle = title || 'YouTube Short';
    this.activeYtItem = { id: shortId, title: shortTitle };

    this.currentYtServer = 'direct';
    this.highlightYtServerPill('direct');
    const directUrl = this.buildYtEmbedUrl(shortId, 'direct');
    if (window.app && window.app.openMediaModal) {
      window.app.openMediaModal(shortTitle, directUrl, { isCinema: false, isTv: false, isYt: true, isDirectEmbed: true });
    }
    this.startFailoverWatchdog('yt');
  },

  escape(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  escapeAttr(str) {
    if (!str) return '';
    return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
  }
};

window.moviesPage = moviesPage;
window.mediaPage = moviesPage;

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      if (window.moviesPage && typeof window.moviesPage.init === 'function') {
        window.moviesPage.init();
      }
    });
  } else {
    setTimeout(() => {
      if (window.moviesPage && typeof window.moviesPage.init === 'function') {
        window.moviesPage.init();
      }
    }, 50);
  }
}
