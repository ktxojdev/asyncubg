const RH_SERVER = 'https://rammerhead-production-aa71d494.up.railway.app';

let initPromise = null;
let bareMuxConn = null;
let scramjetCtrl = null;
let bareProbePromise = null;

function toBase64Url(str) {
  try {
    const bytes = new TextEncoder().encode(String(str));
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return encodeURIComponent(String(str));
  }
}

export function encodeVanillaPxy(rawUrl, { vpn = false, region = 'auto' } = {}) {
  const token = toBase64Url(rawUrl);
  const qs = vpn ? `&vpn=1&region=${encodeURIComponent(region || 'auto')}` : '';
  return `/v?u=${token}${qs}`;
}

async function checkBareServer() {
  if (!bareProbePromise) {
    bareProbePromise = fetch('/net/transport/', { cache: 'no-store' })
      .then(r => {
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        return r.ok && ct.includes('json');
      })
      .catch(() => false);
  }
  const ok = await bareProbePromise;
  if (!ok) bareProbePromise = null;
  return ok;
}

async function repairScramjetIDB() {
  if (!('indexedDB' in window)) return;
  try {
    const needReset = await new Promise((resolve) => {
      const req = indexedDB.open('$scramjet');
      req.onupgradeneeded = () => req.transaction?.abort?.();
      req.onsuccess = () => {
        const db = req.result;
        const ok = db.objectStoreNames.contains('config');
        db.close();
        resolve(!ok);
      };
      req.onerror = () => resolve(false);
    });
    if (needReset) {
      await new Promise((resolve) => {
        const del = indexedDB.deleteDatabase('$scramjet');
        del.onsuccess = () => resolve();
        del.onerror = () => resolve();
        del.onblocked = () => resolve();
      });
    }
  } catch {}
}

export async function ensureScramjetReady() {
  if (!initPromise) {
    initPromise = (async () => {
      if ('serviceWorker' in navigator) {
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map(r => {
            const s = r.active?.scriptURL || r.installing?.scriptURL || r.waiting?.scriptURL || '';
            if (s && !s.endsWith('/net/sw.js')) return r.unregister();
          }));
        } catch {}
        const reg = await navigator.serviceWorker.register('/net/sw.js', { scope: '/' });
        try { await reg.update(); } catch {}
        if (!reg.active) {
          await new Promise(resolve => {
            const sw = reg.installing || reg.waiting;
            if (!sw) return resolve();
            sw.addEventListener('statechange', () => { if (sw.state === 'activated') resolve(); });
            setTimeout(resolve, 2500);
          });
        }
        try { await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 2500))]); } catch {}
        if (!navigator.serviceWorker.controller) {
          await new Promise(resolve => {
            const onCtrl = () => { navigator.serviceWorker.removeEventListener('controllerchange', onCtrl); resolve(); };
            navigator.serviceWorker.addEventListener('controllerchange', onCtrl);
            setTimeout(() => { navigator.serviceWorker.removeEventListener('controllerchange', onCtrl); resolve(); }, 2200);
          });
        }
      }

      if (!bareMuxConn && typeof window.BareMux !== 'undefined') {
        bareMuxConn = new window.BareMux.BareMuxConnection('/net/bm.worker.js');
        await bareMuxConn.setTransport('/net/bm.mod.mjs', [window.location.origin + '/net/transport/']);
      }

      if (!scramjetCtrl && typeof window.$scramjetLoadController === 'function') {
        await repairScramjetIDB();
        const { ScramjetController } = window.$scramjetLoadController();
        scramjetCtrl = new ScramjetController({
          prefix: '/cdn/s/',
          files: { wasm: '/net/s.wasm', all: '/net/s.all.js', sync: '/net/s.sync.js' }
        });
        await scramjetCtrl.init();
      }
    })().catch(err => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function encodeWithEngine(rawUrl, engine = 'vanilla', opts = {}) {
  if (engine === 'vanilla') {
    return encodeVanillaPxy(rawUrl, opts);
  }

  if (engine === 'rammerhead') {
    let sid = '';
    try { sid = sessionStorage.getItem('async_rh_sid') || ''; } catch {}
    if (!sid) {
      const r = await fetch(`/api/net/session?server=${encodeURIComponent(RH_SERVER)}`);
      const d = await r.json().catch(() => ({}));
      sid = (d.sid || '').trim();
      if (!sid) throw new Error(d.error || 'Could not start Rammerhead session');
      try { sessionStorage.setItem('async_rh_sid', sid); } catch {}
    }
    return `${RH_SERVER}/${sid}/${rawUrl}`;
  }

  const bareOk = await checkBareServer();
  if (bareOk) {
    await ensureScramjetReady();
    if (navigator.serviceWorker?.controller && scramjetCtrl && typeof scramjetCtrl.encodeUrl === 'function') {
      return scramjetCtrl.encodeUrl(rawUrl);
    }
  }
  return encodeVanillaPxy(rawUrl, opts);
}
