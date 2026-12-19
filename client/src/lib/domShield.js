import { GLYPH_MAP } from './glyphMap';

// The AGlyph fonts ship an alias for every glyph in GLYPH_MAP: the private-use
// codepoint renders pixel-identically to the plain character, while the DOM
// text node (and therefore the DevTools inspector) holds the PUA codepoint.
const ENC = new Map();
const DEC = new Map();
for (const [char, glyph] of Object.entries(GLYPH_MAP)) {
  if (!glyph) continue;
  ENC.set(char, glyph);
  if (!DEC.has(glyph)) DEC.set(glyph, char);
}

export function encodeText(str) {
  let out = '';
  let changed = false;
  for (const ch of str) {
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
  for (const ch of str) {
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
  const stored = originals.get(node);
  if (cur === stored) return;
  const enc = encodeText(cur);
  if (enc !== cur) {
    originals.set(node, cur);
    node.nodeValue = enc;
  } else if (stored) {
    originals.delete(node);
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
    if (orig !== undefined && n.nodeValue !== orig) {
      originals.delete(n);
      n.nodeValue = orig;
    } else {
      const dec = decodeText(n.nodeValue || '');
      if (dec !== n.nodeValue) n.nodeValue = dec;
    }
  }
  originals.clear?.();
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
