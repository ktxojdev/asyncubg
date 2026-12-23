import { useEffect, useRef, useState } from 'react';
import {
  Bell, Calendar, Crown, Download, Gamepad2, ListMusic, Play,
  Sparkles, ThumbsUp, Trophy, Volume2
} from 'lucide-react';
import { api } from '../lib/api';
import { awardXp, getCommunityClientId, getCommunityUserName, playSoundboardSfx } from '../lib/community';

const TRIVIA = [
  { q: 'Which planet has the most moons?', opts: ['Mars', 'Saturn', 'Venus', 'Mercury'], a: 1 },
  { q: 'What does HTTP stand for?', opts: ['HyperText Transfer Protocol', 'High Tech Text Process', 'Hyperlink Tool Program', 'Host Transfer Path'], a: 0 },
  { q: 'Which language runs natively in every browser?', opts: ['Python', 'Rust', 'JavaScript', 'C++'], a: 2 },
  { q: 'What year was Minecraft fully released?', opts: ['2009', '2011', '2013', '2015'], a: 1 }
];

function checkWinner(b) {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for (const [a, c, d] of lines) {
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  }
  return b.every(Boolean) ? 'draw' : null;
}

export function MicroGamesArcade({ showToast }) {
  const [ttt, setTtt] = useState(Array(9).fill(null));
  const [tttMsg, setTttMsg] = useState('Your turn (X)');
  const [rpsMsg, setRpsMsg] = useState('Pick Rock, Paper, or Scissors');
  const [qIdx, setQIdx] = useState(0);
  const [triviaMsg, setTriviaMsg] = useState('');

  const playTtt = (idx) => {
    if (ttt[idx] || checkWinner(ttt)) return;
    const next = [...ttt];
    next[idx] = 'X';
    let w = checkWinner(next);
    if (!w) {
      const empties = next.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
      if (empties.length) {
        next[empties[Math.floor(Math.random() * empties.length)]] = 'O';
        w = checkWinner(next);
      }
    }
    setTtt(next);
    if (w === 'X') { setTttMsg('You won! +15 XP'); awardXp('game'); showToast?.('Tic-Tac-Toe win! +15 XP'); }
    else if (w === 'O') setTttMsg('AI won — rematch!');
    else if (w === 'draw') setTttMsg('Draw — close one!');
    else setTttMsg('Your turn (X)');
  };

  const playRps = (pick) => {
    const opts = ['Rock', 'Paper', 'Scissors'];
    const bot = opts[Math.floor(Math.random() * 3)];
    if (pick === bot) return setRpsMsg(`Tie! Both picked ${pick}`);
    const win = (pick === 'Rock' && bot === 'Scissors') || (pick === 'Paper' && bot === 'Rock') || (pick === 'Scissors' && bot === 'Paper');
    if (win) { awardXp('game'); setRpsMsg(`You beat ${bot} with ${pick}! +15 XP`); }
    else setRpsMsg(`${bot} beats ${pick} — try again!`);
  };

  const q = TRIVIA[qIdx % TRIVIA.length];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 14 }}>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Gamepad2 size={14} style={{ color: 'var(--brand)' }} /> Tic-Tac-Toe</strong>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          {ttt.map((cell, i) => (
            <button key={i} type="button" onClick={() => playTtt(i)} style={{ height: 52, borderRadius: 10, border: '1px solid var(--line-hi)', background: 'rgba(255,255,255,0.04)', fontSize: 20, fontWeight: 700, color: cell === 'X' ? 'var(--brand)' : '#f472b6' }}>
              {cell || ''}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
          <span style={{ color: 'var(--ink2)' }}>{tttMsg}</span>
          <button type="button" className="btn btn--sm" style={{ height: 26 }} onClick={() => { setTtt(Array(9).fill(null)); setTttMsg('Your turn (X)'); }}>Reset</button>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong>Rock · Paper · Scissors</strong>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {['Rock', 'Paper', 'Scissors'].map(p => (
            <button key={p} type="button" className="btn btn--sm" onClick={() => playRps(p)}>{p}</button>
          ))}
        </div>
        <div style={{ fontSize: 13, color: 'var(--ink2)' }}>{rpsMsg}</div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong>Quick Trivia Duel</strong>
        <div style={{ fontSize: 13.5, fontWeight: 600 }}>{q.q}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {q.opts.map((opt, idx) => (
            <button key={opt} type="button" className="btn btn--sm" style={{ justifyContent: 'flex-start' }} onClick={() => {
              if (idx === q.a) { awardXp('vote'); setTriviaMsg('Correct! +10 XP'); }
              else setTriviaMsg(`Nope — answer was ${q.opts[q.a]}`);
              setTimeout(() => { setQIdx(i => i + 1); setTriviaMsg(''); }, 1200);
            }}>
              {opt}
            </button>
          ))}
        </div>
        {triviaMsg && <div style={{ fontSize: 12.5, color: 'var(--brand)' }}>{triviaMsg}</div>}
      </div>
    </div>
  );
}

export function WrappedCard({ profile, watchlistCount = 0, likedCount = 0, showToast }) {
  const canvasRef = useRef(null);
  const name = getCommunityUserName();
  const xp = profile?.xp || 0;
  const level = profile?.level || 1;
  const badges = (profile?.badges || []).length;

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 560, 300);
    grad.addColorStop(0, '#0b1220');
    grad.addColorStop(0.55, '#132a4a');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 560, 300);

    ctx.strokeStyle = 'rgba(125,211,252,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, 532, 272);

    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('ASYNC WRAPPED', 36, 52);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(name, 36, 98);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '18px sans-serif';
    ctx.fillText(`Level ${level}  ·  ${xp} XP  ·  ${badges} Badges`, 36, 142);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px sans-serif';
    ctx.fillText(`Saved Movies/TV: ${watchlistCount}    Liked Songs: ${likedCount}`, 36, 190);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('asyncubg.s3.us-east-2.amazonaws.com', 36, 254);
  }, [name, xp, level, badges, watchlistCount, likedCount]);

  const downloadPng = () => {
    const c = canvasRef.current;
    if (!c) return;
    const a = document.createElement('a');
    a.download = `async-wrapped-${name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'player'}.png`;
    a.href = c.toDataURL('image/png');
    a.click();
    showToast?.('Wrapped PNG downloaded!');
  };

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-start' }}>
      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Sparkles size={14} style={{ color: 'var(--brand)' }} /> Your Async Wrapped</strong>
      <canvas ref={canvasRef} width={560} height={300} style={{ width: '100%', maxWidth: 560, borderRadius: 14, border: '1px solid var(--line-hi)' }} />
      <button type="button" className="btn btn--primary btn--sm" onClick={downloadPng}>
        <Download size={13} /> Download PNG Card
      </button>
    </div>
  );
}

