/**
 * AsyncBits — Lightweight ReactBits-inspired animated backgrounds & micro-interactions
 * Supports: heatwave, gradient-ascii, pattern-waves, micro-slats, dot-field, strands, tech-text, drift-wall, option-wheel
 */
(function () {
  let bgRaf = 0;
  let strandRaf = 0;
  let currentBg = 'heatwave';
  let paused = false;
  const ptr = { x: -999, y: -999, active: false };

  window.addEventListener('pointermove', e => {
    ptr.x = e.clientX;
    ptr.y = e.clientY;
    ptr.active = true;
  }, { passive: true });

  function isLight() {
    return document.documentElement.dataset.theme === 'light';
  }

  function drawWallpaperFrame(ctx, w, h, kind, t, light, isPreview) {
    ctx.clearRect(0, 0, w, h);
    if (kind === 'heatwave') {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, light ? '#f8fafc' : '#050509');
      bg.addColorStop(1, light ? '#eef2ff' : '#09090b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const blobs = [
        { x: 0.25 + Math.sin(t * 0.45) * 0.14, y: 0.35 + Math.cos(t * 0.35) * 0.15, r: 0.48, c: light ? 'rgba(59,130,246,0.22)' : 'rgba(59,130,246,0.28)' },
        { x: 0.72 + Math.cos(t * 0.4) * 0.15, y: 0.62 + Math.sin(t * 0.3) * 0.14, r: 0.44, c: light ? 'rgba(249,115,22,0.16)' : 'rgba(244,63,94,0.20)' },
        { x: 0.5 + Math.sin(t * 0.25) * 0.18, y: 0.22 + Math.cos(t * 0.5) * 0.12, r: 0.42, c: light ? 'rgba(99,102,241,0.18)' : 'rgba(99,102,241,0.22)' }
      ];
      blobs.forEach(b => {
        const cx = b.x * w, cy = b.y * h, rad = Math.max(w, h) * b.r;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        g.addColorStop(0, b.c);
        g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
    } else if (kind === 'gradient-ascii') {
      ctx.fillStyle = light ? '#fafafa' : '#09090b';
      ctx.fillRect(0, 0, w, h);
      const chars = ' .:-=+*#%@';
      const step = isPreview ? 11 : 22;
      ctx.font = isPreview ? '9px ui-monospace, monospace' : '12px "Geist Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let y = step * 0.5; y < h; y += step) {
        for (let x = step * 0.5; x < w; x += step) {
          const sx = isPreview ? x * 3 : x;
          const sy = isPreview ? y * 3 : y;
          const v = (Math.sin(sx * 0.012 + t * 1.1) + Math.cos(sy * 0.014 - t * 0.9) + Math.sin((sx + sy) * 0.008 + t)) / 3;
          const norm = (v + 1) * 0.5;
          const ch = chars[Math.min(chars.length - 1, Math.max(0, Math.floor(norm * chars.length)))];
          if (ch === ' ') continue;
          const alpha = (isPreview ? 0.18 : 0.06) + norm * 0.36;
          ctx.fillStyle = light ? `rgba(24,24,27,${alpha.toFixed(2)})` : `rgba(147,197,253,${alpha.toFixed(2)})`;
          ctx.fillText(ch, x, y);
        }
      }
    } else if (kind === 'pattern-waves') {
      ctx.fillStyle = light ? '#fafafa' : '#09090b';
      ctx.fillRect(0, 0, w, h);
      const rows = isPreview ? 7 : 16;
      const amp = isPreview ? 6 : 22;
      const stepX = isPreview ? 6 : 24;
      for (let i = 0; i < rows; i++) {
        ctx.beginPath();
        const baseY = (h / (rows + 1)) * (i + 1);
        for (let x = 0; x <= w; x += stepX) {
          const sx = isPreview ? x * 3 : x;
          const dy = Math.sin(sx * 0.006 + t * 0.9 + i * 0.45) * amp + Math.cos(sx * 0.012 - t * 0.5) * (amp * 0.35);
          if (x === 0) ctx.moveTo(x, baseY + dy);
          else ctx.lineTo(x, baseY + dy);
        }
        ctx.strokeStyle = light ? `rgba(37,99,235,${0.12 + (i / rows) * 0.2})` : `rgba(96,165,250,${0.12 + (i / rows) * 0.25})`;
        ctx.lineWidth = isPreview ? 1.1 : 1.25;
        ctx.stroke();
      }
    } else if (kind === 'micro-slats') {
      ctx.fillStyle = light ? '#f8fafc' : '#09090b';
      ctx.fillRect(0, 0, w, h);
      const gap = isPreview ? 12 : 28;
      const len = isPreview ? 5 : 10;
      for (let x = gap * 0.5; x < w; x += gap) {
        for (let y = gap * 0.5; y < h; y += gap) {
          const dx = !isPreview && ptr.active ? (ptr.x - x) : 0;
          const dy = !isPreview && ptr.active ? (ptr.y - y) : 0;
          const dist = Math.hypot(dx, dy);
          const angle = Math.sin(x * (isPreview ? 0.04 : 0.01) + y * (isPreview ? 0.04 : 0.01) + t) * 0.65 + (!isPreview && dist < 200 ? Math.atan2(dy, dx) * (1 - dist / 200) : 0);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(angle);
          ctx.beginPath();
          ctx.moveTo(-len * 0.5, 0);
          ctx.lineTo(len * 0.5, 0);
          ctx.strokeStyle = light ? 'rgba(24,24,27,0.28)' : 'rgba(228,228,231,0.32)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        }
      }
    } else if (kind === 'dot-field') {
      ctx.fillStyle = light ? '#fafafa' : '#09090b';
      ctx.fillRect(0, 0, w, h);
      const gap = isPreview ? 11 : 24;
      for (let x = gap * 0.5; x < w; x += gap) {
        for (let y = gap * 0.5; y < h; y += gap) {
          const dist = isPreview ? Math.hypot(x - w * 0.5, y - h * 0.5) : (ptr.active ? Math.hypot(ptr.x - x, ptr.y - y) : 999);
          const radLimit = isPreview ? 45 : 160;
          const boost = dist < radLimit ? (1 - dist / radLimit) : 0;
          const r = (isPreview ? 1.0 : 1.2) + boost * (isPreview ? 1.4 : 2.1) + Math.sin(t * 1.4 + x * 0.05 + y * 0.05) * 0.35;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0.6, r), 0, Math.PI * 2);
          ctx.fillStyle = boost > 0.15
            ? (light ? `rgba(37,99,235,${0.32 + boost * 0.5})` : `rgba(96,165,250,${0.32 + boost * 0.6})`)
            : (light ? 'rgba(24,24,27,0.22)' : 'rgba(255,255,255,0.22)');
          ctx.fill();
        }
      }
    }
  }

  let rbCleanup = null;
  function startWallpaper(kind) {
    currentBg = ['heatwave', 'gradient-ascii', 'pattern-waves', 'micro-slats', 'dot-field'].includes(kind) ? kind : 'heatwave';
    cancelAnimationFrame(bgRaf);
    if (typeof rbCleanup === 'function') { try { rbCleanup(); } catch {} rbCleanup = null; }
    let canvas = document.getElementById('rbBgCanvas');
    if (!canvas) return;
    if (canvas.parentElement) {
      const fresh = document.createElement('canvas');
      fresh.id = 'rbBgCanvas';
      canvas.parentElement.replaceChild(fresh, canvas);
      canvas = fresh;
    }

    if (window.ReactBitsBg) {
      const light = isLight();
      try {
        if (currentBg === 'heatwave' && window.ReactBitsBg.Aurora) {
          rbCleanup = window.ReactBitsBg.Aurora(canvas, { colorStops: ['#2563eb', '#60a5fa', '#5227ff'], amplitude: 1.0, blend: 0.55, lightMode: light });
          return;
        }
        if (currentBg === 'pattern-waves' && window.ReactBitsBg.Silk) {
          rbCleanup = window.ReactBitsBg.Silk(canvas, { color: '#3b82f6', sheenColor: '#ffffff', speed: 3.5, lightMode: light });
          return;
        }
        if (currentBg === 'gradient-ascii' && window.ReactBitsBg.DarkVeil) {
          rbCleanup = window.ReactBitsBg.DarkVeil(canvas, { color: '#3b82f6', speed: 0.6, lightMode: light });
          return;
        }
        if ((currentBg === 'micro-slats' || currentBg === 'dot-field') && window.ReactBitsBg.Iridescence) {
          rbCleanup = window.ReactBitsBg.Iridescence(canvas, { color: [0.45, 0.65, 1.0], speed: 0.8 });
          return;
        }
      } catch {}
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0, h = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.onresize = resize;

    let t = 0;
    const draw = () => {
      if (!paused) t += 0.016;
      drawWallpaperFrame(ctx, w, h, currentBg, t, isLight(), false);
      bgRaf = requestAnimationFrame(draw);
    };
    bgRaf = requestAnimationFrame(draw);
  }

  let strandCleanup = null;
  function startStrands(canvasId) {
    cancelAnimationFrame(strandRaf);
    if (typeof strandCleanup === 'function') { try { strandCleanup(); } catch {} strandCleanup = null; }
    let canvas = document.getElementById(canvasId);
    if (!canvas) return;
    if (window.ReactBitsBg?.Threads) {
      if (canvas.parentElement) {
        const fresh = document.createElement('canvas');
        fresh.id = canvasId;
        canvas.parentElement.replaceChild(fresh, canvas);
        canvas = fresh;
      }
      try {
        strandCleanup = window.ReactBitsBg.Threads(canvas, { color: '#60a5fa', lineCount: 60, amplitude: 1.4, speed: 0.7 });
        return;
      } catch {}
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let t = 0;
    const draw = () => {
      const w = canvas.clientWidth || 520;
      const h = canvas.clientHeight || 64;
      if (canvas.width !== w * 2) { canvas.width = w * 2; canvas.height = h * 2; }
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, w, h);
      t += 0.035;
      const colors = ['rgba(59,130,246,0.75)', 'rgba(139,92,246,0.65)', 'rgba(56,189,248,0.6)', 'rgba(255,255,255,0.35)'];
      colors.forEach((col, idx) => {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const env = Math.sin((x / w) * Math.PI);
          const y = h / 2 + Math.sin(x * 0.024 + t * (1 + idx * 0.18) + idx) * (14 * env) + Math.cos(x * 0.014 - t + idx) * (6 * env);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      strandRaf = requestAnimationFrame(draw);
    };
    strandRaf = requestAnimationFrame(draw);
  }

  function runTechText(el, targetText = 'async') {
    if (!el) return;
    const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/_#*';
    let frame = 0;
    const total = 18;
    const timer = setInterval(() => {
      frame++;
      const progress = frame / total;
      const out = targetText.split('').map((ch, i) => {
        if (progress * targetText.length > i + 0.5) return ch;
        return glyphs[Math.floor(Math.random() * glyphs.length)];
      }).join('');
      el.textContent = out;
      if (frame >= total) {
        el.textContent = targetText;
        clearInterval(timer);
      }
    }, 34);
  }

  function initDriftWall(containerId, items, onPick) {
    const el = document.getElementById(containerId);
    if (!el || !Array.isArray(items) || !items.length) return;
    const rowA = items.slice(0, 10);
    const rowB = items.slice(10, 20).length ? items.slice(10, 20) : rowA;
    const renderRow = (list, reverse) => `
      <div class="dw-row${reverse ? ' dw-row--rev' : ''}">
        <div class="dw-track">
          ${[...list, ...list].map(g => `
            <button type="button" class="dw-card" data-dw="${g.id || ''}" data-dw-name="${(g.name || '').replace(/"/g, '&quot;')}">
              <img src="${g.image || g.thumb || g.img || ''}" alt="" loading="lazy">
              <span>${g.name || ''}</span>
            </button>
          `).join('')}
        </div>
      </div>`;
    el.innerHTML = renderRow(rowA, false) + renderRow(rowB, true);
    el.querySelectorAll('.dw-card').forEach(btn => {
      btn.addEventListener('click', () => onPick && onPick(btn.dataset.dw, btn.dataset.dwName));
    });
  }

  function initOptionWheel(containerId, options, activeVal, onChange) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = `
      <div class="ow-wrap">
        <div class="ow-track">
          ${options.map(opt => `<button type="button" class="ow-item${opt === activeVal ? ' on' : ''}" data-ow="${opt}">${opt}</button>`).join('')}
        </div>
      </div>`;
    el.querySelectorAll('.ow-item').forEach(btn => {
      btn.addEventListener('click', () => {
        el.querySelectorAll('.ow-item').forEach(b => b.classList.remove('on'));
        btn.classList.add('on');
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        if (onChange) onChange(btn.dataset.ow);
      });
    });
  }

  let prevRaf = 0;
  function renderWallpaperPreviews() {
    cancelAnimationFrame(prevRaf);
    const canvases = Array.from(document.querySelectorAll('canvas.wp-prev[data-wpprev]'));
    if (!canvases.length) return;
    let pt = 0;
    const step = () => {
      const modal = document.getElementById('onboardModal');
      if (modal && modal.hidden) return;
      pt += 0.025;
      const light = isLight();
      canvases.forEach(c => {
        const ctx = c.getContext('2d');
        if (!ctx) return;
        drawWallpaperFrame(ctx, c.width, c.height, c.dataset.wpprev, pt, light, true);
      });
      prevRaf = requestAnimationFrame(step);
    };
    prevRaf = requestAnimationFrame(step);
  }

  window.AsyncBits = {
    startWallpaper,
    renderWallpaperPreviews,
    setPaused: p => { paused = !!p; },
    startStrands,
    runTechText,
    initDriftWall,
    initOptionWheel
  };
})();
