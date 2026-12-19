import { useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, EyeOff, Heart, Maximize2, RotateCw } from 'lucide-react';
import { useApp } from '../context/AppContext';

function resolveGameUrl(game) {
  if (!game) return '';
  const raw = game.launch_url || game.streamUrl || game.url || game.playUrl || '';
  if (raw) {
    if (raw.startsWith('/')) return raw;
    if (/^https?:\/\/gn-math\.github\.io\/html\//i.test(raw)) {
      return '/stream/gnmath/' + raw.replace(/^https?:\/\/gn-math\.github\.io\/html\//i, '');
    }
    if (/^https?:\/\/(www\.)?truffled\.lol\//i.test(raw)) {
      return '/stream/truffled/' + raw.replace(/^https?:\/\/(www\.)?truffled\.lol\//i, '');
    }
    if (/^https?:\/\/(www\.)?velara\.cc\//i.test(raw)) {
      return '/stream/velara/' + raw.replace(/^https?:\/\/(www\.)?velara\.cc\//i, '');
    }
    if (/^https?:\/\//i.test(raw)) return raw;
  }
  if (game.embedId) return `/embed/${encodeURIComponent(game.embedId)}`;
  return '';
}

export default function GamePlayerModal() {
  const { activeGame, setActiveGame, favorites, toggleFavoriteGame } = useApp();
  const frameRef = useRef(null);
  const stageRef = useRef(null);
  const [reloadKey, setReloadKey] = useState(0);
  const gameUrl = resolveGameUrl(activeGame);

  if (!activeGame) return null;

  const key = String(activeGame.id || activeGame.name);
  const isFav = favorites.includes(key);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'var(--bg)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ height: 48, padding: '0 12px', background: 'var(--sidebar)', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" className="btn btn--sm" onClick={() => setActiveGame(null)}>
          <ArrowLeft size={14} strokeWidth={1.5} /> Back
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {activeGame.name}
          </div>
          <div style={{ fontSize: 11, color: 'var(--ink3)' }}>{activeGame.group || activeGame.provider || 'Async'}</div>
        </div>
        <button type="button" className="ibtn" title="Reload" onClick={() => setReloadKey(k => k + 1)}>
          <RotateCw size={15} strokeWidth={1.5} />
        </button>
        <button type="button" className={`ibtn${isFav ? ' on' : ''}`} title="Favorite" onClick={() => toggleFavoriteGame(activeGame)}>
          <Heart size={15} strokeWidth={1.5} fill={isFav ? 'currentColor' : 'none'} />
        </button>
        <button type="button" className="ibtn" title="Quick Exit" onClick={() => window.location.replace('https://www.khanacademy.org/')}>
          <EyeOff size={15} strokeWidth={1.5} />
        </button>
        {activeGame.directUrl && (
          <button
            type="button"
            className="ibtn"
            title="Open stream in new tab"
            onClick={() => window.open(activeGame.directUrl, '_blank', 'noopener')}
          >
            <ExternalLink size={15} strokeWidth={1.5} />
          </button>
        )}
        <button
          type="button"
          className="ibtn"
          title="Fullscreen"
          onClick={() => stageRef.current?.requestFullscreen?.().catch(() => {})}
        >
          <Maximize2 size={15} strokeWidth={1.5} />
        </button>
      </div>

      <div ref={stageRef} style={{ flex: 1, background: '#000', position: 'relative' }}>
        {gameUrl ? (
          /^https?:\/\//i.test(gameUrl) ? (
            <iframe
              key={`xo-${reloadKey}-${gameUrl}`}
              ref={el => {
                frameRef.current = el;
                if (el) el.credentialless = true;
              }}
              credentialless=""
              src={gameUrl}
              title={activeGame.name}
              style={{ width: '100%', height: '100%', border: 0 }}
              allow="autoplay; fullscreen; gamepad; pointer-lock; clipboard-read; clipboard-write; cross-origin-isolated"
            />
          ) : (
            <iframe
              key={`so-${reloadKey}-${gameUrl}`}
              ref={frameRef}
              src={gameUrl}
              title={activeGame.name}
              style={{ width: '100%', height: '100%', border: 0 }}
              allow="autoplay; fullscreen; gamepad; pointer-lock; clipboard-read; clipboard-write; cross-origin-isolated"
            />
          )
        ) : (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink2)' }}>
            No playable URL available for this title.
          </div>
        )}
      </div>
    </div>
  );
}
