import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, apiUrl, applyTabCloak } from '../lib/api';
import { setDomShieldEnabled } from '../lib/domShield';
import { getThemeVariant } from '../lib/themes';
import { useAuth } from './AuthContext';

const AppContext = createContext(null);

export const VIEW_TITLES = {
  home: 'Home',
  games: 'Games',
  music: 'Music',
  movies: 'Movies & TV',
  ai: 'AI',
  chat: 'Chat',
  vms: 'VMs',
  settings: 'Settings',
  admin: 'Admin Panel'
};

export function AppProvider({ children }) {
  const { syncData } = useAuth();

  const [view, setView] = useState(() => {
    const raw = window.location.hash.replace(/^#\/?/, '').trim();
    const hash = raw === 'owner' ? 'admin' : raw;
    return VIEW_TITLES[hash] ? hash : 'home';
  });
  const [theme, setTheme] = useState(() => localStorage.getItem('async_theme') || 'dark');
  const [themeVariant, setThemeVariant] = useState(() => localStorage.getItem('async_theme_variant_v4') || 'default');
  const [navMode, setNavMode] = useState(() => localStorage.getItem('async_nav_mode') || 'top');
  const [cloakId, setCloakId] = useState(() => localStorage.getItem('async_tab_cloak') || 'khan');
  const [panicKey, setPanicKey] = useState(() => localStorage.getItem('async_panic_key') || '`');
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [loop, setLoop] = useState(false);
  const [domShield, setDomShield] = useState(() => localStorage.getItem('async_dom_shield') !== '0');
  const [crossSiteNotifs, setCrossSiteNotifs] = useState(() => localStorage.getItem('async_cross_notifs') !== '0');

  const [installPrompt, setInstallPrompt] = useState(null);
  const [showInstallModal, setShowInstallModal] = useState(false);

  const [games, setGames] = useState([]);
  const [gameProviders, setGameProviders] = useState([]);
  const [cloudGames, setCloudGames] = useState([]);
  const [favorites, setFavorites] = useState(() => {
    try { return JSON.parse(localStorage.getItem('async_fav_games') || '[]'); } catch { return []; }
  });
  const [watchlist, setWatchlist] = useState(() => {
    try { return JSON.parse(localStorage.getItem('async_mov_watchlist') || '[]'); } catch { return []; }
  });
  const [likedTracks, setLikedTracks] = useState(() => {
    try { return JSON.parse(localStorage.getItem('async_liked_tracks') || '[]'); } catch { return []; }
  });

  const [activeGame, setActiveGame] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  // Shared Audio Engine for Music + Persistent Mini Dock
  const audioRef = useRef(null);
  const [queue, setQueue] = useState([]);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState({ cur: 0, dur: 0 });
  const [volume, setVolume] = useState(0.8);

  const dismissNotification = useCallback((id) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  const pushNotification = useCallback((title, body = '', kind = 'info') => {
    const id = Date.now() + Math.random();
    setNotifications(prev => [...prev.slice(-3), { id, title, body, kind }]);
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 3600);
    if (crossSiteNotifs && typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
      try { new Notification(title, { body: body || 'Async update', icon: '/logo-a.png' }); } catch {}
    }
  }, [crossSiteNotifs]);

  const showToast = useCallback((msg, detail = '') => {
    pushNotification(msg, detail, 'brand');
  }, [pushNotification]);

  const navigate = useCallback((nextView) => {
    const target = VIEW_TITLES[nextView] ? nextView : 'home';
    setView(target);
    window.history.replaceState(null, '', `#${target}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const isLight = theme === 'light';
    const preset = getThemeVariant(themeVariant);
    const root = document.documentElement;
    root.setAttribute('data-theme', isLight ? 'light' : 'dark');
    root.setAttribute('data-theme-variant', preset.id);
    root.style.setProperty('--brand', isLight ? preset.accentLight : preset.accent);
    root.style.setProperty('--brand-soft', isLight ? (preset.softLight || preset.soft) : preset.soft);
    root.style.setProperty('--brand-border', isLight ? (preset.borderLight || preset.border) : preset.border);
    try {
      localStorage.setItem('async_theme', theme);
      localStorage.setItem('async_theme_variant_v4', preset.id);
    } catch {}
  }, [theme, themeVariant]);

  useEffect(() => {
    try { localStorage.setItem('async_nav_mode', navMode); } catch {}
  }, [navMode]);

  useEffect(() => {
    applyTabCloak(cloakId);
  }, [cloakId]);

  useEffect(() => {
    try { localStorage.setItem('async_panic_key', panicKey); } catch {}
  }, [panicKey]);

  useEffect(() => {
    try { localStorage.setItem('async_dom_shield', domShield ? '1' : '0'); } catch {}
    setDomShieldEnabled(domShield);
  }, [domShield]);

  useEffect(() => {
    try { localStorage.setItem('async_cross_notifs', crossSiteNotifs ? '1' : '0'); } catch {}
  }, [crossSiteNotifs]);

  // PWA beforeinstallprompt listener
  useEffect(() => {
    const onBip = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setShowInstallModal(false);
      showToast('App installed');
    };
    window.addEventListener('beforeinstallprompt', onBip);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBip);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [showToast]);

  // Handle OAuth redirect notices
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('donated') === '1') {
        showToast('Thank you for supporting Async!');
        sp.delete('donated');
        const nextUrl = window.location.pathname + (sp.toString() ? `?${sp.toString()}` : '') + window.location.hash;
        window.history.replaceState(null, '', nextUrl);
      }

      const notice = window.__asyncOAuthNotice;
      if (notice) {
        window.__asyncOAuthNotice = null;
        const labels = {
          google: 'Google',
          microsoft: 'Microsoft',
          classlink: 'ClassLink',
          github: 'GitHub',
          discord: 'Discord'
        };
        const pname = labels[notice.provider] || notice.provider || 'Account';
        if (notice.type === 'signin') {
          showToast(`Signed in with ${pname}`);
        } else if (notice.type === 'linked') {
          showToast(`Linked ${pname} to your account`);
        } else if (notice.type === 'error' && notice.message) {
          showToast(notice.message);
        }
      }
    } catch {}
  }, [showToast]);

  const triggerInstall = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice.catch(() => ({ outcome: 'dismissed' }));
      if (choice.outcome === 'accepted') {
        setShowInstallModal(false);
        try { localStorage.setItem('async_install_dismissed', '1'); } catch {}
      }
      setInstallPrompt(null);
      return true;
    }
    return false;
  };

  const dismissInstall = () => {
    setShowInstallModal(false);
    try { localStorage.setItem('async_install_dismissed', '1'); } catch {}
  };

  // Global keyboard shortcuts (Cmd/Ctrl+K Palette, Cmd/Ctrl+J AI Drawer, Panic Key)
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(p => !p);
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (panicKey && e.key === panicKey) {
        window.location.replace('https://www.khanacademy.org/');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panicKey]);

  // Load all synced game libraries + provider counts (falls back to bundled /app-dist/data/*.json)
  useEffect(() => {
    const STATIC_LIBRARIES = [
      { key: 'gnmath', label: 'GN Math', file: 'gnmath_clean.json', limit: 1200 },
      { key: 'ckv', label: 'ChickenKingsVault', file: 'ckv-games.json', limit: 1200 },
      { key: 'selenite', label: 'Selenite', file: 'selenite-games.json', limit: 1200 },
      { key: 'seraph', label: 'Seraph', file: 'seraph-games.json', limit: 800 },
      { key: 'truffled', label: 'Truffled', file: 'truffled_clean.json', limit: 800 },
      { key: 'velara', label: 'Velara', file: 'velara_clean.json', limit: 800 },
      { key: 'ugs', label: 'UGS', file: 'ugs-games.json', limit: 3500 }
    ];

    const loadStaticLibrary = async (lib) => {
      const res = await fetch(`/app-dist/data/${lib.file}`);
      if (!res.ok) throw new Error(`Static catalog missing: ${lib.file}`);
      const rows = await res.json();
      return { items: Array.isArray(rows) ? rows.slice(0, lib.limit) : [] };
    };

    const loadLibrary = async (lib) => {
      try {
        const d = await api(`/api/games?provider=${lib.key}&limit=${lib.limit}`);
        if (Array.isArray(d?.items) && d.items.length > 0) return d;
      } catch {}
      return loadStaticLibrary(lib);
    };

    Promise.allSettled(STATIC_LIBRARIES.map(loadLibrary)).then((results) => {
      const merged = [];
      const counts = [];
      results.forEach((resObj, idx) => {
        const lib = STATIC_LIBRARIES[idx];
        const items = resObj?.status === 'fulfilled' && Array.isArray(resObj.value?.items) ? resObj.value.items : [];
        if (items.length > 0) counts.push({ id: lib.key, name: lib.label, count: items.length });
        for (const g of items) {
          merged.push({ ...g, provider: g.provider || lib.label, group: g.group || g.provider || lib.label });
        }
      });
      setGames(merged);
      setGameProviders(prev => (Array.isArray(prev) && prev.length > 0 ? prev : counts));
    });

    api('/api/games/providers')
      .then(d => { if (Array.isArray(d?.providers) && d.providers.length > 0) setGameProviders(d.providers); })
      .catch(() => {});

    api('/api/cloud-games')
      .then(d => setCloudGames(Array.isArray(d.items) ? d.items : []))
      .catch(() => {});
  }, []);

  // Setup persistent HTMLAudioElement
  useEffect(() => {
    const el = new Audio();
    el.volume = volume;
    audioRef.current = el;
    const onTime = () => setProgress({ cur: el.currentTime || 0, dur: el.duration || 0 });
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onTime);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    return () => {
      el.pause();
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onTime);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const playTrack = useCallback(async (track, trackList = []) => {
    if (!track) return;
    if (trackList.length) setQueue(trackList);
    setCurrentTrack(track);
    try {
      const id = track.videoId || track.youtubeId || track.id;
      let streamUrl = track.audioUrl || track.streamUrl || '';
      let fallbackDirectUrl = '';
      if (!streamUrl && (id || track.title)) {
        const res = await api(`/api/music/resolve?id=${encodeURIComponent(id || '')}&title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}`);
        streamUrl = res?.streamUrl || res?.proxyStreamUrl || res?.directStreamUrl || res?.previewUrl || res?.url || '';
        fallbackDirectUrl = res?.directStreamUrl || '';
        if (res?.artwork || res?.duration) {
          setCurrentTrack(prev => (prev ? {
            ...prev,
            thumbnail: prev.thumbnail || prev.thumb || res.artwork || '',
            duration: prev.duration || res.duration || 0
          } : prev));
        }
      }
      streamUrl = apiUrl(streamUrl || '');
      if (audioRef.current && streamUrl) {
        audioRef.current.src = streamUrl;
        try {
          await audioRef.current.play();
        } catch (playErr) {
          if (fallbackDirectUrl && fallbackDirectUrl !== streamUrl) {
            audioRef.current.src = fallbackDirectUrl;
            await audioRef.current.play();
          } else {
            throw playErr;
          }
        }
      }
    } catch {
      showToast('Could not stream track right now.');
    }
  }, [showToast]);

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !currentTrack) return;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
  }, [currentTrack]);

  const stopTrack = useCallback(() => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    setCurrentTrack(null);
    setPlaying(false);
    setProgress({ cur: 0, dur: 0 });
  }, []);

  const seekTo = useCallback((sec) => {
    if (audioRef.current && Number.isFinite(sec)) audioRef.current.currentTime = sec;
  }, []);

  const stepTrack = useCallback((dir) => {
    if (!queue.length || !currentTrack) return;
    if (loop && dir === 1 && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
      return;
    }
    if (shuffle && queue.length > 1) {
      const rand = queue[Math.floor(Math.random() * queue.length)];
      if (rand) playTrack(rand, queue);
      return;
    }
    const idx = queue.findIndex(t => (t.videoId || t.id) === (currentTrack.videoId || currentTrack.id));
    if (idx < 0) return;
    const next = queue[(idx + dir + queue.length) % queue.length];
    if (next) playTrack(next, queue);
  }, [queue, currentTrack, playTrack, loop, shuffle]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onEnded = () => stepTrack(1);
    el.addEventListener('ended', onEnded);
    return () => el.removeEventListener('ended', onEnded);
  }, [stepTrack]);

  const toggleFavoriteGame = useCallback((game) => {
    if (!game) return;
    const key = String(game.id || game.name);
    setFavorites(prev => {
      const exists = prev.includes(key);
      const next = exists ? prev.filter(x => x !== key) : [key, ...prev];
      try { localStorage.setItem('async_fav_games', JSON.stringify(next)); } catch {}
      syncData({ games: { favorites: next } }).catch(() => {});
      return next;
    });
  }, [syncData]);

  const toggleLikeTrack = useCallback((track) => {
    if (!track) return;
    const id = track.videoId || track.id;
    setLikedTracks(prev => {
      const exists = prev.some(x => (x.videoId || x.id) === id);
      const next = exists ? prev.filter(x => (x.videoId || x.id) !== id) : [track, ...prev];
      try { localStorage.setItem('async_liked_tracks', JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const toggleWatchlist = useCallback((item) => {
    if (!item?.id) return false;
    const targetType = item.rawType === 'tv' || item.media_type === 'tv' || item.type === 'tv' ? 'tv' : 'movie';
    const exists = watchlist.some(x => String(x.id) === String(item.id) && (x.rawType === 'tv' ? 'tv' : 'movie') === targetType);
    const next = exists
      ? watchlist.filter(x => !(String(x.id) === String(item.id) && (x.rawType === 'tv' ? 'tv' : 'movie') === targetType))
      : [{ ...item, rawType: targetType }, ...watchlist];
    setWatchlist(next);
    try { localStorage.setItem('async_mov_watchlist', JSON.stringify(next)); } catch {}
    syncData({ movies: { watchlist: next } }).catch(() => {});
    return !exists;
  }, [watchlist, syncData]);

  return (
    <AppContext.Provider
      value={{
        view, navigate,
        theme, setTheme,
        themeVariant, setThemeVariant,
        navMode, setNavMode,
        cloakId, setCloakId,
        panicKey, setPanicKey,
        domShield, setDomShield,
        crossSiteNotifs, setCrossSiteNotifs,
        installPrompt, showInstallModal, setShowInstallModal, triggerInstall, dismissInstall,
        games, gameProviders, cloudGames,
        favorites, toggleFavoriteGame,
        watchlist, toggleWatchlist,
        likedTracks, toggleLikeTrack,
        activeGame, setActiveGame,
        paletteOpen, setPaletteOpen,
        aiDrawerOpen, setAiDrawerOpen,
        shuffle, setShuffle, loop, setLoop,
        notifications, pushNotification, dismissNotification, showToast,
        currentTrack, playing, progress, volume, setVolume,
        playTrack, togglePlay, stopTrack, seekTo, stepTrack
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
