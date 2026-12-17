export const TOKEN_KEY = 'async_auth_token';
export const ADMIN_TOKEN_KEY = 'async_admin_token';

export function getAdminToken() {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAdminToken(token) {
  try {
    if (token) localStorage.setItem(ADMIN_TOKEN_KEY, String(token));
    else localStorage.removeItem(ADMIN_TOKEN_KEY);
    window.dispatchEvent(new CustomEvent('async-admin-state'));
  } catch {}
}

export const CLOAK_PRESETS = {
  khan: {
    id: 'khan',
    label: 'Khan Academy',
    title: 'Khan Academy | Free Online Courses, Lessons & Practice',
    icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath d='M16 1L3 8.5v15L16 31l13-7.5v-15L16 1z' fill='%2314bf96'/%3E%3Cpath d='M16 9.5a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2zm-6.5 6.4c3.6 0 6.1 2.2 6.5 5.4v2.7h-.4c-4.4 0-7.6-3.1-7.6-7.6v-.5h1.5zm13 0h1.5v.5c0 4.5-3.2 7.6-7.6 7.6H16v-2.7c.4-3.2 2.9-5.4 6.5-5.4z' fill='%23fff'/%3E%3C/svg%3E"
  },
  classroom: {
    id: 'classroom',
    label: 'Google Classroom',
    title: 'Home - Classroom',
    icon: 'https://ssl.gstatic.com/classroom/favicon.png'
  },
  drive: {
    id: 'drive',
    label: 'Google Drive',
    title: 'My Drive - Google Drive',
    icon: 'https://ssl.gstatic.com/images/branding/product/1x/drive_2020q4_32dp.png'
  },
  docs: {
    id: 'docs',
    label: 'Google Docs',
    title: 'Untitled document - Google Docs',
    icon: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico'
  },
  canvas: {
    id: 'canvas',
    label: 'Canvas',
    title: 'Dashboard',
    icon: 'https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico'
  },
  sheets: {
    id: 'sheets',
    label: 'Google Sheets',
    title: 'Untitled spreadsheet - Google Sheets',
    icon: 'https://ssl.gstatic.com/images/branding/product/1x/sheets_2020q4_32dp.png'
  }
};

export function applyTabCloak(cloakId) {
  const preset = CLOAK_PRESETS[cloakId] || CLOAK_PRESETS.khan;
  document.title = preset.title;
  const link = document.getElementById('cloak-icon');
  if (link) link.href = preset.icon;
  try { localStorage.setItem('async_tab_cloak', preset.id); } catch {}
}

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || localStorage.getItem('async_chat_token') || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem('async_chat_token', token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem('async_chat_token');
    }
  } catch {}
}

export async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getAuthToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  const adminToken = getAdminToken();
  if (adminToken && !headers['X-Async-Admin']) {
    headers['X-Async-Admin'] = adminToken;
  }
  try {
    let cid = localStorage.getItem('async_live_cid') || '';
    if (!cid) {
      cid = 'cid_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem('async_live_cid', cid);
    }
    if (cid && !headers['X-Async-Client-Id']) {
      headers['X-Async-Client-Id'] = cid;
    }
    const vName = localStorage.getItem('async_visitor_name') || '';
    if (vName && !headers['X-Async-Visitor-Name']) {
      headers['X-Async-Visitor-Name'] = encodeURIComponent(vName);
    }
  } catch {}
  if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, {
    ...options,
    headers,
    body: options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
      ? JSON.stringify(options.body)
      : options.body
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function openCloakedTab(url = window.location.href) {
  const win = window.open('about:blank', '_blank');
  if (!win) return false;
  const safe = String(url).replace(/"/g, '&quot;');
  win.document.write(`<!doctype html><html><head><title>Khan Academy</title><style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;overflow:hidden;background:#191919;}</style></head><body><iframe src="${safe}" allow="fullscreen;autoplay;gamepad;clipboard-read;clipboard-write"></iframe></body></html>`);
  win.document.close();
  return true;
}
