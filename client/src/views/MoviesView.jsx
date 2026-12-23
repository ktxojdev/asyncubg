import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Calendar, Check, ChevronDown, ChevronLeft, ChevronRight,
  Clock, Film, Heart, Info, ListVideo, Play, RotateCw, Search, Sparkles, Star, Users, X
} from 'lucide-react';
import { api, apiUrl } from '../lib/api';
import { useApp } from '../context/AppContext';
import { saveResumeItem } from '../lib/community';
import YouTubeSection from '../components/YouTubeSection';
import WatchPartySidebar, { getWatchPartyClientId, getWatchPartyUserName } from '../components/WatchPartySidebar';

const PROVIDERS = [
  { id: 'tako', name: 'Tako', main: true },
  { id: 'vidy', name: 'Vidy' },
  { id: 'cinesrc', name: 'CineSrc' },
  { id: 'vidlink', name: 'VidLink' },
  { id: 'vidsrc', name: 'VidSrc' },
  { id: 'vidsrcxyz', name: 'VidSrc.xyz' },
  { id: 'autoembed', name: 'AutoEmbed' },
  { id: '2embed', name: '2Embed' },
  { id: 'multiembed', name: 'MultiEmbed' }
];
const DEFAULT_PROVIDER = 'tako';

function buildStreamUrl(provider, type, id, season = 1, ep = 1) {
  if (provider === 'tako') {
    // Tako (tako.lyra.zip) relayed through our own /stream/* proxy (must use apiUrl on S3!)
    const rel = type === 'tv'
      ? `/stream/play/tv/${id}/${season}/${ep}?color=f4f4f5&autoplay=true`
      : `/stream/play/movie/${id}?color=f4f4f5&autoplay=true`;
    return apiUrl(rel);
  }
  if (provider === 'cinesrc') {
    return type === 'tv'
      ? `https://cinesrc.st/embed/tv/${id}?s=${season}&e=${ep}`
      : `https://cinesrc.st/embed/movie/${id}`;
  }
  if (provider === 'vidlink') {
    return type === 'tv'
      ? `https://vidlink.pro/tv/${id}/${season}/${ep}?primaryColor=a3a3a3`
      : `https://vidlink.pro/movie/${id}?primaryColor=a3a3a3`;
  }
  if (provider === 'vidsrc') {
    return type === 'tv'
      ? `https://vidsrc.cc/v2/embed/tv/${id}/${season}/${ep}`
      : `https://vidsrc.cc/v2/embed/movie/${id}`;
  }
  if (provider === 'vidsrcxyz') {
    return type === 'tv'
      ? `https://vidsrc.xyz/embed/tv/${id}/${season}-${ep}`
      : `https://vidsrc.xyz/embed/movie/${id}`;
  }
  if (provider === 'autoembed') {
    return type === 'tv'
      ? `https://player.autoembed.cc/embed/tv/${id}/${season}/${ep}`
      : `https://player.autoembed.cc/embed/movie/${id}`;
  }
  if (provider === '2embed') {
    return type === 'tv'
      ? `https://www.2embed.cc/embedtv/${id}&s=${season}&e=${ep}`
      : `https://www.2embed.cc/embed/${id}`;
  }
  if (provider === 'multiembed') {
    return type === 'tv'
      ? `https://multiembed.mov/?video_id=${id}&tmdb=1&s=${season}&e=${ep}`
      : `https://multiembed.mov/?video_id=${id}&tmdb=1`;
  }
  return type === 'tv'
    ? `https://www.vidy.st/tv/${id}/${season}/${ep}?color=A3A3A3&autoplay=true&episodeSelector=true`
    : `https://www.vidy.st/movie/${id}?color=A3A3A3&autoplay=true`;
}

function mergeUnique(existing, incoming) {
  const seen = new Set(existing.map(x => String(x.id)));
  const out = [...existing];
  for (const item of incoming || []) {
    if (!item?.id || seen.has(String(item.id))) continue;
    seen.add(String(item.id));
    out.push(item);
  }
  return out;
}

