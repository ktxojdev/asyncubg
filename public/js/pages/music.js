/**
 * Midnight - Media Player & Audio Library
 */

const DEFAULT_ALBUM_ART = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0%25' y1='0%25' x2='100%25' y2='100%25'%3E%3Cstop offset='0%25' stop-color='%231e293b'/%3E%3Cstop offset='100%25' stop-color='%230b1120'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='200' height='200' rx='24' fill='url(%23g)'/%3E%3Cpath d='M86 132V68l58-12v62' fill='none' stroke='%2338bdf8' stroke-width='10' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='72' cy='134' r='16' fill='%2338bdf8'/%3E%3Ccircle cx='130' cy='120' r='16' fill='%2338bdf8'/%3E%3C/svg%3E";
if (typeof window !== 'undefined') {
  window.DEFAULT_ALBUM_ART = DEFAULT_ALBUM_ART;
}

const musicPage = {
  audio: null,
  currentTrack: null,
  isPlaying: false,
  repeatMode: 'none', // 'none' | 'one' | 'all'
  quality: 'auto',
  activeView: 'browse',
  activePlaylistId: null,
  pendingPlaylistTrack: null,
  seeking: false,
  searchTimer: null,
  artworkCache: {},

  queue: [],
  queueIndex: -1,

  likedTracks: [],
  recentTracks: [],
  playlists: [],

  // Synced LRC state
  lyricsLines: [], // [{ time: seconds, text: string }]
  activeLyricIndex: -1,
  romanizeEnabled: false,

  // Resilient live artwork fallback
  handleImgError(img, trackQuery) {
    if (!img) return;
    img.onerror = null;
    if (!trackQuery) {
      img.src = DEFAULT_ALBUM_ART;
      return;
    }
    const cleanQ = String(trackQuery).trim();
    if (this.artworkCache && this.artworkCache[cleanQ]) {
      img.src = this.artworkCache[cleanQ];
      return;
    }
    img.src = DEFAULT_ALBUM_ART;
    fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(cleanQ)}&entity=song&limit=1`)
      .then(r => r.json())
      .then(d => {
        if (d && d.results && d.results[0] && d.results[0].artworkUrl100) {
          const fresh = d.results[0].artworkUrl100.replace('100x100bb', '600x600bb');
          if (this.artworkCache) this.artworkCache[cleanQ] = fresh;
          img.src = fresh;
        }
      })
      .catch(() => {});
  },

  // Instant high-availability catalog with permanent verified artwork covers
  curatedSections: {
    popular: [
      { id: 'wknd_timeless', title: 'Timeless (with Playboi Carti)', artist: 'The Weeknd, Playboi Carti', album: 'Hurry Up Tomorrow', duration: 256, durationFormatted: '4:16', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/af/04/83/af048357-131d-1ca3-fe8a-d7ef3dda68ec/24UM1IM04062.rgb.jpg/600x600bb.jpg', query: 'The Weeknd Playboi Carti Timeless' },
      { id: 'kdot_luther', title: 'luther (with sza)', artist: 'Kendrick Lamar, SZA', album: 'GNX', duration: 177, durationFormatted: '2:57', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/50/c2/cc/50c2cc95-3658-9417-0d4b-831abde44ba1/24UM1IM28978.rgb.jpg/600x600bb.jpg', query: 'Kendrick Lamar SZA luther' },
      { id: 'billie_birds', title: 'BIRDS OF A FEATHER', artist: 'Billie Eilish', album: 'HIT ME HARD AND SOFT', duration: 210, durationFormatted: '3:30', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/600x600bb.jpg', query: 'Billie Eilish BIRDS OF A FEATHER' },
      { id: 'travis_fein', title: 'FE!N (feat. Playboi Carti)', artist: 'Travis Scott', album: 'UTOPIA', duration: 191, durationFormatted: '3:11', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/7d/4f/94/7d4f9468-56e1-3a2d-7186-c8088170ef58/196871341899.jpg/600x600bb.jpg', query: 'Travis Scott FEIN Playboi Carti' },
      { id: 'future_like_that', title: 'Like That', artist: 'Future, Metro Boomin, Kendrick Lamar', album: 'WE DONT TRUST YOU', duration: 267, durationFormatted: '4:27', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/fe/b6/46/feb64670-4fe7-bbc0-1101-c5f11bfb6905/196871937399.jpg/600x600bb.jpg', query: 'Future Metro Boomin Kendrick Lamar Like That' },
      { id: 'don_tore_up', title: 'TORE UP', artist: 'Don Toliver', album: 'HARDSTONE PSYCHO', duration: 126, durationFormatted: '2:06', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/22/3c/5d/223c5d96-501e-040e-a34d-0608e6e5c4ff/075679638434.jpg/600x600bb.jpg', query: 'Don Toliver TORE UP' },
      { id: 'sza_kill_bill', title: 'Kill Bill', artist: 'SZA', album: 'SOS', duration: 153, durationFormatted: '2:33', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/bd/3b/a9/bd3ba9fb-9609-144f-bcfe-ead67b5f6ab3/196589564931.jpg/600x600bb.jpg', query: 'SZA Kill Bill' },
      { id: 'frank_nights', title: 'Nights', artist: 'Frank Ocean', album: 'Blonde', duration: 307, durationFormatted: '5:07', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/bb/45/68/bb4568f3-68cd-619d-fbcb-4e179916545d/BlondCover-Final.jpg/600x600bb.jpg', query: 'Frank Ocean Nights' },
      { id: 'carti_2024', title: 'ILoveUIHateU', artist: 'Playboi Carti', album: 'Whole Lotta Red', duration: 135, durationFormatted: '2:15', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/47/4a/5f/474a5fa1-692f-7d66-4bac-4db1cfee292d/198009520879.png/600x600bb.jpg', query: 'Playboi Carti ILoveUIHateU' },
      { id: 'post_sunflower', title: 'Sunflower', artist: 'Post Malone, Swae Lee', album: 'Spider-Man', duration: 158, durationFormatted: '2:38', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/4b/30/2c/4b302cb6-7a14-5464-4e97-0577e9d0be49/18UMGIM82277.rgb.jpg/600x600bb.jpg', query: 'Post Malone Swae Lee Sunflower' }
    ],
    newTracks: [
      { id: 'kdot_tv_off', title: 'tv off (feat. lefty gunplay)', artist: 'Kendrick Lamar', album: 'GNX', duration: 220, durationFormatted: '3:40', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/54/28/14/54281424-eece-0935-299d-fdd2ab403f92/24UM1IM28978.rgb.jpg/600x600bb.jpg', query: 'Kendrick Lamar tv off' },
      { id: 'tyler_darling', title: 'Darling, I (feat. Teezo Touchdown)', artist: 'Tyler, The Creator', album: 'CHROMAKOPIA', duration: 253, durationFormatted: '4:13', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/b6/ef/ee/b6efeefa-fc99-37d1-ad21-0d769b2a4958/196872796971.jpg/600x600bb.jpg', query: 'Tyler The Creator Darling I' },
      { id: 'wknd_sao_paulo', title: 'São Paulo', artist: 'The Weeknd, Anitta', album: 'Hurry Up Tomorrow', duration: 301, durationFormatted: '5:01', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/c3/9f/c8/c39fc847-2d00-1b7f-7327-264436bd9957/24UM1IM21421.rgb.jpg/600x600bb.jpg', query: 'The Weeknd Anitta Sao Paulo' },
      { id: 'bruno_die_smile', title: 'Die With A Smile', artist: 'Lady Gaga, Bruno Mars', album: 'Die With A Smile', duration: 251, durationFormatted: '4:11', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/11/ae/f2/11aef294-f57c-bab9-c9fc-529162984e62/24UMGIM85348.rgb.jpg/600x600bb.jpg', query: 'Lady Gaga Bruno Mars Die With A Smile' },
      { id: 'kdot_squabble', title: 'squabble up', artist: 'Kendrick Lamar', album: 'GNX', duration: 157, durationFormatted: '2:37', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/54/28/14/54281424-eece-0935-299d-fdd2ab403f92/24UM1IM28978.rgb.jpg/600x600bb.jpg', query: 'Kendrick Lamar squabble up' },
      { id: 'tyler_sticky', title: 'Sticky (feat. GloRilla, Sexyy Red & Lil Wayne)', artist: 'Tyler, The Creator', album: 'CHROMAKOPIA', duration: 255, durationFormatted: '4:15', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/b6/ef/ee/b6efeefa-fc99-37d1-ad21-0d769b2a4958/196872796971.jpg/600x600bb.jpg', query: 'Tyler The Creator Sticky' },
      { id: 'chappell_good_luck', title: 'Good Luck, Babe!', artist: 'Chappell Roan', album: 'Good Luck, Babe!', duration: 218, durationFormatted: '3:38', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/29/a7/c4/29a7c478-351d-25eb-a116-3e68118cdab8/24UMGIM31246.rgb.jpg/600x600bb.jpg', query: 'Chappell Roan Good Luck Babe' },
      { id: 'sabrina_espresso', title: 'Espresso', artist: 'Sabrina Carpenter', album: 'Short n Sweet', duration: 175, durationFormatted: '2:55', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a1/1c/ca/a11ccab6-7d4c-e041-d028-998bcebeb709/24UMGIM61704.rgb.jpg/600x600bb.jpg', query: 'Sabrina Carpenter Espresso' },
      { id: 'don_new_drop', title: 'NEW DROP', artist: 'Don Toliver', album: 'HARDSTONE PSYCHO', duration: 217, durationFormatted: '3:37', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/44/de/bf/44debf50-b8c0-85b7-0ac9-1f5acfc3e138/075679660763.jpg/600x600bb.jpg', query: 'Don Toliver NEW DROP' }
    ],
    artists: [
      { id: 'art_wknd', name: 'The Weeknd', genre: 'R&B / Pop', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/af/04/83/af048357-131d-1ca3-fe8a-d7ef3dda68ec/24UM1IM04062.rgb.jpg/600x600bb.jpg', query: 'The Weeknd' },
      { id: 'art_kdot', name: 'Kendrick Lamar', genre: 'Hip-Hop', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/50/c2/cc/50c2cc95-3658-9417-0d4b-831abde44ba1/24UM1IM28978.rgb.jpg/600x600bb.jpg', query: 'Kendrick Lamar' },
      { id: 'art_billie', name: 'Billie Eilish', genre: 'Alt Pop', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/600x600bb.jpg', query: 'Billie Eilish' },
      { id: 'art_travis', name: 'Travis Scott', genre: 'Hip-Hop / Trap', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/7d/4f/94/7d4f9468-56e1-3a2d-7186-c8088170ef58/196871341899.jpg/600x600bb.jpg', query: 'Travis Scott' },
      { id: 'art_carti', name: 'Playboi Carti', genre: 'Rage / Trap', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/47/4a/5f/474a5fa1-692f-7d66-4bac-4db1cfee292d/198009520879.png/600x600bb.jpg', query: 'Playboi Carti' },
      { id: 'art_sza', name: 'SZA', genre: 'R&B / Soul', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/bd/3b/a9/bd3ba9fb-9609-144f-bcfe-ead67b5f6ab3/196589564931.jpg/600x600bb.jpg', query: 'SZA' },
      { id: 'art_tyler', name: 'Tyler, The Creator', genre: 'Hip-Hop', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/b6/ef/ee/b6efeefa-fc99-37d1-ad21-0d769b2a4958/196872796971.jpg/600x600bb.jpg', query: 'Tyler, The Creator' },
      { id: 'art_frank', name: 'Frank Ocean', genre: 'R&B / Soul', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/bb/45/68/bb4568f3-68cd-619d-fbcb-4e179916545d/BlondCover-Final.jpg/600x600bb.jpg', query: 'Frank Ocean' },
      { id: 'art_don', name: 'Don Toliver', genre: 'Melodic Trap', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/22/3c/5d/223c5d96-501e-040e-a34d-0608e6e5c4ff/075679638434.jpg/600x600bb.jpg', query: 'Don Toliver' },
      { id: 'art_drake', name: 'Drake', genre: 'Hip-Hop / Rap', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/f2/85/33/f28533cf-c214-7e8e-d91e-450fdfce495a/22UMGIM95155.rgb.jpg/600x600bb.jpg', query: 'Drake' },
      { id: 'art_bruno', name: 'Bruno Mars', genre: 'Pop / Funk', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/11/ae/f2/11aef294-f57c-bab9-c9fc-529162984e62/24UMGIM85348.rgb.jpg/600x600bb.jpg', query: 'Bruno Mars' },
      { id: 'art_sabrina', name: 'Sabrina Carpenter', genre: 'Pop', avatar: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a1/1c/ca/a11ccab6-7d4c-e041-d028-998bcebeb709/24UMGIM61704.rgb.jpg/600x600bb.jpg', query: 'Sabrina Carpenter' }
    ],
    albums: [
      { id: 'alb_gnx', title: 'GNX', artist: 'Kendrick Lamar', year: '2024', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/50/c2/cc/50c2cc95-3658-9417-0d4b-831abde44ba1/24UM1IM28978.rgb.jpg/600x600bb.jpg' },
      { id: 'alb_chromakopia', title: 'CHROMAKOPIA', artist: 'Tyler, The Creator', year: '2024', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/b6/ef/ee/b6efeefa-fc99-37d1-ad21-0d769b2a4958/196872796971.jpg/600x600bb.jpg' },
      { id: 'alb_hurry_up', title: 'Hurry Up Tomorrow', artist: 'The Weeknd', year: '2025', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/af/04/83/af048357-131d-1ca3-fe8a-d7ef3dda68ec/24UM1IM04062.rgb.jpg/600x600bb.jpg' },
      { id: 'alb_utopia', title: 'UTOPIA', artist: 'Travis Scott', year: '2023', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/7d/4f/94/7d4f9468-56e1-3a2d-7186-c8088170ef58/196871341899.jpg/600x600bb.jpg' },
      { id: 'alb_sos', title: 'SOS', artist: 'SZA', year: '2022', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/bd/3b/a9/bd3ba9fb-9609-144f-bcfe-ead67b5f6ab3/196589564931.jpg/600x600bb.jpg' },
      { id: 'alb_hit_me', title: 'HIT ME HARD AND SOFT', artist: 'Billie Eilish', year: '2024', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/600x600bb.jpg' },
      { id: 'alb_hardstone', title: 'HARDSTONE PSYCHO', artist: 'Don Toliver', year: '2024', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/22/3c/5d/223c5d96-501e-040e-a34d-0608e6e5c4ff/075679638434.jpg/600x600bb.jpg' },
      { id: 'alb_blonde', title: 'Blonde', artist: 'Frank Ocean', year: '2016', artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/bb/45/68/bb4568f3-68cd-619d-fbcb-4e179916545d/BlondCover-Final.jpg/600x600bb.jpg' }
    ]
  },

  genreRows: [],

  init() {
    this.audio = document.getElementById('global-audio-element');
    this.loadSavedState();
    this.setupAudioListeners();
    this.setupDraggableWidget();
    this.renderSidebarPlaylists();
    this.renderBrowseContent();
    this.loadBrowseCatalog();
  },

  loadSavedState() {
    try {
      const liked = localStorage.getItem('midnight_liked_tracks');
      if (liked) this.likedTracks = JSON.parse(liked);

      const recent = localStorage.getItem('midnight_recent_tracks');
      if (recent) this.recentTracks = JSON.parse(recent);

      const savedPlaylists = localStorage.getItem('midnight_music_playlists');
      if (savedPlaylists) {
        try {
          const parsed = JSON.parse(savedPlaylists);
          this.playlists = Array.isArray(parsed) ? parsed.filter(p => p && p.id !== 'pl_late_night' && !String(p.name || '').toLowerCase().includes('late night')) : [];
        } catch (e) {
          this.playlists = [];
        }
      } else {
        this.playlists = [];
      }
      localStorage.setItem('midnight_music_playlists', JSON.stringify(this.playlists));
    } catch (e) {}
  },

  saveStateToAccount() {
    try {
      localStorage.setItem('midnight_liked_tracks', JSON.stringify(this.likedTracks.slice(0, 100)));
      localStorage.setItem('midnight_recent_tracks', JSON.stringify(this.recentTracks.slice(0, 50)));
      localStorage.setItem('midnight_music_playlists', JSON.stringify(this.playlists));
      if (window.app && typeof window.app.syncAccountDataToCloud === 'function') {
        window.app.syncAccountDataToCloud();
      }
    } catch (e) {}
  },

  formatTime(sec) {
    if (!sec || !isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  },

  escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  },

  showView(viewName) {
    this.activeView = viewName;
    const views = ['browse', 'search', 'library', 'playlist', 'player', 'artist'];
    views.forEach((v) => {
      const el = document.getElementById(`music-view-${v}`);
      if (el) {
        el.hidden = (v !== viewName);
        el.style.display = (v === viewName) ? 'block' : 'none';
      }
    });

    const shell = document.getElementById('music-shell');
    if (shell) {
      shell.classList.toggle('player-active', viewName === 'player');
    }

    document.querySelectorAll('#view-music .sidebar-nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.musicView === viewName);
    });

    if (viewName !== 'playlist') {
      this.activePlaylistId = null;
      document.querySelectorAll('.sidebar-playlist-item').forEach((li) => li.classList.remove('active'));
    }

    if (viewName === 'browse') {
      const browseEl = document.getElementById('music-view-browse');
      if (!browseEl || !browseEl.children || browseEl.children.length === 0) {
        this.renderBrowseContent();
      }
    } else if (viewName === 'library') {
      this.renderLibraryView();
    } else if (viewName === 'search') {
      const input = document.getElementById('music-search-input');
      if (input) input.focus();
    } else if (viewName === 'player') {
      setTimeout(() => this.scrollToActiveLyric(), 80);
    }
  },

  renderBrowseSkeleton() {
    const browseEl = document.getElementById('music-view-browse');
    if (!browseEl) return;
    const cards = Array(6).fill(0).map(() => `
      <div class="skel-card">
        <div class="skel skel-art"></div>
        <div class="skel skel-line"></div>
        <div class="skel skel-line-sm"></div>
      </div>
    `).join('');
    const tiles = Array(9).fill(0).map(() => `
      <div class="skel-tile">
        <div class="skel skel-thumb"></div>
        <div class="skel-tile-lines">
          <div class="skel skel-line"></div>
          <div class="skel skel-line-sm"></div>
        </div>
      </div>
    `).join('');

    browseEl.innerHTML = `
      <div class="music-section">
        <div class="skel skel-heading"></div>
        <div class="music-row">${cards}</div>
      </div>
      <div class="music-section">
        <div class="skel skel-heading"></div>
        <div class="tile-grid">${tiles}</div>
      </div>
    `;
  },

  async loadBrowseCatalog() {
    // Immediately render curated Popular + Top Artists + Albums + New Tracks
    this.renderBrowseContent();

    const genres = [
      { label: 'Hip-Hop', query: 'playboi carti travis scott kendrick lamar future' },
      { label: 'Pop', query: 'the weeknd billie eilish sabrina carpenter Ariana Grande' },
      { label: 'R&B', query: 'sza frank ocean brent faiyaz daniel caesar' },
      { label: 'Electronic & Phonk', query: 'fred again gesaffelstein kaytranada phonk' }
    ];

    // Fetch live genre rows in parallel securely through server
    const fetchedRows = await Promise.all(genres.map(async (g) => {
      try {
        const res = await fetch(`/api/music/search?q=${encodeURIComponent(g.query)}`);
        const data = await res.json();
        const results = Array.isArray(data) ? data : (data.results || data.items || []);
        const tracks = results.map((r) => ({
          id: r.id || `it_${r.trackId || Math.random()}`,
          title: r.title || r.trackName || 'Track',
          artist: r.artist || r.artistName || 'Artist',
          album: r.album || r.collectionName || '',
          duration: r.duration || Math.round((r.trackTimeMillis || 180000) / 1000),
          durationFormatted: r.durationFormatted || this.formatTime(r.duration || 180),
          artwork: r.artwork || (r.artworkUrl100 || '').replace('100x100bb', '600x600bb') || DEFAULT_ALBUM_ART,
          streamUrl: r.streamUrl || r.audio_url || null,
          previewUrl: r.previewUrl || null,
          query: `${r.artist || r.artistName || ''} ${r.title || r.trackName || ''}`.trim()
        }));
        return { label: g.label, tracks };
      } catch (e) {
        return { label: g.label, tracks: [] };
      }
    }));

    this.genreRows = fetchedRows.filter(r => r.tracks.length > 0);
    this.renderBrowseContent();
  },

  renderBrowseContent() {
    const browseEl = document.getElementById('music-view-browse');
    if (!browseEl) return;
    browseEl.innerHTML = '';

    // 1. Top Artists Carousel
    if (this.curatedSections.artists) {
      browseEl.appendChild(this.buildArtistsSection('Top Artists', this.curatedSections.artists));
    }

    // 2. Popular Songs Carousel
    browseEl.appendChild(this.buildCarouselSection('Popular Songs', this.curatedSections.popular));

    // 3. Top Albums Carousel
    if (this.curatedSections.albums) {
      browseEl.appendChild(this.buildAlbumsSection('Top Albums', this.curatedSections.albums));
    }

    // 4. New Tracks 3x3 Grid
    browseEl.appendChild(this.buildTileGridSection('New Tracks', this.curatedSections.newTracks));

    // 5. Genre Carousels
    this.genreRows.forEach((row) => {
      if (row.tracks && row.tracks.length > 0) {
        browseEl.appendChild(this.buildCarouselSection(row.label, row.tracks));
      }
    });
  },

  async searchArtist(query) {
    const searchInput = document.getElementById('music-search-input');
    if (searchInput) searchInput.value = query;
    this.showView('search');
    await this.performSearch(query);
  },

  async openArtistProfile(artistName, artistAvatar, artistGenre) {
    this.showView('artist');
    const container = document.getElementById('artist-profile-content');
    if (!container) return;

    let h = 0;
    for (let i = 0; i < (artistName || '').length; i++) h = (h * 31 + artistName.charCodeAt(i)) >>> 0;
    const listenersCount = (55000000 + (h % 55000000)).toLocaleString();
    const heroBg = artistAvatar || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=1200';

    container.innerHTML = `
      <div class="spotify-artist-profile">
        <div class="spotify-artist-hero" style="background-image: url('${this.escapeHtml(heroBg)}');">
          <div class="spotify-artist-hero-content">
            <span class="spotify-verified-badge">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="#38bdf8"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>
              Verified Artist
            </span>
            <h1 class="spotify-artist-name">${this.escapeHtml(artistName)}</h1>
            <span class="spotify-artist-listeners">${listenersCount} monthly listeners</span>
          </div>
        </div>

        <div class="spotify-artist-actions">
          <button type="button" class="spotify-play-big-btn" id="artist-profile-play-btn" title="Play">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          </button>
          <button type="button" class="spotify-follow-btn" onclick="this.classList.toggle('following'); this.textContent = this.classList.contains('following') ? 'Following' : 'Follow';">Follow</button>
          <button type="button" class="spotify-back-btn" onclick="musicPage.showView('browse')">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
            <span>Back to Browse</span>
          </button>
        </div>

        <div class="spotify-artist-body">
          <h2 class="spotify-section-title">Popular</h2>
          <div class="spotify-popular-list" id="artist-popular-tracks">
            <div style="padding: 20px 0; color: rgba(255,255,255,0.5);">Loading top tracks...</div>
          </div>

          <h2 class="spotify-section-title" style="margin-top: 36px;">About</h2>
          <div style="background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; padding: 24px; max-width: 680px;">
            <div style="font-size: 15px; font-weight: 700; margin-bottom: 6px; color: #fff;">${listenersCount} monthly listeners</div>
            <p style="font-size: 13.5px; line-height: 1.6; color: rgba(255,255,255,0.7); margin: 0;">
              ${this.escapeHtml(artistName)} is one of the world's most streamed ${this.escapeHtml(artistGenre || 'contemporary')} artists, consistently topping global charts with critically acclaimed records and pioneering production.
            </p>
          </div>
        </div>
      </div>
    `;

    // Fetch popular tracks for this artist
    let artistTracks = [];
    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(artistName)}`);
      const data = await res.json();
      artistTracks = Array.isArray(data) ? data : (data.results || data.items || []);
    } catch (e) {
      console.warn('Artist tracks error:', e);
    }

    if (!artistTracks || artistTracks.length === 0) {
      artistTracks = (this.curatedSections.popular || []).concat(this.curatedSections.newTracks || [])
        .filter(t => (t.artist || '').toLowerCase().includes(artistName.toLowerCase()));
    }

    const popularList = document.getElementById('artist-popular-tracks');
    const playBigBtn = document.getElementById('artist-profile-play-btn');

    if (playBigBtn && artistTracks.length > 0) {
      playBigBtn.onclick = () => {
        this.playFromList(artistTracks, 0);
      };
    }

    if (!popularList) return;

    if (artistTracks.length === 0) {
      popularList.innerHTML = `<div style="padding: 16px 0; color: rgba(255,255,255,0.5);">No popular tracks available.</div>`;
      return;
    }

    const topTracks = artistTracks.slice(0, 8);
    popularList.innerHTML = topTracks.map((track, idx) => {
      const plays = (180000000 + (h * (idx + 3)) % 920000000).toLocaleString();
      const dur = track.durationFormatted || track.duration || '3:30';
      const art = track.artwork || track.thumbnail || DEFAULT_ALBUM_ART;
      return `
        <div class="spotify-track-row" onclick="musicPage.playFromList(musicPage._lastArtistTracks, ${idx})">
          <span class="spotify-track-num">${idx + 1}</span>
          <img src="${this.escapeHtml(art)}" class="spotify-track-thumb" alt="" loading="lazy">
          <div class="spotify-track-info">
            <span class="spotify-track-title">${this.escapeHtml(track.title)}</span>
            <span class="spotify-track-artist">${this.escapeHtml(track.artist || artistName)}</span>
          </div>
          <span class="spotify-track-plays">${plays}</span>
          <span class="spotify-track-duration">${this.escapeHtml(dur)}</span>
        </div>
      `;
    }).join('');

    this._lastArtistTracks = topTracks;
  },

  buildArtistsSection(title, artists) {
    const sec = document.createElement('div');
    sec.className = 'music-section';
    sec.innerHTML = `
      <div class="section-header">
        <h3>${this.escapeHtml(title)}</h3>
        <div class="row-arrows">
          <button type="button" class="row-nav row-prev" aria-label="Scroll left">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <button type="button" class="row-nav row-next" aria-label="Scroll right">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>
      </div>
      <div class="music-row"></div>
    `;

    const rowEl = sec.querySelector('.music-row');
    artists.forEach((artist) => {
      const card = document.createElement('div');
      card.className = 'artist-card rb-tilt';
      card.innerHTML = `
        <div class="artist-avatar-wrap">
          <img src="${this.escapeHtml(artist.avatar)}" alt="${this.escapeHtml(artist.name)}" class="artist-avatar-img" loading="lazy" />
        </div>
        <div class="artist-name">${this.escapeHtml(artist.name)}</div>
        <div class="artist-genre">${this.escapeHtml(artist.genre)}</div>
      `;
      card.addEventListener('click', () => {
        this.openArtistProfile(artist.name, artist.avatar, artist.genre);
      });
      rowEl.appendChild(card);
    });

    const prevBtn = sec.querySelector('.row-prev');
    const nextBtn = sec.querySelector('.row-next');
    if (prevBtn) prevBtn.addEventListener('click', () => rowEl.scrollBy({ left: -340, behavior: 'smooth' }));
    if (nextBtn) nextBtn.addEventListener('click', () => rowEl.scrollBy({ left: 340, behavior: 'smooth' }));

    return sec;
  },

  buildAlbumsSection(title, albums) {
    const sec = document.createElement('div');
    sec.className = 'music-section';
    sec.innerHTML = `
      <div class="section-header">
        <h3>${this.escapeHtml(title)}</h3>
        <div class="row-arrows">
          <button type="button" class="row-nav row-prev" aria-label="Scroll left">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <button type="button" class="row-nav row-next" aria-label="Scroll right">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>
      </div>
      <div class="music-row"></div>
    `;

    const rowEl = sec.querySelector('.music-row');
    albums.forEach((album) => {
      const card = document.createElement('div');
      card.className = 'music-card rb-tilt';
      card.innerHTML = `
        <div class="card-art">
          <img src="${this.escapeHtml(album.artwork)}" alt="${this.escapeHtml(album.title)}" loading="lazy" />
        </div>
        <div class="card-title">${this.escapeHtml(album.title)}</div>
        <div class="card-artist">${this.escapeHtml(album.artist)} &bull; ${this.escapeHtml(album.year)}</div>
      `;
      card.addEventListener('click', () => {
        this.searchArtist(`${album.artist} ${album.title}`);
      });
      rowEl.appendChild(card);
    });

    const prevBtn = sec.querySelector('.row-prev');
    const nextBtn = sec.querySelector('.row-next');
    if (prevBtn) prevBtn.addEventListener('click', () => rowEl.scrollBy({ left: -340, behavior: 'smooth' }));
    if (nextBtn) nextBtn.addEventListener('click', () => rowEl.scrollBy({ left: 340, behavior: 'smooth' }));

    return sec;
  },

  buildCarouselSection(title, tracks) {
    const sec = document.createElement('div');
    sec.className = 'music-section';
    sec.innerHTML = `
      <div class="section-header">
        <h3>${this.escapeHtml(title)}</h3>
        <div class="row-arrows">
          <button type="button" class="row-nav row-prev" aria-label="Scroll left">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <button type="button" class="row-nav row-next" aria-label="Scroll right">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>
      </div>
      <div class="music-row"></div>
    `;

    const rowEl = sec.querySelector('.music-row');
    tracks.forEach((track, idx) => {
      const card = document.createElement('div');
      card.className = 'music-card rb-tilt';
      card.dataset.trackId = track.id;
      if (this.currentTrack && this.currentTrack.id === track.id) {
        card.classList.add('now-playing');
      }
      card.innerHTML = `
        <div class="card-art">
          <img src="${this.escapeHtml(track.artwork || DEFAULT_ALBUM_ART)}" alt="" loading="lazy" onerror="musicPage.handleImgError(this, '${this.escapeHtml(track.query || `${track.artist} ${track.title}`)}')">
          <span class="card-eq"><i></i><i></i><i></i></span>
        </div>
        <div class="card-title">${this.escapeHtml(track.title)}</div>
        <div class="card-artist">${this.escapeHtml(track.artist)}</div>
      `;
      card.addEventListener('click', () => {
        this.playFromList(tracks, idx);
      });
      rowEl.appendChild(card);
    });

    sec.querySelector('.row-prev').addEventListener('click', () => {
      rowEl.scrollBy({ left: -560, behavior: 'smooth' });
    });
    sec.querySelector('.row-next').addEventListener('click', () => {
      rowEl.scrollBy({ left: 560, behavior: 'smooth' });
    });

    return sec;
  },

  buildTileGridSection(title, tracks) {
    const sec = document.createElement('div');
    sec.className = 'music-section';
    sec.innerHTML = `
      <div class="section-header">
        <h3>${this.escapeHtml(title)}</h3>
      </div>
      <div class="tile-grid"></div>
    `;

    const gridEl = sec.querySelector('.tile-grid');
    tracks.slice(0, 9).forEach((track, idx) => {
      const tile = document.createElement('div');
      tile.className = 'track-tile spot';
      tile.dataset.trackId = track.id;
      if (this.currentTrack && this.currentTrack.id === track.id) {
        tile.classList.add('now-playing');
      }
      tile.innerHTML = `
        <div class="tile-thumb">
          <img src="${this.escapeHtml(track.artwork || DEFAULT_ALBUM_ART)}" alt="" loading="lazy" onerror="musicPage.handleImgError(this, '${this.escapeHtml(track.query || `${track.artist} ${track.title}`)}')">
          <div class="tile-play">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          </div>
          <span class="tile-eq"><i></i><i></i><i></i></span>
        </div>
        <div class="tile-info">
          <div class="tile-title">${this.escapeHtml(track.title)}</div>
          <div class="tile-artist">${this.escapeHtml(track.artist)}</div>
        </div>
      `;
      tile.addEventListener('click', () => {
        this.playFromList(tracks, idx);
      });
      gridEl.appendChild(tile);
    });

    return sec;
  },

  onSearchInput(val) {
    clearTimeout(this.searchTimer);
    const q = (val || '').trim();
    if (!q) {
      if (this.activeView === 'search') {
        const resEl = document.getElementById('search-results');
        if (resEl) resEl.innerHTML = '<p class="empty-msg">Type above to search songs and artists.</p>';
      }
      return;
    }
    this.showView('search');
    this.searchTimer = setTimeout(() => {
      this.performSearch(q);
    }, 280);
  },

  handleSearchKey(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      clearTimeout(this.searchTimer);
      const q = (event.target.value || '').trim();
      if (q) {
        this.showView('search');
        this.performSearch(q);
      }
    }
  },

  async performSearch(query) {
    const resEl = document.getElementById('search-results');
    if (!resEl) return;
    resEl.innerHTML = '<p class="empty-msg">Searching...</p>';

    try {
      let results = [];
      try {
        const apiRes = await fetch(`/api/music/search?q=${encodeURIComponent(query)}`);
        const apiData = await apiRes.json();
        const rawList = Array.isArray(apiData) ? apiData : (apiData && Array.isArray(apiData.tracks) ? apiData.tracks : []);
        if (rawList.length > 0) {
          results = rawList.map((item) => ({
            id: item.id || `tr_${Math.random().toString(36).slice(2, 8)}`,
            title: item.title || 'Track',
            artist: item.artist || 'Artist',
            album: item.album || '',
            duration: typeof item.duration === 'number' ? item.duration : 180,
            durationFormatted: typeof item.duration === 'string' && item.duration.includes(':')
              ? item.duration
              : this.formatTime(item.duration || 180),
            artwork: item.artwork || item.thumbnail || '/assets/midnight-crescent.png',
            streamUrl: item.streamUrl || item.audio_url || `/api/music/audio/${encodeURIComponent(item.id)}?title=${encodeURIComponent(item.title || '')}&artist=${encodeURIComponent(item.artist || '')}`,
            query: `${item.artist || ''} ${item.title || ''}`.trim()
          }));
        }
      } catch (e) {}

      if (results.length === 0) {
        const itRes = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=25`);
        const itData = await itRes.json();
        results = (itData.results || []).filter(r => r.trackName).map((r) => ({
          id: `it_${r.trackId}`,
          title: r.trackName || 'Track',
          artist: r.artistName || 'Artist',
          album: r.collectionName || '',
          duration: Math.round((r.trackTimeMillis || 180000) / 1000),
          durationFormatted: this.formatTime((r.trackTimeMillis || 180000) / 1000),
          artwork: (r.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
          streamUrl: `/api/music/audio/${encodeURIComponent(`${r.artistName} ${r.trackName}`)}?title=${encodeURIComponent(r.trackName)}&artist=${encodeURIComponent(r.artistName)}`,
          previewUrl: r.previewUrl,
          query: `${r.artistName} ${r.trackName}`
        }));
      }

      if (!results.length) {
        resEl.innerHTML = '<p class="empty-msg">No results found.</p>';
        return;
      }

      this.renderTrackListRows(resEl, results);
    } catch (err) {
      resEl.innerHTML = '<p class="empty-msg">Search failed. Please try again.</p>';
    }
  },

  renderTrackListRows(container, tracks) {
    container.innerHTML = '';
    tracks.forEach((track, idx) => {
      const isLiked = this.likedTracks.some(t => t.id === track.id);
      const row = document.createElement('div');
      row.className = 'track-row spot';
      row.innerHTML = `
        <img src="${this.escapeHtml(track.artwork || DEFAULT_ALBUM_ART)}" alt="" loading="lazy" onerror="musicPage.handleImgError(this, '${this.escapeHtml(track.query || `${track.artist} ${track.title}`)}')">
        <div class="track-meta">
          <strong>${this.escapeHtml(track.title)}</strong>
          <small>${this.escapeHtml(track.artist)}</small>
        </div>
        <button type="button" class="row-add-btn" title="Add to playlist">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
        </button>
        <button type="button" class="row-like ${isLiked ? 'liked' : ''}" title="Like">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="${isLiked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
        </button>
        <span class="track-dur">${this.escapeHtml(track.durationFormatted || this.formatTime(track.duration || 180))}</span>
      `;

      row.addEventListener('click', (e) => {
        if (e.target.closest('.row-like') || e.target.closest('.row-add-btn')) return;
        this.playFromList(tracks, idx);
      });

      row.querySelector('.row-add-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        this.openAddToPlaylistModal(track);
      });

      const likeBtn = row.querySelector('.row-like');
      likeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const likedNow = this.toggleTrackLike(track);
        likeBtn.classList.toggle('liked', likedNow);
        const svg = likeBtn.querySelector('svg');
        if (svg) svg.setAttribute('fill', likedNow ? 'currentColor' : 'none');
      });

      container.appendChild(row);
    });
  },

  renderLibraryView() {
    const libEl = document.getElementById('library-list');
    if (!libEl) return;
    if (!this.likedTracks.length && !this.recentTracks.length) {
      libEl.innerHTML = '<p class="empty-msg">Songs you like or play will appear here.</p>';
      return;
    }
    const combined = this.likedTracks.length ? this.likedTracks : this.recentTracks;
    this.renderTrackListRows(libEl, combined);
  },

  // ============================================================================
  // PLAYLISTS (SIDEBAR + MODAL + DETAIL VIEW)
  // ============================================================================

  renderSidebarPlaylists() {
    const ul = document.getElementById('sidebar-playlists');
    if (!ul) return;
    ul.innerHTML = '';

    this.playlists.forEach((pl) => {
      const li = document.createElement('li');
      li.className = 'sidebar-playlist-item' + (this.activePlaylistId === pl.id ? ' active' : '');
      li.innerHTML = `
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
        <span>${this.escapeHtml(pl.name)}</span>
        <button type="button" class="pl-play" title="Play playlist">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
        </button>
        <button type="button" class="pl-del" title="Delete playlist">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>
      `;

      li.addEventListener('click', (e) => {
        if (e.target.closest('.pl-del') || e.target.closest('.pl-play')) return;
        this.openPlaylistDetail(pl.id);
      });

      li.querySelector('.pl-play').addEventListener('click', (e) => {
        e.stopPropagation();
        if (pl.tracks && pl.tracks.length > 0) {
          this.playFromList(pl.tracks, 0);
        }
      });

      li.querySelector('.pl-del').addEventListener('click', (e) => {
        e.stopPropagation();
        this.playlists = this.playlists.filter(p => p.id !== pl.id);
        this.saveStateToAccount();
        if (this.activePlaylistId === pl.id) {
          this.activePlaylistId = null;
          this.showView('browse');
        }
        this.renderSidebarPlaylists();
      });

      ul.appendChild(li);
    });
  },

  openPlaylistDetail(playlistId) {
    this.activePlaylistId = playlistId;
    this.showView('playlist');
    this.renderSidebarPlaylists();

    const pl = this.playlists.find(p => p.id === playlistId);
    const container = document.getElementById('playlist-view-content');
    if (!container) return;

    if (!pl) {
      container.innerHTML = '<p class="empty-msg">Playlist not found.</p>';
      return;
    }

    container.innerHTML = `
      <div class="playlist-header">
        <div>
          <h2>${this.escapeHtml(pl.name)}</h2>
          <p>${(pl.tracks || []).length} song${(pl.tracks || []).length !== 1 ? 's' : ''}</p>
        </div>
        ${(pl.tracks || []).length > 0 ? `
          <button type="button" class="playlist-play-btn" id="pl-play-all">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            <span>Play</span>
          </button>
        ` : ''}
      </div>
      <div id="playlist-tracks"></div>
    `;

    const playBtn = container.querySelector('#pl-play-all');
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        if (pl.tracks && pl.tracks.length > 0) {
          this.playFromList(pl.tracks, 0);
        }
      });
    }

    const tracksWrap = container.querySelector('#playlist-tracks');
    if (!pl.tracks || pl.tracks.length === 0) {
      tracksWrap.innerHTML = '<p class="empty-msg">This playlist is empty. Add songs with the + button.</p>';
      return;
    }

    this.renderTrackListRows(tracksWrap, pl.tracks);
  },

  openCreatePlaylistModal() {
    this.openAddToPlaylistModal(this.currentTrack || null);
    setTimeout(() => {
      const inp = document.getElementById('playlist-new-name');
      if (inp) inp.focus();
    }, 50);
  },

  closeCreatePlaylistModal() {
    const m = document.getElementById('create-playlist-modal');
    if (m) m.classList.remove('active');
  },

  openAddToPlaylistModal(track) {
    this.pendingPlaylistTrack = track || this.currentTrack;
    const modal = document.getElementById('playlist-modal');
    if (!modal) return;
    modal.hidden = false;
    this.renderPlaylistModalList();
  },

  closePlaylistModal() {
    const modal = document.getElementById('playlist-modal');
    if (modal) modal.hidden = true;
    this.pendingPlaylistTrack = null;
  },

  closeLyricsModal() {
    const modal = document.getElementById('music-lyrics-modal');
    if (modal) {
      modal.classList.remove('open');
      modal.style.display = 'none';
    }
  },

  openLyricsModal() {
    const modal = document.getElementById('music-lyrics-modal');
    if (modal) {
      modal.style.display = 'flex';
      modal.classList.add('open');
    }
  },

  renderPlaylistModalList() {
    const listEl = document.getElementById('playlist-modal-list');
    if (!listEl) return;

    if (!this.playlists.length) {
      listEl.innerHTML = '<p class="empty-msg" style="padding:12px">No playlists yet. Create one below.</p>';
      return;
    }

    listEl.innerHTML = '';
    this.playlists.forEach((pl) => {
      const item = document.createElement('div');
      item.className = 'playlist-modal-item';
      const alreadyIn = this.pendingPlaylistTrack && (pl.tracks || []).some(t => t.id === this.pendingPlaylistTrack.id);
      item.innerHTML = `
        <span>${this.escapeHtml(pl.name)}</span>
        <small>${alreadyIn ? 'Added ✓' : `${(pl.tracks || []).length} songs`}</small>
      `;
      item.addEventListener('click', () => {
        if (this.pendingPlaylistTrack && !alreadyIn) {
          pl.tracks = pl.tracks || [];
          pl.tracks.push({ ...this.pendingPlaylistTrack });
          this.saveStateToAccount();
          this.renderSidebarPlaylists();
          if (this.activeView === 'playlist' && this.activePlaylistId === pl.id) {
            this.openPlaylistDetail(pl.id);
          }
        }
        this.closePlaylistModal();
      });
      listEl.appendChild(item);
    });
  },

  createPlaylistFromModal() {
    const inp = document.getElementById('playlist-new-name');
    if (!inp) return;
    const name = inp.value.trim();
    if (!name) return;

    const newPl = {
      id: 'pl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name,
      tracks: this.pendingPlaylistTrack ? [{ ...this.pendingPlaylistTrack }] : []
    };
    this.playlists.push(newPl);
    inp.value = '';
    this.saveStateToAccount();
    this.renderSidebarPlaylists();

    if (this.pendingPlaylistTrack) {
      this.closePlaylistModal();
    } else {
      this.closePlaylistModal();
      this.openPlaylistDetail(newPl.id);
    }
  },

  // ============================================================================
  // AUDIO PLAYBACK + MULTI-SOURCE STREAM RESOLVER + SYNCED LYRICS
  // ============================================================================

  playFromList(list, index) {
    this.queue = Array.isArray(list) ? [...list] : [];
    this.queueIndex = index;
    if (this.queue[index]) {
      this.loadAndPlayTrack(this.queue[index]);
    }
  },

  async loadAndPlayTrack(track) {
    if (!track) return;
    this.currentTrack = track;

    // Reveal Now Playing nav item & switch to split Now Playing + Lyrics view
    const npNavBtn = document.getElementById('sidebar-now-playing-btn');
    if (npNavBtn) npNavBtn.style.display = '';
    this.showView('player');

    // Show Bottom Music Player Bar
    const widget = document.getElementById('music-player-bar');
    if (widget) widget.style.display = 'flex';

    // Update Now Playing UI & Taskbar Widget UI
    this.updateTrackMetadataUI(track);
    this.highlightPlayingCards(track.id);

    // Save to recent tracks
    this.recentTracks = [track, ...this.recentTracks.filter(t => t.id !== track.id)].slice(0, 40);
    this.saveStateToAccount();

    // Update live user presence
    if (window.app) {
      window.app.currentActivityDetail = `Listening to ${track.title} — ${track.artist}`;
    }

    // Fetch Synced Lyrics immediately in parallel
    this.fetchSyncedLyrics(track);

    // Resolve stream URL if needed
    const msgEl = document.getElementById('player-msg');
    if (msgEl) msgEl.textContent = 'Loading 320kbps audio...';

    try {
      const q = track.query || `${track.artist} ${track.title}`;
      let streamUrl = null;

      // 1. Resolve 320kbps full song stream from server resolver
      try {
        const res = await fetch(`/api/music/resolve?q=${encodeURIComponent(q)}&title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}`);
        if (res.ok) {
          const data = await res.json();
          if (data && (data.directStreamUrl || data.streamUrl || data.proxyStreamUrl)) {
            streamUrl = data.directStreamUrl || data.streamUrl || data.proxyStreamUrl;
            track.streamUrl = streamUrl;
            track.directStreamUrl = data.directStreamUrl;
            if (data.artwork && (!track.artwork || track.artwork.includes('midnight-crescent') || track.artwork.includes('data:image'))) {
              track.artwork = data.artwork;
              this.updateTrackMetadataUI(track);
            }
            if (data.duration) {
              track.duration = data.duration;
              const durEl = document.getElementById('player-dur');
              if (durEl) durEl.textContent = this.formatTime(data.duration);
            }
          }
        }
      } catch (e) {}

      // 2. Fallback to direct streaming proxy endpoint if resolve was not cached
      if (!streamUrl) {
        streamUrl = `/api/music/audio/${encodeURIComponent(q)}?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}`;
      }

      this.audio.src = streamUrl;
      this.audio.load();
      try {
        await this.audio.play();
        this.isPlaying = true;
        if (msgEl) msgEl.textContent = '';
      } catch (playErr) {
        if (track.directStreamUrl && !streamUrl.includes('saavncdn.com')) {
          console.warn('Proxy playback threw, trying direct CDN stream:', playErr);
          streamUrl = track.directStreamUrl;
          this.audio.src = streamUrl;
          this.audio.load();
          await this.audio.play();
          this.isPlaying = true;
          if (msgEl) msgEl.textContent = '';
        } else {
          throw playErr;
        }
      }
      this.syncPlayPauseIcons();
    } catch (err) {
      console.warn('Playback caught:', err);
      if (err.name === 'NotAllowedError') {
        if (msgEl) msgEl.textContent = 'Click play to start audio.';
      } else {
        if (msgEl) msgEl.textContent = '';
      }
      this.isPlaying = false;
      this.syncPlayPauseIcons();
    }
  },

  updateTrackMetadataUI(track) {
    const npArt = document.getElementById('player-art');
    const npTitle = document.getElementById('player-title');
    const npArtist = document.getElementById('player-artist');
    const npCur = document.getElementById('player-cur');
    const npDur = document.getElementById('player-dur');
    const npSeek = document.getElementById('player-seek');
    const npLike = document.getElementById('player-like');

    if (npArt) npArt.src = track.artwork || DEFAULT_ALBUM_ART;
    if (npTitle) npTitle.textContent = track.title || 'Unknown Title';
    if (npArtist) npArtist.textContent = track.artist || 'Unknown Artist';
    if (npCur) npCur.textContent = '0:00';
    if (npDur) npDur.textContent = track.durationFormatted || this.formatTime(track.duration || 0);
    if (npSeek) npSeek.value = 0;

    const isLiked = this.likedTracks.some(t => t.id === track.id);
    if (npLike) npLike.classList.toggle('liked', isLiked);

    // Bottom Music Player Bar
    const mpbArt = document.getElementById('mpb-art');
    const mpbTitle = document.getElementById('mpb-title');
    const mpbArtist = document.getElementById('mpb-artist');
    if (mpbArt) mpbArt.src = track.artwork || DEFAULT_ALBUM_ART;
    if (mpbTitle) mpbTitle.textContent = track.title || 'Unknown Title';
    if (mpbArtist) mpbArtist.textContent = track.artist || 'Unknown Artist';

    // Taskbar widget
    const tbArt = document.getElementById('player-track-thumb');
    const tbTitle = document.getElementById('player-track-title');
    const tbLyric = document.getElementById('taskbar-live-lyric');
    if (tbArt) tbArt.src = track.artwork || DEFAULT_ALBUM_ART;
    if (tbTitle) {
      tbTitle.textContent = `${track.title} — ${track.artist}`;
      tbTitle.classList.remove('scrolling');
      requestAnimationFrame(() => {
        const wrap = tbTitle.parentElement;
        if (wrap && tbTitle.scrollWidth > wrap.clientWidth) {
          const dist = wrap.clientWidth - tbTitle.scrollWidth - 12;
          tbTitle.style.setProperty('--scroll-dist', `${dist}px`);
          tbTitle.classList.add('scrolling');
        }
      });
    }
    if (tbLyric) tbLyric.textContent = track.artist || 'Synced Lyrics';
  },

  highlightPlayingCards(trackId) {
    document.querySelectorAll('.music-card.now-playing, .track-tile.now-playing').forEach((el) => {
      el.classList.remove('now-playing');
    });
    if (!trackId) return;
    document.querySelectorAll(`[data-track-id="${CSS.escape(trackId)}"]`).forEach((el) => {
      el.classList.add('now-playing');
    });
  },

  setupAudioListeners() {
    if (!this.audio) return;

    this.audio.addEventListener('play', () => {
      this.isPlaying = true;
      this.syncPlayPauseIcons();
    });

    this.audio.addEventListener('pause', () => {
      this.isPlaying = false;
      this.syncPlayPauseIcons();
    });

    this.audio.addEventListener('loadedmetadata', () => {
      const dur = document.getElementById('player-dur');
      if (dur && this.audio.duration && isFinite(this.audio.duration)) {
        dur.textContent = this.formatTime(this.audio.duration);
      }
    });

    this.audio.addEventListener('timeupdate', () => {
      const cur = this.audio.currentTime || 0;
      const dur = this.audio.duration || 0;

      if (!this.seeking) {
        const curEl = document.getElementById('player-cur');
        if (curEl) curEl.textContent = this.formatTime(cur);
        const seekEl = document.getElementById('player-seek');
        if (seekEl && dur > 0) {
          seekEl.value = Math.round((cur / dur) * 1000);
        }
      }

      // Taskbar progress bar
      const progEl = document.getElementById('taskbar-music-progress');
      if (progEl && dur > 0) {
        progEl.style.width = `${Math.min(100, (cur / dur) * 100).toFixed(1)}%`;
      }

      // Update synced lyrics & am-lyrics component
      this.updateActiveLyricForTime(cur, dur);
    });

    this.audio.addEventListener('ended', () => {
      if (this.repeatMode === 'one') {
        this.audio.currentTime = 0;
        this.audio.play().catch(() => {});
      } else {
        this.nextTrack();
      }
    });

    this.audio.addEventListener('error', async () => {
      if (!this.currentTrack) return;
      if (this._retriedTrackId === this.currentTrack.id) return;
      this._retriedTrackId = this.currentTrack.id;

      try {
        if (this.currentTrack.directStreamUrl && this.audio.src !== this.currentTrack.directStreamUrl) {
          console.warn('Audio stream error on primary source, attempting fallback:', this.currentTrack.directStreamUrl);
          this.audio.src = this.currentTrack.directStreamUrl;
          this.audio.load();
          await this.audio.play();
          this.isPlaying = true;
          this.syncPlayPauseIcons();
          return;
        }

        const q = this.currentTrack.query || `${this.currentTrack.artist} ${this.currentTrack.title}`;
        const res = await fetch(`/api/music/resolve?q=${encodeURIComponent(q)}&title=${encodeURIComponent(this.currentTrack.title)}&artist=${encodeURIComponent(this.currentTrack.artist)}`);
        const data = await res.json();
        const altUrl = data.directStreamUrl || data.streamUrl;
        if (altUrl && altUrl !== this.audio.src) {
          this.audio.src = altUrl;
          this.audio.load();
          await this.audio.play();
          this.isPlaying = true;
          this.syncPlayPauseIcons();
          return;
        }
      } catch (e) {}

      const msgEl = document.getElementById('player-msg');
      if (msgEl) msgEl.textContent = 'Audio stream unavailable — skipping...';
      setTimeout(() => this.nextTrack(), 1500);
    });
  },

  syncPlayPauseIcons() {
    const npPlay = document.getElementById('np-icon-play');
    const npPause = document.getElementById('np-icon-pause');
    if (npPlay) npPlay.style.display = this.isPlaying ? 'none' : '';
    if (npPause) npPause.style.display = this.isPlaying ? '' : 'none';

    const tbPlay = document.getElementById('taskbar-icon-play');
    const tbPause = document.getElementById('taskbar-icon-pause');
    if (tbPlay) tbPlay.style.display = this.isPlaying ? 'none' : '';
    if (tbPause) tbPause.style.display = this.isPlaying ? '' : 'none';

    const mpbPlay = document.getElementById('mpb-play-btn');
    if (mpbPlay) {
      mpbPlay.innerHTML = this.isPlaying
        ? '<i class="fa-solid fa-pause"></i>'
        : '<i class="fa-solid fa-play"></i>';
    }
  },

  togglePlay() {
    if (!this.audio || !this.currentTrack) {
      if (this.curatedSections.popular.length > 0) {
        this.playFromList(this.curatedSections.popular, 0);
      }
      return;
    }
    if (this.audio.paused) {
      this.audio.play().catch(() => {});
    } else {
      this.audio.pause();
    }
  },

  prevTrack() {
    if (!this.audio) return;
    if (this.audio.currentTime > 3) {
      this.audio.currentTime = 0;
      return;
    }
    if (this.queueIndex > 0) {
      this.queueIndex--;
      this.loadAndPlayTrack(this.queue[this.queueIndex]);
    } else if (this.repeatMode === 'all' && this.queue.length > 0) {
      this.queueIndex = this.queue.length - 1;
      this.loadAndPlayTrack(this.queue[this.queueIndex]);
    }
  },

  nextTrack() {
    if (this.queueIndex < this.queue.length - 1) {
      this.queueIndex++;
      this.loadAndPlayTrack(this.queue[this.queueIndex]);
    } else if (this.repeatMode === 'all' && this.queue.length > 0) {
      this.queueIndex = 0;
      this.loadAndPlayTrack(this.queue[this.queueIndex]);
    } else {
      this.isPlaying = false;
      this.syncPlayPauseIcons();
    }
  },

  toggleRepeat() {
    const modes = ['none', 'one', 'all'];
    const labels = { none: 'Loop: Off', one: 'Loop: Song', all: 'Loop: Queue' };
    const nextIdx = (modes.indexOf(this.repeatMode) + 1) % modes.length;
    this.repeatMode = modes[nextIdx];

    const lbl = document.getElementById('player-loop-label');
    if (lbl) lbl.textContent = labels[this.repeatMode];

    const btn = document.getElementById('player-loop-btn');
    if (btn) btn.classList.toggle('active', this.repeatMode !== 'none');

    const tbLoop = document.getElementById('sidebar-music-loop-btn');
    if (tbLoop) tbLoop.classList.toggle('active', this.repeatMode !== 'none');
  },

  changeQuality(val) {
    this.quality = val;
    const msgEl = document.getElementById('player-msg');
    if (msgEl) {
      msgEl.textContent = `Audio quality set to ${val.toUpperCase()}`;
      setTimeout(() => {
        if (msgEl.textContent.includes('Audio quality')) msgEl.textContent = '';
      }, 2200);
    }
  },

  onNpSeekInput(val) {
    this.seeking = true;
    const dur = this.audio && this.audio.duration ? this.audio.duration : 0;
    const curEl = document.getElementById('player-cur');
    if (curEl && dur > 0) {
      curEl.textContent = this.formatTime((Number(val) / 1000) * dur);
    }
  },

  onNpSeekChange(val) {
    if (this.audio && this.audio.duration && isFinite(this.audio.duration)) {
      this.audio.currentTime = (Number(val) / 1000) * this.audio.duration;
    }
    this.seeking = false;
  },

  seekFromWidgetBar(event) {
    if (!this.audio || !this.audio.duration || !isFinite(this.audio.duration)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    this.audio.currentTime = ratio * this.audio.duration;
  },

  toggleTrackLike(track) {
    if (!track) return false;
    const idx = this.likedTracks.findIndex(t => t.id === track.id);
    let liked = false;
    if (idx >= 0) {
      this.likedTracks.splice(idx, 1);
      liked = false;
    } else {
      this.likedTracks.unshift({ ...track });
      liked = true;
    }
    this.saveStateToAccount();
    if (this.currentTrack && this.currentTrack.id === track.id) {
      const npLike = document.getElementById('player-like');
      if (npLike) npLike.classList.toggle('liked', liked);
    }
    if (this.activeView === 'library') {
      this.renderLibraryView();
    }
    return liked;
  },

  toggleLikeCurrent() {
    if (!this.currentTrack) return;
    this.toggleTrackLike(this.currentTrack);
  },

  downloadCurrentTrack() {
    if (!this.currentTrack) return;
    const streamUrl = (this.audio && this.audio.src) || this.currentTrack.streamUrl;
    if (!streamUrl) return;
    const safeFile = `${this.currentTrack.artist} - ${this.currentTrack.title}`.replace(/[^a-zA-Z0-9 _.-]/g, '').trim() || 'midnight-track';
    const dlUrl = `/api/music/download?url=${encodeURIComponent(streamUrl)}&name=${encodeURIComponent(safeFile)}`;
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = `${safeFile}.m4a`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  },

  // ============================================================================
  // LIVE SYNCED LYRICS ENGINE (LRCLIB + CLICK-TO-SEEK + TASKBAR MARQUEE)
  // ============================================================================

  async fetchSyncedLyrics(track) {
    this.lyricsLines = [];
    this.activeLyricIndex = -1;

    const linesWrap = document.getElementById('player-lrc-lines');
    if (linesWrap) {
      linesWrap.innerHTML = `<div class="lrc-line active">Loading synced lyrics for ${this.escapeHtml(track.title)}...</div>`;
    }

    const cleanTitle = (track.title || '').replace(/\s*\((feat|with|prod)[^)]*\)/gi, '').trim();
    const primaryArtist = (track.artist || '').split(',')[0].trim();

    try {
      let lrcData = null;

      // 1. Direct LRCLIB lookup
      try {
        const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(`${primaryArtist} ${cleanTitle}`)}`);
        const arr = await res.json();
        if (Array.isArray(arr) && arr.length > 0) {
          lrcData = arr.find(item => item.syncedLyrics) || arr[0];
        }
      } catch (e) {}

      // 2. Backend fallback if direct LRCLIB blocked
      if (!lrcData) {
        try {
          const res2 = await fetch(`/api/music/lyrics?artist=${encodeURIComponent(primaryArtist)}&title=${encodeURIComponent(cleanTitle)}`);
          const data2 = await res2.json();
          if (data2 && (data2.syncedLyrics || data2.plainLyrics)) {
            lrcData = data2;
          }
        } catch (e) {}
      }

      // 3. Binimum lyrics API fallback
      if (!lrcData) {
        try {
          const res3 = await fetch(`https://lyrics-api.binimum.org/?artist=${encodeURIComponent(primaryArtist)}&title=${encodeURIComponent(cleanTitle)}`);
          if (res3.ok) {
            const data3 = await res3.json();
            if (Array.isArray(data3?.lines) && data3.lines.length > 0) {
              this.lyricsLines = data3.lines.map(l => ({
                time: (Number(l.startTimeMs || l.time || 0) / (l.startTimeMs ? 1000 : 1)),
                text: String(l.words || l.text || '').trim()
              })).filter(l => l.text);
              if (this.lyricsLines.length > 0) {
                this.renderLyricsLines();
                return;
              }
            }
          }
        } catch (e) {}
      }

      if (lrcData && lrcData.syncedLyrics) {
        this.lyricsLines = this.parseLrc(lrcData.syncedLyrics);
      } else if (lrcData && lrcData.plainLyrics) {
        const plainArr = lrcData.plainLyrics.split('\n').map(s => s.trim()).filter(Boolean);
        const totalDur = track.duration || 180;
        this.lyricsLines = plainArr.map((text, idx) => ({
          time: (idx / Math.max(1, plainArr.length)) * totalDur,
          text
        }));
      }

      this.renderLyricsLines();
    } catch (err) {
      this.renderLyricsLines();
    }
  },

  parseLrc(lrcString) {
    const rows = String(lrcString || '').split('\n');
    const parsed = [];
    const timeRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

    for (const row of rows) {
      const text = row.replace(timeRegex, '').trim();
      if (!text) continue;
      let match;
      timeRegex.lastIndex = 0;
      while ((match = timeRegex.exec(row)) !== null) {
        const min = parseInt(match[1], 10);
        const sec = parseInt(match[2], 10);
        const ms = match[3] ? parseInt(match[3].padEnd(3, '0'), 10) : 0;
        parsed.push({
          time: min * 60 + sec + ms / 1000,
          text
        });
      }
    }

    parsed.sort((a, b) => a.time - b.time);
    return parsed;
  },

  renderLyricsLines() {
    const linesWrap = document.getElementById('player-lrc-lines');
    if (!linesWrap) return;

    if (!this.lyricsLines.length) {
      linesWrap.innerHTML = `<div class="lrc-line active">♪ Instrumental / Lyrics unavailable for this track</div>`;
      return;
    }

    linesWrap.innerHTML = '';
    this.lyricsLines.forEach((line, idx) => {
      const div = document.createElement('div');
      div.className = 'lrc-line' + (idx === 0 ? ' active' : '');
      div.dataset.index = idx;
      div.textContent = line.text;
      div.title = `Jump to ${this.formatTime(line.time)}`;
      div.addEventListener('click', () => {
        if (this.audio && this.audio.duration) {
          // If playing a 30s preview clip and lyric time is > duration, scale proportionally
          if (this.audio.duration <= 35 && this.currentTrack && this.currentTrack.duration > 40) {
            const ratio = line.time / this.currentTrack.duration;
            this.audio.currentTime = Math.min(this.audio.duration - 0.5, ratio * this.audio.duration);
          } else {
            this.audio.currentTime = Math.min(this.audio.duration - 0.2, line.time);
          }
          this.audio.play().catch(() => {});
        }
      });
      linesWrap.appendChild(div);
    });
  },

  updateActiveLyricForTime(currentTime, audioDuration) {
    if (!this.lyricsLines.length) return;

    // Map time cleanly whether full track or 30s high-speed preview
    let effectiveTime = currentTime;
    if (audioDuration && audioDuration <= 35 && this.currentTrack && this.currentTrack.duration > 45) {
      // Advance through synced lyrics naturally from 0s..90s during preview playback
      effectiveTime = currentTime * 2.2;
    }

    let activeIdx = 0;
    for (let i = 0; i < this.lyricsLines.length; i++) {
      if (effectiveTime >= this.lyricsLines[i].time) {
        activeIdx = i;
      } else {
        break;
      }
    }

    if (activeIdx === this.activeLyricIndex) return;
    this.activeLyricIndex = activeIdx;

    const linesWrap = document.getElementById('player-lrc-lines');
    if (linesWrap) {
      const children = linesWrap.querySelectorAll('.lrc-line');
      children.forEach((el, i) => {
        el.classList.toggle('active', i === activeIdx);
        el.classList.toggle('passed', i < activeIdx);
      });
      this.scrollToActiveLyric();
    }

    // Update live synced lyric on the bottom Taskbar Music Widget!
    const tbLyric = document.getElementById('taskbar-live-lyric');
    if (tbLyric && this.lyricsLines[activeIdx]) {
      tbLyric.textContent = `♪ ${this.lyricsLines[activeIdx].text}`;
    }
  },

  scrollToActiveLyric() {
    const scrollBox = document.getElementById('player-lrc-scroll');
    const linesWrap = document.getElementById('player-lrc-lines');
    if (!scrollBox || !linesWrap) return;
    const activeEl = linesWrap.querySelector('.lrc-line.active');
    if (!activeEl) return;

    const targetTop = activeEl.offsetTop - scrollBox.clientHeight * 0.36 + activeEl.clientHeight / 2;
    scrollBox.scrollTo({
      top: Math.max(0, targetTop),
      behavior: 'smooth'
    });
  },

  toggleLyricRomanization() {
    this.romanizeEnabled = !this.romanizeEnabled;
    const btn = document.getElementById('np-lyric-roman-btn');
    if (btn) btn.classList.toggle('active', this.romanizeEnabled);
  },

  // ============================================================================
  // TASKBAR MUSIC WIDGET CONTROLS (COLLAPSE / CLOSE / DRAG)
  // ============================================================================

  toggleMinimizePlayer() {
    const widget = document.getElementById('music-player-bar');
    if (!widget) return;
    widget.classList.toggle('collapsed');
  },

  closePlayerBar() {
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
    }
    this.isPlaying = false;
    this.syncPlayPauseIcons();
    const widget = document.getElementById('music-player-bar');
    if (widget) widget.style.display = 'none';
  },

  setupDraggableWidget() {
    const widget = document.getElementById('music-player-bar');
    const handle = document.getElementById('player-drag-handle');
    if (!widget || !handle) return;

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 16;
    let origBottom = 70;

    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button') || e.target.closest('.sidebar-music-label')) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = widget.getBoundingClientRect();
      origLeft = rect.left;
      origBottom = window.innerHeight - rect.bottom;
      document.body.style.userSelect = 'none';
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const newLeft = Math.max(8, Math.min(window.innerWidth - widget.offsetWidth - 8, origLeft + dx));
      const newBottom = Math.max(68, Math.min(window.innerHeight - widget.offsetHeight - 8, origBottom - dy));
      widget.style.left = `${newLeft}px`;
      widget.style.bottom = `${newBottom}px`;
    });

    window.addEventListener('mouseup', () => {
      if (dragging) {
        dragging = false;
        document.body.style.userSelect = '';
      }
    });
  }
};

if (typeof window !== 'undefined') {
  window.musicPage = musicPage;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      try { musicPage.init(); } catch (e) { console.error('musicPage init error:', e); }
    });
  } else {
    try { musicPage.init(); } catch (e) { console.error('musicPage init error:', e); }
  }
}
