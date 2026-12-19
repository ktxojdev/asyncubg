/**
 * Async Music Player — Spotify-style Layout & Draggable Dock
 */
(function () {
  const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DOCK_POS_KEY = 'async_music_dock_pos';
  const DOCK_COMPACT_KEY = 'async_music_dock_compact';
  const LIKED_KEY = 'async_music_liked';

  const ICONS = {
    prev: '<svg class="ic" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg>',
    next: '<svg class="ic" viewBox="0 0 24 24" fill="currentColor"><path d="m6 18 8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>',
    play: '<svg class="ic" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20"/></svg>',
    pause: '<svg class="ic" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
    note: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    grip: '<svg class="ic" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>',
    resize: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/></svg>',
    close: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>'
  };

  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  }

  function trackImg(t) {
    return t?.thumbnail || t?.cover || t?.thumb || t?.artwork || '';
  }

  function getLiked() {
    try {
      const arr = JSON.parse(localStorage.getItem(LIKED_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function saveLiked(arr) {
    try { localStorage.setItem(LIKED_KEY, JSON.stringify(arr.slice(0, 120))); } catch {}
  }

  function greeting() {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  }

  const AsyncMusic = {
    initialized: false,
    category: 'home',
    allTracks: [],
    tracks: [],
    selectedArtist: '',
    queue: [],
    currentIdx: -1,
    currentTrack: null,
    audio: null,
    shuffle: false,
    repeat: false,
    lyricsVisible: false,
    lyricsText: '',
    compactDock: localStorage.getItem(DOCK_COMPACT_KEY) === '1',

    isLiked(t) {
      if (!t) return false;
      return getLiked().some(x => (t.id && x.id === t.id) || (x.title === t.title && x.artist === t.artist));
    },

    toggleLike(t) {
      if (!t) return false;
      const list = getLiked();
      const idx = list.findIndex(x => (t.id && x.id === t.id) || (x.title === t.title && x.artist === t.artist));
      let added = false;
      if (idx >= 0) list.splice(idx, 1);
      else { list.unshift({ id: t.id || '', title: t.title || '', artist: t.artist || '', album: t.album || '', thumbnail: trackImg(t) }); added = true; }
      saveLiked(list);
      this.renderSidebar();
      this.renderPlayerBar();
      if (this.category === 'liked') { this.tracks = getLiked(); this.renderGrid(); }
      return added;
    },

    async activate() {
      if (!this.audio) {
        this.audio = new Audio();
        this.audio.volume = 0.85;
        this.audio.addEventListener('timeupdate', () => this.syncDockProgress());
        this.audio.addEventListener('ended', () => {
          if (this.repeat) { this.audio.currentTime = 0; this.audio.play().catch(() => {}); }
          else this.nextTrack();
        });
        this.audio.addEventListener('play', () => { this.renderPlayerBar(); this.renderDock(); });
        this.audio.addEventListener('pause', () => { this.renderPlayerBar(); this.renderDock(); });
      }
      if (!this.initialized) {
        this.initialized = true;
        this.renderShell();
        await this.loadCategory('home');
        window.AsyncBits?.initOptionWheel?.(
          'musicGenreWheel',
          ['All', 'Hip-Hop', 'Pop', 'R&B', 'Electronic', 'Lo-Fi', 'Rock', 'Indie'],
          'All',
          genre => {
            if (genre === 'All') { this.loadCategory('home'); return; }
            const qIn = document.getElementById('musQ');
            if (qIn) qIn.value = genre;
            this.searchTracks(genre);
          }
        );
      }
      this.renderPlayerBar();
    },

    renderShell() {
      const root = document.getElementById('musicRoot');
      if (!root) return;
      root.innerHTML = `
        <div class="sp-wrap">
          <aside class="sp-side">
            <div class="sp-nav" id="musTabs">
              <button class="sp-nav__b on" type="button" data-cat="home"><i class="fa-solid fa-house"></i><span>Home</span></button>
              <button class="sp-nav__b" type="button" data-cat="hot"><i class="fa-solid fa-fire"></i><span>Hot Hits</span></button>
              <button class="sp-nav__b" type="button" data-cat="aoty"><i class="fa-solid fa-compact-disc"></i><span>Albums</span></button>
              <button class="sp-nav__b" type="button" data-cat="artists"><i class="fa-solid fa-microphone-lines"></i><span>Artists</span></button>
            </div>
            <div class="sp-lib">
              <div class="sp-lib__hd"><i class="fa-solid fa-book-bookmark"></i><span>Your Library</span></div>
              <div id="spLibList" class="sp-lib__list"></div>
            </div>
          </aside>
          <div class="sp-main">
            <div class="sp-top">
              <form class="sp-search" id="musSearchForm" autocomplete="off">
                <i class="fa-solid fa-magnifying-glass"></i>
                <input id="musQ" type="search" placeholder="What do you want to play?">
              </form>
              <div class="sp-pills" id="musPills">
                <button class="sp-pill on" type="button" data-cat="home">All</button>
                <button class="sp-pill" type="button" data-cat="hot">Trending</button>
                <button class="sp-pill" type="button" data-cat="aoty">Albums</button>
                <button class="sp-pill" type="button" data-cat="liked">Liked</button>
              </div>
            </div>
            <div class="sp-scroll" id="musBody">
              <div id="musLyricsBox" class="mus-lyrics" hidden></div>
              <div class="ow-box" id="musicGenreWheel"></div>
              <div id="musQuickMount"></div>
              <div id="musSotdMount"></div>
              <div class="sp-sec-hd" id="musGridTitle">Trending Tracks</div>
              <div class="sp-grid" id="musGrid">
                <div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--ink-3);">Loading music...</div>
              </div>
            </div>
          </div>
        </div>
        <footer class="sp-bar" id="spPlayerBar"></footer>
      `;

      const handleCat = cat => {
        document.querySelectorAll('#musTabs .sp-nav__b, #musPills .sp-pill').forEach(x => x.classList.toggle('on', x.dataset.cat === cat));
        this.selectedArtist = '';
        if (cat === 'liked') {
          this.category = 'liked';
          this.tracks = getLiked();
          this.renderQuickPicks();
          this.renderSotd();
          this.renderGrid();
        } else if (cat === 'artists') {
          this.category = 'artists';
          this.tracks = [...this.allTracks];
          this.renderQuickPicks();
          this.renderSotd();
          this.renderGrid();
        } else {
          this.loadCategory(cat);
        }
      };

      document.getElementById('musTabs')?.addEventListener('click', e => {
        const b = e.target.closest('[data-cat]');
        if (b) handleCat(b.dataset.cat);
      });
      document.getElementById('musPills')?.addEventListener('click', e => {
        const b = e.target.closest('[data-cat]');
        if (b) handleCat(b.dataset.cat);
      });
      document.getElementById('musSearchForm')?.addEventListener('submit', e => {
        e.preventDefault();
        const q = (document.getElementById('musQ')?.value || '').trim();
        if (q) this.searchTracks(q);
      });

      this.renderSidebar();
      this.renderPlayerBar();
    },

    renderSidebar() {
      const box = document.getElementById('spLibList');
      if (!box) return;
      const liked = getLiked();
      const pool = this.allTracks.length ? this.allTracks : this.tracks;
      const map = new Map();
      pool.forEach(t => {
        const primary = String(t.artist || '').split(/[,&]|feat\./i)[0].trim();
        if (primary && !map.has(primary)) map.set(primary, { name: primary, img: trackImg(t) });
      });
      const artists = Array.from(map.values()).slice(0, 14);
      box.innerHTML = `
        <button class="sp-lib-item${this.category === 'liked' ? ' on' : ''}" type="button" data-lib-liked="1">
          <span class="sp-lib-av sp-lib-av--liked"><i class="fa-solid fa-heart"></i></span>
          <div class="sp-lib-meta"><b>Liked Songs</b><small>${liked.length} songs</small></div>
        </button>
        ${artists.map(a => `
          <button class="sp-lib-item${this.selectedArtist === a.name ? ' on' : ''}" type="button" data-lib-artist="${esc(a.name)}">
            <span class="sp-lib-av">${a.img ? `<img src="${esc(a.img)}" alt="" onerror="this.remove()">` : ICONS.note}</span>
            <div class="sp-lib-meta"><b>${esc(a.name)}</b><small>Artist</small></div>
          </button>
        `).join('')}
      `;
      box.querySelector('[data-lib-liked]')?.addEventListener('click', () => {
        this.category = 'liked';
        this.selectedArtist = '';
        this.tracks = getLiked();
        this.renderSidebar();
        this.renderQuickPicks();
        this.renderSotd();
        this.renderGrid();
      });
      box.querySelectorAll('[data-lib-artist]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.category = 'artists';
          this.selectedArtist = btn.dataset.libArtist || '';
          const src = this.allTracks.length ? this.allTracks : this.tracks;
          this.tracks = src.filter(t => String(t.artist || '').toLowerCase().includes(this.selectedArtist.toLowerCase()));
          this.renderSidebar();
          this.renderQuickPicks();
          this.renderSotd();
          this.renderGrid();
        });
      });
    },

    async loadCategory(cat) {
      this.category = cat;
      const grid = document.getElementById('musGrid');
      if (grid) grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--ink-3);">Loading tracks...</div>';
      try {
        const feedCat = cat === 'home' ? 'featured' : cat;
        const r = await fetch('/api/music/feed?category=' + encodeURIComponent(feedCat));
        const d = await r.json();
        let items = Array.isArray(d.items) ? d.items : [];
        if (!items.length) {
          const hr = await fetch('/api/music/home');
          const hd = await hr.json();
          if (Array.isArray(hd)) hd.forEach(s => { if (Array.isArray(s.tracks)) items.push(...s.tracks); });
        }
        this.tracks = items;
        if (cat === 'home' || !this.allTracks.length) this.allTracks = items;
        this.renderSidebar();
        this.renderQuickPicks();
        this.renderSotd();
        this.renderGrid();
      } catch {
        if (grid) grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:#ff9e9e;">Could not load music feed.</div>';
      }
    },

    async searchTracks(q) {
      this.category = 'search';
      this.selectedArtist = '';
      const grid = document.getElementById('musGrid');
      if (grid) grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--ink-3);">Searching...</div>';
      try {
        const r = await fetch('/api/music/search?q=' + encodeURIComponent(q));
        const d = await r.json();
        this.tracks = Array.isArray(d) ? d : (d.items || []);
        this.renderQuickPicks();
        this.renderSotd();
        this.renderGrid();
      } catch {
        if (grid) grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:#ff9e9e;">Search failed.</div>';
      }
    },

    renderQuickPicks() {
      const mount = document.getElementById('musQuickMount');
      if (!mount) return;
      if (this.category !== 'home' || !this.tracks.length) { mount.innerHTML = ''; return; }
      const picks = this.tracks.slice(0, 6);
      mount.innerHTML = `
        <h2 class="sp-greet">${greeting()}</h2>
        <div class="sp-quick">
          ${picks.map((t, i) => `
            <button class="sp-quick__card" type="button" data-qidx="${i}">
              <div class="sp-quick__art">${trackImg(t) ? `<img src="${esc(trackImg(t))}" alt="">` : ICONS.note}</div>
              <span class="sp-quick__t">${esc(t.title)}</span>
              <span class="sp-quick__play">${ICONS.play}</span>
            </button>
          `).join('')}
        </div>
      `;
      mount.querySelectorAll('[data-qidx]').forEach(b => {
        b.addEventListener('click', () => {
          this.queue = [...this.tracks];
          this.playIndex(Number(b.dataset.qidx));
        });
      });
    },

    renderSotd() {
      const mount = document.getElementById('musSotdMount');
      if (!mount) return;
      const pool = this.allTracks.length ? this.allTracks : this.tracks;
      if (!pool.length || this.category !== 'home') { mount.innerHTML = ''; return; }
      const pick = pool[Math.floor(Date.now() / 86400000) % pool.length];
      const img = trackImg(pick);
      mount.innerHTML = `
        <div class="mus-sotd">
          <div class="mus-sotd__art">${img ? `<img src="${esc(img)}" alt="" onerror="this.remove()">` : ICONS.note}</div>
          <div class="mus-sotd__meta">
            <span class="mus-sotd__tag">${ICONS.note}<span>Featured Track</span></span>
            <h3>${esc(pick.title)}</h3>
            <p>${esc(pick.artist)}${pick.album ? ' &middot; ' + esc(pick.album) : ''}</p>
          </div>
          <button class="sp-play-fab" id="musSotdPlay" type="button" aria-label="Play featured">${ICONS.play}</button>
        </div>
      `;
      document.getElementById('musSotdPlay')?.addEventListener('click', () => {
        this.queue = [...pool];
        const idx = pool.findIndex(x => x.id === pick.id);
        this.playIndex(idx >= 0 ? idx : 0);
      });
    },

    renderGrid() {
      const grid = document.getElementById('musGrid');
      const titleEl = document.getElementById('musGridTitle');
      if (!grid) return;

      const headings = {
        home: 'Made For You',
        hot: 'Hot Hits',
        aoty: 'Popular Albums',
        liked: 'Liked Songs',
        search: 'Search Results',
        artists: this.selectedArtist ? this.selectedArtist : 'Popular Artists'
      };
      if (titleEl) titleEl.textContent = headings[this.category] || 'Tracks';

      if (this.category === 'artists' && !this.selectedArtist) {
        const pool = this.allTracks.length ? this.allTracks : this.tracks;
        const amap = new Map();
        pool.forEach(t => {
          const primary = String(t.artist || '').split(/[,&]|feat\./i)[0].trim();
          if (!primary) return;
          if (!amap.has(primary)) amap.set(primary, { name: primary, img: trackImg(t), count: 0 });
          amap.get(primary).count++;
        });
        const artists = Array.from(amap.values());
        grid.className = 'sp-grid';
        grid.innerHTML = artists.length ? artists.map(a => `
          <button class="sp-card" type="button" data-pick-artist="${esc(a.name)}">
            <div class="sp-card__art sp-card__art--round">${a.img ? `<img src="${esc(a.img)}" alt="" loading="lazy">` : ICONS.note}</div>
            <div class="sp-card__t">${esc(a.name)}</div>
            <div class="sp-card__a">${a.count} ${a.count === 1 ? 'track' : 'tracks'}</div>
          </button>
        `).join('') : '<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--ink-3);">No artists found.</div>';
        grid.querySelectorAll('[data-pick-artist]').forEach(btn => {
          btn.addEventListener('click', () => {
            this.selectedArtist = btn.dataset.pickArtist;
            this.tracks = pool.filter(t => String(t.artist || '').toLowerCase().includes(this.selectedArtist.toLowerCase()));
            this.renderSidebar();
            this.renderGrid();
          });
        });
        return;
      }

      if (!this.tracks.length) {
        grid.className = 'sp-grid';
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--ink-3);">${this.category === 'liked' ? 'No liked songs yet. Click the heart icon on any track!' : 'No tracks found.'}</div>`;
        return;
      }

      if (this.category === 'liked' || this.selectedArtist) {
        grid.className = 'sp-table';
        grid.innerHTML = this.tracks.map((t, i) => {
          const img = trackImg(t);
          const isPlaying = this.currentTrack && (this.currentTrack.id === t.id || (this.currentTrack.title === t.title && this.currentTrack.artist === t.artist));
          const liked = this.isLiked(t);
          return `
            <div class="sp-row${isPlaying ? ' playing' : ''}" data-idx="${i}">
              <span class="sp-row__num">${isPlaying ? '<i class="fa-solid fa-volume-high"></i>' : (i + 1)}</span>
              <div class="sp-row__main">
                ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}
                <div><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></div>
              </div>
              <span class="sp-row__album">${esc(t.album || 'Single')}</span>
              <button class="sp-row__like${liked ? ' on' : ''}" type="button" data-like-idx="${i}" aria-label="Like"><i class="fa-${liked ? 'solid' : 'regular'} fa-heart"></i></button>
            </div>
          `;
        }).join('');
        grid.querySelectorAll('.sp-row').forEach(row => {
          row.addEventListener('click', e => {
            if (e.target.closest('[data-like-idx]')) return;
            this.queue = [...this.tracks];
            this.playIndex(Number(row.dataset.idx));
          });
        });
        grid.querySelectorAll('[data-like-idx]').forEach(btn => {
          btn.addEventListener('click', e => {
            e.stopPropagation();
            this.toggleLike(this.tracks[Number(btn.dataset.likeIdx)]);
            this.renderGrid();
          });
        });
        return;
      }

      grid.className = 'sp-grid';
      grid.innerHTML = this.tracks.map((t, i) => {
        const img = trackImg(t);
        const isPlaying = this.currentTrack && (this.currentTrack.id === t.id || (this.currentTrack.title === t.title && this.currentTrack.artist === t.artist));
        return `
          <div class="sp-card${isPlaying ? ' playing' : ''}" data-idx="${i}">
            <div class="sp-card__art">
              ${img ? `<img src="${esc(img)}" alt="" loading="lazy" onerror="this.style.display='none'">` : ICONS.note}
              <span class="sp-card__play">${isPlaying && !this.audio?.paused ? ICONS.pause : ICONS.play}</span>
            </div>
            <div class="sp-card__t">${esc(t.title)}</div>
            <div class="sp-card__a">${esc(t.artist)}</div>
          </div>
        `;
      }).join('');

      grid.querySelectorAll('.sp-card').forEach(btn => {
        btn.addEventListener('click', () => {
          this.queue = [...this.tracks];
          this.playIndex(Number(btn.dataset.idx));
        });
      });
    },

    async playIndex(idx) {
      if (idx < 0 || idx >= this.queue.length) return;
      this.currentIdx = idx;
      const track = this.queue[idx];
      this.currentTrack = track;
      this.lyricsText = '';
      try {
        localStorage.setItem('async_last_song', JSON.stringify({
          id: track.id, title: track.title, artist: track.artist, thumbnail: trackImg(track)
        }));
        window.AsyncApp?.renderRecent?.();
      } catch {}
      this.renderGrid();
      this.renderPlayerBar();
      this.renderDock();

      try {
        const u = `/api/music/resolve?title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}&id=${encodeURIComponent(track.id || '')}`;
        const r = await fetch(u);
        const d = await r.json();
        const src = d.streamUrl || d.directStreamUrl || d.proxyStreamUrl;
        if (src) {
          this.audio.onerror = () => {
            if (!this.audio.src.includes('/api/music/proxy')) {
              this.audio.src = `/api/music/proxy?url=${encodeURIComponent(src)}`;
              this.audio.play().catch(() => {});
            }
          };
          this.audio.src = src;
          await this.audio.play().catch(() => {});
        }
      } catch {}
      this.renderPlayerBar();
      this.renderDock();
      if (this.lyricsVisible) this.fetchLyrics();
    },

    nextTrack() {
      if (!this.queue.length) return;
      if (this.shuffle && this.queue.length > 1) {
        const n = Math.floor(Math.random() * this.queue.length);
        return this.playIndex(n);
      }
      this.playIndex((this.currentIdx + 1) % this.queue.length);
    },

    prevTrack() {
      if (!this.queue.length) return;
      this.playIndex((this.currentIdx - 1 + this.queue.length) % this.queue.length);
    },

    async fetchLyrics() {
      const box = document.getElementById('musLyricsBox');
      if (!box || !this.currentTrack) return;
      box.hidden = !this.lyricsVisible;
      if (!this.lyricsVisible) return;
      box.textContent = 'Loading lyrics...';
      try {
        const r = await fetch(`/api/music/lyrics?title=${encodeURIComponent(this.currentTrack.title)}&artist=${encodeURIComponent(this.currentTrack.artist)}`);
        const d = await r.json();
        box.textContent = Array.isArray(d.lines) ? d.lines.map(l => l.text || l).join('\n') : (d.plain || d.lyrics || 'No synced lyrics found for this track.');
      } catch {
        box.textContent = 'Lyrics unavailable right now.';
      }
    },

    syncDockProgress() {
      if (!this.audio) return;
      const pct = this.audio.duration ? String((this.audio.currentTime / this.audio.duration) * 100) : '0';
      const tmTxt = `${fmtTime(this.audio.currentTime)} / ${fmtTime(this.audio.duration || 0)}`;
      ['musSeek', 'spSeek'].forEach(id => { const el = document.getElementById(id); if (el) el.value = pct; });
      const tm = document.getElementById('musTime');
      if (tm) tm.textContent = tmTxt;
      const c1 = document.getElementById('spCurTime');
      const c2 = document.getElementById('spDurTime');
      if (c1) c1.textContent = fmtTime(this.audio.currentTime);
      if (c2) c2.textContent = fmtTime(this.audio.duration || 0);
    },

    renderPlayerBar() {
      const bar = document.getElementById('spPlayerBar');
      if (!bar) return;
      const t = this.currentTrack;
      const paused = !this.audio || this.audio.paused;
      const liked = this.isLiked(t);
      const img = trackImg(t);
      bar.innerHTML = `
        <div class="sp-bar__l">
          ${t ? `
            <div class="sp-bar__art">${img ? `<img src="${esc(img)}" alt="">` : ICONS.note}</div>
            <div class="sp-bar__meta"><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></div>
            <button class="sp-row__like${liked ? ' on' : ''}" id="spLikeBtn" type="button" aria-label="Like"><i class="fa-${liked ? 'solid' : 'regular'} fa-heart"></i></button>
          ` : '<span style="font-size:12.5px;color:#8e90a2;">Select a track to play</span>'}
        </div>
        <div class="sp-bar__c">
          <div class="sp-bar__btns">
            <button class="sp-ico${this.shuffle ? ' on' : ''}" id="spShufBtn" type="button" title="Shuffle"><i class="fa-solid fa-shuffle"></i></button>
            <button class="sp-ico" id="spPrevBtn" type="button" title="Previous">${ICONS.prev}</button>
            <button class="sp-bar__play" id="spPlayBtn" type="button" title="Play/Pause">${paused ? ICONS.play : ICONS.pause}</button>
            <button class="sp-ico" id="spNextBtn" type="button" title="Next">${ICONS.next}</button>
            <button class="sp-ico${this.repeat ? ' on' : ''}" id="spRepBtn" type="button" title="Repeat"><i class="fa-solid fa-repeat"></i></button>
          </div>
          <div class="sp-bar__seek">
            <span id="spCurTime">${fmtTime(this.audio?.currentTime || 0)}</span>
            <input id="spSeek" type="range" min="0" max="100" value="${this.audio?.duration ? (this.audio.currentTime / this.audio.duration) * 100 : 0}">
            <span id="spDurTime">${fmtTime(this.audio?.duration || 0)}</span>
          </div>
        </div>
        <div class="sp-bar__r">
          <button class="sp-ico${this.lyricsVisible ? ' on' : ''}" id="spLyrBtn" type="button" title="Lyrics"><i class="fa-solid fa-microphone"></i></button>
          <i class="fa-solid fa-volume-high" style="font-size:12px;color:#8e90a2;"></i>
          <input class="sp-vol" id="spVol" type="range" min="0" max="1" step="0.05" value="${this.audio?.volume ?? 0.85}">
        </div>
      `;
      document.getElementById('spLikeBtn')?.addEventListener('click', () => this.toggleLike(this.currentTrack));
      document.getElementById('spShufBtn')?.addEventListener('click', () => { this.shuffle = !this.shuffle; this.renderPlayerBar(); });
      document.getElementById('spRepBtn')?.addEventListener('click', () => { this.repeat = !this.repeat; this.renderPlayerBar(); });
      document.getElementById('spPrevBtn')?.addEventListener('click', () => this.prevTrack());
      document.getElementById('spNextBtn')?.addEventListener('click', () => this.nextTrack());
      document.getElementById('spPlayBtn')?.addEventListener('click', () => {
        if (!this.audio) return;
        if (!this.currentTrack && this.tracks.length) { this.queue = [...this.tracks]; return this.playIndex(0); }
        if (this.audio.paused) this.audio.play().catch(() => {}); else this.audio.pause();
      });
      document.getElementById('spSeek')?.addEventListener('input', e => {
        if (this.audio?.duration) this.audio.currentTime = (Number(e.target.value) / 100) * this.audio.duration;
      });
      document.getElementById('spVol')?.addEventListener('input', e => {
        if (this.audio) this.audio.volume = Number(e.target.value);
      });
      document.getElementById('spLyrBtn')?.addEventListener('click', () => {
        this.lyricsVisible = !this.lyricsVisible;
        this.fetchLyrics();
        this.renderPlayerBar();
      });
    },

    applyDockPosition(dock) {
      if (!dock) return;
      dock.classList.toggle('is-compact', this.compactDock);
      try {
        const saved = JSON.parse(localStorage.getItem(DOCK_POS_KEY) || 'null');
        if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
          const maxL = Math.max(8, window.innerWidth - dock.offsetWidth - 8);
          const maxT = Math.max(8, window.innerHeight - dock.offsetHeight - 8);
          dock.classList.add('is-dragged');
          dock.style.left = Math.min(Math.max(8, saved.left), maxL) + 'px';
          dock.style.top = Math.min(Math.max(8, saved.top), maxT) + 'px';
          dock.style.bottom = 'auto';
        }
      } catch {}
    },

    bindDockDrag(dock) {
      if (!dock || dock.dataset.dragBound) return;
      dock.dataset.dragBound = '1';
      let dragging = false, startX = 0, startY = 0, origL = 0, origT = 0;
      dock.addEventListener('pointerdown', e => {
        if (e.target.closest('button, input')) return;
        const rect = dock.getBoundingClientRect();
        dragging = true; startX = e.clientX; startY = e.clientY; origL = rect.left; origT = rect.top;
        dock.classList.add('is-dragged'); dock.style.left = origL + 'px'; dock.style.top = origT + 'px'; dock.style.bottom = 'auto';
        dock.setPointerCapture?.(e.pointerId);
      });
      dock.addEventListener('pointermove', e => {
        if (!dragging) return;
        const maxL = Math.max(8, window.innerWidth - dock.offsetWidth - 8);
        const maxT = Math.max(8, window.innerHeight - dock.offsetHeight - 8);
        dock.style.left = Math.min(Math.max(8, origL + (e.clientX - startX)), maxL) + 'px';
        dock.style.top = Math.min(Math.max(8, origT + (e.clientY - startY)), maxT) + 'px';
      });
      const stop = () => {
        if (!dragging) return;
        dragging = false;
        try { localStorage.setItem(DOCK_POS_KEY, JSON.stringify({ left: parseFloat(dock.style.left) || 16, top: parseFloat(dock.style.top) || (window.innerHeight - 80) })); } catch {}
      };
      dock.addEventListener('pointerup', stop);
      dock.addEventListener('pointercancel', stop);
    },

    renderDock() {
      const dock = document.getElementById('musicDock');
      if (!dock || !this.currentTrack) return;
      if (document.getElementById('v-music')?.classList.contains('on')) { dock.hidden = true; return; }
      const t = this.currentTrack;
      const img = trackImg(t);
      const paused = !this.audio || this.audio.paused;
      dock.hidden = false;
      dock.innerHTML = `
        <span class="mus-dock__grip" title="Drag player">${ICONS.grip}</span>
        ${img ? `<img class="mus-dock__art" src="${esc(img)}" alt="" onerror="this.style.display='none'">` : ''}
        <div class="mus-dock__info"><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></div>
        <div class="mus-dock__ctrl">
          <button class="ibtn" id="musPrevBtn" type="button" aria-label="Previous">${ICONS.prev}</button>
          <button class="ibtn" id="musPlayBtn" type="button" aria-label="Play or Pause" style="background:#fff;color:#070d1c;">${paused ? ICONS.play : ICONS.pause}</button>
          <button class="ibtn" id="musNextBtn" type="button" aria-label="Next">${ICONS.next}</button>
          <input class="mus-dock__seek" id="musSeek" type="range" min="0" max="100" value="0">
          <span class="mus-dock__tm" id="musTime">${fmtTime(this.audio?.currentTime || 0)} / ${fmtTime(this.audio?.duration || 0)}</span>
          <button class="ibtn" id="musSizeBtn" type="button" aria-label="Toggle compact player" title="Resize player">${ICONS.resize}</button>
          <button class="ibtn" id="musCloseDock" type="button" aria-label="Close">${ICONS.close}</button>
        </div>
      `;
      this.applyDockPosition(dock);
      this.bindDockDrag(dock);
      document.getElementById('musPrevBtn')?.addEventListener('click', () => this.prevTrack());
      document.getElementById('musNextBtn')?.addEventListener('click', () => this.nextTrack());
      document.getElementById('musPlayBtn')?.addEventListener('click', () => {
        if (!this.audio) return;
        if (this.audio.paused) this.audio.play().catch(() => {}); else this.audio.pause();
      });
      document.getElementById('musSeek')?.addEventListener('input', e => {
        if (this.audio?.duration) this.audio.currentTime = (Number(e.target.value) / 100) * this.audio.duration;
      });
      document.getElementById('musSizeBtn')?.addEventListener('click', () => {
        this.compactDock = !this.compactDock;
        localStorage.setItem(DOCK_COMPACT_KEY, this.compactDock ? '1' : '0');
        dock.classList.toggle('is-compact', this.compactDock);
      });
      document.getElementById('musCloseDock')?.addEventListener('click', () => { if (this.audio) this.audio.pause(); dock.hidden = true; });
    }
  };

  window.AsyncMusic = AsyncMusic;
})();