export default function MoviesView() {
  const { watchlist, toggleWatchlist, showToast } = useApp();
  const [tab, setTab] = useState('movies');
  const [homeData, setHomeData] = useState({
    hero: null,
    heroMovies: [],
    heroShows: [],
    top10MoviesUS: [],
    top10ShowsUS: [],
    trending: [],
    movies: [],
    shows: []
  });

  const [heroIdx, setHeroIdx] = useState(0);
  const [heroHover, setHeroHover] = useState(false);

  const [movieCatalog, setMovieCatalog] = useState([]);
  const [moviePage, setMoviePage] = useState(0);
  const [movieHasMore, setMovieHasMore] = useState(true);

  const [showCatalog, setShowCatalog] = useState([]);
  const [showPage, setShowPage] = useState(0);
  const [showHasMore, setShowHasMore] = useState(true);

  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef(null);
  const top10RowRef = useRef(null);
  const fetchingRef = useRef({ movie: false, tv: false });

  const [searchResults, setSearchResults] = useState(null);
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState(null);
  const [player, setPlayer] = useState(null);
  const [provider, setProvider] = useState(DEFAULT_PROVIDER);
  // null = unknown, true = Tako relay configured on the server, false = missing TAKO_KEY.
  const [takoReady, setTakoReady] = useState(null);
  const [provMenuOpen, setProvMenuOpen] = useState(false);
  const provRef = useRef(null);
  const [resolvedSrc, setResolvedSrc] = useState('');
  const [resolvingEmbed, setResolvingEmbed] = useState(false);
  const [streamReloadKey, setStreamReloadKey] = useState(0);

  const [selectedSeason, setSelectedSeason] = useState(1);
  const [seasonData, setSeasonData] = useState(null);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [playerEpOpen, setPlayerEpOpen] = useState(false);
  const seasonCacheRef = useRef({});

  // Tako is the default provider, but its relay needs TAKO_KEY on the server.
  // If this server does not have it configured, quietly start on VidSrc instead.
  useEffect(() => {
    let alive = true;
    api('/api/providers')
      .then(d => {
        if (!alive || !d) return;
        const ready = d.tako !== false;
        setTakoReady(ready);
        if (!ready) setProvider(cur => (cur === 'tako' ? 'vidsrc' : cur));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Watch Party state
  const [watchParty, setWatchParty] = useState(null);
  const [partyOpen, setPartyOpen] = useState(true);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joiningParty, setJoiningParty] = useState(false);
  const [bursts, setBursts] = useState([]);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotMood, setCopilotMood] = useState('chill sci-fi');
  const [copilotText, setCopilotText] = useState('');
  const [copilotBusy, setCopilotBusy] = useState(false);

  const runMovieCopilot = async () => {
    setCopilotBusy(true);
    setCopilotText('');
    try {
      const res = await api('/api/ai/copilot', { method: 'POST', body: { kind: 'pick_movie', mood: copilotMood } });
      setCopilotText(res?.text || 'No recommendation returned.');
    } catch (err) {
      setCopilotText(err.message || 'Co-Pilot unavailable');
    } finally {
      setCopilotBusy(false);
    }
  };

  const triggerBurst = useCallback((b) => {
    const id = b?.id || ('b_' + Date.now() + Math.random());
    setBursts(prev => [...prev.slice(-8), { id, emoji: b?.emoji || '🔥' }]);
    setTimeout(() => {
      setBursts(prev => prev.filter(x => x.id !== id));
    }, 2200);
  }, []);

  const joinPartyByCode = useCallback(async (rawCode) => {
    const code = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) return;
    setJoiningParty(true);
    try {
      const cid = getWatchPartyClientId();
      const name = getWatchPartyUserName();
      const res = await api(`/api/watchparty/${encodeURIComponent(code)}?clientId=${encodeURIComponent(cid)}&name=${encodeURIComponent(name)}`);
      if (!res?.ok || !res.party) {
        showToast('Watch Party not found');
        return;
      }
      const p = res.party;
      setWatchParty(p);
      setPartyOpen(true);
      setJoinModalOpen(false);
      setJoinCodeInput('');
      if (p.mediaType === 'youtube') {
        setPlayer(null);
        setTab('youtube');
      } else {
        setProvider(p.provider || DEFAULT_PROVIDER);
        setPlayerEpOpen(false);
        setPlayer({
          id: p.mediaId,
          type: p.mediaType === 'tv' ? 'tv' : 'movie',
          title: p.mediaTitle || 'Watch Party',
          poster: p.poster || '',
          backdrop: '',
          season: p.season || 1,
          ep: p.episode || 1,
          seasons: []
        });
      }
      showToast(`Joined Watch Party ${p.code}`);
    } catch (err) {
      showToast(err.message || 'Watch Party not found');
    } finally {
      setJoiningParty(false);
    }
  }, [showToast]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('party');
      if (code) {
        joinPartyByCode(code);
        params.delete('party');
        const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
        window.history.replaceState(null, '', nextUrl);
      }
    } catch {}
  }, [joinPartyByCode]);

  const handleHostWatchParty = async () => {
    if (!player) return;
    if (watchParty && watchParty.mediaType !== 'youtube') {
      setPartyOpen(o => !o);
      return;
    }
    try {
      const res = await api('/api/watchparty/create', {
        method: 'POST',
        body: {
          hostClientId: getWatchPartyClientId(),
          hostName: getWatchPartyUserName(),
          mediaType: player.type,
          mediaId: String(player.id),
          mediaTitle: player.title,
          poster: player.poster || '',
          season: player.season || 1,
          episode: player.ep || 1,
          provider
        }
      });
      if (res?.party) {
        setWatchParty(res.party);
        setPartyOpen(true);
        showToast(`Watch Party ${res.party.code} started!`);
      }
    } catch (err) {
      showToast(err.message || 'Could not start Watch Party');
    }
  };

  useEffect(() => {
    if (!watchParty || watchParty.mediaType === 'youtube' || !player) return;
    const cid = getWatchPartyClientId();
    if (watchParty.hostClientId !== cid) return;
    api(`/api/watchparty/${encodeURIComponent(watchParty.code)}/sync`, {
      method: 'POST',
      body: {
        hostClientId: cid,
        mediaType: player.type,
        mediaId: String(player.id),
        mediaTitle: player.title,
        poster: player.poster || '',
        season: player.season || 1,
        episode: player.ep || 1,
        provider
      }
    }).catch(() => {});
  }, [watchParty, player, provider]);

  useEffect(() => {
    api('/api/tmdb/home')
      .then(d => {
        setHomeData(d);
        if (Array.isArray(d.movies) && d.movies.length) {
          setMovieCatalog(prev => mergeUnique(prev, d.movies));
        }
        if (Array.isArray(d.shows) && d.shows.length) {
          setShowCatalog(prev => mergeUnique(prev, d.shows));
        }
      })
      .catch(() => {});
  }, []);

  const loadMoreDiscover = useCallback(async (mediaType) => {
    const type = mediaType === 'tv' ? 'tv' : 'movie';
    if (fetchingRef.current[type]) return;
    const currentPage = type === 'tv' ? showPage : moviePage;
    const hasMore = type === 'tv' ? showHasMore : movieHasMore;
    if (!hasMore) return;

    const nextPage = currentPage + 1;
    fetchingRef.current[type] = true;
    setLoadingMore(true);
    try {
      const d = await api(`/api/tmdb/discover?type=${type}&page=${nextPage}`);
      const items = d.items || [];
      if (type === 'tv') {
        setShowCatalog(prev => mergeUnique(prev, items));
        setShowPage(nextPage);
        setShowHasMore(nextPage < (d.totalPages || 500) && items.length > 0);
      } else {
        setMovieCatalog(prev => mergeUnique(prev, items));
        setMoviePage(nextPage);
        setMovieHasMore(nextPage < (d.totalPages || 500) && items.length > 0);
      }
    } catch {
      // keep existing catalog on transient error
    } finally {
      fetchingRef.current[type] = false;
      setLoadingMore(false);
    }
  }, [moviePage, movieHasMore, showPage, showHasMore]);

  useEffect(() => {
    if (tab === 'movies' && moviePage === 0) loadMoreDiscover('movie');
    if (tab === 'shows' && showPage === 0) loadMoreDiscover('tv');
  }, [tab, moviePage, showPage, loadMoreDiscover]);

  useEffect(() => {
    setHeroIdx(0);
  }, [tab]);

  const heroSlides = tab === 'shows'
    ? (homeData.heroShows?.length ? homeData.heroShows : (homeData.shows || []).slice(0, 6))
    : (homeData.heroMovies?.length ? homeData.heroMovies : (homeData.movies || []).slice(0, 6));

  useEffect(() => {
    if (heroSlides.length <= 1 || heroHover || searchResults !== null || tab === 'list' || tab === 'youtube' || player) return;
    const id = setInterval(() => {
      setHeroIdx(i => (i + 1) % heroSlides.length);
    }, 6000);
    return () => clearInterval(id);
  }, [heroSlides.length, heroHover, searchResults, tab, player]);

  useEffect(() => {
    if (searchResults !== null || tab === 'list' || tab === 'youtube' || player) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const targetType = tab === 'shows' ? 'tv' : 'movie';
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreDiscover(targetType);
        }
      },
      { rootMargin: '600px 0px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [tab, searchResults, player, loadMoreDiscover]);

  useEffect(() => {
    const onDocDown = (e) => {
      if (provRef.current && !provRef.current.contains(e.target)) setProvMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  useEffect(() => {
    if (!player) {
      setResolvedSrc('');
      setResolvingEmbed(false);
      return;
    }
    const raw = buildStreamUrl(provider, player.type, player.id, player.season, player.ep);
    setResolvedSrc(raw);
    setResolvingEmbed(false);
  }, [player, provider]);

  useEffect(() => {
    const onMsg = (event) => {
      let apiOrigin = '';
      try {
        const base = apiUrl('/stream/');
        if (/^https?:\/\//i.test(base)) apiOrigin = new URL(base).origin;
      } catch {}
      if (event.origin !== window.location.origin && (!apiOrigin || event.origin !== apiOrigin)) return;
      const d = event.data;
      if (!d || d.tako !== 1 || d.kind !== 'event') return;
      if (d.name === 'episode' && d.data) {
        setPlayer(p => (p && p.type === 'tv'
          ? { ...p, season: Number(d.data.season) || p.season, ep: Number(d.data.episode) || p.ep }
          : p));
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const d = await api(`/api/tmdb/search?q=${encodeURIComponent(query.trim())}`);
      setSearchResults(d.results || d.items || []);
    } catch {
      setSearchResults([]);
    }
  };

  const loadSeason = useCallback(async (showId, seasonNum) => {
    const key = `${showId}:${seasonNum}`;
    if (seasonCacheRef.current[key]) {
      setSeasonData(seasonCacheRef.current[key]);
      setSeasonLoading(false);
      return seasonCacheRef.current[key];
    }
    setSeasonLoading(true);
    try {
      const sData = await api(`/api/tmdb/tv/${showId}/season/${seasonNum}`);
      seasonCacheRef.current[key] = sData;
      setSeasonData(sData);
      return sData;
    } catch {
      setSeasonData({ season_number: seasonNum, name: `Season ${seasonNum}`, episodes: [] });
      return null;
    } finally {
      setSeasonLoading(false);
    }
  }, []);

  const formatEpDate = (raw) => {
    if (!raw) return '';
    const d = new Date(`${raw}T00:00:00`);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const openDetails = async (item) => {
    const mediaType = item.rawType === 'tv' || item.media_type === 'tv' || item.type === 'tv' ? 'tv' : 'movie';
    setDetail({ ...item, rawType: mediaType });
    setSeasonData(null);
    setSelectedSeason(1);
    try {
      const d = await api(`/api/tmdb/details/${mediaType}/${item.id}`);
      const merged = { ...item, ...d, rawType: mediaType };
      setDetail(merged);
      if (mediaType === 'tv') {
        const firstSeason = d.seasons?.[0]?.season_number || 1;
        setSelectedSeason(firstSeason);
        loadSeason(item.id, firstSeason);
      }
    } catch {
      if (mediaType === 'tv') loadSeason(item.id, 1);
    }
  };

  const isSaved = (item) => {
    if (!item?.id) return false;
    const t = item.rawType === 'tv' || item.media_type === 'tv' || item.type === 'tv' ? 'tv' : 'movie';
    return (watchlist || []).some(w => String(w.id) === String(item.id) && (w.rawType === 'tv' ? 'tv' : 'movie') === t);
  };

  const handleToggleFav = (item, e) => {
    if (e) e.stopPropagation();
    const mediaType = item.rawType === 'tv' || item.media_type === 'tv' || item.type === 'tv' ? 'tv' : 'movie';
    const normalized = { ...item, rawType: mediaType };
    const already = isSaved(normalized);
    toggleWatchlist(normalized);
    showToast(already ? 'Removed from My List' : 'Saved to My List');
  };

  const launchTitle = async (item) => {
    const t = item.rawType === 'tv' || item.media_type === 'tv' || item.type === 'tv' ? 'tv' : 'movie';
    setPlayerEpOpen(false);
    saveResumeItem('movie', { title: item.title, sub: t === 'tv' ? 'TV Show · S1 E1' : 'Movie' });
    setPlayer({
      id: item.id,
      type: t,
      title: item.title,
      poster: item.poster,
      backdrop: item.backdrop,
      season: 1,
      ep: 1,
      seasons: item.seasons || []
    });
    if (t === 'tv') {
      loadSeason(item.id, 1);
      if (!item.seasons?.length) {
        try {
          const d = await api(`/api/tmdb/details/tv/${item.id}`);
          setPlayer(p => (p && String(p.id) === String(item.id) ? { ...p, seasons: d.seasons || [] } : p));
        } catch {}
      }
    }
  };

  const top10List = tab === 'shows'
    ? (homeData.top10ShowsUS?.length ? homeData.top10ShowsUS : (homeData.shows || []).slice(0, 10))
    : (homeData.top10MoviesUS?.length ? homeData.top10MoviesUS : (homeData.movies || []).slice(0, 10));

  const activeHero = heroSlides.length ? heroSlides[heroIdx % heroSlides.length] : null;

  const listToDisplay = searchResults !== null
    ? searchResults
    : tab === 'shows' ? showCatalog
    : tab === 'list' ? watchlist
    : movieCatalog;

  const scrollTop10 = (dir) => {
    if (!top10RowRef.current) return;
    top10RowRef.current.scrollBy({ left: dir * 560, behavior: 'smooth' });
  };

  if (player) {
    const src = resolvedSrc || buildStreamUrl(provider, player.type, player.id, player.season, player.ep);
    const savedNow = isSaved({ id: player.id, rawType: player.type });
    return (
      <div className="workspace view-wrap">
        <div style={{ padding: '8px 14px', background: 'var(--sidebar)', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" className="btn btn--sm" onClick={() => { setPlayer(null); setPlayerEpOpen(false); }}>
              <ArrowLeft size={14} /> Back
            </button>
            <strong style={{ fontSize: 13.5 }}>{player.title}</strong>
            {player.type === 'tv' && (
              <span style={{ fontSize: 12, color: 'var(--ink2)' }}>
                S{player.season || 1} E{player.ep || 1}{player.episodeName ? ` · ${player.episodeName}` : ''}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {player.type === 'tv' && (
              <>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => {
                    const next = !playerEpOpen;
                    setPlayerEpOpen(next);
                    if (next) {
                      const sNum = player.season || 1;
                      setSelectedSeason(sNum);
                      loadSeason(player.id, sNum);
                    }
                  }}
                >
                  <ListVideo size={14} /> Episodes
                </button>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--ink2)' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    S
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={50}
                      style={{ width: 58, height: 32, padding: '0 8px', fontSize: 12.5, textAlign: 'center' }}
                      value={player.season || 1}
                      onChange={e => setPlayer(p => ({ ...p, season: Math.max(1, Number(e.target.value) || 1), episodeName: '' }))}
                    />
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    E
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={200}
                      style={{ width: 58, height: 32, padding: '0 8px', fontSize: 12.5, textAlign: 'center' }}
                      value={player.ep || 1}
                      onChange={e => setPlayer(p => ({ ...p, ep: Math.max(1, Number(e.target.value) || 1), episodeName: '' }))}
                    />
                  </label>
                </div>
              </>
            )}
            <button
              type="button"
              className={`btn btn--sm${watchParty && partyOpen ? ' btn--brand' : ''}`}
              onClick={handleHostWatchParty}
              title="Host or toggle Watch Party"
            >
              <Users size={13} />
              <span>{watchParty ? `Party · ${watchParty.code}` : 'Watch Party'}</span>
            </button>
            <button
              type="button"
              className={`ibtn${savedNow ? ' on' : ''}`}
              title="Favorite"
              onClick={() => handleToggleFav({ id: player.id, rawType: player.type, title: player.title, poster: player.poster })}
            >
              <Heart size={15} fill={savedNow ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              className="ibtn"
              title="Reload stream"
              aria-label="Reload stream"
              onClick={() => setStreamReloadKey(k => k + 1)}
            >
              <RotateCw size={14} />
            </button>
            <button
              type="button"
              className="btn btn--sm"
              title="Switch to next stream provider"
              onClick={() => {
                const list = takoReady === false ? PROVIDERS.filter(p => !p.main) : PROVIDERS;
                const idx = list.findIndex(p => p.id === provider);
                const next = list[(idx + 1) % list.length];
                if (next) {
                  setProvider(next.id);
                  showToast(`Switched to ${next.name}`);
                }
              }}
            >
              Next Source
            </button>
            <div className="dd-wrap" ref={provRef} style={{ width: 152 }}>
              <button
                type="button"
                className="dd-btn"
                style={{ height: 32, fontSize: 12.5 }}
                onClick={() => setProvMenuOpen(o => !o)}
              >
                <span>{PROVIDERS.find(p => p.id === provider)?.name || 'Provider'}</span>
                <ChevronDown size={14} style={{ color: 'var(--ink3)' }} />
              </button>
              {provMenuOpen && (
                <div className="dd-menu">
                  <div className="dd-group">Main provider</div>
                  {PROVIDERS.filter(p => p.main).map(p => (
                    <button
                      key={p.id}
                      type="button"
                      className={`dd-item${provider === p.id ? ' on' : ''}`}
                      onClick={() => { setProvider(p.id); setProvMenuOpen(false); }}
                    >
                      <span>{p.name}{takoReady === false ? ' (relay key missing)' : ''}</span>
                      {provider === p.id && <Check size={13} />}
                    </button>
                  ))}
                  <div className="dd-group">Secondary providers</div>
                  {PROVIDERS.filter(p => !p.main).map(p => (
                    <button
                      key={p.id}
                      type="button"
                      className={`dd-item${provider === p.id ? ' on' : ''}`}
                      onClick={() => { setProvider(p.id); setProvMenuOpen(false); }}
                    >
                      <span>{p.name}</span>
                      {provider === p.id && <Check size={13} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="wp-layout" style={{ flex: 1, minHeight: 0 }}>
          <div style={{ flex: 1, position: 'relative', background: '#000', display: 'flex', minWidth: 0 }}>
            {takoReady === false && provider !== 'tako' && (
              <div style={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', zIndex: 6, padding: '6px 12px', borderRadius: 8, background: 'rgba(14,14,14,0.86)', border: '1px solid var(--line-hi)', color: 'var(--ink2)', fontSize: 12, whiteSpace: 'nowrap' }}>
                Tako is the main provider but its relay key isn&apos;t set on the server — using {PROVIDERS.find(p => p.id === provider)?.name || provider} instead
              </div>
            )}
            {resolvingEmbed && (
              <div style={{ position: 'absolute', inset: 0, zIndex: 5, background: 'rgba(14,14,14,0.92)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink2)', fontSize: 13.5 }}>
                Loading stream...
              </div>
            )}
            <iframe
              key={`${provider}-${player.type}-${player.id}-${player.season}-${player.ep}-${src}-${streamReloadKey}`}
              src={src}
              title={player.title}
              style={{ flex: 1, width: '100%', height: '100%', border: 0, background: '#000' }}
              allowFullScreen
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            />
            {bursts.length > 0 && (
              <div className="wp-burst-layer" aria-hidden="true">
                {bursts.map(b => (
                  <span key={b.id} className="wp-burst-emoji">{b.emoji}</span>
                ))}
              </div>
            )}
            {player.type === 'tv' && playerEpOpen && (
            <div className="modal-backdrop" style={{ zIndex: 30 }} onClick={() => setPlayerEpOpen(false)}>
              <div className="modal-box modal-box--wide" style={{ padding: 20 }} onClick={e => e.stopPropagation()}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                  <div>
                    <h3 className="serif" style={{ margin: 0, fontSize: 22 }}>{player.title} — Episodes</h3>
                    <span style={{ fontSize: 12.5, color: 'var(--ink2)' }}>Select a season and episode to switch stream</span>
                  </div>
                  <button type="button" className="ibtn" onClick={() => setPlayerEpOpen(false)}><X size={16} /></button>
                </div>
                {(player.seasons || []).length > 0 && (
                  <div className="ep-seasons">
                    {(player.seasons || []).map(s => (
                      <button
                        key={s.season_number}
                        type="button"
                        className={`tab-pill${selectedSeason === s.season_number ? ' on' : ''}`}
                        onClick={() => {
                          setSelectedSeason(s.season_number);
                          loadSeason(player.id, s.season_number);
                        }}
                      >
                        {s.name || `Season ${s.season_number}`}
                      </button>
                    ))}
                  </div>
                )}
                {seasonLoading ? (
                  <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--ink2)', fontSize: 13 }}>Loading episodes...</div>
                ) : (
                  <div className="ep-list">
                    {(seasonData?.episodes || []).map(ep => {
                      const active = Number(player.season) === Number(selectedSeason) && Number(player.ep) === Number(ep.episode_number);
                      const thumb = ep.still || player.backdrop || player.poster;
                      return (
                        <button
                          key={ep.id || ep.episode_number}
                          type="button"
                          className={`ep-card${active ? ' on' : ''}`}
                          onClick={() => {
                            setPlayer(p => ({ ...p, season: selectedSeason, ep: ep.episode_number, episodeName: ep.name }));
                            setPlayerEpOpen(false);
                          }}
                        >
                          <div className="ep-thumb">
                            {thumb ? <img src={thumb} alt={ep.name} loading="lazy" /> : <Film size={20} />}
                            <span className="ep-thumb__play"><Play size={14} fill="currentColor" /></span>
                          </div>
                          <div className="ep-meta">
                            <div className="ep-meta__top">
                              <strong>E{ep.episode_number} · {ep.name}</strong>
                              <span className="ep-meta__badges">
                                {ep.air_date && <span><Calendar size={11} /> {formatEpDate(ep.air_date)}</span>}
                                {ep.runtime && <span><Clock size={11} /> {ep.runtime}m</span>}
                              </span>
                            </div>
                            <p>{ep.overview || 'No episode description available.'}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
          </div>
          {watchParty && watchParty.mediaType !== 'youtube' && partyOpen && (
            <WatchPartySidebar
              party={watchParty}
              onPartyUpdate={setWatchParty}
              onBurst={triggerBurst}
              onRemoteSync={(p) => {
                setProvider(p.provider || DEFAULT_PROVIDER);
                setPlayer(cur => ({
                  ...(cur || {}),
                  id: p.mediaId,
                  type: p.mediaType === 'tv' ? 'tv' : 'movie',
                  title: p.mediaTitle || cur?.title || 'Watch Party',
                  poster: p.poster || cur?.poster || '',
                  season: p.season || 1,
                  ep: p.episode || 1
                }));
              }}
              onLeave={() => { setWatchParty(null); setPartyOpen(false); }}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="page page--wide view-wrap">
      <div className="page-head">
        <div>
          <h1 className="serif">{tab === 'youtube' ? 'AsyncTube' : 'Movies & TV'}</h1>
        </div>
        <div className="page-head__actions">
          <div className="seg">
            {[
              { id: 'movies', label: 'Movies' },
              { id: 'shows', label: 'TV Shows' },
              { id: 'youtube', label: 'AsyncTube' },
              { id: 'list', label: `My List (${watchlist.length})` }
            ].map(t => (
              <button
                key={t.id}
                type="button"
                className={tab === t.id && searchResults === null ? 'on' : ''}
                onClick={() => { setSearchResults(null); setTab(t.id); }}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn--sm"
            style={{ height: 36 }}
            onClick={() => setJoinModalOpen(true)}
            title="Join a Watch Party by code"
          >
            <Users size={14} /> <span>Watch Party</span>
          </button>
          <button
            type="button"
            className="btn btn--sm"
            style={{ height: 36 }}
            onClick={() => setCopilotOpen(o => !o)}
            title="AI Movie Co-Pilot"
          >
            <Sparkles size={14} /> <span>AI Pick</span>
          </button>
          {tab !== 'youtube' && (
            <form className="search-box" style={{ width: 250 }} onSubmit={handleSearch}>
              <Search size={14} />
              <input type="search" placeholder="Search movies & TV..." value={query} onChange={e => setQuery(e.target.value)} />
            </form>
          )}
        </div>
      </div>

      {copilotOpen && (
        <div className="card" style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={14} style={{ color: 'var(--brand)' }} /> AI Co-Pilot — What should we watch?
            </strong>
            <button type="button" className="ibtn" style={{ width: 28, height: 28 }} onClick={() => setCopilotOpen(false)}><X size={14} /></button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input className="input" style={{ height: 34, flex: 1, minWidth: 180 }} placeholder="Mood (e.g. funny action, cozy mystery, sci-fi)..." value={copilotMood} onChange={e => setCopilotMood(e.target.value)} />
            <button type="button" className="btn btn--brand btn--sm" style={{ height: 34 }} disabled={copilotBusy} onClick={runMovieCopilot}>
              {copilotBusy ? 'Thinking...' : 'Get Picks'}
            </button>
          </div>
          {copilotText && (
            <div style={{ fontSize: 13, color: 'var(--ink2)', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{copilotText}</div>
          )}
        </div>
      )}

      {tab === 'youtube' ? (
        <YouTubeSection
          joinedParty={watchParty?.mediaType === 'youtube' ? watchParty : null}
          onClearJoinedParty={() => setWatchParty(null)}
        />
      ) : (
        <>
      {searchResults === null && tab !== 'list' && activeHero && (
        <div
          className="mv-hero"
          onMouseEnter={() => setHeroHover(true)}
          onMouseLeave={() => setHeroHover(false)}
        >
          <div
            key={activeHero.id}
            className="mv-hero__bg"
            style={{ backgroundImage: activeHero.backdrop ? `url(${activeHero.backdrop})` : undefined }}
          />
          <div className="mv-hero__fade" />

          {heroSlides.length > 1 && (
            <>
              <button
                type="button"
                className="mv-hero__nav mv-hero__nav--prev"
                aria-label="Previous featured"
                onClick={() => setHeroIdx(i => (i - 1 + heroSlides.length) % heroSlides.length)}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="mv-hero__nav mv-hero__nav--next"
                aria-label="Next featured"
                onClick={() => setHeroIdx(i => (i + 1) % heroSlides.length)}
              >
                <ChevronRight size={18} />
              </button>
            </>
          )}

          <div className="mv-hero__body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
              <span className="mv-top-badge">#{heroIdx + 1} Trending in US</span>
              {activeHero.year && <span style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.78)' }}>{activeHero.year}</span>}
              {activeHero.rating && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, color: '#fbbf24', fontWeight: 600 }}>
                  <Star size={12} fill="currentColor" /> {activeHero.rating}
                </span>
              )}
            </div>
            <h2 className="serif" style={{ fontSize: 'clamp(24px, 3.2vw, 38px)', margin: '0 0 10px', lineHeight: 1.08 }}>
              {activeHero.title}
            </h2>
            <p style={{
              margin: '0 0 16px',
              fontSize: 13.5,
              lineHeight: 1.55,
              color: 'rgba(255,255,255,0.82)',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden'
            }}>
              {activeHero.overview}
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn--brand" onClick={() => launchTitle(activeHero)}>
                <Play size={14} fill="currentColor" /> Watch Now
              </button>
              <button type="button" className="btn" onClick={(e) => handleToggleFav(activeHero, e)}>
                <Heart size={14} fill={isSaved(activeHero) ? 'currentColor' : 'none'} style={isSaved(activeHero) ? { color: 'var(--brand)' } : undefined} />
                {isSaved(activeHero) ? 'Saved' : 'My List'}
              </button>
              <button type="button" className="btn" onClick={() => openDetails(activeHero)}>
                <Info size={14} /> Details
              </button>
            </div>
          </div>

          {heroSlides.length > 1 && (
            <div className="mv-hero__dots">
              {heroSlides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  className={`mv-hero__dot${idx === heroIdx ? ' on' : ''}`}
                  onClick={() => setHeroIdx(idx)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {searchResults === null && tab !== 'list' && top10List.length > 0 && (
        <div>
          <div className="mv-section-head">
            <h2>{tab === 'shows' ? 'Top 10 TV Shows in the US Today' : 'Top 10 Movies in the US Today'}</h2>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="ibtn" aria-label="Scroll left" onClick={() => scrollTop10(-1)}>
                <ChevronLeft size={16} />
              </button>
              <button type="button" className="ibtn" aria-label="Scroll right" onClick={() => scrollTop10(1)}>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="mv-top10-row" ref={top10RowRef}>
            {top10List.slice(0, 10).map((item, idx) => {
              const fav = isSaved(item);
              return (
                <div key={`top10-${item.id}-${idx}`} className="mv-top10-item" onClick={() => openDetails(item)}>
                  <span className="mv-top10-num">{idx + 1}</span>
                  <div className="mv-top10-card">
                    <div className="mv-card__poster" style={{ position: 'relative' }}>
                      {item.poster ? (
                        <img src={item.poster} alt={item.title} loading="lazy" />
                      ) : (
                        <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink3)' }}>
                          <Film size={22} />
                        </div>
                      )}
                      <button
                        type="button"
                        className={`g-card__fav${fav ? ' on' : ''}`}
                        aria-label="Favorite"
                        onClick={(e) => handleToggleFav(item, e)}
                      >
                        <Heart size={12} fill={fav ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {searchResults === null && tab !== 'list' && (
        <div className="mv-section-head" style={{ marginTop: 4 }}>
          <h2>{tab === 'shows' ? 'Popular & Trending TV Shows' : 'Popular & Trending Movies'}</h2>
          <span style={{ fontSize: 12.5, color: 'var(--ink3)' }}>
            {listToDisplay.length.toLocaleString()} loaded
          </span>
        </div>
      )}

      {tab === 'list' && (listToDisplay || []).length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--ink2)' }}>
          <Heart size={28} style={{ color: 'var(--brand)', marginBottom: 10 }} />
          <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)' }}>Your list is empty</div>
          <p style={{ margin: '6px 0 0', fontSize: 13 }}>Tap the heart icon on any movie or TV show to save it here.</p>
        </div>
      ) : (
        <>
          <div className="mv-grid">
            {(listToDisplay || []).map((item, idx) => {
              const fav = isSaved(item);
              return (
                <div key={`${item.id}-${idx}`} className="mv-card" onClick={() => openDetails(item)}>
                  <div className="mv-card__poster" style={{ position: 'relative' }}>
                    {item.poster ? (
                      <img src={item.poster} alt={item.title} loading="lazy" />
                    ) : (
                      <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink3)' }}>
                        <Film size={24} />
                      </div>
                    )}
                    <button
                      type="button"
                      className={`g-card__fav${fav ? ' on' : ''}`}
                      aria-label="Favorite"
                      onClick={(e) => handleToggleFav(item, e)}
                    >
                      <Heart size={13} fill={fav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <div style={{ padding: '10px 12px 12px' }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink3)', marginTop: 2 }}>
                      {item.year || ''} {item.rating ? `· ★ ${item.rating}` : ''}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {searchResults === null && tab !== 'list' && (tab === 'shows' ? showHasMore : movieHasMore) && (
            <div ref={sentinelRef} style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '26px 0 12px' }}>
              <button
                type="button"
                className="btn"
                disabled={loadingMore}
                onClick={() => loadMoreDiscover(tab === 'shows' ? 'tv' : 'movie')}
              >
                {loadingMore ? 'Loading more titles...' : 'Load more'}
              </button>
            </div>
          )}
        </>
      )}
        </>
      )}

      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal-box modal-box--wide" onClick={e => e.stopPropagation()}>
            <div style={{ position: 'relative', minHeight: 240, backgroundSize: 'cover', backgroundPosition: 'center', backgroundImage: detail.backdrop ? `url(${detail.backdrop})` : undefined, display: 'flex', alignItems: 'flex-end' }}>
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, var(--card), rgba(14,14,14,0.42))' }} />
              <button type="button" className="ibtn" style={{ position: 'absolute', top: 14, right: 14, zIndex: 3, background: 'rgba(14,14,14,0.88)', color: '#fff' }} onClick={() => setDetail(null)}>
                <X size={16} />
              </button>
              <div style={{ position: 'relative', zIndex: 2, padding: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
                  {detail.rating && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, color: 'var(--warn)', fontWeight: 600 }}>
                      <Star size={13} fill="currentColor" /> {detail.rating}
                    </span>
                  )}
                  {(detail.releaseDate || detail.year) && (
                    <span style={{ fontSize: 12.5, color: 'var(--ink2)' }}>
                      {detail.releaseDate ? formatEpDate(detail.releaseDate) : detail.year}
                    </span>
                  )}
                  {detail.runtime && <span style={{ fontSize: 12.5, color: 'var(--ink2)' }}>{detail.runtime}m</span>}
                  {detail.rawType === 'tv' && (detail.seasons || []).length > 0 && (
                    <span className="badge" style={{ fontSize: 11 }}>{detail.seasons.length} Season{detail.seasons.length > 1 ? 's' : ''}</span>
                  )}
                </div>
                <h2 className="serif" style={{ fontSize: 32, margin: '0 0 12px' }}>{detail.title}</h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn--brand"
                    onClick={() => {
                      const t = detail.rawType === 'tv' ? 'tv' : 'movie';
                      const firstEp = seasonData?.episodes?.[0];
                      setPlayer({
                        id: detail.id,
                        type: t,
                        title: detail.title,
                        poster: detail.poster,
                        backdrop: detail.backdrop,
                        season: t === 'tv' ? selectedSeason : 1,
                        ep: t === 'tv' ? (firstEp?.episode_number || 1) : 1,
                        episodeName: t === 'tv' ? (firstEp?.name || '') : '',
                        seasons: detail.seasons || []
                      });
                      setDetail(null);
                    }}
                  >
                    <Play size={14} fill="currentColor" /> Watch{detail.rawType === 'tv' ? ` S${selectedSeason} E${seasonData?.episodes?.[0]?.episode_number || 1}` : ''}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleToggleFav(detail)}
                  >
                    <Heart size={14} fill={isSaved(detail) ? 'currentColor' : 'none'} style={isSaved(detail) ? { color: 'var(--brand)' } : undefined} />
                    {isSaved(detail) ? 'Saved in My List' : 'Save to My List'}
                  </button>
                </div>
              </div>
            </div>
            <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                {detail.tagline && <div style={{ fontSize: 13.5, fontStyle: 'italic', color: 'var(--brand)', marginBottom: 6 }}>{detail.tagline}</div>}
                <p style={{ margin: 0, color: 'var(--ink2)', lineHeight: 1.6 }}>{detail.overview || 'No description available.'}</p>
                {Array.isArray(detail.genres) && detail.genres.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                    {detail.genres.map(g => <span key={g} className="badge">{g}</span>)}
                  </div>
                )}
              </div>

              {detail.rawType === 'tv' && (
                <div style={{ borderTop: '1px solid var(--line)', paddingTop: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
                    <h3 className="serif" style={{ margin: 0, fontSize: 20 }}>Seasons &amp; Episodes</h3>
                    {seasonData?.episodes?.length > 0 && (
                      <span style={{ fontSize: 12.5, color: 'var(--ink3)' }}>{seasonData.episodes.length} episodes</span>
                    )}
                  </div>

                  {(detail.seasons || []).length > 0 && (
                    <div className="ep-seasons">
                      {detail.seasons.map(s => (
                        <button
                          key={s.season_number}
                          type="button"
                          className={`tab-pill${selectedSeason === s.season_number ? ' on' : ''}`}
                          onClick={() => {
                            setSelectedSeason(s.season_number);
                            loadSeason(detail.id, s.season_number);
                          }}
                        >
                          {s.name || `Season ${s.season_number}`} ({s.episode_count})
                        </button>
                      ))}
                    </div>
                  )}

                  {seasonLoading ? (
                    <div style={{ padding: '28px 0', textAlign: 'center', color: 'var(--ink2)', fontSize: 13 }}>Loading episodes...</div>
                  ) : (seasonData?.episodes || []).length === 0 ? (
                    <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--ink3)', fontSize: 13 }}>No episode list returned for this season yet.</div>
                  ) : (
                    <div className="ep-list">
                      {seasonData.episodes.map(ep => {
                        const thumb = ep.still || detail.backdrop || detail.poster;
                        return (
                          <button
                            key={ep.id || ep.episode_number}
                            type="button"
                            className="ep-card"
                            onClick={() => {
                              setPlayer({
                                id: detail.id,
                                type: 'tv',
                                title: detail.title,
                                poster: detail.poster,
                                backdrop: detail.backdrop,
                                season: selectedSeason,
                                ep: ep.episode_number,
                                episodeName: ep.name,
                                seasons: detail.seasons || []
                              });
                              setDetail(null);
                            }}
                          >
                            <div className="ep-thumb">
                              {thumb ? <img src={thumb} alt={ep.name} loading="lazy" /> : <Film size={20} />}
                              <span className="ep-thumb__play"><Play size={14} fill="currentColor" /></span>
                            </div>
                            <div className="ep-meta">
                              <div className="ep-meta__top">
                                <strong>E{ep.episode_number} · {ep.name}</strong>
                                <span className="ep-meta__badges">
                                  {ep.air_date && <span><Calendar size={11} /> {formatEpDate(ep.air_date)}</span>}
                                  {ep.runtime && <span><Clock size={11} /> {ep.runtime}m</span>}
                                  {ep.rating && <span><Star size={11} fill="currentColor" /> {ep.rating}</span>}
                                </span>
                              </div>
                              <p>{ep.overview || 'No episode description available.'}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {joinModalOpen && (
        <div className="ann-window-backdrop" onClick={() => setJoinModalOpen(false)}>
          <form
            className="ann-window"
            style={{ maxWidth: 400 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); joinPartyByCode(joinCodeInput); }}
          >
            <button type="button" className="ann-window__close" aria-label="Close" onClick={() => setJoinModalOpen(false)}>
              <X size={15} />
            </button>
            <div className="ann-window__icon">
              <Users size={20} />
            </div>
            <h3 className="ann-window__title">Join Watch Party</h3>
            <p className="ann-window__msg" style={{ marginBottom: 14 }}>
              Enter a 6-character Watch Party code to watch Movies, TV, or AsyncTube together.
            </p>
            <input
              type="text"
              className="input"
              placeholder="Party code (e.g. X7K9Q2)"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              maxLength={10}
              style={{ textAlign: 'center', letterSpacing: '0.12em', fontWeight: 700 }}
              autoFocus
            />
            <button type="submit" className="btn btn--primary btn--full" style={{ marginTop: 14, height: 42 }} disabled={joiningParty || !joinCodeInput.trim()}>
              {joiningParty ? 'Joining...' : 'Join Watch Party'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}