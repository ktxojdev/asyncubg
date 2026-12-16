import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Cloud, Play, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import GameCard from '../components/GameCard';

const KRILLION_GAME = {
  id: 'async-krillion',
  name: 'Krillion',
  group: 'Async Originals',
  provider: 'Async Originals',
  image: '/games/krillion/icon.svg',
  launch_url: '/games/krillion/index.html'
};

export default function GamesView() {
  const { games, gameProviders, cloudGames, favorites, toggleFavoriteGame, setActiveGame } = useApp();
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('hot');
  const [group, setGroup] = useState(() => {
    const f = window.__asyncGameFilter || 'All';
    window.__asyncGameFilter = '';
    return f;
  });
  const [ddOpen, setDdOpen] = useState(false);
  const ddRef = useRef(null);
  const [limit, setLimit] = useState(48);
  const [cloudLimit, setCloudLimit] = useState(48);

  useEffect(() => {
    if (window.__asyncGameFilter) {
      setGroup(window.__asyncGameFilter);
      window.__asyncGameFilter = '';
    }
  }, []);

  useEffect(() => {
    const onDocDown = (e) => {
      if (ddRef.current && !ddRef.current.contains(e.target)) setDdOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  const allGames = useMemo(() => {
    const base = Array.isArray(games) ? games : [];
    return base.some(g => g.id === KRILLION_GAME.id) ? base : [KRILLION_GAME, ...base];
  }, [games]);

  const libraryOptions = useMemo(() => {
    const counts = new Map();
    for (const g of allGames) {
      const lbl = g.group || g.provider || 'Other';
      counts.set(lbl, (counts.get(lbl) || 0) + 1);
    }
    const ordered = [
      { id: 'All', label: `All libraries (${allGames.length})` },
      { id: 'Favorites', label: `Favorites (${favorites.length})` }
    ];
    for (const p of gameProviders || []) {
      const matchName = p.name;
      const cnt = counts.get(matchName) ?? p.count ?? 0;
      if (cnt > 0) ordered.push({ id: matchName, label: `${p.name} (${cnt})` });
    }
    for (const [k, cnt] of counts.entries()) {
      if (!ordered.some(o => o.id.toLowerCase() === k.toLowerCase())) {
        ordered.push({ id: k, label: `${k} (${cnt})` });
      }
    }
    return ordered;
  }, [allGames, gameProviders, favorites.length]);

  const activeLabel = libraryOptions.find(o => o.id.toLowerCase() === group.toLowerCase())?.label || `All libraries (${allGames.length})`;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = allGames.filter(g => {
      const lbl = g.group || g.provider || '';
      if (q && !(g.name || '').toLowerCase().includes(q) && !lbl.toLowerCase().includes(q)) return false;
      if (group === 'Favorites') return favorites.includes(String(g.id || g.name));
      if (group !== 'All') return lbl.toLowerCase() === group.toLowerCase();
      return true;
    });
    if (sort === 'az') {
      list = [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }
    return list;
  }, [allGames, query, group, sort, favorites]);

  const cloudFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (cloudGames || []).filter(g => !q || (g.name || '').toLowerCase().includes(q) || (g.provider || '').toLowerCase().includes(q));
  }, [cloudGames, query]);

  const shown = filtered.slice(0, limit);
  const cloudShown = cloudFiltered.slice(0, cloudLimit);

  return (
    <div className="page page--wide view-wrap">
      <div className="page-head" style={{ marginBottom: 16 }}>
        <div>
          <h1 className="serif">Games</h1>
          <p>
            {tab === 'cloud'
              ? `${cloudFiltered.length} Astra games ready`
              : `${filtered.length} titles available across ${Math.max(1, gameProviders.length)} libraries`}
          </p>
        </div>

        <div className="page-head__actions">
          <div className="seg">
            <button type="button" className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>Local</button>
            <button type="button" className={tab === 'cloud' ? 'on' : ''} onClick={() => { setTab('cloud'); setCloudLimit(48); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Cloud size={14} style={{ color: tab === 'cloud' ? 'var(--brand)' : 'currentColor' }} />
              <span>Cloud</span>
              {cloudGames.length > 0 && <span style={{ fontSize: 11, opacity: 0.72 }}>({cloudGames.length})</span>}
            </button>
          </div>
        </div>
      </div>

      {/* Krillion Ocean-Themed Launch Banner */}
      <div className="krillion-banner">
        <div className="krillion-banner__left">
          <img className="krillion-banner__icon" src="/games/krillion/icon.svg" alt="Krillion" />
          <div className="krillion-banner__copy">
            <div className="krillion-banner__badge">Async Original · Deep Dive Trivia</div>
            <div className="krillion-banner__title">Krillion is now on Async</div>
            <div className="krillion-banner__sub">Pick the rarest valid answer to dive deeper into the abyss.</div>
          </div>
        </div>
        <button
          type="button"
          className="krillion-banner__play"
          onClick={() => setActiveGame(KRILLION_GAME)}
        >
          <Play size={14} fill="currentColor" />
          <span>Play</span>
        </button>
      </div>

      <div className="games-toolbar">
        {tab === 'all' && (
          <div className="dd-wrap" ref={ddRef} style={{ width: 220 }}>
            <button type="button" className="dd-btn" style={{ height: 36 }} onClick={() => setDdOpen(o => !o)}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{activeLabel}</span>
              <ChevronDown size={14} style={{ color: 'var(--ink3)', flexShrink: 0 }} />
            </button>
            {ddOpen && (
              <div className="dd-menu" style={{ maxHeight: 320, overflowY: 'auto' }}>
                {libraryOptions.map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`dd-item${group.toLowerCase() === opt.id.toLowerCase() ? ' on' : ''}`}
                    onClick={() => { setGroup(opt.id); setLimit(48); setDdOpen(false); }}
                  >
                    <span>{opt.label}</span>
                    {group.toLowerCase() === opt.id.toLowerCase() && <Check size={13} />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="search-box" style={tab === 'cloud' ? { flex: 1, minWidth: 220, maxWidth: 460 } : { flex: 1, minWidth: 220, maxWidth: 420 }}>
          <Search size={15} strokeWidth={1.6} />
          <input
            type="search"
            placeholder={tab === 'cloud' ? `Search ${cloudGames.length || 1250} Astra games...` : 'Search games...'}
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>

        {tab === 'all' && (
          <div className="seg" style={{ marginLeft: 'auto' }}>
            <button type="button" className={sort === 'hot' ? 'on' : ''} onClick={() => setSort('hot')}>Popular</button>
            <button type="button" className={sort === 'az' ? 'on' : ''} onClick={() => setSort('az')}>A–Z</button>
          </div>
        )}
      </div>

      {tab === 'cloud' ? (
        <>
          <div className="games-grid">
            {cloudShown.map((cg, idx) => (
              <GameCard
                key={cg.id || cg.name || idx}
                game={cg}
                onOpen={setActiveGame}
                showPlayIcon
              />
            ))}
          </div>

          {cloudLimit < cloudFiltered.length && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
              <button type="button" className="btn" onClick={() => setCloudLimit(l => l + 60)}>
                Load more ({cloudFiltered.length - cloudLimit} left)
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="games-grid">
            {shown.map((g, i) => {
              const key = String(g.id || g.name || i);
              return (
                <GameCard
                  key={key}
                  game={g}
                  isFav={favorites.includes(key)}
                  onOpen={setActiveGame}
                  onToggleFav={toggleFavoriteGame}
                />
              );
            })}
          </div>

          {limit < filtered.length && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
              <button type="button" className="btn" onClick={() => setLimit(l => l + 60)}>
                Load more ({filtered.length - limit} left)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
