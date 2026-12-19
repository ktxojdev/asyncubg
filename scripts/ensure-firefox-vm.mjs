#!/usr/bin/env node
// Ensures the Firefox-in-WASM VM engine files are available locally.
//
// The VM page is a prebuilt redistribution of HeyPuter/firefox-wasm v0.0.1
// "chrome-demo". The small files (index.html, JS/CSS bundle, logo, NOTICE,
// LICENSE) live in the repo at public/firefox-vm/. The two big engine binaries
// (gecko.wasm.zst ~33 MB, chrome-assets.tar.zst ~18 MB) are NOT stored in the
// workspace: they are downloaded once into a cache outside the project
// (~/.cache/freecode-deps/firefox-vm/dist/) and server.js serves them from
// there at /firefox-vm/* (public/firefox-vm/ is checked first).
//
//   node scripts/ensure-firefox-vm.mjs        # fetch into cache if missing
//   ASYNC_VM_FORCE=1 node scripts/ensure...   # re-download even if present
//
// Runs automatically before `npm start` (package.json "prestart").
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const CACHE = process.env.ASYNC_VM_CACHE_DIR
  || path.join(os.homedir(), '.cache', 'freecode-deps', 'firefox-vm');
const UNPACKED = path.join(CACHE, 'dist');

const RELEASE = 'https://github.com/HeyPuter/firefox-wasm/releases/download/v0.0.1';
const ARCHIVE_NAME = 'chrome-demo-v0.0.1.tar.gz';
const ARCHIVE = path.join(CACHE, ARCHIVE_NAME);
const NEEDED = ['gecko.wasm.zst', 'chrome-assets.tar.zst'];

const exists = (p) => { try { return fs.statSync(p).size > 0; } catch { return false; } };

// Stream to disk instead of buffering the ~55 MB archive in RAM: the small $5 VM has only
// 512 MB and the old arrayBuffer() download got OOM-killed.
async function download(url, file) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const tmp = `${file}.part`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp));
  fs.renameSync(tmp, file);
}

async function main() {
  const force = process.env.ASYNC_VM_FORCE === '1';
  const missing = NEEDED.filter(f => force || !exists(path.join(UNPACKED, f)));
  if (!missing.length) return;

  fs.mkdirSync(CACHE, { recursive: true });
  if (force || !exists(ARCHIVE)) {
    console.log(`[firefox-vm] downloading ${ARCHIVE_NAME} (~55 MB, one time) ...`);
    await download(`${RELEASE}/${ARCHIVE_NAME}`, ARCHIVE);
  }
  const tmp = path.join(CACHE, `extract-${process.pid}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  execFileSync('tar', ['-xzf', ARCHIVE, '-C', tmp, 'dist'], { stdio: 'inherit' });
  fs.mkdirSync(UNPACKED, { recursive: true });
  for (const f of fs.readdirSync(path.join(tmp, 'dist'))) {
    const src = path.join(tmp, 'dist', f);
    const dst = path.join(UNPACKED, f);
    fs.rmSync(dst, { recursive: true, force: true });
    fs.cpSync(src, dst, { recursive: true });
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`[firefox-vm] engine files ready in ${UNPACKED}`);
}

main().catch((err) => {
  console.error(`[firefox-vm] could not prepare the VM files: ${err.message}`);
  console.error('[firefox-vm] The VMs page needs these files (download comes from GitHub releases). Check internet access and run: npm run vm:fetch');
  process.exitCode = 1;
});