export function Wave2Panels({ showToast }) {
  const clientId = getCommunityClientId();
  const userName = getCommunityUserName();

  const [challenge, setChallenge] = useState(null);
  const [chScore, setChScore] = useState('');
  const [events, setEvents] = useState([]);
  const [queueTitle, setQueueTitle] = useState('Movie Night Queue');
  const [queueCodeInput, setQueueCodeInput] = useState('');
  const [activeQueue, setActiveQueue] = useState(null);
  const [queueItemInput, setQueueItemInput] = useState('');
  const [lastSound, setLastSound] = useState('');

  const loadAll = async () => {
    try {
      const [cRes, eRes] = await Promise.all([
        api('/api/community/challenge'),
        api('/api/community/events')
      ]);
      if (cRes?.challenge) setChallenge(cRes.challenge);
      if (Array.isArray(eRes?.events)) setEvents(eRes.events);
    } catch {}
  };

  useEffect(() => {
    loadAll();
    const id = setInterval(loadAll, 10000);
    return () => clearInterval(id);
  }, []);

  const fmtCountdown = (iso) => {
    const ms = new Date(iso).getTime() - Date.now();
    if (ms <= 0) return 'Live now!';
    const mins = Math.floor(ms / 60000);
    const hrs = Math.floor(mins / 60);
    return hrs > 0 ? `in ${hrs}h ${mins % 60}m` : `in ${mins}m`;
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
      {/* Daily Challenge */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Crown size={15} style={{ color: '#facc15' }} /> Challenge of the Day (2× XP)
        </strong>
        {challenge && (
          <>
            <div style={{ fontSize: 13.5 }}><strong>{challenge.game}</strong> — <span style={{ color: 'var(--ink2)' }}>{challenge.goal}</span></div>
            <form style={{ display: 'flex', gap: 6 }} onSubmit={async e => {
              e.preventDefault();
              if (!chScore) return;
              const r = await api('/api/community/challenge/submit', { method: 'POST', body: { clientId, name: userName, score: Number(chScore) } });
              if (r?.challenge) { setChallenge(r.challenge); setChScore(''); playSoundboardSfx('ding'); showToast?.('Challenge posted! +30 XP (2×)'); }
            }}>
              <input type="number" className="input" style={{ height: 34, flex: 1 }} placeholder="Your score..." value={chScore} onChange={e => setChScore(e.target.value)} />
              <button type="submit" className="btn btn--brand btn--sm" style={{ height: 34 }}>Submit</button>
            </form>
            {(challenge.entries || []).slice(0, 5).map((e, i) => (
              <div key={e.clientId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '4px 8px', borderRadius: 8, background: i === 0 ? 'rgba(250,204,21,0.1)' : 'transparent' }}>
                <span>{i === 0 ? '👑 ' : `#${i + 1} `}{e.name}</span>
                <strong>{e.score}</strong>
              </div>
            ))}
          </>
        )}
      </div>

      {/* Collaborative Queue */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ListMusic size={15} style={{ color: 'var(--brand)' }} /> Collaborative Queue
        </strong>
        {!activeQueue ? (
          <>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className="input" style={{ height: 34, flex: 1 }} value={queueTitle} onChange={e => setQueueTitle(e.target.value)} />
              <button type="button" className="btn btn--primary btn--sm" style={{ height: 34 }} onClick={async () => {
                const r = await api('/api/community/queues/create', { method: 'POST', body: { title: queueTitle, kind: 'movie', author: userName } });
                if (r?.queue) { setActiveQueue(r.queue); showToast?.(`Queue ${r.queue.code} created!`); }
              }}>Create</button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className="input" style={{ height: 34, flex: 1 }} placeholder="Join queue code..." value={queueCodeInput} onChange={e => setQueueCodeInput(e.target.value.toUpperCase())} />
              <button type="button" className="btn btn--sm" style={{ height: 34 }} onClick={async () => {
                try {
                  const r = await api(`/api/community/queues/${encodeURIComponent(queueCodeInput)}`);
                  if (r?.queue) { setActiveQueue(r.queue); setQueueCodeInput(''); }
                } catch { showToast?.('Queue not found'); }
              }}>Join</button>
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 12.5, display: 'flex', justifyContent: 'space-between' }}>
              <span><strong>{activeQueue.title}</strong> · {activeQueue.code}</span>
              <button type="button" style={{ color: 'var(--brand)' }} onClick={() => setActiveQueue(null)}>Close</button>
            </div>
            <form style={{ display: 'flex', gap: 6 }} onSubmit={async e => {
              e.preventDefault();
              if (!queueItemInput.trim()) return;
              const r = await api(`/api/community/queues/${encodeURIComponent(activeQueue.code)}/add`, { method: 'POST', body: { title: queueItemInput.trim(), by: userName, clientId } });
              if (r?.queue) { setActiveQueue(r.queue); setQueueItemInput(''); }
            }}>
              <input className="input" style={{ height: 32, flex: 1 }} placeholder="Add movie or song..." value={queueItemInput} onChange={e => setQueueItemInput(e.target.value)} />
              <button type="submit" className="btn btn--brand btn--sm" style={{ height: 32 }}>Add</button>
            </form>
            {(activeQueue.items || []).map(it => (
              <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                <span>{it.title} <span style={{ color: 'var(--ink3)' }}>({it.by})</span></span>
                <button type="button" className="btn btn--sm" style={{ height: 24, padding: '0 8px' }} onClick={async () => {
                  const r = await api(`/api/community/queues/${encodeURIComponent(activeQueue.code)}/vote`, { method: 'POST', body: { itemId: it.id, clientId } });
                  if (r?.queue) setActiveQueue(r.queue);
                }}>
                  <ThumbsUp size={11} /> {(it.votes || []).length}
                </button>
              </div>
            ))}
          </>
        )}
      </div>

      {/* Synced Soundboard + Scheduled Events */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Volume2 size={15} style={{ color: 'var(--brand)' }} /> Live Room Soundboard
        </strong>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {['ding', 'clap', 'wow', 'airhorn'].map(s => (
            <button key={s} type="button" className="btn btn--sm" onClick={async () => {
              playSoundboardSfx(s);
              setLastSound(s);
              await api('/api/community/soundboard/GLOBAL', { method: 'POST', body: { sound: s, by: userName } }).catch(() => {});
            }}>
              {s.toUpperCase()}
            </button>
          ))}
        </div>
        {lastSound && <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>Last triggered: {lastSound}</div>}

        <div style={{ borderTop: '1px solid var(--line)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <Calendar size={14} style={{ color: 'var(--brand)' }} /> Scheduled Events
          </strong>
          {events.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--ink3)' }}>No upcoming events scheduled yet.</div>
          ) : (
            events.map(ev => (
              <div key={ev.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                <span><strong>{ev.title}</strong> · <span style={{ color: 'var(--brand)' }}>{fmtCountdown(ev.startsAt)}</span></span>
                <button type="button" className="btn btn--sm" style={{ height: 24, padding: '0 8px' }} onClick={() => { playSoundboardSfx('ding'); showToast?.(`Reminder set for ${ev.title}`); }}>
                  <Bell size={11} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
