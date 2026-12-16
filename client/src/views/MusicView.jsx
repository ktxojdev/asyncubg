import { useEffect, useState } from 'react';
import {
  Cloud, Disc3, Download, FileText, Flame, Heart, Music, Pause, Play, Repeat,
  Search, Shuffle, SkipBack, SkipForward, Sparkles, Volume2, X
} from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function normalizeTracks(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    if (Array.isArray(item?.tracks)) {
      for (const t of item.tracks) {
        out.push({
          ...t,
          section: item.section,
          thumbnail: t.thumbnail || t.thumb || ''
        });
      }
    } else if (item && (item.title || item.id)) {
      out.push({
        ...item,
        thumbnail: item.thumbnail || item.thumb || ''
      });
    }
  }
  return out;
}

export default function MusicView() {
  const {
    currentTrack, playing, progress, volume, setVolume,
    shuffle, setShuffle, loop, setLoop,
    playTrack, togglePlay, seekTo, stepTrack, likedTracks, toggleLikeTrack, showToast
  } = useApp();

  const [tab, setTab] = useState('home');
  const [sections, setSections] = useState([]);
  const [tracks, setTracks] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [lyricsText, setLyricsText] = useState('');
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [scTracks, setScTracks] = useState([]);
  const [activeScTrack, setActiveScTrack] = useState(null);

  const loadSoundCloud = async (q = 'top hip hop pop hits') => {
    setLoading(true);
    try {
      const d = await api(`/api/music/soundcloud/search?q=${encodeURIComponent(q)}`);
      setScTracks(Array.isArray(d?.tracks) ? d.tracks : []);
    } catch {
      setScTracks([]);
    } finally {
      setLoading(false);
    }
  };

  const loadFeed = async (cat) => {
    setLoading(true);
    try {
      if (cat === 'home') {
        const d = await api('/api/music/home');
        if (Array.isArray(d) && d[0]?.tracks) {
          setSections(d.map(s => ({ title: s.section, tracks: normalizeTracks(s.tracks) })));
          setTracks(normalizeTracks(d));
        } else {
          setSections([]);
          setTracks(normalizeTracks(d));
        }
      } else {
        const d = await api(`/api/music/feed?category=${encodeURIComponent(cat)}`);
        const list = normalizeTracks(d.items || d.tracks || d);
        setSections([]);
        setTracks(list);
      }
    } catch {
      setSections([]);
      setTracks([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'liked') {
      setSections([]);
      setTracks(normalizeTracks(likedTracks));
      setLoading(false);
    } else if (tab === 'soundcloud') {
      setSections([]);
      loadSoundCloud(query.trim() || 'top hip hop pop hits');
    } else {
      loadFeed(tab);
    }
  }, [tab, likedTracks]);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    if (tab === 'soundcloud') {
      loadSoundCloud(query.trim());
      return;
    }
    setLoading(true);
    setSections([]);
    try {
      const d = await api(`/api/music/search?q=${encodeURIComponent(query.trim())}`);
      setTracks(normalizeTracks(Array.isArray(d) ? d : (d.tracks || d.results || d.items || [])));
    } catch {
      setTracks([]);
    } finally {
      setLoading(false);
    }
  };

  const openLyrics = async () => {
    if (!currentTrack) {
      showToast('Play a track first to view lyrics');
      return;
    }
    setLyricsOpen(l => !l);
    if (!lyricsOpen) {
      setLyricsLoading(true);
      try {
        const id = currentTrack.videoId || currentTrack.id || '';
        const d = await api(`/api/music/lyrics?id=${encodeURIComponent(id)}&title=${encodeURIComponent(currentTrack.title || '')}&artist=${encodeURIComponent(currentTrack.artist || '')}`);
        setLyricsText(d.lyrics || d.text || 'Lyrics unavailable for this track.');
      } catch {
        setLyricsText('Could not load lyrics right now.');
      } finally {
        setLyricsLoading(false);
      }
    }
  };

  const downloadTrack = (t) => {
    const track = t || currentTrack;
    if (!track) return;
    const id = track.videoId || track.id;
    if (!id) return;
    const safeName = `${track.artist || 'Artist'} - ${track.title || 'track'}`;
    const url = `/api/music/audio/${encodeURIComponent(id)}?title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}&download=1&name=${encodeURIComponent(safeName)}`;
    window.open(url, '_blank', 'noopener');
    showToast(`Downloading ${track.title || 'track'}...`);
  };

  const artOf = (t) => t?.thumbnail || t?.thumb || '';

  return (
    <div className="workspace view-wrap">
      <div className="mus-layout">
        <aside className="mus-side">
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink3)', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '4px 6px' }}>
            Quizzes
          </div>
          {[
            { id: 'home', label: 'For You', Icon: Sparkles },
            { id: 'soundcloud', label: 'SoundCloud', Icon: Cloud },
            { id: 'hot', label: 'Hot Now', Icon: Flame },
            { id: 'aoty', label: 'Albums of Year', Icon: Disc3 },
            { id: 'liked', label: `Liked Songs (${likedTracks.length})`, Icon: Heart }
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`nav-item${tab === id ? ' on' : ''}`}
              style={{ justifyContent: 'flex-start', width: '100%' }}
              onClick={() => setTab(id)}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </aside>

        <div className="mus-main">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
            <h1 className="serif" style={{ fontSize: 28, margin: 0 }}>
              {tab === 'soundcloud' ? 'SoundCloud' : 'Quizzes'}
            </h1>
            <form className="search-box" style={{ width: 'min(320px, 100%)' }} onSubmit={handleSearch}>
              <Search size={15} />
              <input
                type="search"
                placeholder={tab === 'soundcloud' ? 'Search SoundCloud tracks...' : 'Search songs, artists, albums...'}
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </form>
          </div>

          <div className="seg seg--sm" style={{ marginBottom: 18, flexWrap: 'wrap' }}>
            {[
              { id: 'home', label: 'For You' },
              { id: 'soundcloud', label: 'SoundCloud' },
              { id: 'hot', label: 'Hot Now' },
              { id: 'aoty', label: 'Albums of Year' },
              { id: 'liked', label: `Liked (${likedTracks.length})` }
            ].map(t => (
              <button
                key={t.id}
                type="button"
                className={tab === t.id ? 'on' : ''}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'soundcloud' && activeScTrack && (
            <div className="card" style={{ padding: 12, marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: 13.5 }}>{activeScTrack.title}</strong>
                  <span style={{ fontSize: 12, color: 'var(--ink2)', marginLeft: 8 }}>{activeScTrack.artist}</span>
                </div>
                <button type="button" className="ibtn" onClick={() => setActiveScTrack(null)} aria-label="Close SoundCloud player">
                  <X size={14} />
                </button>
              </div>
              <iframe
                key={activeScTrack.id}
                title={activeScTrack.title}
                width="100%"
                height="166"
                scrolling="no"
                frameBorder="no"
                allow="autoplay"
                src={activeScTrack.embedUrl}
                style={{ borderRadius: 12 }}
              />
            </div>
          )}

          {loading ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--ink3)' }}>Loading tracks...</div>
          ) : tab === 'soundcloud' ? (
            scTracks.length === 0 ? (
              <div style={{ padding: 48, textAlign: 'center', color: 'var(--ink2)' }}>No SoundCloud tracks found. Try another search.</div>
            ) : (
              <div className="mus-grid">
                {scTracks.map((t, i) => {
                  const isCur = activeScTrack?.id === t.id;
                  return (
                    <div key={t.id || i} className={`mus-card${isCur ? ' on' : ''}`} onClick={() => setActiveScTrack(t)}>
                      <div className="mus-card__art">
                        {t.thumbnail ? (
                          <img src={t.thumbnail} alt={t.title} loading="lazy" />
                        ) : (
                          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink3)' }}>
                            <Cloud size={24} />
                          </div>
                        )}
                        <span className="mus-card__play">
                          <Play size={14} fill="currentColor" />
                        </span>
                      </div>
                      <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {t.title || 'SoundCloud Track'}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {t.artist || 'SoundCloud'}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : sections.length > 0 ? (
            sections.map((sec, sIdx) => (
              <div key={sIdx} style={{ marginBottom: 26 }}>
                <h2 className="serif" style={{ fontSize: 22, margin: '0 0 12px' }}>{sec.title}</h2>
                <div className="mus-grid">
                  {sec.tracks.slice(0, 10).map((t, i) => {
                    const isCur = currentTrack && (currentTrack.videoId || currentTrack.id) === (t.videoId || t.id);
                    const img = artOf(t);
                    return (
                      <div key={t.id || i} className={`mus-card${isCur ? ' on' : ''}`} onClick={() => playTrack(t, tracks)}>
                        <div className="mus-card__art">
                          {img ? (
                            <img src={img} alt={t.title} loading="lazy" />
                          ) : (
                            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink3)' }}>
                              <Music size={24} />
                            </div>
                          )}
                          <span className="mus-card__play">
                            {isCur && playing ? <Pause size={14} /> : <Play size={14} fill="currentColor" />}
                          </span>
                        </div>
                        <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {t.title || 'Track'}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ink2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {t.artist || 'Artist'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          ) : tracks.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--ink2)' }}>No tracks found.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {tracks.map((t, i) => {
                const tid = t.videoId || t.id || i;
                const isCur = currentTrack && (currentTrack.videoId || currentTrack.id) === (t.videoId || t.id);
                const isLiked = likedTracks.some(x => (x.videoId || x.id) === (t.videoId || t.id));
                const img = artOf(t);
                return (
                  <div
                    key={tid}
                    className={`mus-row${isCur ? ' on' : ''}`}
                    onClick={() => playTrack(t, tracks)}
                  >
                    <span style={{ fontSize: 12.5, color: 'var(--ink3)', textAlign: 'center' }}>{i + 1}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      {img ? (
                        <img src={img} alt="" style={{ width: 38, height: 38, borderRadius: 6, objectFit: 'cover', flexShrink: 0 }} />
                      ) : (
                        <div style={{ width: 38, height: 38, borderRadius: 6, background: 'var(--card-hi)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Music size={15} />
                        </div>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {t.title || 'Track'}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ink2)' }}>{t.artist || 'Artist'}</div>
                      </div>
                    </div>
                    <span style={{ fontSize: 12.5, color: 'var(--ink3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {t.album || 'Single'}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <button
                        type="button"
                        className={`ibtn${isLiked ? ' on' : ''}`}
                        onClick={e => { e.stopPropagation(); toggleLikeTrack(t); }}
                        aria-label="Like Track"
                      >
                        <Heart size={14} fill={isLiked ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        className="ibtn"
                        onClick={e => { e.stopPropagation(); downloadTrack(t); }}
                        aria-label="Download Track"
                        title="Download"
                      >
                        <Download size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {lyricsOpen && (
          <aside style={{ width: 300, borderLeft: '1px solid var(--line)', background: 'var(--sidebar)', padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 14 }}>Lyrics</strong>
              <button type="button" className="ibtn" onClick={() => setLyricsOpen(false)}><X size={14} /></button>
            </div>
            <div style={{ fontSize: 13, color: 'var(--ink2)', whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>
              {lyricsLoading ? 'Loading lyrics...' : lyricsText}
            </div>
          </aside>
        )}
      </div>

      <div className="mus-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          {currentTrack ? (
            <>
              {artOf(currentTrack) && (
                <img src={artOf(currentTrack)} alt="" style={{ width: 44, height: 44, borderRadius: 6, objectFit: 'cover' }} />
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentTrack.title}
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink2)' }}>{currentTrack.artist}</div>
              </div>
            </>
          ) : (
            <span style={{ fontSize: 12.5, color: 'var(--ink3)' }}>Select a track to play</span>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className={`ibtn${shuffle ? ' on' : ''}`} title="Shuffle" onClick={() => setShuffle(s => !s)}>
              <Shuffle size={15} />
            </button>
            <button type="button" className="ibtn" onClick={() => stepTrack(-1)} title="Previous"><SkipBack size={16} /></button>
            <button
              type="button"
              className="btn btn--brand btn--sm"
              style={{ width: 34, height: 34, padding: 0, borderRadius: '50%' }}
              onClick={togglePlay}
              title="Play/Pause"
            >
              {playing ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <button type="button" className="ibtn" onClick={() => stepTrack(1)} title="Next"><SkipForward size={16} /></button>
            <button type="button" className={`ibtn${loop ? ' on' : ''}`} title="Loop" onClick={() => setLoop(l => !l)}>
              <Repeat size={15} />
            </button>
          </div>
          <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--ink3)' }}>
            <span>{fmtTime(progress.cur)}</span>
            <input
              type="range"
              min={0}
              max={progress.dur || 100}
              value={progress.cur || 0}
              onChange={e => seekTo(Number(e.target.value))}
              style={{ flex: 1, accentColor: 'var(--brand)' }}
            />
            <span>{fmtTime(progress.dur)}</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
          <button type="button" className={`ibtn${lyricsOpen ? ' on' : ''}`} title="Lyrics" onClick={openLyrics}>
            <FileText size={15} />
          </button>
          <button type="button" className="ibtn" title="Download" onClick={() => downloadTrack(currentTrack)}>
            <Download size={15} />
          </button>
          <Volume2 size={15} style={{ color: 'var(--ink3)', marginLeft: 4 }} />
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={volume}
            onChange={e => setVolume(Number(e.target.value))}
            style={{ width: 84, accentColor: 'var(--brand)' }}
          />
        </div>
      </div>
    </div>
  );
}
