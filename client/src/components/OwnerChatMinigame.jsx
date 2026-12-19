import { useCallback, useEffect, useRef, useState } from 'react';
import { Gamepad2, RotateCw, ShieldCheck, X } from 'lucide-react';

const W = 360;
const H = 230;
const SURVIVE_SECONDS = 8.0;

export default function OwnerChatMinigame({ onClose, onWin }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const stateRef = useRef(null);

  const [phase, setPhase] = useState('ready'); // ready | playing | lost | won
  const [timeLeft, setTimeLeft] = useState(SURVIVE_SECONDS);
  const [attempts, setAttempts] = useState(0);

  const initGame = useCallback(() => {
    const startTs = performance.now();
    stateRef.current = {
      px: W / 2,
      py: H / 2,
      pr: 6,
      keys: new Set(),
      enemies: [],
      lastSpawn: startTs + 250,
      startTs,
      lastTs: startTs
    };
    setTimeLeft(SURVIVE_SECONDS);
    setAttempts(a => a + 1);
    setPhase('playing');
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (stateRef.current?.keys) {
        stateRef.current.keys.add(e.key.toLowerCase());
      }
    };
    const onKeyUp = (e) => {
      if (stateRef.current?.keys) {
        stateRef.current.keys.delete(e.key.toLowerCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');

    if (phase !== 'playing') {
      ctx.fillStyle = '#0e0e0e';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      for (let gx = 30; gx < W; gx += 30) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 30; gy < H; gy += 30) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#f4f4f5';
      ctx.fill();
      return undefined;
    }

    const spawnEnemy = (elapsedSec) => {
      const s = stateRef.current;
      if (!s) return;
      const side = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      if (side === 0) { x = Math.random() * W; y = -12; }
      else if (side === 1) { x = W + 12; y = Math.random() * H; }
      else if (side === 2) { x = Math.random() * W; y = H + 12; }
      else { x = -12; y = Math.random() * H; }

      const dx = s.px - x;
      const dy = s.py - y;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = 55 + Math.min(40, elapsedSec * 4) + Math.random() * 22;
      const jitter = (Math.random() - 0.5) * 0.45;
      const ang = Math.atan2(dy, dx) + jitter;
      const r = 5 + Math.random() * 3;
      s.enemies.push({
        x,
        y,
        r,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        color: Math.random() > 0.3 ? '#ff5d8f' : '#f97316'
      });
    };

    const tick = (now) => {
      const s = stateRef.current;
      if (!s) return;
      const dt = Math.min(0.05, (now - s.lastTs) / 1000);
      s.lastTs = now;

      const elapsed = (now - s.startTs) / 1000;
      const rem = Math.max(0, SURVIVE_SECONDS - elapsed);
      setTimeLeft(rem);

      if (rem <= 0) {
        setPhase('won');
        setTimeout(() => {
          onWin?.();
        }, 700);
        return;
      }

      // Keyboard movement fallback
      let mx = 0;
      let my = 0;
      if (s.keys.has('arrowleft') || s.keys.has('a')) mx -= 1;
      if (s.keys.has('arrowright') || s.keys.has('d')) mx += 1;
      if (s.keys.has('arrowup') || s.keys.has('w')) my -= 1;
      if (s.keys.has('arrowdown') || s.keys.has('s')) my += 1;
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my) || 1;
        s.px = Math.max(s.pr, Math.min(W - s.pr, s.px + (mx / len) * 235 * dt));
        s.py = Math.max(s.pr, Math.min(H - s.pr, s.py + (my / len) * 235 * dt));
      }

      // Spawn enemies at relaxed pace
      const spawnIntervalMs = Math.max(680, 1050 - elapsed * 25);
      if (elapsed >= 0.7 && now - s.lastSpawn >= spawnIntervalMs) {
        s.lastSpawn = now;
        spawnEnemy(elapsed);
      }

      // Update enemies & check collision
      let hit = false;
      const nextEnemies = [];
      for (const e of s.enemies) {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.x < -40 || e.x > W + 40 || e.y < -40 || e.y > H + 40) continue;
        nextEnemies.push(e);
        const d = Math.hypot(e.x - s.px, e.y - s.py);
        if (d < e.r + s.pr - 2.5) {
          hit = true;
        }
      }
      s.enemies = nextEnemies;

      // Render frame
      ctx.fillStyle = '#0e0e0e';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(125, 195, 255, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = 30; gx < W; gx += 30) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 30; gy < H; gy += 30) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // Enemies
      for (const e of s.enemies) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fillStyle = e.color;
        ctx.fill();
      }

      // Player orb
      ctx.beginPath();
      ctx.arc(s.px, s.py, s.pr + 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s.px, s.py, s.pr, 0, Math.PI * 2);
      ctx.fillStyle = '#f4f4f5';
      ctx.fill();

      if (hit) {
        setPhase('lost');
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [phase, onWin]);

  const movePointer = (clientX, clientY) => {
    if (phase !== 'playing' || !canvasRef.current || !stateRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    const y = ((clientY - rect.top) / rect.height) * H;
    const s = stateRef.current;
    s.px = Math.max(s.pr, Math.min(W - s.pr, x));
    s.py = Math.max(s.pr, Math.min(H - s.pr, y));
  };

  const progressPct = Math.min(100, ((SURVIVE_SECONDS - timeLeft) / SURVIVE_SECONDS) * 100);

  return (
    <div className="ann-window-backdrop" role="dialog" aria-modal="true" aria-label="Chat with Owner Minigame" onClick={onClose}>
      <div className="ann-window" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ann-window__close" aria-label="Close minigame" onClick={onClose}>
          <X size={15} />
        </button>

        <h3 className="ann-window__title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Gamepad2 size={18} style={{ color: '#f4f4f5' }} />
          <span>Chat with Owner</span>
        </h3>
        <p className="ann-window__msg" style={{ marginBottom: 12, fontSize: 13.5 }}>
          Beat the minigame to chat with the owner — survive {SURVIVE_SECONDS.toFixed(0)}s using mouse, touch, or WASD/Arrows.
        </p>

        <div className="minigame-bar">
          <div className="minigame-bar__fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontSize: 12, color: 'var(--ink2)', margin: '6px 0 8px' }}>
          <span>{phase === 'won' ? 'Unlocked!' : `${timeLeft.toFixed(1)}s left`}</span>
          <span>Attempt #{Math.max(1, attempts)}</span>
        </div>

        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="minigame-canvas"
          onMouseMove={(e) => movePointer(e.clientX, e.clientY)}
          onTouchMove={(e) => {
            if (e.touches?.[0]) {
              e.preventDefault();
              movePointer(e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
        />

        <div style={{ marginTop: 14, width: '100%', display: 'flex', justifyContent: 'center' }}>
          {phase === 'ready' && (
            <button type="button" className="btn btn--primary btn--full" onClick={initGame}>
              Start Minigame
            </button>
          )}
          {phase === 'playing' && (
            <div style={{ fontSize: 12.5, color: 'var(--ink2)' }}>Dodge the incoming orbs!</div>
          )}
          {phase === 'lost' && (
            <button type="button" className="btn btn--primary btn--full" onClick={initGame}>
              <RotateCw size={14} /> Try Again
            </button>
          )}
          {phase === 'won' && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#4ade80', fontWeight: 700, fontSize: 14 }}>
              <ShieldCheck size={16} /> Minigame beaten — opening chat...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
