import { useEffect, useMemo, useState } from 'react';
import {
  Cloud, Crown, Film, Gamepad2, Globe, Home, Link2, Monitor, Music, Search,
  Settings, Sparkles, User
} from 'lucide-react';
import { useApp, VIEW_TITLES } from '../context/AppContext';

const VIEW_ICONS = {
  home: Home,
  games: Gamepad2,
  music: Music,
  movies: Film,
  ai: Sparkles,
  vm: Monitor,
  links: Link2,
  settings: Settings,
  profile: User,
  plus: Crown
};

const PROVIDER_LABELS = {
  gnmath: 'GN Math',
  ckv: 'ChickenKingsVault',
  selenite: 'Selenite',
  seraph: 'Seraph',
  truffled: 'Truffled',
  velara: 'Velara',
  ugs: 'UGS',
  astra: 'Astra'
};

function cleanProvider(game) {
  const raw = String(game.group || game.provider || '').trim();
  if (!raw) return 'Game';
  return PROVIDER_LABELS[raw.toLowerCase()] || raw;
}

export default function CommandPalette() {
  const { paletteOpen, setPaletteOpen, games, cloudGames, navigate, setActiveGame } = useApp();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);

  const items = useMemo(() => {
    const trimmed = q.trim();
    const term = trimmed.toLowerCase();
    const list = [];

    const pageEntries = Object.entries(VIEW_TITLES)
      .filter(([, label]) => !term || label.toLowerCase().includes(term))
      .slice(0, term ? 6 : 8);
    for (const [id, label] of pageEntries) {
      list.push({ kind: 'view', id: 'v_' + id, viewId: id, label });
    }

    const localMatches = [];
    const cloudMatches = [];
    const seen = new Set();

    for (const g of games || []) {
      if (term && !(g.name || '').toLowerCase().includes(term)) continue;
      const gKey = `local::${(g.name || '').toLowerCase()}::${g.id || ''}`;
      if (seen.has(gKey)) continue;
      seen.add(gKey);
      localMatches.push({
        kind: 'game',
        id: 'g_l_' + (g.id || g.name || localMatches.length) + '_' + localMatches.length,
        label: g.name,
        sub: `Local · ${cleanProvider(g)}`,
        isCloud: false,
        art: g.cover || g.image || g.thumb || '',
        game: g
      });
      if (localMatches.length >= 8) break;
    }

    for (const g of cloudGames || []) {
      if (term && !(g.name || '').toLowerCase().includes(term)) continue;
      const gKey = `cloud::${(g.name || '').toLowerCase()}::${g.embedId || g.id || ''}`;
      if (seen.has(gKey)) continue;
      seen.add(gKey);
      cloudMatches.push({
        kind: 'game',
        id: 'g_c_' + (g.id || g.embedId || g.name || cloudMatches.length) + '_' + cloudMatches.length,
        label: g.name,
        sub: 'Cloud · Astra',
        isCloud: true,
        art: g.cover || g.image || g.thumb || '',
        game: g
      });
      if (cloudMatches.length >= 8) break;
    }

    const picked = [];
    const maxTotal = 8;
    const targetHalf = 4;
    for (let i = 0; i < targetHalf && picked.length < maxTotal; i++) {
      if (localMatches[i]) picked.push(localMatches[i]);
      if (cloudMatches[i] && picked.length < maxTotal) picked.push(cloudMatches[i]);
    }
    let li = targetHalf;
    let ci = targetHalf;
    while (picked.length < maxTotal && (li < localMatches.length || ci < cloudMatches.length)) {
      if (li < localMatches.length) picked.push(localMatches[li++]);
      if (ci < cloudMatches.length && picked.length < maxTotal) picked.push(cloudMatches[ci++]);
    }
    list.push(...picked);

    return list;
  }, [q, games, cloudGames]);

  useEffect(() => {
    setSel(0);
  }, [q, paletteOpen]);

  if (!paletteOpen) return null;

  const runItem = (item) => {
    if (!item) return;
    if (item.kind === 'view') {
      navigate(item.viewId);
    } else if (item.kind === 'game') {
      setActiveGame(item.game);
    }
    setPaletteOpen(false);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      setPaletteOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel(s => (items.length ? (s + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel(s => (items.length ? (s - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[sel]) {
      e.preventDefault();
      runItem(items[sel]);
    }
  };

  const viewItems = items.filter(i => i.kind === 'view');
  const gameItems = items.filter(i => i.kind === 'game');
  const indexOfItem = (item) => items.indexOf(item);

  return (
    <div className="modal-backdrop" style={{ alignItems: 'flex-start', paddingTop: '11vh' }} onClick={() => setPaletteOpen(false)}>
      <div
        className="modal-box"
        style={{ width: 'min(640px, 100%)', padding: 0, overflow: 'hidden', borderRadius: 22 }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, height: 54, padding: '0 18px', borderBottom: '1px solid var(--line)' }}>
          <Search size={17} strokeWidth={1.7} style={{ color: 'var(--brand)', flexShrink: 0 }} />
          <input
            autoFocus
            type="search"
            placeholder="Search games or pages..."
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', outline: 'none', fontSize: 15 }}
          />
          <button
            type="button"
            data-no-shield="1"
            onClick={() => setPaletteOpen(false)}
            style={{ padding: '4px 10px', borderRadius: 999, background: 'var(--bg-hover)', border: '1px solid var(--line)', fontSize: 11.5, color: 'var(--ink2)' }}
          >
            Esc
          </button>
        </div>

        <div style={{ maxHeight: 420, overflowY: 'auto', padding: '10px 12px 12px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {viewItems.length > 0 && (
            <div>
              <div className="pal-sec">Pages</div>
              <div className="pal-pages-grid">
                {viewItems.map(item => {
                  const idx = indexOfItem(item);
                  const PageIcon = VIEW_ICONS[item.viewId] || Globe;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`pal-page-pill${idx === sel ? ' on' : ''}`}
                      onMouseEnter={() => setSel(idx)}
                      onClick={() => runItem(item)}
                    >
                      <PageIcon size={15} strokeWidth={1.7} style={{ color: 'var(--brand)', flexShrink: 0 }} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {gameItems.length > 0 && (
            <div>
              <div className="pal-sec">Games</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {gameItems.map(item => {
                  const idx = indexOfItem(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`pal-row${idx === sel ? ' on' : ''}`}
                      onMouseEnter={() => setSel(idx)}
                      onClick={() => runItem(item)}
                    >
                      <span className="pal-row__thumb">
                        {item.art ? (
                          <img src={item.art} alt="" loading="lazy" />
                        ) : item.isCloud ? (
                          <Cloud size={14} style={{ color: 'var(--brand)' }} />
                        ) : (
                          <Gamepad2 size={14} style={{ color: 'var(--brand)' }} />
                        )}
                      </span>
                      <span className="pal-row__t">{item.label}</span>
                      <span className="pal-row__tag">{item.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {items.length === 0 && (
            <div style={{ padding: 30, textAlign: 'center', color: 'var(--ink3)', fontSize: 13.5 }}>
              Nothing matched your search.
            </div>
          )}
        </div>

        <div style={{ padding: '8px 16px', borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: 'var(--ink3)' }}>
          <span>↑↓ Navigate · ↵ Open · Esc Close</span>
          <span>Search</span>
        </div>
      </div>
    </div>
  );
}
