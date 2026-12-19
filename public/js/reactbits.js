/**
 * ⚡ REACT BITS (https://reactbits.dev/) — Comprehensive Component Suite for Midnight
 * Implementations:
 *  1. BlobCursor / GlowCursor — Liquid spring physics follower with glow filter
 *  2. SpotlightCard — Mouse-tracked radial spotlight on cards and surfaces
 *  3. Stack & DepthCarousel — 3D interactive fanned / cascading card deck
 *  4. PillNav — Gliding active indicator navigation capsule
 *  5. ClickSpark — Radiant geometric sparks emitting on pointer clicks
 *  6. TechText & DecryptedText — Terminal deciphering / character unscramble effect
 *  7. ShinyText — Metallic luminous shimmer sweep
 *  8. HoldButton — Interactive hold-to-confirm with charging progress
 *  9. SquishSwitch — Juicy squish-and-bounce toggle switch physics
 * 10. PromptBar — Futuristic prompt input bar with tool pills and dynamic state
 * 11. ThoughtLine — Collapsible reasoning stream with animated thinking pulse
 * 12. VoicePill — Real-time waveform audio visualizer capsule
 * 13. PulseHeart — "Like Midnight" interactive heart reaction with floating hearts
 * 14. LatticeLoader — Geometric crystalline loading state
 * 15. ElasticSlider — Tactile bounce audio seek / volume slider
 * 16. CountUp — Smooth numeric easing counter
 */

