import { api } from './api';

export function getCommunityClientId() {
  try {
    let cid = localStorage.getItem('async_live_cid');
    if (!cid) {
      cid = 'cid_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem('async_live_cid', cid);
    }
    return cid;
  } catch {
    return 'cid_guest';
  }
}

export function getCommunityUserName() {
  try {
    const saved = String(localStorage.getItem('async_visitor_name') || '').trim();
    if (saved) return saved;
  } catch {}
  return 'Guest';
}

export function awardXp(action) {
  const clientId = getCommunityClientId();
  const name = getCommunityUserName();
  api('/api/community/xp', {
    method: 'POST',
    body: { clientId, name, action }
  })
    .then(d => {
      if (d?.profile) {
        window.dispatchEvent(new CustomEvent('async-xp-updated', { detail: d.profile }));
      }
    })
    .catch(() => {});
}

export function isSfxEnabled() {
  try {
    return localStorage.getItem('async_sfx_enabled') === '1';
  } catch {
    return false;
  }
}

export function setSfxEnabled(on) {
  try {
    localStorage.setItem('async_sfx_enabled', on ? '1' : '0');
  } catch {}
}

export function playUiSfx(kind = 'click') {
  if (!isSfxEnabled()) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'win' ? 'triangle' : 'sine';
    const startFreq = kind === 'win' ? 520 : kind === 'pop' ? 680 : 420;
    const endFreq = kind === 'win' ? 880 : kind === 'pop' ? 840 : 510;
    osc.frequency.setValueAtTime(startFreq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {}
}

export function applyCustomThemePreset(preset) {
  if (!preset?.accent) return;
  const root = document.documentElement;
  root.style.setProperty('--brand', preset.accent);
  if (preset.bgTop && preset.bgBottom) {
    root.dataset.customTheme = '1';
    window.dispatchEvent(new CustomEvent('async-custom-theme', { detail: preset }));
  }
  try {
    localStorage.setItem('async_custom_theme', JSON.stringify(preset));
  } catch {}
}

export function clearCustomThemePreset() {
  const root = document.documentElement;
  root.style.removeProperty('--brand');
  delete root.dataset.customTheme;
  try { localStorage.removeItem('async_custom_theme'); } catch {}
  window.dispatchEvent(new CustomEvent('async-custom-theme', { detail: null }));
}

export function getSavedCustomTheme() {
  try {
    const raw = localStorage.getItem('async_custom_theme');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function playSoundboardSfx(sound = 'ding') {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (sound === 'airhorn') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.4);
    } else if (sound === 'wow') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(760, ctx.currentTime + 0.16);
      osc.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.32);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.34);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.35);
    } else if (sound === 'clap') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.11, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.12);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.3);
    }
  } catch {}
}

export function saveResumeItem(kind, item) {
  try {
    const raw = localStorage.getItem('async_resume_state');
    const cur = raw ? JSON.parse(raw) : {};
    cur[kind] = { ...item, updatedAt: Date.now() };
    localStorage.setItem('async_resume_state', JSON.stringify(cur));
  } catch {}
}

export function getResumeItems() {
  try {
    const raw = localStorage.getItem('async_resume_state');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function cacheHubSnapshot(key, data) {
  try {
    localStorage.setItem(`async_cache_${key}`, JSON.stringify({ data, at: Date.now() }));
  } catch {}
}

export function loadHubSnapshot(key) {
  try {
    const raw = localStorage.getItem(`async_cache_${key}`);
    return raw ? JSON.parse(raw)?.data || null : null;
  } catch {
    return null;
  }
}
