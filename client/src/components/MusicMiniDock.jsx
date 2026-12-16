import { useEffect, useRef, useState } from 'react';
import { GripVertical, Pause, Play, SkipBack, SkipForward, Music, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function MusicMiniDock() {
  const { view, currentTrack, playing, togglePlay, stopTrack, stepTrack, navigate } = useApp();
  const [pos, setPos] = useState(null);
  const dragRef = useRef(null);
  const dockRef = useRef(null);

  useEffect(() => {
    let rafId = 0;
    const onMove = (e) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      const w = dockRef.current?.offsetWidth || 340;
      const h = dockRef.current?.offsetHeight || 60;
      const x = Math.max(8, Math.min(window.innerWidth - w - 8, d.ox + dx));
      const y = Math.max(58, Math.min(window.innerHeight - h - 8, d.oy + dy));
      d.lastX = x;
      d.lastY = y;
      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          const el = dockRef.current;
          if (!el || !dragRef.current) return;
          el.style.left = `${dragRef.current.lastX}px`;
          el.style.top = `${dragRef.current.lastY}px`;
          el.style.bottom = 'auto';
          el.style.right = 'auto';
        });
      }
    };
    const onUp = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      const d = dragRef.current;
      dragRef.current = null;
      if (d && Number.isFinite(d.lastX) && Number.isFinite(d.lastY)) {
        setPos({ x: d.lastX, y: d.lastY });
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  if (!currentTrack || view === 'music') return null;

  const startDrag = (e) => {
    if (e.target.closest('button')) return;
    const rect = dockRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: rect.left, oy: rect.top };
  };

  const posStyle = pos
    ? { left: pos.x, top: pos.y, bottom: 'auto', right: 'auto' }
    : {};

  return (
    <div
      ref={dockRef}
      className="mus-dock"
      style={{ ...posStyle, touchAction: 'none' }}
      onPointerDown={startDrag}
    >
      <span style={{ color: 'var(--ink3)', cursor: 'grab', display: 'inline-flex', flexShrink: 0 }} title="Drag player">
        <GripVertical size={15} />
      </span>
      <div
        onClick={() => navigate('music')}
        style={{ width: 38, height: 38, borderRadius: 6, overflow: 'hidden', background: 'var(--card)', flexShrink: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        {(currentTrack.thumbnail || currentTrack.thumb) ? (
          <img src={currentTrack.thumbnail || currentTrack.thumb} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <Music size={16} style={{ color: 'var(--brand)' }} />
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => navigate('music')}>
        <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {currentTrack.title}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--ink2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {currentTrack.artist}
        </div>
      </div>
      <button type="button" className="ibtn" onClick={() => stepTrack(-1)} aria-label="Previous"><SkipBack size={14} /></button>
      <button type="button" className="btn btn--brand btn--sm" style={{ width: 30, padding: 0, borderRadius: '50%' }} onClick={togglePlay} aria-label="Play or Pause">
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <button type="button" className="ibtn" onClick={() => stepTrack(1)} aria-label="Next"><SkipForward size={14} /></button>
      <button type="button" className="ibtn" onClick={stopTrack} aria-label="Close player" title="Close player"><X size={14} /></button>
    </div>
  );
}