(function () {
  'use strict';

  // ==========================================
  // 1. REACT BITS — SPOTLIGHT CARD
  // ==========================================
  function initSpotlightCards() {
    const handlePointerMove = (e) => {
      const cards = document.querySelectorAll('.spot, .spotlight-card, .track-tile, .tool-card, .game-card, .settings-box');
      cards.forEach((card) => {
        const rect = card.getBoundingClientRect();
        if (
          e.clientX >= rect.left - 200 &&
          e.clientX <= rect.right + 200 &&
          e.clientY >= rect.top - 200 &&
          e.clientY <= rect.bottom + 200
        ) {
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          card.style.setProperty('--mouse-x', `${x}px`);
          card.style.setProperty('--mouse-y', `${y}px`);
        }
      });
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
  }

  // ==========================================
  // 2. REACT BITS — BLOB CURSOR (Three.js WebGL Metaballs)
  // ==========================================
  function initBlobCursor() {
    // Replaced by Windows 11 Concept Light Cursors
    const existing = document.getElementById('blob-cursor-root');
    if (existing) existing.remove();
    return;
  }

  // ==========================================
  // 3. REACT BITS — CLICK SPARK
  // ==========================================
  function initClickSpark() {
    let sparkCanvas = document.getElementById('click-spark-canvas');
    if (!sparkCanvas) {
      sparkCanvas = document.createElement('canvas');
      sparkCanvas.id = 'click-spark-canvas';
      sparkCanvas.className = 'click-spark-layer';
      document.body.appendChild(sparkCanvas);
    }
    const ctx = sparkCanvas.getContext('2d');
    let width = (sparkCanvas.width = window.innerWidth);
    let height = (sparkCanvas.height = window.innerHeight);

    window.addEventListener('resize', () => {
      width = sparkCanvas.width = window.innerWidth;
      height = sparkCanvas.height = window.innerHeight;
    }, { passive: true });

    const sparks = [];
    const SPARK_COLORS = ['#38bdf8', '#818cf8', '#c084fc', '#ffffff', '#34d399'];

    window.addEventListener('pointerdown', (e) => {
      // Create a burst of 8-12 sparks
      const count = 10;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const speed = 2.5 + Math.random() * 3.5;
        sparks.push({
          x: e.clientX,
          y: e.clientY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2.2 + Math.random() * 2.0,
          color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
          alpha: 1,
          decay: 0.04 + Math.random() * 0.03
        });
      }
    }, { passive: true });

    function renderSparks() {
      ctx.clearRect(0, 0, width, height);
      if (sparks.length > 0) {
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          s.x += s.vx;
          s.y += s.vy;
          s.vx *= 0.94;
          s.vy *= 0.94;
          s.alpha -= s.decay;

          if (s.alpha <= 0) {
            sparks.splice(i, 1);
            continue;
          }

          ctx.save();
          ctx.globalAlpha = Math.max(0, s.alpha);
          ctx.fillStyle = s.color;
          ctx.shadowColor = s.color;
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      requestAnimationFrame(renderSparks);
    }
    renderSparks();
  }

  // ==========================================
  // 4. REACT BITS — TECH TEXT & DECRYPTED TEXT
  // ==========================================
  const GLYPHS = '01ABCDEFXYZ#@%&*+=<>~[]{}';

  function applyDecryptedText(el, targetText, duration = 600) {
    if (!el) return;
    const original = targetText || el.getAttribute('data-tech-text') || el.textContent;
    el.setAttribute('data-tech-text', original);

    let startTime = performance.now();
    let chars = original.split('');

    function update(now) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const revealedCount = Math.floor(progress * chars.length);

      let result = '';
      for (let i = 0; i < chars.length; i++) {
        if (i < revealedCount) {
          result += chars[i];
        } else if (chars[i] === ' ') {
          result += ' ';
        } else {
          result += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }
      }

      el.textContent = result;
      if (progress < 1) {
        requestAnimationFrame(update);
      } else {
        el.textContent = original;
      }
    }
    requestAnimationFrame(update);
  }

  function initTechText() {
    document.querySelectorAll('.tech-text, [data-tech-text]').forEach((el) => {
      if (el.classList.contains('midnight-hero-title') || el.classList.contains('truffled-hero-title') || el.closest('.midnight-hero-brand')) return;
      el.addEventListener('mouseenter', () => {
        applyDecryptedText(el, el.getAttribute('data-tech-text') || el.textContent);
      });
      // Initial unscramble once
      applyDecryptedText(el, el.getAttribute('data-tech-text') || el.textContent, 800);
    });
  }

  // ==========================================
  // 5. REACT BITS — PILL NAV GLIDE
  // ==========================================
  function initPillNav() {
    const pillNav = document.getElementById('midnight-pill-nav');
    if (pillNav) {
      const glider = document.getElementById('pill-nav-glider');
      const track = pillNav.querySelector('.pill-nav__track');
      const slots = pillNav.querySelectorAll('.pill-nav__slot');

      function moveGlider(el) {
        if (!glider || !track || !el) {
          if (glider) glider.style.opacity = '0';
          return;
        }
        const trackRect = track.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        if (elRect.width > 0) {
          glider.style.opacity = '1';
          glider.style.width = `${elRect.width}px`;
          glider.style.transform = `translateX(${elRect.left - trackRect.left}px)`;
        }
      }

      slots.forEach((slot) => {
        slot.addEventListener('pointerenter', () => {
          moveGlider(slot);
        });
      });

      track.addEventListener('pointerleave', () => {
        const activeSlot = pillNav.querySelector('.pill-nav__item.active')?.closest('.pill-nav__slot');
        if (activeSlot) {
          moveGlider(activeSlot);
        } else if (glider) {
          glider.style.opacity = '0';
        }
      });

      setTimeout(() => {
        const activeSlot = pillNav.querySelector('.pill-nav__item.active')?.closest('.pill-nav__slot');
        if (activeSlot) moveGlider(activeSlot);
      }, 100);

      window.addEventListener('resize', () => {
        const activeSlot = pillNav.querySelector('.pill-nav__item.active')?.closest('.pill-nav__slot');
        if (activeSlot) moveGlider(activeSlot);
      }, { passive: true });
    }

    const navGroup = document.getElementById('taskbar-nav-group');
    const indicator = document.getElementById('taskbar-active-indicator');
    if (navGroup && indicator) {
      function moveIndicatorTo(target) {
        if (!target) {
          indicator.style.opacity = '0';
          return;
        }
        const groupRect = navGroup.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const left = targetRect.left - groupRect.left;
        indicator.style.opacity = '1';
        indicator.style.width = `${targetRect.width}px`;
        indicator.style.transform = `translateX(${left}px)`;
      }

      navGroup.addEventListener('pointerover', (e) => {
        const item = e.target.closest('.taskbar-nav-item');
        if (item) moveIndicatorTo(item);
      });

      navGroup.addEventListener('pointerleave', () => {
        const active = navGroup.querySelector('.taskbar-nav-item.active');
        moveIndicatorTo(active);
      });

      window.addEventListener('resize', () => {
        const active = navGroup.querySelector('.taskbar-nav-item.active');
        moveIndicatorTo(active);
      }, { passive: true });
    }
  }

  // ==========================================
  // 6. REACT BITS — HOLD BUTTON
  // ==========================================
  function initHoldButtons() {
    document.querySelectorAll('.hold-button').forEach((btn) => {
      if (btn.dataset.holdInit) return;
      btn.dataset.holdInit = 'true';

      let holdTimeout = null;
      let holdProgress = 0;
      let animFrame = null;
      const holdDuration = parseInt(btn.dataset.holdDuration || '1500', 10);
      const progressBar = btn.querySelector('.hold-progress') || document.createElement('div');
      if (!btn.querySelector('.hold-progress')) {
        progressBar.className = 'hold-progress';
        btn.appendChild(progressBar);
      }

      function startHold(e) {
        e.preventDefault();
        btn.classList.add('holding');
        const startTime = performance.now();

        function step(now) {
          const elapsed = now - startTime;
          holdProgress = Math.min(1, elapsed / holdDuration);
          progressBar.style.width = `${holdProgress * 100}%`;

          if (holdProgress < 1) {
            animFrame = requestAnimationFrame(step);
          } else {
            // Completed!
            btn.classList.remove('holding');
            btn.classList.add('hold-success');
            setTimeout(() => btn.classList.remove('hold-success'), 1200);

            const callbackName = btn.dataset.onHoldComplete;
            if (callbackName && typeof window[callbackName] === 'function') {
              window[callbackName]();
            } else if (btn.getAttribute('data-action') === 'erase-history') {
              if (window.settingsPage?.eraseHistory) window.settingsPage.eraseHistory();
            }
          }
        }
        animFrame = requestAnimationFrame(step);
      }

      function cancelHold() {
        btn.classList.remove('holding');
        if (animFrame) cancelAnimationFrame(animFrame);
        holdProgress = 0;
        progressBar.style.width = '0%';
      }

      btn.addEventListener('pointerdown', startHold);
      btn.addEventListener('pointerup', cancelHold);
      btn.addEventListener('pointerleave', cancelHold);
      btn.addEventListener('pointercancel', cancelHold);
    });
  }

  // ==========================================
  // 7. REACT BITS — PULSE HEART ("Like Midnight")
  // ==========================================
  function initPulseHeart() {
    const heartBtns = document.querySelectorAll('.pulse-heart-btn');
    heartBtns.forEach((btn) => {
      let likes = parseInt(localStorage.getItem('midnight_likes_count') || '142', 10);
      const countEl = btn.querySelector('.pulse-heart-count');
      if (countEl) countEl.textContent = likes.toLocaleString();

      btn.addEventListener('click', (e) => {
        likes++;
        localStorage.setItem('midnight_likes_count', likes);
        if (countEl) countEl.textContent = likes.toLocaleString();

        btn.classList.add('beating');
        setTimeout(() => btn.classList.remove('beating'), 600);

        // Spawn floating mini hearts
        const rect = btn.getBoundingClientRect();
        for (let i = 0; i < 6; i++) {
          const heart = document.createElement('div');
          heart.className = 'floating-mini-heart';
          heart.textContent = '❤️';
          heart.style.left = `${rect.left + rect.width / 2 + (Math.random() - 0.5) * 30}px`;
          heart.style.top = `${rect.top}px`;
          document.body.appendChild(heart);
          setTimeout(() => heart.remove(), 1000);
        }

        if (window.app?.showToast) {
          window.app.showToast('Thanks for loving Midnight! ❤️');
        }
      });
    });
  }

  // ==========================================
  // 8. REACT BITS — STACK & DEPTH CAROUSEL
  // ==========================================
  function initStacks() {
    const stackContainers = document.querySelectorAll('.rb-stack-container');
    stackContainers.forEach((container) => {
      const cards = Array.from(container.querySelectorAll('.rb-stack-card'));
      if (!cards.length) return;

      let currentIndex = 0;
      function updateStack() {
        cards.forEach((card, idx) => {
          const depth = (idx - currentIndex + cards.length) % cards.length;
          card.style.zIndex = `${cards.length - depth}`;
          if (depth === 0) {
            card.style.transform = 'translate3d(0, 0, 0) scale(1) rotate(0deg)';
            card.style.opacity = '1';
            card.style.pointerEvents = 'auto';
          } else if (depth <= 3) {
            const yOffset = depth * 10;
            const xOffset = depth * 8;
            const rot = depth * 3.5;
            const scale = 1 - depth * 0.06;
            card.style.transform = `translate3d(${xOffset}px, ${yOffset}px, 0) scale(${scale}) rotate(${rot}deg)`;
            card.style.opacity = `${1 - depth * 0.2}`;
            card.style.pointerEvents = 'none';
          } else {
            card.style.transform = 'translate3d(0, 30px, 0) scale(0.8) rotate(0deg)';
            card.style.opacity = '0';
            card.style.pointerEvents = 'none';
          }
        });
      }

      container.addEventListener('click', () => {
        currentIndex = (currentIndex + 1) % cards.length;
        updateStack();
      });

      updateStack();
    });
  }

  // ==========================================
  // 9. REACT BITS — SQUISH SWITCH PHYSICS
  // ==========================================
  function initSquishSwitches() {
    document.querySelectorAll('.modern-toggle').forEach((toggle) => {
      toggle.addEventListener('pointerdown', () => {
        toggle.classList.add('squished');
      });
      const unsquish = () => toggle.classList.remove('squished');
      window.addEventListener('pointerup', unsquish);
      window.addEventListener('pointercancel', unsquish);
    });
  }

  // ==========================================
  // 10. REACT BITS — VOICE PILL ANIMATOR
  // ==========================================
  function initVoicePills() {
    document.querySelectorAll('.voice-pill').forEach((pill) => {
      const bars = pill.querySelectorAll('.voice-bar');
      if (!bars.length) {
        for (let i = 0; i < 4; i++) {
          const b = document.createElement('span');
          b.className = 'voice-bar';
          pill.appendChild(b);
        }
      }
    });
  }

  // ==========================================
  // 11. REACT BITS — TECH TEXT CANVAS ENGINE (https://reactbits.dev/text-animations/tech-text)
  // ==========================================
  class TechTextRenderer {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.text = options.text || canvas.dataset.text || 'Midnight';
      this.fontWeight = options.fontWeight || 600;
      this.fontSize = options.fontSize || 48;
      this.fontFamily = options.fontFamily || '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      this.color = options.color || '#ffffff';
      this.accentColor = options.accentColor || '#38bdf8';
      this.reveal = options.reveal || 'letter'; // 'area' | 'letter' | 'off'
      this.reach = options.reach || 160;
      this.dashLength = options.dashLength || 4;
      this.dashGap = options.dashGap || 2;
      this.specks = options.specks || 12;
      this.clickKick = options.clickKick !== false;
      this.guides = Boolean(options.guides);

      this.pointer = { x: -9999, y: -9999, active: false };
      this.kickOffset = { x: 0, y: 0 };
      this.kickDecay = 0.9;
      this.speckParticles = [];
      this.animId = null;

      this.init();
    }

    init() {
      this.resize();
      this.initSpecks();
      this.bindEvents();
      this.render();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = rect.width || 320;
      this.height = rect.height || 80;
      this.canvas.width = this.width * dpr;
      this.canvas.height = this.height * dpr;
      this.ctx.scale(dpr, dpr);
    }

    initSpecks() {
      this.speckParticles = [];
      for (let i = 0; i < this.specks; i++) {
        this.speckParticles.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          vx: (Math.random() - 0.5) * 0.4,
          vy: (Math.random() - 0.5) * 0.4,
          size: 1 + Math.random() * 1.5,
          alpha: 0.2 + Math.random() * 0.6
        });
      }
    }

    bindEvents() {
      this.canvas.addEventListener('pointermove', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.pointer.x = e.clientX - rect.left;
        this.pointer.y = e.clientY - rect.top;
        this.pointer.active = true;
      });

      this.canvas.addEventListener('pointerleave', () => {
        this.pointer.active = false;
        this.pointer.x = -9999;
        this.pointer.y = -9999;
      });

      if (this.clickKick) {
        this.canvas.addEventListener('pointerdown', (e) => {
          this.kickOffset.x = (Math.random() - 0.5) * 12;
          this.kickOffset.y = (Math.random() - 0.5) * 8;
        });
      }

      window.addEventListener('resize', () => this.resize(), { passive: true });
    }

    render() {
      this.ctx.clearRect(0, 0, this.width, this.height);

      // Dampen kick
      this.kickOffset.x *= this.kickDecay;
      this.kickOffset.y *= this.kickDecay;

      // Update and render floating tech specks
      this.ctx.fillStyle = this.accentColor;
      for (const sp of this.speckParticles) {
        sp.x += sp.vx;
        sp.y += sp.vy;
        if (sp.x < 0) sp.x = this.width;
        if (sp.x > this.width) sp.x = 0;
        if (sp.y < 0) sp.y = this.height;
        if (sp.y > this.height) sp.y = 0;

        this.ctx.save();
        this.ctx.globalAlpha = sp.alpha * 0.6;
        this.ctx.fillRect(sp.x, sp.y, sp.size, sp.size);
        this.ctx.restore();
      }

      // Font setup
      this.ctx.font = `${this.fontWeight} ${this.fontSize}px ${this.fontFamily}`;
      this.ctx.textBaseline = 'middle';
      const textMetrics = this.ctx.measureText(this.text);
      const startX = Math.max(10, (this.width - textMetrics.width) / 2) + this.kickOffset.x;
      const startY = this.height / 2 + this.kickOffset.y;

      let currentX = startX;
      for (let i = 0; i < this.text.length; i++) {
        const char = this.text[i];
        const charWidth = this.ctx.measureText(char).width;
        const charCenterX = currentX + charWidth / 2;
        const charCenterY = startY;

        const dist = Math.hypot(charCenterX - this.pointer.x, charCenterY - this.pointer.y);
        const isRevealed = this.reveal !== 'off' && this.pointer.active && dist < this.reach;

        if (isRevealed) {
          // Render as vector outline with dashes
          this.ctx.save();
          this.ctx.strokeStyle = this.accentColor;
          this.ctx.lineWidth = 1.2;
          this.ctx.setLineDash([this.dashLength, this.dashGap]);
          this.ctx.strokeText(char, currentX, startY);

          // Subtle glowing shadow
          this.ctx.shadowColor = this.accentColor;
          this.ctx.shadowBlur = 8;
          this.ctx.strokeText(char, currentX, startY);
          this.ctx.restore();
        } else {
          // Solid fill
          this.ctx.fillStyle = this.color;
          this.ctx.fillText(char, currentX, startY);
        }

        currentX += charWidth;
      }

      this.animId = requestAnimationFrame(() => this.render());
    }

    destroy() {
      if (this.animId) cancelAnimationFrame(this.animId);
    }
  }

  function initTechTextCanvases() {
    document.querySelectorAll('canvas.tech-text-canvas, [data-tech-canvas]').forEach((c) => {
      if (c.dataset.techTextInit) return;
      c.dataset.techTextInit = 'true';
      new TechTextRenderer(c, {
        text: c.dataset.text || 'Midnight',
        fontSize: parseInt(c.dataset.fontSize || '48', 10),
        fontWeight: parseInt(c.dataset.fontWeight || '600', 10),
        accentColor: c.dataset.accentColor || '#38bdf8'
      });
    });
  }

  // ==========================================
  // 12. REACT BITS — CIRCULAR CAROUSEL, SHREDDER & BRANCHED MENU
  // ==========================================
  function initMicroComponents() {
    // Shredder: text reveal on hover with shred line animation
    document.querySelectorAll('.rb-shredder').forEach((el) => {
      el.addEventListener('mouseenter', () => {
        el.classList.add('shredding');
        setTimeout(() => el.classList.remove('shredding'), 700);
      });
    });

    // Branched Menu: toggle dropdown branches smoothly
    document.querySelectorAll('.rb-branched-menu-trigger').forEach((btn) => {
      btn.addEventListener('click', () => {
        const menu = btn.closest('.rb-branched-menu');
        if (menu) menu.classList.toggle('open');
      });
    });

    // Code Slots: auto roll slot characters on hover
    document.querySelectorAll('.rb-code-slots').forEach((slot) => {
      slot.addEventListener('mouseenter', () => {
        const chars = slot.querySelectorAll('.code-slot-char');
        chars.forEach((c, idx) => {
          setTimeout(() => {
            c.style.transform = `translateY(-${Math.floor(Math.random() * 4) * 24}px)`;
          }, idx * 60);
        });
      });
    });

    // Jelly Radio: tactile spring radio switches
    document.querySelectorAll('.rb-jelly-radio input[type="radio"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        const wrap = radio.closest('.rb-jelly-radio');
        if (wrap) {
          wrap.classList.add('bouncing');
          setTimeout(() => wrap.classList.remove('bouncing'), 400);
        }
      });
    });
  }

  // ==========================================
  // BOOTSTRAP ALL REACT BITS
  // ==========================================
  function initAll() {
    initSpotlightCards();
    initBlobCursor();
    initClickSpark();
    initTechText();
    initTechTextCanvases();
    initPillNav();
    initHoldButtons();
    initPulseHeart();
    initStacks();
    initSquishSwitches();
    initVoicePills();
    initMicroComponents();
    initParallaxTilt();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }

  window.ReactBits = {
    initAll,
    initSpotlightCards,
    initBlobCursor,
    initClickSpark,
    initTechText,
    initTechTextCanvases,
    TechTextRenderer,
    applyDecryptedText,
    initPillNav,
    initHoldButtons,
    initPulseHeart,
    initStacks,
    initSquishSwitches,
    initVoicePills,
    initMicroComponents,
    initParallaxTilt
  };
})();


  // ==========================================
  // REACT BITS — TILTED CARD (Parallax 3D Tilt)
  // ==========================================
  function initParallaxTilt() {
    const selector = '.game-card-tile, .truffled-tile, .app-tile, .game-tile, .tool-tile, .spotlight-card, .home-search-bar, .truffled-search-bar, .home-shell, .settings-group-card, .settings-box';

    const applyTilt = (card) => {
      if (card.dataset.tiltInit) return;
      card.dataset.tiltInit = '1';

      let rect = null;
      let rafId = null;
      let targetX = 0;
      let targetY = 0;
      let currentX = 0;
      let currentY = 0;
      let isHovered = false;

      const maxTilt = 10; // degrees

      const updateMotion = () => {
        if (!isHovered && Math.abs(currentX) < 0.05 && Math.abs(currentY) < 0.05) {
          card.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px) scale3d(1, 1, 1)';
          rafId = null;
          return;
        }

        currentX += (targetX - currentX) * 0.15;
        currentY += (targetY - currentY) * 0.15;

        const rotX = (-currentY * maxTilt).toFixed(2);
        const rotY = (currentX * maxTilt).toFixed(2);
        const translateY = isHovered ? -5 : 0;
        const scale = isHovered ? 1.03 : 1;

        card.style.transform = `perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg) translateY(${translateY}px) scale3d(${scale}, ${scale}, ${scale})`;

        rafId = requestAnimationFrame(updateMotion);
      };

      card.addEventListener('mouseenter', (e) => {
        rect = card.getBoundingClientRect();
        isHovered = true;
        card.style.transformStyle = 'preserve-3d';
        card.style.willChange = 'transform';
        if (!rafId) rafId = requestAnimationFrame(updateMotion);
      }, { passive: true });

      card.addEventListener('mousemove', (e) => {
        if (!rect) rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        targetX = (px - 0.5) * 2;
        targetY = (py - 0.5) * 2;

        card.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
        card.style.setProperty('--glare-opacity', '0.25');

        if (!rafId) rafId = requestAnimationFrame(updateMotion);
      }, { passive: true });

      card.addEventListener('mouseleave', () => {
        isHovered = false;
        targetX = 0;
        targetY = 0;
        rect = null;
        card.style.setProperty('--glare-opacity', '0');
        if (!rafId) rafId = requestAnimationFrame(updateMotion);
      }, { passive: true });
    };

    document.querySelectorAll(selector).forEach(applyTilt);

    // Watch for dynamically added cards
    const observer = new MutationObserver(() => {
      document.querySelectorAll(selector).forEach(applyTilt);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
