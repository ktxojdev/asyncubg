import { useEffect, useRef } from 'react';

export default function ThemeEffectOverlay({ effect = 'snow', lightMode = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!effect || effect === 'none') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    const pointer = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45, active: false };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const onPointerMove = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', resize);

    let items = [];
    let meteors = [];

    if (effect === 'snow') {
      items = Array.from({ length: 72 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.1 + Math.random() * 2.4,
        vy: 0.45 + Math.random() * 0.95,
        vx: (Math.random() - 0.5) * 0.3,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.5
      }));
    } else if (effect === 'bubbles') {
      items = Array.from({ length: 42 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 2.5 + Math.random() * 7.5,
        vy: 0.35 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.14 + Math.random() * 0.28
      }));
    } else if (effect === 'stars' || effect === 'cosmos') {
      const count = effect === 'cosmos' ? 76 : 85;
      items = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height * (effect === 'stars' ? 0.72 : 0.9),
        r: 0.7 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        twinkle: 0.015 + Math.random() * 0.03,
        alpha: 0.2 + Math.random() * 0.65
      }));
    } else if (effect === 'fireflies') {
      items = Array.from({ length: 36 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.8 + Math.random() * 2.6,
        vx: (Math.random() - 0.5) * 0.42,
        vy: (Math.random() - 0.5) * 0.35,
        phase: Math.random() * Math.PI * 2,
        warm: Math.random() > 0.45
      }));
    } else if (effect === 'embers') {
      items = Array.from({ length: 56 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.0 + Math.random() * 2.2,
        vy: 0.75 + Math.random() * 1.4,
        vx: (Math.random() - 0.5) * 0.45,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.35 + Math.random() * 0.55
      }));
    }

    let tick = 0;
    const draw = () => {
      tick += 0.016;
      ctx.clearRect(0, 0, width, height);

      if (effect === 'snow') {
        for (const f of items) {
          f.y += f.vy;
          f.x += f.vx + Math.sin(tick + f.phase) * 0.35;
          if (f.y > height + 6) { f.y = -6; f.x = Math.random() * width; }
          if (f.x > width + 6) f.x = -6;
          if (f.x < -6) f.x = width + 6;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = lightMode
            ? `rgba(255, 255, 255, ${f.alpha * 0.55})`
            : `rgba(224, 242, 254, ${f.alpha})`;
          ctx.fill();
        }
      } else if (effect === 'bubbles') {
        for (const b of items) {
          b.y -= b.vy;
          b.x += Math.sin(tick * 1.2 + b.phase) * 0.35;
          if (b.y < -14) { b.y = height + 14; b.x = Math.random() * width; }
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.strokeStyle = lightMode
            ? `rgba(228, 228, 231, ${b.alpha})`
            : `rgba(125, 211, 252, ${b.alpha})`;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, Math.max(0.8, b.r * 0.2), 0, Math.PI * 2);
          ctx.fillStyle = lightMode
            ? `rgba(228, 228, 231, ${b.alpha * 0.7})`
            : `rgba(224, 242, 254, ${b.alpha * 0.8})`;
          ctx.fill();
        }
      } else if (effect === 'stars' || effect === 'cosmos') {
        for (const s of items) {
          const pulse = 0.45 + 0.55 * Math.sin(tick * 60 * s.twinkle + s.phase);
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fillStyle = effect === 'stars'
            ? (lightMode ? `rgba(5, 150, 105, ${s.alpha * pulse * 0.5})` : `rgba(167, 243, 208, ${s.alpha * pulse})`)
            : (lightMode ? `rgba(63, 63, 70, ${s.alpha * pulse * 0.5})` : `rgba(244, 244, 245, ${s.alpha * pulse})`);
          ctx.fill();
        }
        if (effect === 'cosmos') {
          if (Math.random() < 0.015 && meteors.length < 3) {
            meteors.push({
              x: Math.random() * width * 0.85,
              y: Math.random() * height * 0.35,
              vx: 7 + Math.random() * 5,
              vy: 3.2 + Math.random() * 2.5,
              life: 1
            });
          }
          meteors = meteors.filter(m => m.life > 0.02);
          for (const m of meteors) {
            m.x += m.vx;
            m.y += m.vy;
            m.life *= 0.955;
            const grad = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 9, m.y - m.vy * 9);
            grad.addColorStop(0, `rgba(233, 213, 255, ${0.85 * m.life})`);
            grad.addColorStop(1, 'rgba(244, 244, 245, 0)');
            ctx.beginPath();
            ctx.moveTo(m.x, m.y);
            ctx.lineTo(m.x - m.vx * 9, m.y - m.vy * 9);
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
        }
      } else if (effect === 'fireflies') {
        for (const f of items) {
          f.x += f.vx + Math.sin(tick * 0.9 + f.phase) * 0.25;
          f.y += f.vy + Math.cos(tick * 0.8 + f.phase) * 0.22;
          if (f.x < -10) f.x = width + 10;
          if (f.x > width + 10) f.x = -10;
          if (f.y < -10) f.y = height + 10;
          if (f.y > height + 10) f.y = -10;
          const glow = 0.25 + 0.7 * (0.5 + 0.5 * Math.sin(tick * 2.1 + f.phase));
          const col = f.warm ? `rgba(251, 191, 36, ${glow})` : `rgba(253, 164, 175, ${glow})`;
          const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 4.5);
          g.addColorStop(0, col);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 4.5, 0, Math.PI * 2);
          ctx.fillStyle = g;
          ctx.fill();
        }
      } else if (effect === 'embers') {
        for (const e of items) {
          e.y -= e.vy;
          e.x += e.vx + Math.sin(tick * 2.2 + e.phase) * 0.45;
          if (e.y < -10) { e.y = height + 10; e.x = Math.random() * width; }
          if (e.x < -10) e.x = width + 10;
          if (e.x > width + 10) e.x = -10;
          const heightFade = Math.min(1, Math.max(0.1, e.y / (height * 0.85)));
          const a = e.alpha * heightFade;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(251, 146, 60, ${a})`;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r * 2.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(248, 113, 113, ${a * 0.25})`;
          ctx.fill();
        }
      } else if (effect === 'grid') {
        const step = 30;
        const spot = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 340);
        if (lightMode) {
          spot.addColorStop(0, 'rgba(51, 65, 85, 0.10)');
          spot.addColorStop(1, 'rgba(51, 65, 85, 0)');
        } else {
          spot.addColorStop(0, 'rgba(148, 163, 184, 0.14)');
          spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
        }
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, width, height);

        for (let x = step * 0.5; x < width; x += step) {
          for (let y = step * 0.5; y < height; y += step) {
            const dx = x - pointer.x;
            const dy = y - pointer.y;
            const dist = Math.hypot(dx, dy);
            const boost = dist < 210 ? (1 - dist / 210) * 0.35 : 0;
            const base = lightMode ? 0.12 : 0.14;
            ctx.beginPath();
            ctx.arc(x, y, dist < 210 ? 1.35 : 1.0, 0, Math.PI * 2);
            ctx.fillStyle = lightMode
              ? `rgba(71, 85, 105, ${base + boost})`
              : `rgba(148, 163, 184, ${base + boost})`;
            ctx.fill();
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', resize);
    };
  }, [effect, lightMode]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 1
      }}
    />
  );
}
