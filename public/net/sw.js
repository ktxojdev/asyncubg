/*global UVServiceWorker,$scramjetLoadWorker,indexedDB*/
importScripts('/net/u.bundle.js');
importScripts('/net/u.config.js');
importScripts('/net/u.worker.js');
importScripts('/net/s.all.js');

const uv = new UVServiceWorker();

const SCRAMJET_STORES = [
  'config',
  'cookies',
  'redirectTrackers',
  'referrerPolicies',
  'publicSuffixList'
];

const SCRAMJET_CONFIG = {
  prefix: '/cdn/s/',
  globals: {
    wrapfn: '$scramjet$wrap',
    wrappropertybase: '$scramjet__',
    wrappropertyfn: '$scramjet$prop',
    cleanrestfn: '$scramjet$clean',
    importfn: '$scramjet$import',
    rewritefn: '$scramjet$rewrite',
    metafn: '$scramjet$meta',
    setrealmfn: '$scramjet$setrealm',
    pushsourcemapfn: '$scramjet$pushsourcemap',
    trysetfn: '$scramjet$tryset',
    templocid: '$scramjet$temploc',
    tempunusedid: '$scramjet$tempunused'
  },
  files: {
    wasm: '/net/s.wasm',
    all: '/net/s.all.js',
    sync: '/net/s.sync.js'
  },
  flags: {
    serviceworkers: false,
    syncxhr: false,
    strictRewrites: true,
    rewriterLogs: false,
    captureErrors: true,
    cleanErrors: false,
    scramitize: false,
    sourcemaps: true,
    destructureRewrites: false,
    interceptDownloads: false,
    allowInvalidJs: true,
    allowFailedIntercepts: true
  },
  siteFlags: {},
  codec: {
    encode: '(e) => (e ? encodeURIComponent(e) : e)',
    decode: '(e) => (e ? decodeURIComponent(e) : e)'
  }
};

function openScramjetDbWithUpgrade(version) {
  return new Promise((resolve, reject) => {
    const req = version !== undefined ? indexedDB.open('$scramjet', version) : indexedDB.open('$scramjet');
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      for (const name of SCRAMJET_STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open $scramjet IDB'));
  });
}

function deleteScramjetDb() {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase('$scramjet');
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

async function ensureScramjetIDB() {
  let db = await openScramjetDbWithUpgrade();
  const hasAll = SCRAMJET_STORES.every((name) => db.objectStoreNames.contains(name));
  if (!hasAll) {
    db.close();
    await deleteScramjetDb();
    db = await openScramjetDbWithUpgrade(1);
  }
  await new Promise((resolve, reject) => {
    const tx = db.transaction('config', 'readwrite');
    tx.objectStore('config').put(SCRAMJET_CONFIG, 'config');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to write Scramjet config'));
    tx.onabort = () => reject(tx.error || new Error('Scramjet config tx aborted'));
  });
  db.close();
}

let scramjetReadyP = null;

async function getScramjet() {
  if (!scramjetReadyP) {
    scramjetReadyP = (async () => {
      await ensureScramjetIDB();
      const { ScramjetServiceWorker } = $scramjetLoadWorker();
      const sj = new ScramjetServiceWorker();
      sj.config = undefined;
      await sj.loadConfig();
      if (!sj.config) throw new Error('Scramjet config failed to load');
      return sj;
    })().catch((err) => {
      scramjetReadyP = null;
      throw err;
    });
  }
  return scramjetReadyP;
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.clients.claim();
    await getScramjet().catch(() => {});
  })());
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  const origin = location.origin;
  if (
    !url.startsWith(origin + '/cdn/u/') &&
    !url.startsWith(origin + '/cdn/s/') &&
    !url.startsWith(origin + '/net/s.wasm')
  ) {
    return;
  }
  event.respondWith((async () => {
    try {
      if (uv.route(event)) {
        return await uv.fetch(event);
      }
      const sj = await getScramjet();
      if (sj.route(event)) {
        return await sj.fetch(event);
      }
      return await fetch(event.request);
    } catch (err) {
      return new Response('Proxy worker error: ' + (err && err.message ? err.message : String(err)), {
        status: 502,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
