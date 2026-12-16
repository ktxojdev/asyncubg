import { useState } from 'react';
import { Heart, Play } from 'lucide-react';

export default function GameCard({ game, isFav, onOpen, onToggleFav, showPlayIcon = false }) {
  const [imgFailed, setImgFailed] = useState(false);
  const art = !imgFailed ? (game.cover || game.image || game.thumb) : '';

  return (
    <div className="g-card" onClick={() => onOpen(game)}>
      <div className="g-card__art">
        {art ? (
          <img
            src={art}
            alt={game.name}
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="g-card__ph">{(game.name || 'G')[0]}</div>
        )}

        {showPlayIcon ? (
          <span className="g-card__fav"><Play size={12} fill="currentColor" /></span>
        ) : (
          onToggleFav && (
            <button
              type="button"
              className={`g-card__fav${isFav ? ' on' : ''}`}
              onClick={e => { e.stopPropagation(); onToggleFav(game); }}
              aria-label="Favorite"
            >
              <Heart size={13} fill={isFav ? 'currentColor' : 'none'} />
            </button>
          )
        )}
      </div>
      <div className="g-card__body">
        <div className="g-card__title">{game.name}</div>
        <div className="g-card__cat">{game.group || game.provider || 'Game'}</div>
      </div>
    </div>
  );
}
