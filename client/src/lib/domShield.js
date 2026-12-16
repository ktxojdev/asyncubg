const BASE = 0xA000;
const RANGE = 94;
const MULT = 37;
const SHIFT = 13;

// Precompute forward & reverse lookup tables for printable ASCII 0x21..0x7E
const ENC = new Map();
const DEC = new Map();
for (let i = 0; i < RANGE; i++) {
  const ascii = String.fromCharCode(0x21 + i);
  const gib = String.fromCharCode(BASE + ((i * MULT + SHIFT) % RANGE));
  ENC.set(ascii, gib);
  DEC.set(gib, ascii);
}

export function encodeText(str) {
  let out = '';
  let changed = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const mapped = ENC.get(ch);
    if (mapped) {
      out += mapped;
      changed = true;
    } else {
      out += ch;
    }
  }
  return changed ? out : str;
}

export function decodeText(str) {
  let out = '';
  let changed = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const mapped = DEC.get(ch);
    if (mapped) {
      out += mapped;
      changed = true;
    } else {
      out += ch;
    }
  }
  return changed ? out : str;
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'INPUT', 'TEXTAREA', 'CODE', 'PRE', 'OPTION', 'SELECT', 'NOSCRIPT', 'TITLE', 'KBD']);

function shouldSkip(node) {
  let el = node.parentElement;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.dataset && el.dataset.noShield === '1') return true;
    el = el.parentElement;
  }
  return false;
}

let observer = null;
const originals = new WeakMap();

function processTextNode(node) {
  if (!node || node.nodeType !== 3 || !node.nodeValue) return;
  if (shouldSkip(node)) return;
  const cur = node.nodeValue;
  const enc = encodeText(cur);
  if (enc !== cur) {
    originals.set(node, decodeText(enc));
    node.nodeValue = enc;
  }
}

function walkAndEncode(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    processTextNode(n);
  }
}

function walkAndRestore(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    const orig = originals.get(n);
    if (orig && n.nodeValue !== orig) {
      n.nodeValue = orig;
    } else {
      const dec = decodeText(n.nodeValue || '');
      if (dec !== n.nodeValue) n.nodeValue = dec;
    }
  }
}

let copyHooked = false;

export function setDomShieldEnabled(enabled) {
  const root = document.getElementById('root');
  if (!root) return;

  if (!copyHooked) {
    copyHooked = true;
    window.addEventListener('copy', (e) => {
      const sel = window.getSelection()?.toString();
      if (sel && e.clipboardData) {
        const decoded = decodeText(sel);
        if (decoded !== sel) {
          e.preventDefault();
          e.clipboardData.setData('text/plain', decoded);
        }
      }
    });
  }

  if (observer) {
    observer.disconnect();
    observer = null;
  }

  if (!enabled) {
    document.documentElement.removeAttribute('data-shield');
    walkAndRestore(root);
    return;
  }

  document.documentElement.setAttribute('data-shield', '1');
  walkAndEncode(root);

  observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') {
        processTextNode(m.target);
      } else if (m.type === 'childList') {
        m.addedNodes.forEach(node => {
          if (node.nodeType === 3) processTextNode(node);
          else if (node.nodeType === 1) walkAndEncode(node);
        });
      }
    }
  });

  observer.observe(root, { childList: true, subtree: true, characterData: true });
}
