/**
 * 🌙 MIDNIGHT — Ambient Radiant Light Engine
 * Minimalist, ultra-smooth ambient mesh gradient with gentle luminous breathing & subtle cursor reactivity.
 */
class AmbientEngine {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.options = Object.assign({
      baseColor: '#02050e',
      glowColor1: 'rgba(56, 189, 248, 0.08)',
      glowColor2: 'rgba(99, 102, 241, 0.09)',
      glowColor3: 'rgba(168, 85, 247, 0.07)',
      speed: 0.0006
    }, options);

    this.width = canvas.width = window.innerWidth;
    this.height = canvas.height = window.innerHeight;
    this.time = 0;
    this.running = true;
    this.mouse = { x: this.width * 0.5, y: this.height * 0.4, tx: this.width * 0.5, ty: this.height * 0.4 };

    this.onResize = () => {
      this.width = this.canvas.width = window.innerWidth;
      this.height = this.canvas.height = window.innerHeight;
    };
    this.onMouseMove = (e) => {
      this.mouse.tx = e.clientX;
      this.mouse.ty = e.clientY;
    };

    window.addEventListener('resize', this.onResize);
    window.addEventListener('mousemove', this.onMouseMove);

    this.raf = requestAnimationFrame(this.render.bind(this));
  }

  render() {
    if (!this.running) return;
    this.time += 1;

    // Smooth cursor interpolation
    this.mouse.x += (this.mouse.tx - this.mouse.x) * 0.04;
    this.mouse.y += (this.mouse.ty - this.mouse.y) * 0.04;

    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    // Active theme background base
    const baseColor = localStorage.getItem('midnight_theme_bg') || this.options.baseColor || '#02050e';
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, w, h);

    const t = this.time * this.options.speed;

    const hex = (this.options.themeColor || localStorage.getItem('midnight_accent') || '#38bdf8').replace('#', '');
    let r = 56, g = 189, b = 248;
    if (hex.length === 6) {
      r = parseInt(hex.substring(0, 2), 16) || 56;
      g = parseInt(hex.substring(2, 4), 16) || 189;
      b = parseInt(hex.substring(4, 6), 16) || 248;
    }

    // Light 1: Primary top-center ambient breathing glow
    const cx1 = w * 0.5 + Math.sin(t * 1.5) * (w * 0.12);
    const cy1 = h * 0.25 + Math.cos(t * 1.2) * (h * 0.08);
    const r1 = Math.max(w, h) * 0.65;
    const grad1 = ctx.createRadialGradient(cx1, cy1, 0, cx1, cy1, r1);
    grad1.addColorStop(0, `rgba(${Math.round(r * 0.5)}, ${Math.round(g * 0.5)}, ${Math.round(b * 0.5)}, 0.22)`);
    grad1.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.08)`);
    grad1.addColorStop(1, 'rgba(2, 5, 14, 0)');
    ctx.fillStyle = grad1;
    ctx.fillRect(0, 0, w, h);

    // Light 2: Secondary soft ambient aura
    const cx2 = w * 0.7 + Math.cos(t * 1.8) * (w * 0.15);
    const cy2 = h * 0.6 + Math.sin(t * 1.4) * (h * 0.1);
    const r2 = Math.max(w, h) * 0.55;
    const grad2 = ctx.createRadialGradient(cx2, cy2, 0, cx2, cy2, r2);
    grad2.addColorStop(0, `rgba(${Math.round(r * 0.7)}, ${Math.round(g * 0.2)}, ${Math.round(b * 0.8)}, 0.18)`);
    grad2.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.06)`);
    grad2.addColorStop(1, 'rgba(2, 5, 14, 0)');
    ctx.fillStyle = grad2;
    ctx.fillRect(0, 0, w, h);

    // Light 3: Cursor subtle interactive luminance
    const cr = Math.max(w, h) * 0.35;
    const grad3 = ctx.createRadialGradient(this.mouse.x, this.mouse.y, 0, this.mouse.x, this.mouse.y, cr);
    grad3.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.07)`);
    grad3.addColorStop(0.6, `rgba(${Math.round(r * 0.6)}, ${Math.round(g * 0.6)}, ${Math.round(b * 0.8)}, 0.02)`);
    grad3.addColorStop(1, 'rgba(2, 5, 14, 0)');
    ctx.fillStyle = grad3;
    ctx.fillRect(0, 0, w, h);

    this.raf = requestAnimationFrame(this.render.bind(this));
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('mousemove', this.onMouseMove);
  }
}

window.AmbientEngine = AmbientEngine;
