import { useEffect, useState } from 'react';
import {
  Copy, Disc3, Download, FileText, Flame, Headphones, Heart, Music, Pause, Play, Repeat,
  Search, Send, Shuffle, SkipBack, SkipForward, Sparkles, Volume2, X
} from 'lucide-react';
import { api, apiUrl } from '../lib/api';
import { useApp } from '../context/AppContext';
import { getCommunityClientId, getCommunityUserName, playUiSfx, saveResumeItem } from '../lib/community';

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function normalizeTracks(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  const pushUnique = (t, section) => {
    if (!t || !(t.title || t.id)) return;
    const idKey = t.videoId || t.id;
    const titleKey = `${String(t.title || '').trim().toLowerCase()}__${String(t.artist || '').trim().toLowerCase()}`;
    const key = idKey ? `id:${idKey}` : `t:${titleKey}`;
    if (seen.has(key) || (t.title && seen.has(`t:${titleKey}`))) return;
    seen.add(key);
    if (t.title) seen.add(`t:${titleKey}`);
    out.push({
      ...t,
      ...(section ? { section } : {}),
      thumbnail: t.thumbnail || t.thumb || ''
    });
  };
  for (const item of raw) {
    if (Array.isArray(item?.tracks)) {
      for (const t of item.tracks) pushUnique(t, item.section);
    } else {
      pushUnique(item);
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
  const [loadError, setLoadError] = useState('');

  // Synced Listening Party state
  const [party, setParty] = useState(null);
  const [partyOpen, setPartyOpen] = useState(false);
  const [partyCodeInput, setPartyCodeInput] = useState('');
  const [partyMsgInput, setPartyMsgInput] = useState('');
  const clientId = getCommunityClientId();
  const userName = getCommunityUserName();

  useEffect(() => {
    if (!party?.code) return undefined;
    const id = setInterval(async () => {
      try {
        const res = await api(`/api/music/party/${encodeURIComponent(party.code)}?clientId=${encodeURIComponent(clientId)}&name=${encodeURIComponent(userName)}`);
        if (res?.party) {
          setParty(res.party);
          if (res.party.hostClientId !== clientId && res.party.track) {
            const curId = currentTrack?.videoId || currentTrack?.id;
            const nextId = res.party.track?.videoId || res.party.track?.id;
            if (nextId && nextId !== curId) playTrack(res.party.track, [res.party.track]);
          }
        }
      } catch {}
    }, 3000);
    return () => clearInterval(id);
  }, [party?.code, clientId, userName, currentTrack, playTrack]);

  useEffect(() => {
    if (currentTrack?.title) {
      saveResumeItem('music', { title: currentTrack.title, sub: currentTrack.artist || 'Music' });
    }
  }, [currentTrack?.title, currentTrack?.artist]);

  useEffect(() => {
    if (!party?.code || party.hostClientId !== clientId || !currentTrack) return;
    api(`/api/music/party/${encodeURIComponent(party.code)}/sync`, {
      method: 'POST',
      body: { hostClientId: clientId, track: currentTrack, playing, progress }
    }).catch(() => {});
  }, [party?.code, party?.hostClientId, clientId, currentTrack, playing]);

  const startMusicParty = async () => {
    try {
      const res = await api('/api/music/party/create', {
        method: 'POST',
        body: { hostClientId: clientId, hostName: userName, track: currentTrack || null }
      });
      if (res?.party) {
        setParty(res.party);
        setPartyOpen(true);
        playUiSfx('win');
        showToast(`Listening Party ${res.party.code} started!`);
      }
    } catch (err) {
      showToast(err.message || 'Could not start party');
    }
  };

  const joinMusicParty = async (e) => {
    e?.preventDefault?.();
    const code = partyCodeInput.trim().toUpperCase();
    if (!code) return;
    try {
      const res = await api(`/api/music/party/${encodeURIComponent(code)}?clientId=${encodeURIComponent(clientId)}&name=${encodeURIComponent(userName)}`);
      if (res?.party) {
        setParty(res.party);
        setPartyOpen(true);
        setPartyCodeInput('');
        if (res.party.track) playTrack(res.party.track, [res.party.track]);
        playUiSfx('pop');
        showToast(`Joined Listening Party ${res.party.code}`);
      }
    } catch (err) {
      showToast(err.message || 'Party not found');
    }
  };

  const loadFeed = async (cat) => {
    setLoading(true);
    setLoadError('');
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
    } catch (err) {
      setSections([]);
      setTracks([]);
      setLoadError(err?.message || 'Could not load music right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'liked') {
      setSections([]);
      setLoading(false);
    } else {
      loadFeed(tab);
    }
  }, [tab]);

  const displayTracks = tab === 'liked' ? normalizeTracks(likedTracks) : tracks;

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setSections([]);
    setLoadError('');
    try {
      const d = await api(`/api/music/search?q=${encodeURIComponent(query.trim())}`);
      setTracks(normalizeTracks(Array.isArray(d) ? d : (d.tracks || d.results || d.items || [])));
    } catch (err) {
      setTracks([]);
      setLoadError(err?.message || 'Search is unavailable right now.');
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
    const url = apiUrl(`/api/music/audio/${encodeURIComponent(id)}?title=${encodeURIComponent(track.title || '')}&artist=${encodeURIComponent(track.artist || '')}&download=1&name=${encodeURIComponent(safeName)}`);
    window.open(url, '_blank', 'noopener');
    showToast(`Downloading ${track.title || 'track'}...`);
  };

  const artOf = (t) => t?.thumbnail || t?.thumb || '';

  return (
    <div className="workspace view-wrap">
      <div className="mus-layout">
        <aside className="mus-side">
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ink3)', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '4px 6px' }}>
            Library
          </div>
          {[
            { id: 'home', label: 'For You', Icon: Sparkles },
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
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
            <h1 className="serif" style={{ fontSize: 28, margin: 0 }}>
              Music
            </h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn--sm${party ? ' btn--brand' : ''}`}
                style={{ height: 36 }}
                onClick={() => setPartyOpen(o => !o)}
              >
                <Headphones size={14} /> {party ? `Party · ${party.code}` : 'Listening Party'}
              </button>
              <form className="search-box" style={{ width: 'min(300px, 100%)' }} onSubmit={handleSearch}>
                <Search size={15} />
                <input
                  type="search"
                  placeholder="Search songs, artists, albums..."
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                />
              </form>
            </div>
          </div>

          {partyOpen && (
            <div className="card" style={{ marginBottom: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Headphones size={15} style={{ color: 'var(--brand)' }} />
                  {party ? `Synced Listening Party · ${party.code}` : 'Synced Listening Party'}
                </strong>
                <button type="button" className="ibtn" style={{ width: 28, height: 28 }} onClick={() => setPartyOpen(false)}>
                  <X size={14} />
                </button>
              </div>
              {!party ? (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn--primary btn--sm" onClick={startMusicParty}>Host New Party</button>
                  <form style={{ display: 'flex', gap: 6, flex: 1, minWidth: 200 }} onSubmit={joinMusicParty}>
                    <input className="input" style={{ height: 32, flex: 1 }} placeholder="Enter 6-char party code..." value={partyCodeInput} onChange={e => setPartyCodeInput(e.target.value.toUpperCase())} />
                    <button type="submit" className="btn btn--sm" style={{ height: 32 }}>Join</button>
                  </form>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5, color: 'var(--ink2)' }}>
                    <span>{(party.members || []).length} listening</span>
                    <button type="button" className="btn btn--sm" style={{ height: 26, fontSize: 11.5 }} onClick={() => { navigator.clipboard?.writeText(party.code); showToast('Code copied'); }}>
                      <Copy size={11} /> Copy Code
                    </button>
                    {['🔥', '🎧', '❤️', '✨'].map(em => (
                      <button key={em} type="button" className="pill-btn" style={{ height: 26, padding: '0 8px' }} onClick={() => { api(`/api/music/party/${encodeURIComponent(party.code)}/burst`, { method: 'POST', body: { emoji: em, senderName: userName } }); playUiSfx('pop'); showToast(`Sent ${em}`); }}>
                        {em}
                      </button>
                    ))}
                    <button type="button" className="btn btn--sm btn--danger" style={{ height: 26, marginLeft: 'auto', fontSize: 11.5 }} onClick={() => { api(`/api/music/party/${encodeURIComponent(party.code)}/leave`, { method: 'POST', body: { clientId } }).catch(() => {}); setParty(null); }}>
                      Leave
                    </button>
                  </div>
                  <div style={{ maxHeight: 130, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
                    {(party.messages || []).length === 0 ? (
                      <span style={{ color: 'var(--ink3)' }}>No messages yet — say hi while listening!</span>
                    ) : (
                      party.messages.map(m => (
                        <div key={m.id}><strong>{m.senderName}:</strong> {m.body}</div>
                      ))
                    )}
                  </div>
                  <form style={{ display: 'flex', gap: 6 }} onSubmit={async e => {
                    e.preventDefault();
                    if (!partyMsgInput.trim()) return;
                    const res = await api(`/api/music/party/${encodeURIComponent(party.code)}/chat`, { method: 'POST', body: { clientId, senderName: userName, body: partyMsgInput.trim() } });
                    if (res?.message) setParty(p => p ? { ...p, messages: [...(p.messages || []), res.message] } : p);
                    setPartyMsgInput('');
                  }}>
                    <input className="input" style={{ height: 32, flex: 1 }} placeholder="Chat with listeners..." value={partyMsgInput} onChange={e => setPartyMsgInput(e.target.value)} />
                    <button type="submit" className="btn btn--brand btn--sm" style={{ height: 32 }}><Send size={12} /></button>
                  </form>
                </>
              )}
            </div>
          )}

          {loading ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--ink3)' }}>Loading tracks...</div>
          ) : loadError && sections.length === 0 && displayTracks.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--ink2)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <div>{loadError}</div>
              <button type="button" className="btn btn--sm" onClick={() => (query.trim() && tab !== 'home' ? handleSearch({ preventDefault() {} }) : loadFeed(tab === 'liked' ? 'home' : tab))}>Try again</button>
            </div>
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
          ) : displayTracks.length === 0 ? (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--ink2)' }}>No tracks found.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {displayTracks.map((t, i) => {
                const tid = t.videoId || t.id || i;
                const isCur = currentTrack && (currentTrack.videoId || currentTrack.id) === (t.videoId || t.id);
                const isLiked = likedTracks.some(x => (x.videoId || x.id) === (t.videoId || t.id));
                const img = artOf(t);
                return (
                  <div
                    key={tid}
                    className={`mus-row${isCur ? ' on' : ''}`}
                    onClick={() => playTrack(t, displayTracks)}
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
