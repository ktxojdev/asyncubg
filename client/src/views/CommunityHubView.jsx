import { useCallback, useEffect, useState } from 'react';
import {
  Activity, Award, BarChart3, Check, Cloud, Copy, Gamepad2, Headphones,
  Palette, Plus, Radio, RefreshCw, Sparkles, ThumbsUp, Trophy, Users, Volume2, VolumeX
} from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../context/AppContext';
import {
  applyCustomThemePreset, awardXp, cacheHubSnapshot, clearCustomThemePreset,
  getCommunityClientId, getCommunityUserName, getSavedCustomTheme,
  isSfxEnabled, loadHubSnapshot, playUiSfx, setSfxEnabled
} from '../lib/community';
import { MicroGamesArcade, Wave2Panels, WrappedCard } from '../components/HubWave2';

function fmtAgo(ts) {
  if (!ts) return '';
  const diff = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

export default function CommunityHubView() {
  const { navigate, showToast, watchlist, likedTracks, theme, setTheme, themeVariant, setThemeVariant } = useApp();
  const clientId = getCommunityClientId();
  const userName = getCommunityUserName();

  const [subTab, setSubTab] = useState('lobby'); // lobby | polls | profile | themes
  const [lobby, setLobby] = useState({ onlineCount: 0, members: [], gameRooms: [], musicParties: [], activity: [] });
  const [polls, setPolls] = useState([]);
  const [requests, setRequests] = useState([]);
  const [profile, setProfile] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);

  // Game Room state
  const [roomGameTitle, setRoomGameTitle] = useState('Krillion');
  const [joinRoomCode, setJoinRoomCode] = useState('');
  const [activeRoom, setActiveRoom] = useState(null);
  const [scoreInput, setScoreInput] = useState('');

  // Requests state
  const [reqCategory, setReqCategory] = useState('game');
  const [reqTitle, setReqTitle] = useState('');
  const [reqDetails, setReqDetails] = useState('');

  // Cross-Device Sync state
  const [syncCode, setSyncCode] = useState(() => {
    try { return localStorage.getItem('async_sync_code') || ''; } catch { return ''; }
  });
  const [restoreCode, setRestoreCode] = useState('');

  // Custom Theme & SFX state
  const savedCt = getSavedCustomTheme();
  const [ctName, setCtName] = useState(savedCt?.name || 'My Custom Theme');
  const [ctAccent, setCtAccent] = useState(savedCt?.accent || '#60a5fa');
  const [ctBgTop, setCtBgTop] = useState(savedCt?.bgTop || '#090d16');
  const [ctBgBottom, setCtBgBottom] = useState(savedCt?.bgBottom || '#112240');
  const [ctShareCode, setCtShareCode] = useState('');
  const [ctLoadCode, setCtLoadCode] = useState('');
  const [sfxOn, setSfxOn] = useState(isSfxEnabled);

  const loadLobby = useCallback(async () => {
    try {
      const d = await api('/api/community/lobby');
      if (d?.ok) {
        setLobby(d);
        cacheHubSnapshot('lobby', d);
      }
    } catch {
      const cached = loadHubSnapshot('lobby');
      if (cached) setLobby(cached);
    }
  }, []);

  const loadPollsAndRequests = useCallback(async () => {
    try {
      const [pRes, rRes] = await Promise.all([
        api('/api/community/polls'),
        api('/api/community/requests')
      ]);
      if (Array.isArray(pRes?.polls)) setPolls(pRes.polls);
      if (Array.isArray(rRes?.requests)) setRequests(rRes.requests);
    } catch {}
  }, []);

  const loadProfileAndBoard = useCallback(async () => {
    try {
      const [prRes, lbRes] = await Promise.all([
        api(`/api/community/profile/${encodeURIComponent(clientId)}?name=${encodeURIComponent(userName)}`),
        api('/api/community/leaderboard')
      ]);
      if (prRes?.profile) setProfile(prRes.profile);
      if (Array.isArray(lbRes?.leaderboard)) setLeaderboard(lbRes.leaderboard);
    } catch {}
  }, [clientId, userName]);

  useEffect(() => {
    loadLobby();
    loadPollsAndRequests();
    loadProfileAndBoard();
    const id = setInterval(loadLobby, 5000);
    return () => clearInterval(id);
  }, [loadLobby, loadPollsAndRequests, loadProfileAndBoard]);

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!roomGameTitle.trim()) return;
    try {
      const res = await api('/api/games/rooms/create', {
        method: 'POST',
        body: { hostClientId: clientId, hostName: userName, gameTitle: roomGameTitle.trim() }
      });
      if (res?.room) {
        setActiveRoom(res.room);
        playUiSfx('win');
        showToast(`Game room ${res.room.code} created!`);
        loadLobby();
      }
    } catch (err) {
      showToast(err.message || 'Could not create room');
    }
  };

  const handleJoinRoom = async (codeOverride) => {
    const code = String(codeOverride || joinRoomCode).trim().toUpperCase();
    if (!code) return;
    try {
      const res = await api(`/api/games/rooms/${encodeURIComponent(code)}?clientId=${encodeURIComponent(clientId)}&name=${encodeURIComponent(userName)}`);
      if (res?.room) {
        setActiveRoom(res.room);
        setJoinRoomCode('');
        playUiSfx('pop');
        showToast(`Joined room ${res.room.code}`);
      }
    } catch (err) {
      showToast(err.message || 'Room not found');
    }
  };

  const handleSubmitScore = async (e) => {
    e.preventDefault();
    if (!activeRoom || scoreInput === '') return;
    try {
      const res = await api(`/api/games/rooms/${encodeURIComponent(activeRoom.code)}/score`, {
        method: 'POST',
        body: { clientId, name: userName, score: Number(scoreInput) }
      });
      if (res?.room) {
        setActiveRoom(res.room);
        setScoreInput('');
        playUiSfx('win');
        showToast('Score posted! +15 XP');
        loadLobby();
        loadProfileAndBoard();
      }
    } catch (err) {
      showToast(err.message || 'Could not submit score');
    }
  };

  const handleVotePoll = async (pollId, optionId) => {
    try {
      const res = await api(`/api/community/polls/${encodeURIComponent(pollId)}/vote`, {
        method: 'POST',
        body: { optionId, clientId, name: userName }
      });
      if (res?.poll) {
        setPolls(prev => prev.map(p => (p.id === pollId ? res.poll : p)));
        playUiSfx('pop');
        showToast('Vote saved! +10 XP');
        loadProfileAndBoard();
      }
    } catch (err) {
      showToast(err.message || 'Could not vote');
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    if (!reqTitle.trim()) return;
    try {
      const res = await api('/api/community/requests', {
        method: 'POST',
        body: { category: reqCategory, title: reqTitle.trim(), details: reqDetails.trim(), author: userName, clientId }
      });
      if (res?.request) {
        setRequests(prev => [res.request, ...prev]);
        setReqTitle('');
        setReqDetails('');
        playUiSfx('win');
        showToast('Request submitted! +15 XP');
        loadProfileAndBoard();
      }
    } catch (err) {
      showToast(err.message || 'Could not submit request');
    }
  };

  const handleVoteRequest = async (id) => {
    try {
      const res = await api(`/api/community/requests/${encodeURIComponent(id)}/vote`, {
        method: 'POST',
        body: { clientId, name: userName }
      });
      if (res?.request) {
        setRequests(prev => prev.map(r => (r.id === id ? res.request : r)));
        playUiSfx('click');
      }
    } catch {}
  };

  const handleSaveSync = async () => {
    try {
      const payload = {
        watchlist: watchlist || [],
        theme,
        themeVariant,
        sfxEnabled: sfxOn,
        customTheme: getSavedCustomTheme(),
        savedAt: new Date().toISOString()
      };
      const res = await api('/api/community/sync/save', {
        method: 'POST',
        body: { code: syncCode, clientId, payload }
      });
      if (res?.code) {
        setSyncCode(res.code);
        try { localStorage.setItem('async_sync_code', res.code); } catch {}
        playUiSfx('win');
        showToast(`Synced! Code: ${res.code}`);
        loadProfileAndBoard();
      }
    } catch (err) {
      showToast(err.message || 'Sync failed');
    }
  };

  const handleRestoreSync = async (e) => {
    e.preventDefault();
    const code = restoreCode.trim().toUpperCase();
    if (!code) return;
    try {
      const res = await api(`/api/community/sync/${encodeURIComponent(code)}`);
      const p = res?.payload;
      if (!p) throw new Error('Invalid sync data');
      if (p.theme) setTheme(p.theme);
      if (p.themeVariant) setThemeVariant(p.themeVariant);
      if (typeof p.sfxEnabled === 'boolean') {
        setSfxEnabled(p.sfxEnabled);
        setSfxOn(p.sfxEnabled);
      }
      if (p.customTheme) applyCustomThemePreset(p.customTheme);
      setSyncCode(code);
      try {
        localStorage.setItem('async_sync_code', code);
        if (Array.isArray(p.watchlist)) {
          localStorage.setItem('async_watchlist', JSON.stringify(p.watchlist));
        }
      } catch {}
      setRestoreCode('');
      playUiSfx('win');
      showToast('Settings restored from cloud!');
    } catch (err) {
      showToast(err.message || 'Sync code not found');
    }
  };

  const handleSaveCustomTheme = async () => {
    const preset = { name: ctName.trim() || 'Custom Theme', accent: ctAccent, bgTop: ctBgTop, bgBottom: ctBgBottom };
    applyCustomThemePreset(preset);
    try {
      const res = await api('/api/community/themes', {
        method: 'POST',
        body: { name: preset.name, author: userName, clientId, theme: preset }
      });
      if (res?.theme?.code) {
        setCtShareCode(res.theme.code);
        playUiSfx('win');
        showToast(`Theme applied & shared! Code: ${res.theme.code}`);
        loadProfileAndBoard();
      }
    } catch {
      showToast('Theme applied locally');
    }
  };

  const handleLoadCustomTheme = async (e) => {
    e.preventDefault();
    const code = ctLoadCode.trim().toUpperCase();
    if (!code) return;
    try {
      const res = await api(`/api/community/themes/${encodeURIComponent(code)}`);
      const t = res?.theme?.theme;
      if (!t) throw new Error('Theme not found');
      setCtName(res.theme.name || 'Shared Theme');
      setCtAccent(t.accent);
      setCtBgTop(t.bgTop);
      setCtBgBottom(t.bgBottom);
      applyCustomThemePreset({ name: res.theme.name, ...t });
      setCtLoadCode('');
      playUiSfx('pop');
      showToast(`Loaded "${res.theme.name}"`);
    } catch (err) {
      showToast(err.message || 'Theme code not found');
    }
  };

  const xp = profile?.xp || 0;
  const level = profile?.level || 1;
  const nextLevelXp = level * level * 25;
  const prevLevelXp = (level - 1) * (level - 1) * 25;
  const pct = Math.min(100, Math.max(4, Math.round(((xp - prevLevelXp) / Math.max(1, nextLevelXp - prevLevelXp)) * 100)));

  return (
    <section className="page page--wide view-wrap" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="serif" style={{ margin: 0 }}>Hub</h1>
          <p>Live lobby, game rooms, listening parties, polls, XP profile, sync, and custom themes.</p>
        </div>
        <div className="page-head__actions">
          <div className="seg">
            <button type="button" className={subTab === 'lobby' ? 'on' : ''} onClick={() => setSubTab('lobby')}>
              <Radio size={13} /> <span>Lobby</span>
            </button>
            <button type="button" className={subTab === 'polls' ? 'on' : ''} onClick={() => setSubTab('polls')}>
              <BarChart3 size={13} /> <span>Polls & Requests</span>
            </button>
            <button type="button" className={subTab === 'profile' ? 'on' : ''} onClick={() => setSubTab('profile')}>
              <Trophy size={13} /> <span>XP & Sync</span>
            </button>
            <button type="button" className={subTab === 'themes' ? 'on' : ''} onClick={() => setSubTab('themes')}>
              <Palette size={13} /> <span>Themes & SFX</span>
            </button>
            <button type="button" className={subTab === 'arcade' ? 'on' : ''} onClick={() => setSubTab('arcade')}>
              <Gamepad2 size={13} /> <span>Arcade & Wrapped</span>
            </button>
          </div>
          <button type="button" className="pill-btn pill-btn--icon" onClick={() => { loadLobby(); loadPollsAndRequests(); loadProfileAndBoard(); }} title="Refresh">
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* TAB 1: LIVE LOBBY, GAME ROOMS & ACTIVITY FEED */}
      {subTab === 'lobby' && (
        <>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 0.85fr)', gap: 16, alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Users size={15} style={{ color: 'var(--brand)' }} /> Live Lobby ({lobby.onlineCount} online)
                </strong>
                <span className="badge">Live</span>
              </div>
              {lobby.members.length === 0 ? (
                <div style={{ color: 'var(--ink3)', fontSize: 13 }}>Just you right now — start a game room or listening party!</div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {lobby.members.map(m => (
                    <div key={m.clientId} className="pill-btn" style={{ gap: 7, fontSize: 12.5 }}>
                      <span className="owner-visitor-dot" style={{ width: 7, height: 7 }} />
                      <strong>{m.name}</strong>
                      <span style={{ color: 'var(--ink3)' }}>{m.activity || m.view}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Gamepad2 size={15} style={{ color: 'var(--brand)' }} /> Game Rooms & Quick Tournaments
              </strong>

              <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} onSubmit={handleCreateRoom}>
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 160, height: 36 }}
                  placeholder="Game name (e.g. Krillion, Slope)"
                  value={roomGameTitle}
                  onChange={e => setRoomGameTitle(e.target.value)}
                />
                <button type="submit" className="btn btn--primary btn--sm" style={{ height: 36 }}>
                  <Plus size={14} /> Create Room
                </button>
              </form>

              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  style={{ flex: 1, height: 34, fontSize: 12.5 }}
                  placeholder="Join by 6-char room code..."
                  value={joinRoomCode}
                  onChange={e => setJoinRoomCode(e.target.value.toUpperCase())}
                />
                <button type="button" className="btn btn--sm" style={{ height: 34 }} onClick={() => handleJoinRoom()}>
                  Join
                </button>
              </div>

              {activeRoom && (
                <div style={{ padding: 14, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid var(--line-hi)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <strong>{activeRoom.gameTitle}</strong>
                      <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--brand)' }}>Code: {activeRoom.code}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn--sm"
                      style={{ height: 28 }}
                      onClick={() => { navigator.clipboard?.writeText(activeRoom.code); showToast('Room code copied'); }}
                    >
                      <Copy size={12} /> Copy
                    </button>
                  </div>
                  <form style={{ display: 'flex', gap: 8 }} onSubmit={handleSubmitScore}>
                    <input
                      type="number"
                      className="input"
                      style={{ height: 34, flex: 1 }}
                      placeholder="Post your score..."
                      value={scoreInput}
                      onChange={e => setScoreInput(e.target.value)}
                    />
                    <button type="submit" className="btn btn--brand btn--sm" style={{ height: 34 }}>Post Score</button>
                  </form>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {(activeRoom.players || []).map((p, i) => (
                      <div key={p.clientId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '4px 8px', borderRadius: 8, background: i === 0 ? 'rgba(250,204,21,0.08)' : 'transparent' }}>
                        <span>#{i + 1} <strong>{p.name}</strong></span>
                        <span style={{ color: 'var(--brand)', fontWeight: 600 }}>{p.score} pts</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {lobby.gameRooms.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {lobby.gameRooms.slice(0, 6).map(r => (
                    <div key={r.code} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--line)' }}>
                      <div style={{ fontSize: 13 }}>
                        <strong>{r.gameTitle}</strong>
                        <span style={{ color: 'var(--ink3)', marginLeft: 8 }}>{r.playerCount} player{r.playerCount === 1 ? '' : 's'} · {r.code}</span>
                      </div>
                      <button type="button" className="btn btn--sm" style={{ height: 28 }} onClick={() => handleJoinRoom(r.code)}>Join</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Headphones size={15} style={{ color: 'var(--brand)' }} /> Live Listening Parties
              </strong>
              {lobby.musicParties.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--ink3)' }}>
                  No active listening parties. Start one from the{' '}
                  <button type="button" style={{ color: 'var(--brand)', textDecoration: 'underline' }} onClick={() => navigate('music')}>Music</button> tab!
                </div>
              ) : (
                lobby.musicParties.map(p => (
                  <div key={p.code} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--line)' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{p.trackTitle}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>{p.hostName} · {p.listenerCount} listening · {p.code}</div>
                    </div>
                    <button type="button" className="btn btn--sm" style={{ height: 28 }} onClick={() => navigate('music')}>Open</button>
                  </div>
                ))
              )}
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Activity size={15} style={{ color: 'var(--brand)' }} /> Live Activity Feed
              </strong>
              {lobby.activity.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--ink3)' }}>No recent activity yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 340, overflow: 'auto' }}>
                  {lobby.activity.map(a => (
                    <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12.5, padding: '6px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.03)' }}>
                      <span>{a.text}</span>
                      <span style={{ color: 'var(--ink3)', whiteSpace: 'nowrap', fontSize: 11 }}>{fmtAgo(a.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <Wave2Panels showToast={showToast} />
        </>
      )}

      {/* TAB 2: POLLS & COMMUNITY REQUESTS */}
      {subTab === 'polls' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <BarChart3 size={15} style={{ color: 'var(--brand)' }} /> Live Polls
            </strong>
            {polls.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--ink3)' }}>No live polls yet.</div>
            ) : (
              polls.map(poll => {
                const total = poll.options.reduce((sum, o) => sum + (o.votes?.length || 0), 0);
                return (
                  <div key={poll.id} style={{ padding: 14, borderRadius: 14, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <strong style={{ fontSize: 14 }}>{poll.question}</strong>
                    {poll.options.map(opt => {
                      const cnt = opt.votes?.length || 0;
                      const voted = (opt.votes || []).includes(clientId);
                      const barPct = total ? Math.round((cnt / total) * 100) : 0;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleVotePoll(poll.id, opt.id)}
                          style={{
                            position: 'relative',
                            overflow: 'hidden',
                            width: '100%',
                            padding: '9px 12px',
                            borderRadius: 10,
                            border: `1px solid ${voted ? 'var(--brand)' : 'var(--line)'}`,
                            background: 'rgba(255,255,255,0.02)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: 13
                          }}
                        >
                          <span style={{ position: 'absolute', inset: 0, width: `${barPct}%`, background: voted ? 'rgba(96,165,250,0.22)' : 'rgba(255,255,255,0.06)', transition: 'width 0.25s ease' }} />
                          <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {voted && <Check size={13} />} {opt.label}
                          </span>
                          <span style={{ position: 'relative', fontSize: 12, color: 'var(--ink2)' }}>{barPct}% ({cnt})</span>
                        </button>
                      );
                    })}
                    <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>{total} total vote{total === 1 ? '' : 's'}</div>
                  </div>
                );
              })
            )}
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={15} style={{ color: 'var(--brand)' }} /> Request Games, Movies & Features
            </strong>
            <form style={{ display: 'flex', flexDirection: 'column', gap: 8 }} onSubmit={handleCreateRequest}>
              <div style={{ display: 'flex', gap: 8 }}>
                <select className="select select--sm" style={{ width: 120 }} value={reqCategory} onChange={e => setReqCategory(e.target.value)}>
                  <option value="game">Game</option>
                  <option value="movie">Movie / TV</option>
                  <option value="feature">Feature</option>
                </select>
                <input
                  className="input"
                  style={{ height: 34, flex: 1 }}
                  placeholder="Title of request..."
                  value={reqTitle}
                  onChange={e => setReqTitle(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  style={{ height: 34, flex: 1 }}
                  placeholder="Optional note or link..."
                  value={reqDetails}
                  onChange={e => setReqDetails(e.target.value)}
                />
                <button type="submit" className="btn btn--primary btn--sm" style={{ height: 34 }}>Submit</button>
              </div>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 400, overflow: 'auto' }}>
              {requests.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--ink3)' }}>No requests yet — drop the first one!</div>
              ) : (
                requests.map(r => {
                  const voted = (r.votes || []).includes(clientId);
                  return (
                    <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--line)' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="badge" style={{ fontSize: 10.5, textTransform: 'uppercase' }}>{r.category}</span>
                          <strong style={{ fontSize: 13.5 }}>{r.title}</strong>
                        </div>
                        {r.details && <div style={{ fontSize: 12, color: 'var(--ink2)', marginTop: 2 }}>{r.details}</div>}
                        <div style={{ fontSize: 11, color: 'var(--ink3)', marginTop: 2 }}>by {r.author} · {fmtAgo(r.createdAt)}</div>
                      </div>
                      <button
                        type="button"
                        className={`btn btn--sm${voted ? ' btn--brand' : ''}`}
                        style={{ height: 30, gap: 5 }}
                        onClick={() => handleVoteRequest(r.id)}
                      >
                        <ThumbsUp size={12} /> {(r.votes || []).length}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: XP PROFILE, BADGES & CROSS-DEVICE SYNC */}
      {subTab === 'profile' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong style={{ fontSize: 18 }}>{userName}</strong>
                  <div style={{ fontSize: 12.5, color: 'var(--ink2)' }}>Level {level} · {xp} XP</div>
                </div>
                <span className="badge" style={{ fontSize: 12 }}>LVL {level}</span>
              </div>
              <div style={{ height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${pct}%`, background: 'var(--brand)', borderRadius: 999, transition: 'width 0.3s ease' }} />
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>{Math.max(0, nextLevelXp - xp)} XP to Level {level + 1}</div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))', gap: 8, marginTop: 4 }}>
                {(profile?.badgeDefs || []).map(b => {
                  const unlocked = (profile?.badges || []).includes(b.id);
                  return (
                    <div key={b.id} style={{ padding: 10, borderRadius: 12, border: `1px solid ${unlocked ? 'var(--brand)' : 'var(--line)'}`, background: unlocked ? 'rgba(96,165,250,0.08)' : 'rgba(255,255,255,0.02)', opacity: unlocked ? 1 : 0.45 }}>
                      <Award size={15} style={{ color: unlocked ? 'var(--brand)' : 'var(--ink3)', marginBottom: 4 }} />
                      <div style={{ fontSize: 12.5, fontWeight: 600 }}>{b.label}</div>
                      <div style={{ fontSize: 11, color: 'var(--ink3)' }}>{b.desc}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Cloud size={15} style={{ color: 'var(--brand)' }} /> Cross-Device Save-State Sync
              </strong>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink2)' }}>
                Save your watchlist, theme, custom colors, and SFX toggle to a 6-character code and restore on any device.
              </p>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn--primary btn--sm" onClick={handleSaveSync}>
                  Save to Cloud
                </button>
                {syncCode && (
                  <button type="button" className="btn btn--sm" onClick={() => { navigator.clipboard?.writeText(syncCode); showToast('Sync code copied'); }}>
                    <Copy size={12} /> Code: <strong>{syncCode}</strong>
                  </button>
                )}
              </div>
              <form style={{ display: 'flex', gap: 8, marginTop: 4 }} onSubmit={handleRestoreSync}>
                <input
                  className="input"
                  style={{ height: 34, flex: 1 }}
                  placeholder="Enter sync code to restore..."
                  value={restoreCode}
                  onChange={e => setRestoreCode(e.target.value.toUpperCase())}
                />
                <button type="submit" className="btn btn--sm" style={{ height: 34 }}>Restore</button>
              </form>
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Trophy size={15} style={{ color: 'var(--brand)' }} /> Global XP Leaderboard
            </strong>
            {leaderboard.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--ink3)' }}>No entries yet — earn XP by voting or hosting rooms!</div>
            ) : (
              leaderboard.map(row => (
                <div key={row.rank} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: 10, background: row.rank === 1 ? 'rgba(250,204,21,0.08)' : 'rgba(255,255,255,0.03)', border: '1px solid var(--line)' }}>
                  <div style={{ fontSize: 13 }}>
                    <strong style={{ marginRight: 8 }}>#{row.rank}</strong>
                    {row.name}
                    <span style={{ color: 'var(--ink3)', fontSize: 11.5, marginLeft: 6 }}>LVL {row.level}</span>
                  </div>
                  <strong style={{ fontSize: 13, color: 'var(--brand)' }}>{row.xp} XP</strong>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SHAREABLE CUSTOM THEMES & SFX */}
      {subTab === 'themes' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Palette size={15} style={{ color: 'var(--brand)' }} /> Custom Shareable Theme Builder
            </strong>
            <input className="input" style={{ height: 36 }} placeholder="Theme name" value={ctName} onChange={e => setCtName(e.target.value)} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              <label style={{ fontSize: 12, color: 'var(--ink2)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                Accent
                <input type="color" value={ctAccent} onChange={e => setCtAccent(e.target.value)} style={{ width: '100%', height: 38, border: 0, borderRadius: 8, background: 'transparent', cursor: 'pointer' }} />
              </label>
              <label style={{ fontSize: 12, color: 'var(--ink2)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                Top Glow
                <input type="color" value={ctBgTop} onChange={e => setCtBgTop(e.target.value)} style={{ width: '100%', height: 38, border: 0, borderRadius: 8, background: 'transparent', cursor: 'pointer' }} />
              </label>
              <label style={{ fontSize: 12, color: 'var(--ink2)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                Bottom Glow
                <input type="color" value={ctBgBottom} onChange={e => setCtBgBottom(e.target.value)} style={{ width: '100%', height: 38, border: 0, borderRadius: 8, background: 'transparent', cursor: 'pointer' }} />
              </label>
            </div>
            <div style={{ height: 64, borderRadius: 12, background: `linear-gradient(135deg, ${ctBgTop}, ${ctBgBottom})`, border: `1px solid ${ctAccent}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, color: '#fff' }}>
              {ctName || 'Preview'}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn--primary btn--sm" onClick={handleSaveCustomTheme}>Apply & Generate Share Code</button>
              <button type="button" className="btn btn--sm" onClick={() => { clearCustomThemePreset(); showToast('Custom theme reset'); }}>Reset</button>
            </div>
            {ctShareCode && (
              <button type="button" className="btn btn--sm" onClick={() => { navigator.clipboard?.writeText(ctShareCode); showToast('Theme code copied'); }}>
                <Copy size={12} /> Share Code: <strong>{ctShareCode}</strong>
              </button>
            )}
            <form style={{ display: 'flex', gap: 8, marginTop: 4 }} onSubmit={handleLoadCustomTheme}>
              <input className="input" style={{ height: 34, flex: 1 }} placeholder="Paste friend's theme code..." value={ctLoadCode} onChange={e => setCtLoadCode(e.target.value.toUpperCase())} />
              <button type="submit" className="btn btn--sm" style={{ height: 34 }}>Load Theme</button>
            </form>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {sfxOn ? <Volume2 size={15} style={{ color: 'var(--brand)' }} /> : <VolumeX size={15} style={{ color: 'var(--ink3)' }} />} UI Sound Effects
            </strong>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ink2)' }}>
              Subtle soft chimes for votes, XP rewards, room joins, and button feedback.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className={`btn btn--sm${sfxOn ? ' btn--brand' : ''}`}
                onClick={() => {
                  const next = !sfxOn;
                  setSfxEnabled(next);
                  setSfxOn(next);
                  if (next) {
                    setTimeout(() => playUiSfx('win'), 40);
                    awardXp('visit');
                  }
                  showToast(next ? 'UI sound effects enabled' : 'UI sound effects muted');
                }}
              >
                {sfxOn ? 'Sound Effects: ON' : 'Sound Effects: OFF'}
              </button>
              <button type="button" className="btn btn--sm" onClick={() => playUiSfx('pop')} disabled={!sfxOn}>Test Chime</button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: MICRO-GAMES ARCADE & ASYNC WRAPPED */}
      {subTab === 'arcade' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <MicroGamesArcade showToast={showToast} />
          <WrappedCard
            profile={profile}
            watchlistCount={(watchlist || []).length}
            likedCount={(likedTracks || []).length}
            showToast={showToast}
          />
        </div>
      )}
    </section>
  );
}
