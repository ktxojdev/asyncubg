/**
 * Async Workspace Core Controller
 * Handles Navigation, Atmospheric Effects, Games Library, Apps Hub,
 * Top-Tab Glass Browser (UV/Scramjet/Rammerhead), Account Auth, Links & Settings.
 */
(function () {
  if (window.__asyncBooted) return;
  window.__asyncBooted = true;

  const STORAGE = {
    favs: 'async_game_favs',
    recent: 'async_recent_games',
    webRec: 'async_web_recent',
    engine: 'midnight_proxy_engine',
    cloak: 'async_tab_cloak',
    panicKey: 'midnight_panic_key',
    escapeUrl: 'midnight_redirect_url',
    fxMode: 'async_fx_mode',
    rain: 'async_rain_on',
    smooth: 'async_smooth_scroll',
    token: 'async_chat_token'
  };

  const RH_SERVER = 'https://rammerhead-production-aa71d494.up.railway.app';
  const WEBBLOX_URL = '/blox/';
  const WEBBLOX_WISP = 'wss://webblox-server-production.up.railway.app/wisp/';
  const DISCORD_INVITE = 'https://discord.gg/3EtMkSk77A';
  const KHAN_ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath d='M16 1L3 8.5v15L16 31l13-7.5v-15L16 1z' fill='%2314bf96'/%3E%3Cpath d='M16 9.5a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2zm-6.5 6.4c3.6 0 6.1 2.2 6.5 5.4v2.7h-.4c-4.4 0-7.6-3.1-7.6-7.6v-.5h1.5zm13 0h1.5v.5c0 4.5-3.2 7.6-7.6 7.6H16v-2.7c.4-3.2 2.9-5.4 6.5-5.4z' fill='%23fff'/%3E%3C/svg%3E";

  const CLOAKS = [
    { id: 'khan', name: 'Khan Academy', title: 'Khan Academy | Free Online Courses, Lessons & Practice', icon: KHAN_ICON },
    { id: 'classroom', name: 'Google Classroom', title: 'Home - Classroom', icon: 'https://ssl.gstatic.com/classroom/favicon.png' },
    { id: 'drive', name: 'Google Drive', title: 'My Drive - Google Drive', icon: 'https://ssl.gstatic.com/images/branding/product/1x/drive_2020q4_32dp.png' },
    { id: 'docs', name: 'Google Docs', title: 'Untitled document - Google Docs', icon: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico' },
    { id: 'slides', name: 'Google Slides', title: 'Untitled presentation - Google Slides', icon: 'https://ssl.gstatic.com/docs/presentations/images/favicon5.ico' },
    { id: 'canvas', name: 'Canvas', title: 'Dashboard', icon: 'https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico' },
    { id: 'sheets', name: 'Google Sheets', title: 'Untitled spreadsheet - Google Sheets', icon: 'https://ssl.gstatic.com/images/branding/product/1x/sheets_2020q4_32dp.png' }
  ];

  const ESCAPES = [
    { id: 'khan', name: 'Khan Academy', url: 'https://www.khanacademy.org', icon: KHAN_ICON },
    { id: 'classroom', name: 'Classroom', url: 'https://classroom.google.com', icon: 'https://ssl.gstatic.com/classroom/favicon.png' },
    { id: 'docs', name: 'Google Docs', url: 'https://docs.google.com', icon: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico' },
    { id: 'drive', name: 'Google Drive', url: 'https://drive.google.com', icon: 'https://ssl.gstatic.com/images/branding/product/1x/drive_2020q4_32dp.png' }
  ];

  const FILTER_PROFILES = [
    'GoGuardian', 'Securly', 'iBoss', 'Lightspeed',
    'Blocksi', 'Aristotle', 'Linewize', 'ContentKeeper'
  ];

  const APPS_LIST = [
    {
      name: 'YouTube', cat: 'Entertainment', desc: 'Videos, streams & subscriptions', url: 'https://www.youtube.com', tint: '255,68,68',
      svg: '<svg class="br" viewBox="0 0 24 24" fill="currentColor"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z"/></svg>'
    },
    {
      name: 'Discord', cat: 'Social', desc: 'Chat servers & voice rooms', url: 'https://discord.com/app', tint: '88,101,242',
      svg: '<svg class="br" viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.11 13.11 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.292a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127c-.6.35-1.22.645-1.873.892a.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z"/></svg>'
    },
    {
      name: 'Google', cat: 'Tools', desc: 'Open web search', url: 'https://www.google.com', tint: '66,133,244',
      svg: '<svg class="br" viewBox="0 0 24 24" fill="currentColor"><path d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"/></svg>'
    },
    {
      name: 'Spotify', cat: 'Music', desc: 'Playlists & albums', url: 'https://open.spotify.com', tint: '30,215,96',
      svg: '<svg class="br" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.59 14.42a.62.62 0 0 1-.86.21c-2.36-1.44-5.34-1.77-8.84-.97a.62.62 0 1 1-.28-1.22c3.84-.88 7.13-.5 9.77 1.12.29.18.39.57.21.86Zm1.22-2.73a.78.78 0 0 1-1.08.26c-2.7-1.66-6.82-2.14-10.01-1.17a.78.78 0 0 1-.46-1.5c3.65-1.11 8.19-.57 11.29 1.33.37.23.49.71.26 1.08Zm.11-2.84C14.68 8.92 9.33 8.75 6.24 9.69a.94.94 0 1 1-.55-1.8c3.55-1.08 9.46-.87 13.19 1.35a.94.94 0 0 1-.96 1.61Z"/></svg>'
    },
    {
      name: 'Instagram', cat: 'Social', desc: 'Reels, DMs & stories', url: 'https://www.instagram.com', tint: '236,72,153',
      svg: '<svg class="br" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>'
    },
    {
      name: 'TikTok', cat: 'Entertainment', desc: 'For You feed & clips', url: 'https://www.tiktok.com', tint: '37,244,238',
      svg: '<svg class="br" viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z"/></svg>'
    },
    {
      name: 'Twitch', cat: 'Entertainment', desc: 'Live gaming & streams', url: 'https://www.twitch.tv', tint: '168,85,247',
      svg: '<svg class="br" viewBox="0 0 24 24" fill="currentColor"><path d="M4.3 3 3 6.4v12.9h4.5V22l2.7-2.7h4.2L21 12.7V3H4.3Zm14.9 8.9-3 3h-4.5l-2.6 2.6v-2.6H5.7V4.8h13.5v7.1ZM16 7.5h-1.8v5.1H16V7.5Zm-4.9 0H9.3v5.1h1.8V7.5Z"/></svg>'
    },
    {
      name: 'GitHub', cat: 'Tools', desc: 'Repositories & code', url: 'https://github.com', tint: '226,232,240',
      svg: '<svg class="br" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.64-1.33-2.22-.25-4.55-1.11-4.55-4.95 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02A9.6 9.6 0 0 1 12 6.84c.85 0 1.7.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.85-2.34 4.7-4.57 4.94.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/></svg>'
    },
    {
      name: 'SoundCloud', cat: 'Music', desc: 'Independent tracks & mixes', url: 'https://soundcloud.com', tint: '255,119,0',
      svg: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'
    },
    {
      name: 'GeForce Now', cat: 'Cloud', desc: 'Cloud PC gaming in browser', url: 'https://play.geforcenow.com', tint: '118,185,0',
      svg: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>'
    },
    {
      name: 'Reddit', cat: 'Social', desc: 'Threads & communities', url: 'https://www.reddit.com', tint: '255,69,0',
      svg: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><circle cx="9.5" cy="12" r="1"/><circle cx="14.5" cy="12" r="1"/><path d="M9 16c1.5 1 4.5 1 6 0"/></svg>'
    },
    {
      name: 'Firefox Cloud VM', cat: 'Cloud', desc: 'Isolated container browser environment', url: '/firefox-vm/', tint: '255,149,0', external: true,
      svg: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>'
    }
  ];

  const PAL_ICONS = {
    web: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>',
    games: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><line x1="6" x2="10" y1="11" y2="11"/><line x1="8" x2="8" y1="9" y2="13"/><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59L2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3l-.698-7.409A4 4 0 0 0 17.32 5z"/></svg>',
    apps: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect width="7" height="7" x="3" y="3" rx="1.5"/><rect width="7" height="7" x="14" y="3" rx="1.5"/><rect width="7" height="7" x="14" y="14" rx="1.5"/><rect width="7" height="7" x="3" y="14" rx="1.5"/></svg>',
    ai: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>',
    chat: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>',
    links: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    dice: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect width="12" height="12" x="2" y="10" rx="2"/><path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"/></svg>',
    set: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
    user: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    discord: '<svg class="br" viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.11 13.11 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.292a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127c-.6.35-1.22.645-1.873.892a.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z"/></svg>'
  };

  const state = {
    view: 'home',
    games: [],
    providerGames: { gnmath: [], truffled: [], velara: [], wasmrip: [] },
    activeProvider: 'gnmath',
    favs: loadJson(STORAGE.favs, []),
    recent: loadJson(STORAGE.recent, []),
    webRecent: loadJson(STORAGE.webRec, []),
    libCat: 'All',
    libSort: 'pop',
    libQ: '',
    libLimit: 60,
    appCat: 'All',
    appQ: '',
    deckItems: [],
    deckIdx: 0,
    deckTimer: 0,
    deckFlip: false,
    playingGame: null,
    tabs: [],
    activeTabId: null,
    palItems: [],
    palIdx: 0,
    palOpen: false,
    spinRaf: 0,
    lgFilters: ['GoGuardian'],
    lgCount: 1,
    lgInit: false,
    rainOn: localStorage.getItem(STORAGE.rain) !== '0',
    smoothOn: localStorage.getItem(STORAGE.smooth) !== '0',
    fxMode: localStorage.getItem(STORAGE.fxMode) || 'auto',
    user: null,
    authMode: 'login'
  };

  function $(id) { return document.getElementById(id); }
  function loadJson(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key) || 'null');
      return Array.isArray(v) ? v : fallback;
    } catch { return fallback; }
  }
  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  let toastTimer = 0;
  function toast(msg) {
    const el = $('toast');
    if (!el) return;
    el.innerHTML = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg><span>${esc(msg)}</span>`;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 2400);
  }
  window.toast = toast;

  function burst(x, y, count = 24) {
    for (let i = 0; i < count; i++) {
      const p = document.createElement('span');
      p.className = 'burst';
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const dist = 60 + Math.random() * 140;
      p.style.left = x + 'px';
      p.style.top = y + 'px';
      document.body.appendChild(p);
      p.animate([
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(ang) * dist}px,${Math.sin(ang) * dist}px) scale(0)`, opacity: 0 }
      ], { duration: 680 + Math.random() * 280, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' }).onfinish = () => p.remove();
    }
  }

  /* =========================================================================
     AD MONETIZATION LOADER (Free / Guest Only — 100% Disabled for Async+)
     ========================================================================= */
  async function initAdMonetization() {
    const tok = localStorage.getItem(STORAGE.token) || '';
    try {
      const cfg = await fetch('/api/billing/ads', {
        headers: tok ? { Authorization: `Bearer ${tok}` } : {}
      }).then(r => r.ok ? r.json() : null);
      if (!cfg || !cfg.showAds) {
        document.getElementById('asyncAdBanner')?.remove();
        document.getElementById('asyncAdScript')?.remove();
        return;
      }
      if (cfg.nativeScriptUrl && cfg.nativeContainerId) {
        const host = document.getElementById('v-games');
        if (host && !document.getElementById('asyncAdBanner')) {
          const wrap = document.createElement('div');
          wrap.id = 'asyncAdBanner';
          wrap.className = 'async-ad-slot async-ad-slot--compact';
          wrap.innerHTML = `<div class="async-ad-slot__hd"><span>Ad</span><button type="button" id="asyncAdHideBtn">Remove ads &rarr;</button></div><div class="async-ad-slot__body"><div id="${esc(cfg.nativeContainerId)}"></div></div>`;
          host.prepend(wrap);
          const ns = document.createElement('script');
          ns.id = 'asyncNativeAdScript';
          ns.async = true;
          ns.setAttribute('data-cfasync', 'false');
          ns.src = cfg.nativeScriptUrl;
          wrap.appendChild(ns);
          document.getElementById('asyncAdHideBtn')?.addEventListener('click', () => goView('plus'));
        }
      } else if (cfg.bannerHtml) {
        const host = document.querySelector('#v-games .phead');
        if (host && !document.getElementById('asyncAdBanner')) {
          const wrap = document.createElement('div');
          wrap.id = 'asyncAdBanner';
          wrap.className = 'async-ad-slot';
          wrap.innerHTML = `<div class="async-ad-slot__hd"><span>Sponsored</span><button type="button" id="asyncAdHideBtn">Remove ads with Async+ &rarr;</button></div><div class="async-ad-slot__body">${cfg.bannerHtml}</div>`;
          host.insertAdjacentElement('afterend', wrap);
          document.getElementById('asyncAdHideBtn')?.addEventListener('click', () => goView('plus'));
        }
      }
    } catch {}
  }

  /* =========================================================================
     UNIFIED ACCOUNT SYSTEM (Login / Sign Up / Discord OAuth / Session Sync)
     ========================================================================= */
  const AsyncAuth = {
    async renderOAuth() {
      const wrap = $('authOAuth');
      if (!wrap) return;
      const META = {
        google: ['Google', 'fa-brands fa-google'],
        microsoft: ['Microsoft', 'fa-brands fa-microsoft'],
        apple: ['Apple', 'fa-brands fa-apple'],
        classlink: ['ClassLink', 'fa-solid fa-graduation-cap'],
        discord: ['Discord', 'fa-brands fa-discord']
      };
      let on = {};
      try { on = (await (await fetch('/api/auth/providers')).json()).providers || {}; } catch {}
      const keys = Object.keys(META).filter(k => on[k]);
      $('authOr') && ($('authOr').hidden = !keys.length);
      wrap.innerHTML = keys.map(k => '<button type="button" class="auth-oa" data-oa="' + k + '"><i class="' + META[k][1] + '"></i><span>' + META[k][0] + '</span></button>').join('');
      wrap.querySelectorAll('[data-oa]').forEach(b => b.addEventListener('click', () => { window.location.href = '/api/auth/oauth/' + b.dataset.oa + '/start'; }));
    },
    async init() {
      const params = new URLSearchParams(window.location.search);
      const authErr = params.get('auth_error');
      if (authErr) { setTimeout(() => { try { toast(authErr); } catch {} }, 600); window.history.replaceState({}, '', window.location.pathname); }
      if (params.get('plus') === 'success') {
        setTimeout(() => { try { toast('Welcome to Async+! Your 1,500/day AI quota is now active.'); window.AsyncAI?.fetchUsage?.(); } catch {} }, 700);
        window.history.replaceState({}, '', window.location.pathname);
      }
      if (params.get('donated') === '1') {
        setTimeout(() => { try { toast('Thank you for supporting Async!'); } catch {} }, 700);
        window.history.replaceState({}, '', window.location.pathname);
      }
      const urlTok = params.get('chat_token');
      const ref = params.get('ref');
      if (ref) sessionStorage.setItem('async_ref', ref);
      if (urlTok) {
        localStorage.setItem(STORAGE.token, urlTok);
        window.history.replaceState({}, '', window.location.pathname);
      }

      $('acctBtn')?.addEventListener('click', () => {
        if (state.user) goView('profile');
        else this.open('login');
      });
      $('authClose')?.addEventListener('click', () => this.close());
      $('authScrim')?.addEventListener('click', () => this.close());
      this.renderOAuth();
      $('authGoProfile')?.addEventListener('click', () => { this.close(); goView('profile'); });
      $('authGoChat')?.addEventListener('click', () => { this.close(); goView('chat'); });
      $('authSignOut')?.addEventListener('click', () => this.signOut());

      $('authModeSeg')?.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => this.setMode(btn.dataset.mode));
      });
      $('authForm')?.addEventListener('submit', e => this.handleSubmit(e));

      const tok = localStorage.getItem(STORAGE.token);
      if (tok) {
        try {
          const cached = JSON.parse(localStorage.getItem('async_chat_user') || 'null');
          if (cached && cached.username) this.setUser(cached, true);
        } catch {}
        try {
          const res = await fetch('/api/async-chat/auth/me', { headers: { Authorization: `Bearer ${tok}` } });
          const data = await res.json();
          if (data?.user) this.setUser(data.user, true);
        } catch {}
      }
      this.renderButton();
    },

    setMode(mode) {
      state.authMode = mode === 'register' ? 'register' : 'login';
      const isReg = state.authMode === 'register';
      $('authModeSeg')?.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.mode === state.authMode));
      requestAnimationFrame(() => syncSeg($('authModeSeg')));
      if ($('authEmailRow')) $('authEmailRow').hidden = !isReg;
      if ($('authHeading')) $('authHeading').textContent = isReg ? 'Create Async Account' : 'Sign In to Async';
      if ($('authSubmitTxt')) $('authSubmitTxt').textContent = isReg ? 'Sign Up' : 'Log In';
      if ($('authErr')) { $('authErr').hidden = true; $('authErr').textContent = ''; }
      if ($('authPass')) $('authPass').autocomplete = isReg ? 'new-password' : 'current-password';
    },

    open(mode = 'login') {
      const modal = $('authModal');
      if (!modal) return;
      modal.hidden = false;
      document.documentElement.classList.add('locked');

      if (state.user) {
        $('authFormWrap').hidden = true;
        $('authProfileWrap').hidden = false;
        $('authProfImg').src = state.user.avatar_url || '';
        $('authProfName').textContent = state.user.display_name || state.user.username;
        $('authProfMeta').textContent = `@${state.user.username} · ${state.user.coins || 0} Coins`;
      } else {
        $('authFormWrap').hidden = false;
        $('authProfileWrap').hidden = true;
        this.setMode(mode);
        setTimeout(() => $('authUser')?.focus(), 40);
      }
    },

    close() {
      if ($('authModal')) $('authModal').hidden = true;
      document.documentElement.classList.remove('locked');
    },

    getUser() {
      return state.user;
    },

    setUser(user, silent = false) {
      state.user = user || null;
      try {
        if (state.user) localStorage.setItem('async_chat_user', JSON.stringify(state.user));
        else localStorage.removeItem('async_chat_user');
      } catch {}
      this.renderButton();
      if (!silent) {
        const tok = localStorage.getItem(STORAGE.token) || '';
        window.AsyncChat?.syncAuth?.(state.user, tok);
      }
      if (state.view === 'profile') window.AsyncProfile?.activate?.();
      if (state.view === 'roblox') AsyncRoblox?.syncState?.();
    },

    renderButton() {
      const btn = $('acctBtn');
      const av = $('acctAv');
      const nm = $('acctName');
      if (!btn || !av || !nm) return;
      if (state.user) {
        btn.classList.add('signed');
        av.innerHTML = window.AsyncProfile?.renderAvatarHtml
          ? window.AsyncProfile.renderAvatarHtml(state.user)
          : `<img src="${esc(state.user.avatar_url)}" alt="">`;
        nm.textContent = state.user.display_name || state.user.username;
      } else {
        btn.classList.remove('signed');
        av.innerHTML = PAL_ICONS.user;
        nm.textContent = 'Sign In';
      }
    },

    async handleSubmit(e) {
      e.preventDefault();
      const errEl = $('authErr');
      const username = ($('authUser')?.value || '').trim();
      const password = $('authPass')?.value || '';
      const email = ($('authEmail')?.value || '').trim();
      const isReg = state.authMode === 'register';

      if (errEl) errEl.hidden = true;
      const btn = $('authSubmit');
      if (btn) btn.disabled = true;

      try {
        const payload = { username, password };
        if (isReg) {
          if (email) payload.email = email;
          const ref = sessionStorage.getItem('async_ref');
          if (ref) payload.ref = ref;
        }
        const res = await fetch(`/api/async-chat/auth/${isReg ? 'register' : 'login'}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
        if (data.token) localStorage.setItem(STORAGE.token, data.token);
        this.setUser(data.user, false);
        this.close();
        toast(`Signed in as ${data.user?.display_name || data.user?.username || username}`);
      } catch (err) {
        if (errEl) { errEl.textContent = err.message || 'Authentication failed'; errEl.hidden = false; }
      } finally {
        if (btn) btn.disabled = false;
      }
    },

    signOut() {
      localStorage.removeItem(STORAGE.token);
      this.setUser(null, false);
      this.close();
      toast('Signed out');
    }
  };
  window.AsyncAuth = AsyncAuth;

  /* =========================================================================
     SUB-PIXEL ACCURATE NAVIGATION & SEGMENTED SLIDERS
     ========================================================================= */
  function movePill(container, activeBtn, pillEl) {
    if (!container || !activeBtn || !pillEl) return;
    const cRect = container.getBoundingClientRect();
    const bRect = activeBtn.getBoundingClientRect();
    if (!cRect.width || !bRect.width) return;
    const x = bRect.left - cRect.left + container.scrollLeft;
    pillEl.style.width = bRect.width + 'px';
    pillEl.style.transform = `translate3d(${x}px,0,0)`;
  }

  function syncSeg(seg) {
    if (!seg) return;
    const pill = seg.querySelector('.seg__p');
    const active = seg.querySelector('button.on');
    if (pill && active) movePill(seg, active, pill);
  }

  function syncAllSliders() {
    syncNavPill();
    syncSeg($('sortSeg'));
    syncSeg($('routeSeg'));
    syncSeg($('fxSeg'));
    syncSeg($('authModeSeg'));
    syncPillWrap($('libChips'), $('chipsP'));
    syncPillWrap($('appChips'), $('appChipsP'));
  }

  function syncPillWrap(wrap, pill) {
    const on = wrap?.querySelector('.chip.on');
    if (wrap && pill && on) movePill(wrap, on, pill);
  }

  function initNav() {
    const nav = $('nav');
    const pill = $('navPill');
    const ghost = $('navGhost');
    if (nav && pill) {
      nav.querySelectorAll('.isl__b').forEach(btn => {
        btn.addEventListener('click', () => goView(btn.dataset.go));
        btn.addEventListener('mouseenter', () => {
          if (!ghost) return;
          ghost.style.opacity = '1';
          movePill(nav, btn, ghost);
        });
      });
      nav.addEventListener('mouseleave', () => {
        if (ghost) ghost.style.opacity = '0';
      });
    }
    document.querySelectorAll('[data-go]').forEach(el => {
      if (el.closest('#nav')) return;
      el.addEventListener('click', () => goView(el.dataset.go));
    });

    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => requestAnimationFrame(syncAllSliders));
      ['nav', 'sortSeg', 'routeSeg', 'fxSeg', 'authModeSeg', 'libChips', 'appChips'].forEach(id => {
        const el = $(id);
        if (el) ro.observe(el);
      });
    }
    window.addEventListener('resize', () => requestAnimationFrame(syncAllSliders));
    document.fonts?.ready?.then(() => requestAnimationFrame(syncAllSliders));
    requestAnimationFrame(syncAllSliders);
  }

  function syncNavPill() {
    const nav = $('nav');
    const pill = $('navPill');
    const active = nav?.querySelector(`.isl__b[data-go="${state.view}"]`);
    if (nav && pill && active) movePill(nav, active, pill);
  }

  function goView(rawId) {
    if (rawId === 'apps') {
      state.libSort = 'apps';
      state.libCat = 'Apps & Tools';
    }
    const id = (rawId === 'lib' || rawId === 'apps') ? 'games' : rawId;
    if (!id) return;
    state.view = id;
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + id));
    const nav = $('nav');
    const pill = $('navPill');
    const acct = $('acctBtn');
    const isApps = ['web', 'chat', 'links', 'plus'].includes(id);
    const isEnt = ['music', 'movies'].includes(id);
    document.body.dataset.subhub = (isApps || isEnt) ? '1' : '0';
    document.body.dataset.fullbleed = ['web', 'ai', 'music', 'vm', 'movies'].includes(id) ? '1' : '0';
    if ($('subNavApps')) {
      $('subNavApps').hidden = !isApps;
      $('subNavApps').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.go === id));
    }
    if ($('subNavEnt')) {
      $('subNavEnt').hidden = !isEnt;
      $('subNavEnt').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.go === id));
    }
    if (id === 'profile') {
      nav?.querySelectorAll('.isl__b').forEach(b => b.classList.remove('on'));
      if (pill) pill.style.opacity = '0';
      acct?.classList.add('on');
    } else {
      if (pill) pill.style.opacity = '1';
      acct?.classList.remove('on');
      nav?.querySelectorAll('.isl__b').forEach(b => {
        const match = b.dataset.go === id || (b.dataset.hub === 'apps' && isApps) || (b.dataset.hub === 'entertainment' && isEnt);
        b.classList.toggle('on', match);
      });
      syncNavPill();
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    triggerReveals();
    requestAnimationFrame(() => syncAllSliders());
    if (id === 'links') {
      initLinkgenUi();
    } else if (id === 'set') {
      updateDataCounts();
    } else if (id === 'music') {
      window.AsyncMusic?.activate?.();
    } else if (id === 'movies') {
      window.AsyncMovies?.activate?.();
    } else if (id === 'profile') {
      window.AsyncProfile?.activate?.();
    } else if (id === 'ai') {
      window.AsyncAI?.activate?.();
    } else if (id === 'web') {
      AsyncWeb.activate();
    } else if (id === 'vm') {
      AsyncVM.activate();
    } else if (id === 'roblox') {
      AsyncRoblox.activate();
    } else if (id === 'games') {
      renderLibraryChips();
      renderLibraryGrid();
    }
  }

  /* =========================================================================
     ATMOSPHERIC EFFECTS: FALLING SNOW, SPOTLIGHTS, GLINT, MAGNETIC, PARALLAX
     ========================================================================= */
  function initRain() {
    const canvas = $('rain');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0, h = 0, dpr = 1;
    let mx = -9999, my = -9999;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; }, { passive: true });

    const flakes = Array.from({ length: 165 }, () => {
      const depth = Math.random();
      return {
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        r: 1.0 + depth * 2.4,
        vy: 0.45 + depth * 1.15,
        vx: (Math.random() - 0.5) * 0.28,
        a: 0.25 + depth * 0.58,
        p: Math.random() * Math.PI * 2,
        wobble: 0.25 + Math.random() * 0.45
      };
    });

    let t = 0;
    function tick() {
      requestAnimationFrame(tick);
      if (document.hidden || !state.rainOn || document.documentElement.classList.contains('lite')) {
        ctx.clearRect(0, 0, w, h);
        return;
      }
      ctx.clearRect(0, 0, w, h);
      t += 0.014;
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy;
        f.x += f.vx + Math.sin(t + f.p) * f.wobble;
        const dx = f.x - mx;
        const dy = f.y - my;
        const d2 = dx * dx + dy * dy;
        if (d2 < 14000 && d2 > 1) {
          const dist = Math.sqrt(d2);
          const push = (1 - dist / 118) * 1.8;
          f.x += (dx / dist) * push;
          f.y += (dy / dist) * push * 0.5;
        }
        if (f.y > h + 8) { f.y = -8; f.x = Math.random() * w; }
        if (f.x > w + 8) f.x = -8;
        else if (f.x < -8) f.x = w + 8;

        ctx.fillStyle = `rgba(241,248,255,${f.a})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    requestAnimationFrame(tick);
  }

  function initSpotlightsAndParallax() {
    const spot = $('spot');
    const scatterWall = $('scatterWall');
    let tx = window.innerWidth * 0.5, ty = window.innerHeight * 0.35;
    let cx = tx, cy = ty;

    window.addEventListener('pointermove', e => {
      tx = e.clientX;
      ty = e.clientY;
      const spEl = e.target?.closest?.('.sp');
      if (spEl) {
        const r = spEl.getBoundingClientRect();
        spEl.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        spEl.style.setProperty('--my', (e.clientY - r.top) + 'px');
      }
      const magEl = e.target?.closest?.('.mag');
      if (magEl && !document.documentElement.classList.contains('lite')) {
        const r = magEl.getBoundingClientRect();
        const ox = (e.clientX - r.left - r.width / 2) * 0.16;
        const oy = (e.clientY - r.top - r.height / 2) * 0.16;
        magEl.style.transform = `translate3d(${ox}px,${oy}px,0)`;
      }
    }, { passive: true });

    document.querySelectorAll('.mag').forEach(el => {
      el.addEventListener('mouseleave', () => { el.style.transform = ''; });
    });

    function frame() {
      requestAnimationFrame(frame);
      if (document.documentElement.classList.contains('lite')) return;
      cx += (tx - cx) * 0.1;
      cy += (ty - cy) * 0.1;
      if (spot) spot.style.transform = `translate3d(${cx}px,${cy}px,0)`;
      if (state.view === 'home' && scatterWall) {
        const nx = (cx / Math.max(1, window.innerWidth) - 0.5) * 2;
        const ny = (cy / Math.max(1, window.innerHeight) - 0.5) * 2;
        scatterWall.style.transform = `translate3d(${nx * -14}px,${ny * -10}px,0)`;
      }
    }
    requestAnimationFrame(frame);

    const markS = $('markS');
    if (markS) {
      const doShine = () => {
        markS.classList.add('shine');
        setTimeout(() => {
          markS.style.transition = 'none';
          markS.classList.remove('shine');
          void markS.offsetWidth;
          markS.style.transition = '';
        }, 1450);
      };
      setTimeout(doShine, 900);
      setInterval(() => { if (state.view === 'home' && !document.hidden) doShine(); }, 5400);
    }
  }

  let revealObserver = null;
  function triggerReveals() {
    const els = document.querySelectorAll('.view.on [data-r]');
    if (!revealObserver && 'IntersectionObserver' in window) {
      revealObserver = new IntersectionObserver(entries => {
        entries.forEach(en => {
          if (en.isIntersecting) {
            en.target.classList.add('in');
            revealObserver.unobserve(en.target);
          }
        });
      }, { threshold: 0.06, rootMargin: '0px 0px -30px 0px' });
    }
    els.forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.95) el.classList.add('in');
      else if (revealObserver) revealObserver.observe(el);
      else el.classList.add('in');
    });
  }

  function initScrollbarAndWheel() {
    const sb = $('sb');
    const thumb = sb?.querySelector('i');
    let hideT = 0;
    const syncSb = () => {
      if (!sb || !thumb) return;
      const docH = document.documentElement.scrollHeight;
      const winH = window.innerHeight;
      if (docH <= winH + 4) { sb.classList.remove('on'); return; }
      const th = Math.max(42, (winH / docH) * winH);
      const ty = (window.scrollY / Math.max(1, docH - winH)) * (winH - th);
      thumb.style.height = th + 'px';
      thumb.style.transform = `translate3d(0,${ty}px,0)`;
      sb.classList.add('on');
      clearTimeout(hideT);
      hideT = setTimeout(() => sb.classList.remove('on'), 950);
    };
    window.addEventListener('scroll', syncSb, { passive: true });
    window.addEventListener('resize', syncSb);
  }

  /* =========================================================================
     GAMES CATALOG + HOME WALL + DECK + BENTO + MARQUEES + LIBRARY + SPINNER
     ========================================================================= */
  const CATEGORY_RULES = [
    { cat: 'Racing', rx: /\b(drift|moto|car|drive|race|racing|kart|hill climb|polytrack|slope|rider|traffic|truck|bike)\b/i },
    { cat: 'Shooter', rx: /\b(sniper|gun|shoot|shot|zombie|krunker|1v1|combat|strike|war|army|fps|bullet|cs|quake|doom)\b/i },
    { cat: 'Sports', rx: /\b(basket|soccer|football|baseball|tennis|golf|bowl|retro bowl|fifa|nba|nfl|hockey|boxing|ping pong)\b/i },
    { cat: 'Puzzle', rx: /\b(2048|tetris|chess|sudoku|puzzle|wordle|portal|cut the rope|brain|logic|mine|checkers|block blast)\b/i },
    { cat: 'Arcade', rx: /\b(pac|flappy|snake|dino|bounce|jump|dash|geometry|fruit|bubble|tower|stack|helix|cookie|clicker|idle|tiny fishing)\b/i },
    { cat: 'Action', rx: /\b(ovo|run|ninja|stickman|fighter|smash|brawl|escape|subway|temple|vex|henry|undertale|minecraft|fnaf|ragdoll|rooftop)\b/i }
  ];

  function inferCategory(g) {
    if (g.category) return g.category;
    const name = g.name || g.title || '';
    for (const rule of CATEGORY_RULES) {
      if (rule.rx.test(name)) return rule.cat;
    }
    return 'Classics';
  }

  function normalizeGames(items, prov) {
    return (items || []).map((g, idx) => ({
      id: g.id || `${prov}-${idx}`,
      name: g.name || g.title || 'Untitled',
      image: g.image || g.img || g.thumbnail || g.icon || '',
      launch_url: g.launch_url || g.url || g.link || '',
      provider: g.provider || prov,
      category: inferCategory(g),
      rank: idx
    }));
  }

  async function loadGamesCatalog() {
    try {
      const res = await fetch('/api/games?provider=gnmath&limit=1000');
      const data = await res.json();
      const norm = normalizeGames(data.items, 'gnmath');
      state.providerGames.gnmath = norm;
      state.games = norm;
      const total = data.total || norm.length;
      if ($('bandCount')) animateCount($('bandCount'), total);
      buildScatterWall(norm);
      renderHomeShowcase();
      renderRecentSection();
      renderLibraryChips();
      renderLibraryGrid();
    } catch {}
  }

  async function switchLibraryProvider(prov) {
    state.activeProvider = prov;
    if (!state.providerGames[prov] || !state.providerGames[prov].length) {
      const grid = $('libGrid');
      if (grid) grid.innerHTML = Array.from({ length: 12 }, () => '<div><div class="c__a"></div></div>').join('');
      try {
        const res = await fetch(`/api/games?provider=${encodeURIComponent(prov)}&limit=1000`);
        const data = await res.json();
        state.providerGames[prov] = normalizeGames(data.items, prov);
      } catch {
        toast('Could not load catalog');
      }
    }
    state.games = state.providerGames[prov] || [];
    state.libLimit = 60;
    renderLibraryGrid();
  }

  function animateCount(el, target) {
    if (!el) return;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 950);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString();
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function buildScatterWall(games) {
    const wall = $('scatterWall');
    if (!wall) return;
    const pool = games.filter(g => g.image).slice();
    if (!pool.length) return;
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const slots = [
      [8, 16, 132, -14, 0.52], [21, 12, 104, 11, 0.4], [79, 13, 122, 12, 0.46], [92, 20, 146, -11, 0.52],
      [6, 40, 118, 9, 0.44], [17, 36, 92, -16, 0.34], [83, 35, 98, -9, 0.36], [94, 46, 138, 15, 0.5],
      [9, 68, 142, -8, 0.48], [22, 76, 108, 14, 0.38], [78, 74, 112, -12, 0.4], [91, 74, 134, 10, 0.5],
      [14, 90, 96, 17, 0.35], [34, 14, 88, -10, 0.28], [67, 15, 90, 13, 0.28], [86, 90, 102, -15, 0.38],
      [32, 87, 94, 8, 0.32], [68, 88, 96, -11, 0.34], [4, 86, 116, 12, 0.42], [49, 10, 82, 6, 0.24]
    ];
    wall.innerHTML = slots.map((s, idx) => {
      const g = pool[idx % pool.length];
      const dur = 11 + (idx % 6) * 2;
      const dl = -(idx * 1.3).toFixed(1);
      const tx = ((idx % 2 ? 1 : -1) * (8 + (idx % 5) * 4));
      const ty = -14 - (idx % 4) * 5;
      const dr = (idx % 2 ? 5 : -5);
      return `<div class="sc-tile" style="--x:${s[0]}%;--y:${s[1]}%;--s:${s[2]}px;--r:${s[3]}deg;--o:${s[4]};--d:${dur}s;--dl:${dl}s;--tx:${tx}px;--ty:${ty}px;--dr:${dr}deg"><img src="${esc(g.image)}" alt="" loading="lazy" decoding="async"></div>`;
    }).join('');
    requestAnimationFrame(() => wall.classList.add('on'));
  }

  function buildFeaturedDeck(games) {
    const wanted = ['ovo', 'slope', 'drift boss', 'retro bowl', 'basket random', 'geometry dash', 'bitlife', 'rooftop snipers', 'run 3', 'snow rider 3d'];
    const picks = [];
    const used = new Set();
    wanted.forEach(w => {
      const found = games.find(g => g.image && g.name.toLowerCase().includes(w) && !used.has(g.id));
      if (found) { picks.push(found); used.add(found.id); }
    });
    for (const g of games) {
      if (picks.length >= 10) break;
      if (g.image && !used.has(g.id)) { picks.push(g); used.add(g.id); }
    }
    if (!picks.length) return;
    state.deckItems = picks;
    const stage = $('deckStage');
    const dots = $('deckDots');
    const sec = $('deckSec');
    if (!stage || !dots || !sec) return;
    sec.hidden = false;

    stage.innerHTML = picks.map((g, i) => `<div class="deck__c" data-i="${i}"><img src="${esc(g.image)}" alt="${esc(g.name)}"><i></i></div>`).join('');
    dots.innerHTML = picks.map((_, i) => `<span data-i="${i}"><b></b></span>`).join('');
    stage.querySelectorAll('.deck__c').forEach(el => {
      el.addEventListener('click', () => {
        const i = Number(el.dataset.i);
        if (i === state.deckIdx) launchGame(picks[i]);
        else setDeckIndex(i);
      });
    });
    dots.querySelectorAll('span').forEach(el => el.addEventListener('click', () => setDeckIndex(Number(el.dataset.i))));

    $('deckPrev')?.addEventListener('click', () => setDeckIndex((state.deckIdx - 1 + picks.length) % picks.length));
    $('deckNext')?.addEventListener('click', () => setDeckIndex((state.deckIdx + 1) % picks.length));
    $('deckPlay')?.addEventListener('click', () => { const g = state.deckItems[state.deckIdx]; if (g) launchGame(g); });
    $('deckFav')?.addEventListener('click', () => {
      const g = state.deckItems[state.deckIdx];
      if (g) { toggleFavorite(g.id); updateDeckUi(); }
    });

    const deck = $('deck');
    let dragX = null;
    deck?.addEventListener('pointerdown', e => { dragX = e.clientX; });
    window.addEventListener('pointerup', e => {
      if (dragX === null) return;
      const dx = e.clientX - dragX;
      dragX = null;
      if (Math.abs(dx) > 42) {
        const n = state.deckItems.length;
        setDeckIndex((state.deckIdx + (dx < 0 ? 1 : -1) + n) % n);
      }
    });

    setDeckIndex(0);
    triggerReveals();
  }

  function setDeckIndex(idx) {
    state.deckIdx = idx;
    updateDeckUi();
    clearInterval(state.deckTimer);
    state.deckTimer = setInterval(() => {
      if (state.view === 'home' && !document.hidden && !$('deck')?.matches(':hover')) {
        setDeckIndex((state.deckIdx + 1) % Math.max(1, state.deckItems.length));
      }
    }, 6000);
  }

  function updateDeckUi() {
    const items = state.deckItems;
    const n = items.length;
    if (!n) return;
    const stage = $('deckStage');
    const dots = $('deckDots');
    const g = items[state.deckIdx];
    $('deckTitle').textContent = g.name;
    $('deckCat').textContent = `${g.category} · ${g.provider.toUpperCase()}`;
    $('deckFav')?.classList.toggle('on', state.favs.includes(g.id));

    stage?.querySelectorAll('.deck__c').forEach((card, i) => {
      let d = i - state.deckIdx;
      if (d > n / 2) d -= n;
      if (d < -n / 2) d += n;
      const abs = Math.abs(d);
      if (abs === 0) {
        card.style.transform = 'translate3d(0,0,90px) scale(1)';
        card.style.opacity = '1'; card.style.zIndex = '10'; card.style.pointerEvents = 'auto';
        card.style.setProperty('--dim', '0');
      } else if (abs === 1) {
        card.style.transform = `translate3d(${d * 70}%,0,-90px) rotateY(${d * -24}deg) scale(.86)`;
        card.style.opacity = '.92'; card.style.zIndex = '8'; card.style.pointerEvents = 'auto';
        card.style.setProperty('--dim', '.36');
      } else if (abs === 2) {
        card.style.transform = `translate3d(${d * 116}%,0,-220px) rotateY(${d * -34}deg) scale(.72)`;
        card.style.opacity = '.55'; card.style.zIndex = '5'; card.style.pointerEvents = 'auto';
        card.style.setProperty('--dim', '.62');
      } else {
        card.style.transform = `translate3d(${d * 135}%,0,-320px) scale(.55)`;
        card.style.opacity = '0'; card.style.zIndex = '1'; card.style.pointerEvents = 'none';
      }
    });

    dots?.querySelectorAll('b').forEach((bar, i) => {
      bar.style.transition = 'none'; bar.style.transform = 'scaleX(0)';
      if (i === state.deckIdx) {
        void bar.offsetWidth;
        bar.style.transition = 'transform 6s linear'; bar.style.transform = 'scaleX(1)';
      }
    });
    paintAmbient($('deckA'), $('deckB'), g.image);
  }

  function paintAmbient(cA, cB, src) {
    if (!cA || !cB || !src || document.documentElement.classList.contains('lite')) return;
    state.deckFlip = !state.deckFlip;
    const front = state.deckFlip ? cA : cB;
    const back = state.deckFlip ? cB : cA;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const ctx = front.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, front.width, front.height);
      ctx.drawImage(img, 0, 0, front.width, front.height);
      front.style.opacity = '0.52'; back.style.opacity = '0';
    };
    img.src = src;
  }

  function buildBento(games) {
    const bento = $('bento');
    const sec = $('bentoSec');
    if (!bento || !sec) return;
    const specs = [
      { cat: 'Action', cls: 'bt--xl tile--xl', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>' },
      { cat: 'Racing', cls: 'bt--w tile--w', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 12 16 8"/></svg>' },
      { cat: 'Arcade', cls: '', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="2" y="6" width="20" height="12" rx="3"/><path d="M6 12h4M8 10v4"/></svg>' },
      { cat: 'Puzzle', cls: '', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 10h4V6a2 2 0 1 1 4 0v4h4v4h4a2 2 0 1 1 0 4h-4v4H4Z"/></svg>' },
      { cat: 'Shooter', cls: '', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>' },
      { cat: 'Sports', cls: '', icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="10"/><path d="M4.9 4.9 19.1 19.1"/></svg>' }
    ];

    bento.innerHTML = specs.map(sp => {
      const list = games.filter(g => g.category === sp.cat && g.image);
      const count = games.filter(g => g.category === sp.cat).length || Math.floor(games.length / 6);
      const fanImgs = [0, 1, 2].map(i => {
        const g = list[i] || games.find(x => x.image);
        return g ? `<img src="${esc(g.image)}" alt="" loading="lazy" style="--i:${i}">` : '';
      }).join('');
      return `
        <button class="tile sp ${sp.cls}" type="button" data-cat="${esc(sp.cat)}">
          <span class="tile__i">${sp.icon}</span>
          <span class="fan">${fanImgs}</span>
          <span class="tile__b">
            <span class="tile__n">${esc(sp.cat)}</span>
            <span class="tile__c">${count} Titles</span>
          </span>
        </button>
      `;
    }).join('');

    bento.querySelectorAll('.tile').forEach(btn => {
      btn.addEventListener('click', () => {
        state.libCat = btn.dataset.cat || 'All';
        goView('games');
        renderLibraryChips();
        renderLibraryGrid();
      });
    });
    sec.hidden = false;
    triggerReveals();
  }

  function buildMarquees(games) {
    const sec = $('mqSec');
    const mqA = $('mqA');
    const mqB = $('mqB');
    if (!sec || !mqA || !mqB) return;
    const pool = games.filter(g => g.image).slice(18, 54);
    if (pool.length < 10) return;
    const half = Math.floor(pool.length / 2);
    const renderTrack = list => {
      const cards = list.map(g => `<button class="mq__c" type="button" data-gid="${esc(g.id)}" title="${esc(g.name)}"><img src="${esc(g.image)}" alt="${esc(g.name)}" loading="lazy"></button>`).join('');
      return `<div class="mq__t">${cards}${cards}</div>`;
    };
    mqA.innerHTML = renderTrack(pool.slice(0, half));
    mqB.innerHTML = renderTrack(pool.slice(half));
    [mqA, mqB].forEach(el => {
      el.querySelectorAll('.mq__c').forEach(btn => {
        btn.addEventListener('click', () => {
          const g = state.games.find(x => x.id === btn.dataset.gid);
          if (g) launchGame(g);
        });
      });
    });
    sec.hidden = false;
    triggerReveals();
  }

  function renderRecentSection() {
    const sec = $('recentSec');
    const grid = $('recentGrid');
    if (!sec || !grid) return;
    const cards = [];

    const lastGame = state.recent[0];
    if (lastGame) {
      cards.push({
        type: 'game',
        kind: 'Game',
        title: lastGame.name,
        sub: lastGame.category || 'Classics',
        img: lastGame.image || '',
        icon: PAL_ICONS.games,
        action: () => launchGame(lastGame)
      });
    }

    try {
      const lastSong = JSON.parse(localStorage.getItem('async_last_song') || 'null');
      if (lastSong && lastSong.title) {
        cards.push({
          type: 'music',
          kind: 'Music',
          title: lastSong.title,
          sub: lastSong.artist || 'Track',
          img: lastSong.thumbnail || '',
          icon: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
          action: () => goView('music')
        });
      }
    } catch {}

    const lastSite = state.webRecent[0];
    if (lastSite && lastSite.url) {
      cards.push({
        type: 'browser',
        kind: 'Browser',
        title: lastSite.title || lastSite.url,
        sub: lastSite.url,
        img: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(lastSite.title || lastSite.url)}&sz=64`,
        icon: PAL_ICONS.web,
        action: () => openWeb(lastSite.url)
      });
    }

    try {
      const chats = JSON.parse(localStorage.getItem('async_ai_chats') || '[]');
      const activeId = localStorage.getItem('async_ai_active_chat');
      const lastChat = chats.find(c => c.id === activeId) || chats[0];
      if (lastChat && Array.isArray(lastChat.messages) && lastChat.messages.length) {
        const lastMsg = [...lastChat.messages].reverse().find(m => m && m.content) || lastChat.messages[lastChat.messages.length - 1];
        const preview = String(lastMsg?.content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/[#*`|>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 96);
        cards.push({
          type: 'ai',
          kind: 'AI Chat',
          title: lastChat.title || 'AI Conversation',
          sub: `${lastChat.messages.length} messages`,
          preview,
          img: '',
          icon: PAL_ICONS.ai,
          action: () => goView('ai')
        });
      }
    } catch {}

    const starters = [
      {
        type: 'game',
        kind: 'Games Library',
        title: 'Launch a Game',
        sub: 'Play any of 850+ titles to pin it right here',
        img: '',
        icon: '<i class="fa-solid fa-gamepad"></i>',
        action: () => goView('games')
      },
      {
        type: 'browser',
        kind: 'Proxy Browser',
        title: 'Open a Web Tab',
        sub: 'Browse any site and resume where you left off',
        img: '',
        icon: '<i class="fa-solid fa-globe"></i>',
        action: () => goView('web')
      },
      {
        type: 'music',
        kind: 'Music & AI',
        title: 'Stream Music or Chat AI',
        sub: 'Your active tracks and AI chats appear here automatically',
        img: '',
        icon: '<i class="fa-solid fa-music"></i>',
        action: () => goView('music')
      }
    ];
    for (const st of starters) {
      if (cards.length >= 3) break;
      if (!cards.some(c => c.type === st.type)) cards.push(st);
    }

    sec.hidden = false;
    const shapeClasses = ['rc--long', 'rc--cube', 'rc--tall', 'rc--long'];
    grid.innerHTML = cards.map((c, idx) => {
      const shape = shapeClasses[idx % shapeClasses.length];
      if (c.type === 'music') {
        return `
        <button class="rc rc--bento ${shape} rc--music sp" type="button" data-rc-idx="${idx}">
          ${c.img ? `<span class="rc__bg" style="background-image:url('${esc(c.img)}')"></span>` : ''}
          <span class="rc__v rc__v--sq">${c.img ? `<img src="${esc(c.img)}" alt="" onerror="this.remove()">` : c.icon}</span>
          <span class="rc__b">
            <span class="rc__kind"><i class="fa-solid fa-headphones"></i> ${esc(c.kind)}</span>
            <span class="rc__t">${esc(c.title)}</span>
            <span class="rc__m">${esc(c.sub)}</span>
            <span class="rc__wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
          </span>
          <span class="rc__p"><i class="fa-solid fa-play"></i></span>
        </button>`;
      }
      if (c.type === 'browser') {
        return `
        <button class="rc rc--bento ${shape} rc--browser sp" type="button" data-rc-idx="${idx}">
          <span class="rc__v rc__v--sq">${c.img ? `<img src="${esc(c.img)}" alt="" onerror="this.remove()">` : '<i class="fa-solid fa-globe"></i>'}</span>
          <span class="rc__b">
            <span class="rc__kind"><i class="fa-solid fa-compass"></i> ${esc(c.kind)}</span>
            <span class="rc__t">${esc(c.title)}</span>
            <span class="rc__urlbar"><span>${esc(c.sub)}</span></span>
          </span>
          <span class="rc__p"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
        </button>`;
      }
      if (c.type === 'ai') {
        return `
        <button class="rc rc--bento ${shape} rc--ai sp" type="button" data-rc-idx="${idx}">
          <span class="rc__v rc__v--sq"><i class="fa-solid fa-wand-magic-sparkles"></i></span>
          <span class="rc__b">
            <span class="rc__kind"><i class="fa-solid fa-bolt"></i> ${esc(c.kind)} &middot; ${esc(c.sub)}</span>
            <span class="rc__t">${esc(c.title)}</span>
            ${c.preview ? `<span class="rc__snippet">${esc(c.preview)}</span>` : ''}
          </span>
          <span class="rc__p"><i class="fa-solid fa-arrow-right"></i></span>
        </button>`;
      }
      return `
      <button class="rc rc--bento ${shape} rc--game sp" type="button" data-rc-idx="${idx}">
        ${c.img ? `<span class="rc__bg" style="background-image:url('${esc(c.img)}')"></span>` : ''}
        <span class="rc__v rc__v--sq">${c.img ? `<img src="${esc(c.img)}" alt="" onerror="this.remove()">` : '<i class="fa-solid fa-gamepad"></i>'}</span>
        <span class="rc__b">
          <span class="rc__kind"><i class="fa-solid fa-gamepad"></i> ${esc(c.kind)}</span>
          <span class="rc__t">${esc(c.title)}</span>
          <span class="rc__m">${esc(c.sub)}</span>
        </span>
        <span class="rc__p"><i class="fa-solid fa-play"></i></span>
      </button>`;
    }).join('');
    grid.querySelectorAll('.rc').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = cards[Number(btn.dataset.rcIdx)];
        if (item) item.action();
      });
    });
    triggerReveals();
  }

  function initCloudSlider() {
    const track = $('cloudTrack');
    if (!track || track.dataset.ready) return;
    track.dataset.ready = '1';
    const CLOUD_ORIGIN = 'https://async-cloud.math-club-quiz.workers.dev';
    const FALLBACK = [
      { id: 'cloud-roblox', name: 'Roblox', pkg: 'com.roblox.client', category: 'Sandbox', image: 'https://cloudmoon-1305370474.cos.ap-singapore.myqcloud.com/game-icons/com.roblox.client_20261125.webp' },
      { id: 'cloud-fortnite', name: 'Fortnite', pkg: 'com.epicgames.fortnite', category: 'Battle Royale', image: 'https://cloudmoon-1305370474.cos.ap-singapore.myqcloud.com/game-icons/com.epicgames.fortnite_20261125.webp' },
      { id: 'cloud-brawlstars', name: 'Brawl Stars', pkg: 'com.supercell.brawlstars', category: 'Action', image: 'https://cloudmoon-1305370474.cos.ap-singapore.myqcloud.com/game-icons/com.supercell.brawlstars_20261125.webp' },
      { id: 'cloud-clashroyale', name: 'Clash Royale', pkg: 'com.supercell.clashroyale', category: 'Strategy', image: 'https://cloudmoon-1305370474.cos.ap-singapore.myqcloud.com/game-icons/com.supercell.clashroyale_20261125.webp' },
      { id: 'cloud-genshin', name: 'Genshin Impact', pkg: 'com.miHoYo.GenshinImpact', category: 'RPG', image: 'https://cloudmoon-1305370474.cos.ap-singapore.myqcloud.com/game-icons/com.miHoYo.GenshinImpact_20261125.webp' },
      { id: 'cloud-deltaforce', name: 'Delta Force', pkg: 'com.proxima.dfm', category: 'Shooter', image: 'https://cloudmoon-1305370474.cos.ap-singapore.myqcloud.com/game-icons/com.proxima.dfm_20261125.webp' },
      { id: 'cloud-eafc', name: 'EA SPORTS FC Mobile', pkg: 'com.ea.gp.fifamobile', category: 'Sports', image: 'https://cloudmoon-1305370474.cos.ap-singapore.myqcloud.com/game-icons/com.ea.gp.fifamobile_20261125.webp' },
      { id: 'cloud-freefire', name: 'Free Fire', pkg: 'com.dts.freefireth', category: 'Battle Royale', image: 'https://cloudmoon-1305370474.cos.ap-singapore.myqcloud.com/game-icons/com.dts.freefireth_20261125.webp' },
      { id: 'cloud-codm', name: 'Call of Duty: Mobile', pkg: 'com.activision.callofduty.shooter', category: 'Shooter', image: 'https://cloudmoon-1305370474.cos.ap-singapore.myqcloud.com/game-icons/com.activision.callofduty.shooter_20261125.webp' },
      { id: 'cloud-stumble', name: 'Stumble Guys', pkg: 'com.kitkagames.fallbuddies', category: 'Party', image: 'https://cloudmoon-1305370474.cos.ap-singapore.myqcloud.com/game-icons/com.kitkagames.fallbuddies_20261125.webp' }
    ].map(g => ({ ...g, launch_url: `${CLOUD_ORIGIN}/game/${g.pkg}/`, direct: true, cloud: true }));

    const ASYNC_CLOUD_ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 128 128'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%230f172a'/%3E%3Cstop offset='100%25' stop-color='%23020617'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='128' height='128' rx='28' fill='url(%23g)'/%3E%3Cpath d='M38 82h50a18 18 0 0 0 2-35.9A26 26 0 0 0 40 42a20 20 0 0 0-2 40Z' fill='none' stroke='%2360a5fa' stroke-width='7' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E";
    const render = (items) => {
      track.innerHTML = items.map((g, i) => `
        <button class="cloud-card" type="button" data-ci="${i}">
          <span class="cloud-card__art">
            <img src="${esc(g.image || ASYNC_CLOUD_ICON)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${ASYNC_CLOUD_ICON}'">
            <span class="cloud-card__play"><i class="fa-solid fa-play"></i></span>
          </span>
          <span class="cloud-card__meta">
            <span class="cloud-card__name">${esc(g.name)}</span>
            <span class="cloud-card__cat">${esc(g.category || 'Cloud')}</span>
          </span>
        </button>`).join('');
      track.querySelectorAll('.cloud-card').forEach(btn => {
        btn.addEventListener('click', () => {
          const item = items[Number(btn.dataset.ci)];
          if (item) launchGame(item);
        });
      });
    };

    render(FALLBACK);
    fetch('/api/cloud-games').then(r => r.ok ? r.json() : null).then(d => {
      if (d && Array.isArray(d.items) && d.items.length) render(d.items);
    }).catch(() => {});

    $('homeCloudBtn')?.addEventListener('click', () => {
      go('games');
      setTimeout(() => $('cloudSliderSec')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    });
    $('rbxCloudDirectBtn')?.addEventListener('click', () => launchGame({
      id: 'cloud-roblox',
      name: 'Roblox',
      category: 'Async Cloud Gaming',
      image: FALLBACK[0].image,
      launch_url: `${CLOUD_ORIGIN}/game/com.roblox.client/`,
      direct: true,
      cloud: true
    }));
    $('rbxProxyLoginBtn')?.addEventListener('click', () => {
      go('web');
      setTimeout(() => {
        if (window.AsyncBrowser?.openUrl) window.AsyncBrowser.openUrl('https://www.roblox.com/login');
        else {
          const inp = $('webUrl');
          if (inp) { inp.value = 'https://www.roblox.com/login'; $('webGo')?.click(); }
        }
        toast?.('Use "Email Me a One-Time Code" on Roblox login.');
      }, 150);
    });
    const plusModal = $('asyncPlusModal');
    const closePlus = () => { if (plusModal) plusModal.hidden = true; };
    const startPlusCheckout = async (btn) => {
      const tok = localStorage.getItem(STORAGE.token) || '';
      if (!tok) {
        closePlus();
        AsyncAuth.open('signup');
        toast('Create or sign in to an Async account first to link Async+.');
        return;
      }
      const orig = btn ? btn.textContent : '';
      if (btn) btn.textContent = 'Opening Checkout...';
      try {
        const res = await fetch('/api/billing/checkout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tok}` }
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.url) {
          window.open(data.url, '_blank', 'noopener,noreferrer');
          closePlus();
          if (btn) btn.textContent = orig;
          return;
        }
        toast(data.error || 'Checkout unavailable.');
      } catch {}
      if (btn) btn.textContent = orig;
    };
    $('asyncPlusBtn')?.addEventListener('click', () => goView('plus'));
    $('asyncPlusClose')?.addEventListener('click', closePlus);
    $('asyncPlusScrim')?.addEventListener('click', closePlus);
    $('asyncPlusJoinDc')?.addEventListener('click', () => startPlusCheckout($('asyncPlusJoinDc')));
    $('plusUpgradeBtn')?.addEventListener('click', () => startPlusCheckout($('plusUpgradeBtn')));
    $('plusFreeBtn')?.addEventListener('click', () => goView('ai'));
    $('cloudPrev')?.addEventListener('click', () => track.scrollBy({ left: -460, behavior: 'smooth' }));
    $('cloudNext')?.addEventListener('click', () => track.scrollBy({ left: 460, behavior: 'smooth' }));
    $('cloudHubBtn')?.addEventListener('click', () => launchGame({
      id: 'cloud-hub',
      name: 'Async Cloud Gaming',
      category: 'Cloud Gaming',
      image: ASYNC_CLOUD_ICON,
      launch_url: `${CLOUD_ORIGIN}/`,
      direct: true,
      cloud: true
    }));
  }

  function renderLibraryChips() {
    initCloudSlider();
    const wrap = $('libChips');
    if (!wrap) return;
    const sources = ['All', 'Favourites', 'GN-Math', 'Wasm.rip'];
    const genres = ['Action', 'Arcade', 'Puzzle', 'Racing', 'Shooter', 'Sports', 'Classics'];
    const mkBtn = (c) => {
      const on = (c === 'GN-Math' && state.activeProvider === 'gnmath' && state.libCat === 'Provider:gnmath')
        || (c === 'Wasm.rip' && state.activeProvider === 'wasmrip' && state.libCat === 'Provider:wasmrip')
        || c === state.libCat;
      return `<button class="chip${on ? ' on' : ''}" type="button" data-cat="${esc(c)}">${esc(c)}</button>`;
    };
    wrap.innerHTML = '<span class="chips__p" id="chipsP" style="display:none"></span>'
      + '<div class="chips-grp">' + sources.map(mkBtn).join('') + '</div>'
      + '<span class="chips-div" aria-hidden="true"></span>'
      + '<div class="chips-grp">' + genres.map(mkBtn).join('') + '</div>';

    wrap.querySelectorAll('.chip').forEach(btn => {
      btn.addEventListener('click', async () => {
        const c = btn.dataset.cat;
        if (c === 'GN-Math' || c === 'Wasm.rip') {
          const prov = c.toLowerCase().replace(/[^a-z]/g, '');
          state.libCat = 'Provider:' + prov;
          wrap.querySelectorAll('.chip').forEach(b => b.classList.toggle('on', b === btn));
          await switchLibraryProvider(prov);
          return;
        }
        if (c === 'All' && state.activeProvider !== 'gnmath') {
          state.libCat = 'All';
          await switchLibraryProvider('gnmath');
          renderLibraryChips();
          return;
        }
        if (state.activeProvider !== 'gnmath' && genres.includes(c)) {
          state.libCat = c;
          await switchLibraryProvider('gnmath');
          renderLibraryChips();
          return;
        }
        state.libCat = c;
        state.libLimit = 60;
        wrap.querySelectorAll('.chip').forEach(b => b.classList.toggle('on', b === btn));
        renderLibraryGrid();
      });
    });
  }

  function getFilteredLibrary() {
    let list = state.games.slice();
    if (state.libCat === 'Favourites') list = list.filter(g => state.favs.includes(g.id));
    else if (state.libCat && !state.libCat.startsWith('Provider:') && state.libCat !== 'All') list = list.filter(g => g.category === state.libCat);
    if (state.libQ) {
      const q = state.libQ.toLowerCase();
      list = list.filter(g => g.name.toLowerCase().includes(q) || (g.category || '').toLowerCase().includes(q));
    }
    if (state.libSort === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (state.libSort === 'rnd') list.sort(() => Math.random() - 0.5);
    return list;
  }

  function renderLibraryGrid() {
    const grid = $('libGrid');
    const empty = $('libEmpty');
    const moreRow = $('moreRow');
    if (!grid) return;

    if (state.libCat === 'Apps & Tools' || state.libSort === 'apps') {
      let apps = APPS_LIST.slice();
      if (state.libQ) {
        const q = state.libQ.toLowerCase();
        apps = apps.filter(a => a.name.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q) || a.cat.toLowerCase().includes(q));
      }
      $('libCount').textContent = apps.length.toLocaleString();
      $('libCountL').textContent = apps.length === 1 ? 'App' : 'Apps & Tools';
      if (empty) empty.hidden = apps.length > 0;
      if (moreRow) moreRow.hidden = true;
      grid.innerHTML = apps.map(a => `
        <button class="lt sp" type="button" data-appurl="${esc(a.url)}" data-ext="${a.external ? '1' : '0'}" style="--tint:${a.tint}">
          <span class="lt__wash"></span>
          <span class="lt__i">${a.svg}</span>
          <span class="lt__go"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg></span>
          <span class="lt__txt"><span class="lt__n">${esc(a.name)}</span><span class="lt__d">${esc(a.desc)}</span></span>
        </button>
      `).join('');
      grid.querySelectorAll('.lt').forEach(b => {
        b.addEventListener('click', () => {
          if (b.dataset.ext === '1') window.open(b.dataset.appurl, '_blank', 'noopener');
          else openWeb(b.dataset.appurl, { newTab: true });
        });
      });
      return;
    }

    const filtered = getFilteredLibrary();
    $('libCount').textContent = filtered.length.toLocaleString();
    $('libCountL').textContent = filtered.length === 1 ? 'Title' : 'Titles';

    if (!filtered.length) {
      grid.innerHTML = '';
      if (empty) {
        empty.hidden = false;
        empty.innerHTML = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg><div>No games matched that filter.</div><button class="btn btn--sm" id="resetLibBtn" type="button">Reset Filters</button>`;
        $('resetLibBtn')?.addEventListener('click', () => {
          state.libCat = 'All'; state.libQ = '';
          if ($('libQ')) $('libQ').value = '';
          if ($('libClear')) $('libClear').hidden = true;
          renderLibraryChips(); renderLibraryGrid();
        });
      }
      if (moreRow) moreRow.hidden = true;
      return;
    }
    if (empty) empty.hidden = true;

    const shown = filtered.slice(0, state.libLimit);
    grid.innerHTML = shown.map((g, idx) => {
      const fav = state.favs.includes(g.id);
      return `
        <article class="c in" style="--cd:${Math.min(idx % 24, 12) * 0.02}s" data-gid="${esc(g.id)}" tabindex="0">
          <div class="c__a${g.image ? '' : ' ok'}">
            ${g.image ? `<img class="c__i" src="${esc(g.image)}" alt="${esc(g.name)}" loading="lazy" decoding="async">` : `<span class="c__ph">${esc(g.name.slice(0, 2).toUpperCase())}</span>`}
            <span class="c__gl"></span>
            <span class="c__p"><svg class="ic" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20"/></svg></span>
            <button class="c__f${fav ? ' on' : ''}" type="button" aria-label="Favourite" data-fid="${esc(g.id)}">
              <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>
            </button>
          </div>
          <div class="c__t">${esc(g.name)}</div>
          <div class="c__m">${esc(g.category)}</div>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('.c__i').forEach(img => {
      const done = () => { img.classList.add('ok'); img.closest('.c__a')?.classList.add('ok'); };
      if (img.complete) done();
      else {
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', () => { img.closest('.c__a')?.classList.add('ok'); img.style.display = 'none'; }, { once: true });
      }
    });

    grid.querySelectorAll('.c').forEach(card => {
      card.addEventListener('mousemove', e => {
        const box = card.querySelector('.c__a');
        if (!box) return;
        const r = box.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        card.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
      card.addEventListener('click', e => {
        if (e.target.closest('.c__f')) return;
        const g = filtered.find(x => x.id === card.dataset.gid);
        if (g) launchGame(g);
      });
    });

    grid.querySelectorAll('.c__f').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        toggleFavorite(btn.dataset.fid);
        btn.classList.toggle('on', state.favs.includes(btn.dataset.fid));
      });
    });

    if (moreRow) moreRow.hidden = filtered.length <= state.libLimit;
  }

  function initLibraryControls() {
    const q = $('libQ');
    const clr = $('libClear');
    q?.addEventListener('input', () => {
      state.libQ = q.value.trim(); state.libLimit = 60;
      if (clr) clr.hidden = !state.libQ;
      renderLibraryGrid();
    });
    clr?.addEventListener('click', () => {
      if (q) q.value = ''; state.libQ = ''; clr.hidden = true; renderLibraryGrid();
    });
    const sortSeg = $('sortSeg');
    sortSeg?.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.libSort = btn.dataset.sort || btn.dataset.v || 'hot';
        sortSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
        syncSeg(sortSeg);
        renderLibraryChips();
        renderLibraryGrid();
      });
    });
    $('moreBtn')?.addEventListener('click', () => { state.libLimit += 60; renderLibraryGrid(); });
    $('allBtn')?.addEventListener('click', () => { state.libLimit = 10000; renderLibraryGrid(); });
  }

  function toggleFavorite(id) {
    const idx = state.favs.indexOf(id);
    if (idx === -1) state.favs.push(id);
    else state.favs.splice(idx, 1);
    localStorage.setItem(STORAGE.favs, JSON.stringify(state.favs));
    updateDataCounts();
    toast(idx === -1 ? 'Added to Favourites' : 'Removed from Favourites');
  }

  /* =========================================================================
     APPS HUB (#v-apps)
     ========================================================================= */
  function initAppsSection() {
    const cats = ['All', 'Social', 'Entertainment', 'Music', 'Tools', 'Cloud'];
    const chips = $('appChips');
    if (chips) {
      chips.innerHTML = '<span class="chips__p" id="appChipsP"></span>' + cats.map(c => `<button class="chip${c === state.appCat ? ' on' : ''}" type="button" data-acat="${c}">${c}</button>`).join('');
      chips.querySelectorAll('.chip').forEach(b => {
        b.addEventListener('click', () => {
          state.appCat = b.dataset.acat;
          chips.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b));
          syncPillWrap(chips, $('appChipsP'));
          renderAppsGrid();
        });
      });
    }
    $('appQ')?.addEventListener('input', e => {
      state.appQ = e.target.value.trim().toLowerCase();
      renderAppsGrid();
    });
    renderAppsGrid();
  }

  function renderAppsGrid() {
    const grid = $('appsGrid');
    if (!grid) return;
    let list = APPS_LIST;
    if (state.appCat !== 'All') list = list.filter(a => a.cat === state.appCat);
    if (state.appQ) list = list.filter(a => a.name.toLowerCase().includes(state.appQ) || a.desc.toLowerCase().includes(state.appQ));
    grid.innerHTML = list.map(a => `
      <button class="lt sp" type="button" data-appurl="${esc(a.url)}" data-ext="${a.external ? '1' : '0'}" style="--tint:${a.tint}">
        <span class="lt__wash"></span>
        <span class="lt__i">${a.svg}</span>
        <span class="lt__go"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg></span>
        <span class="lt__txt"><span class="lt__n">${esc(a.name)}</span><span class="lt__d">${esc(a.desc)}</span></span>
      </button>
    `).join('');
    grid.querySelectorAll('.lt').forEach(b => {
      b.addEventListener('click', () => {
        if (b.dataset.ext === '1') window.open(b.dataset.appurl, '_blank', 'noopener');
        else openWeb(b.dataset.appurl, { newTab: true });
      });
    });
  }

  /* =========================================================================
     FULLSCREEN GAME PLAYER (#play) & SURPRISE ME SPINNER
     ========================================================================= */
  async function launchGame(g) {
    if (!g) return;
    state.playingGame = g;
    state.recent = [g, ...state.recent.filter(x => x.id !== g.id)].slice(0, 12);
    localStorage.setItem(STORAGE.recent, JSON.stringify(state.recent));
    renderRecentSection();
    updateDataCounts();

    const play = $('play');
    const mount = $('pMount');
    const load = $('pLoad');
    if (!play || !mount) return;

    $('pTitle').textContent = g.name;
    $('pCat').textContent = g.category || 'Classics';
    $('pLoadN').textContent = `Loading ${g.name}`;
    $('pFav')?.classList.toggle('on', state.favs.includes(g.id));
    if ($('pCover')) $('pCover').src = g.image || '';
    if (load) { load.hidden = false; load.style.opacity = '1'; }
    paintPlayerBg($('pBg'), g.image);

    play.hidden = false;
    document.documentElement.classList.add('locked');

    let src = g.launch_url;
    if (/^https?:\/\//i.test(src) && !g.direct) src = await encodeProxyUrl(src);
    mount.innerHTML = '';
    const ifr = document.createElement('iframe');
    ifr.allow = 'autoplay; fullscreen; gamepad; clipboard-read; clipboard-write; pointer-lock; microphone; camera; display-capture';
    if (/^https?:\/\//i.test(src)) {
      ifr.credentialless = true;
      ifr.setAttribute('credentialless', '');
    }
    let done = false;
    const hideLoad = () => {
      if (done || !load) return;
      done = true;
      load.style.opacity = '0';
      setTimeout(() => { load.hidden = true; }, 350);
    };
    ifr.addEventListener('load', () => setTimeout(hideLoad, 220), { once: true });
    setTimeout(hideLoad, 4500);
    ifr.src = src;
    mount.appendChild(ifr);
  }

  function paintPlayerBg(canvas, src) {
    if (!canvas || !src) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { ctx.filter = 'blur(24px) saturate(1.4)'; ctx.drawImage(img, -10, -10, canvas.width + 20, canvas.height + 20); };
    img.src = src;
  }

  function closePlayer() {
    const f = $('pMount')?.querySelector('iframe');
    if (f) { try { f.src = 'about:blank'; } catch {} }
    if ($('pMount')) $('pMount').innerHTML = '';
    if ($('play')) $('play').hidden = true;
    document.documentElement.classList.remove('locked');
    state.playingGame = null;
  }

  function initPlayerControls() {
    $('pBack')?.addEventListener('click', closePlayer);
    $('pReload')?.addEventListener('click', () => { const f = $('pMount')?.querySelector('iframe'); if (f) f.src = f.src; });
    $('pFav')?.addEventListener('click', () => {
      if (!state.playingGame) return;
      toggleFavorite(state.playingGame.id);
      $('pFav')?.classList.toggle('on', state.favs.includes(state.playingGame.id));
    });
    $('pLeave')?.addEventListener('click', triggerPanic);
    $('pFull')?.addEventListener('click', () => {
      const st = $('pStage');
      if (!document.fullscreenElement) st?.requestFullscreen?.();
      else document.exitFullscreen?.();
    });
  }

  function startSurpriseSpinner() {
    const pool = state.games.filter(g => g.image);
    if (!pool.length) { toast('Loading library...'); return; }
    const box = $('spinBox');
    const strip = $('spinStrip');
    const titleEl = $('spinT');
    if (!box || !strip) return;

    const total = 36, winIdx = 29;
    const items = Array.from({ length: total }, () => pool[Math.floor(Math.random() * pool.length)]);
    const winner = items[winIdx];

    strip.innerHTML = items.map((g, i) => `<div class="spin__c" data-i="${i}"><img src="${esc(g.image)}" alt="${esc(g.name)}"></div>`).join('');
    strip.style.transform = 'translate3d(0,0,0)';
    titleEl.textContent = 'Spinning';
    box.hidden = false;
    document.documentElement.classList.add('locked');

    const cardEl = strip.querySelector('.spin__c');
    const stepW = (cardEl?.offsetWidth || 180) + 16;
    const targetX = -(winIdx * stepW + stepW / 2 - window.innerWidth / 2);

    let cancelled = false;
    box.onclick = () => {
      cancelled = true;
      cancelAnimationFrame(state.spinRaf);
      box.hidden = true;
      document.documentElement.classList.remove('locked');
    };

    const t0 = performance.now();
    const step = (now) => {
      if (cancelled) return;
      const p = Math.min(1, (now - t0) / 3200);
      strip.style.transform = `translate3d(${targetX * (1 - Math.pow(1 - p, 4))}px,0,0)`;
      if (p < 1) {
        state.spinRaf = requestAnimationFrame(step);
      } else {
        strip.querySelector(`.spin__c[data-i="${winIdx}"]`)?.classList.add('win');
        titleEl.textContent = winner.name;
        const rect = box.querySelector('.spin__win')?.getBoundingClientRect();
        if (rect) burst(rect.width / 2, rect.top + rect.height / 2, 26);
        setTimeout(() => {
          if (cancelled) return;
          box.hidden = true;
          document.documentElement.classList.remove('locked');
          launchGame(winner);
        }, 850);
      }
    };
    state.spinRaf = requestAnimationFrame(step);
  }

  /* =========================================================================
     UNIFIED PROXY ENGINE (UV + SCRAMJET ON /net/sw.js + BAREMUX + RAMMERHEAD)
     ========================================================================= */
  let proxyInitP = null;
  async function repairScramjetIDB() {
    if (!('indexedDB' in window)) return;
    try {
      const needReset = await new Promise((resolve) => {
        const req = indexedDB.open('$scramjet');
        req.onupgradeneeded = () => {
          // Fresh DB: let ScramjetController.openIDB create all stores cleanly
          req.transaction?.abort?.();
        };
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

  let bareMuxConn = null;
  let scramjetCtrl = null;

  async function ensureProxyReady() {
    if (!proxyInitP) {
      proxyInitP = (async () => {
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
          try { await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 2000))]); } catch {}
          if (!navigator.serviceWorker.controller) {
            await new Promise(resolve => {
              const onCtrl = () => { navigator.serviceWorker.removeEventListener('controllerchange', onCtrl); resolve(); };
              navigator.serviceWorker.addEventListener('controllerchange', onCtrl);
              setTimeout(() => { navigator.serviceWorker.removeEventListener('controllerchange', onCtrl); resolve(); }, 1800);
            });
          }
        }

        if (!bareMuxConn && typeof BareMux !== 'undefined') {
          bareMuxConn = new BareMux.BareMuxConnection('/net/bm.worker.js');
          await bareMuxConn.setTransport('/net/bm.mod.mjs', [location.origin + '/net/transport/']);
        }

        if (!scramjetCtrl && typeof $scramjetLoadController === 'function') {
          try {
            await repairScramjetIDB();
            const { ScramjetController } = $scramjetLoadController();
            scramjetCtrl = new ScramjetController({
              prefix: '/cdn/s/',
              files: { wasm: '/net/s.wasm', all: '/net/s.all.js', sync: '/net/s.sync.js' }
            });
            await scramjetCtrl.init();
          } catch {}
        }
      })().catch(err => {
        proxyInitP = null;
        throw err;
      });
    }
    return proxyInitP;
  }

  async function encodeProxyUrl(rawUrl, overrideEngine) {
    if (/roblox\.com/i.test(String(rawUrl || ''))) {
      return '/api/proxy?url=' + encodeURIComponent(rawUrl);
    }
    const storedEng = localStorage.getItem(STORAGE.engine);
    const engine = overrideEngine || (storedEng === 'rammerhead' ? 'rammerhead' : 'rammerhead');
    if (engine === 'rammerhead') {
      try {
        let sid = sessionStorage.getItem('async_rh_sid');
        if (!sid) {
          const r = await fetch(`/api/net/session?server=${encodeURIComponent(RH_SERVER)}`);
          const d = await r.json().catch(() => ({}));
          sid = (d.sid || '').trim();
          if (!sid) throw new Error(d.error || 'Could not start Rammerhead session');
          sessionStorage.setItem('async_rh_sid', sid);
        }
        return `${RH_SERVER}/${sid}/${rawUrl}`;
      } catch {
        return '/api/proxy?url=' + encodeURIComponent(rawUrl);
      }
    }
    return '/api/proxy?url=' + encodeURIComponent(rawUrl);
  }

  function normalizeQueryOrUrl(raw) {
    const q = String(raw || '').trim();
    if (!q) return '';
    if (/^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(:\d+)?(\/.*)?$/.test(q)) {
      return /^https?:\/\//i.test(q) ? q : 'https://' + q;
    }
    return 'https://www.bing.com/search?q=' + encodeURIComponent(q);
  }

  /* =========================================================================
     TOP-TAB GLASS WEB BROWSER (#v-web)
     ========================================================================= */
  const AsyncWeb = {
    initialized: false,

    activate() {
      if (!this.initialized) {
        this.initialized = true;
        this.createTab(null, true);
      }
      this.renderTabs();
      this.syncStage();
    },

    createTab(url, switchTo = true) {
      const id = 'tab_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
      const tab = { id, title: 'New Tab', url: '', host: '', loading: false, error: '' };
      state.tabs.push(tab);
      if (switchTo) state.activeTabId = id;
      this.renderTabs();
      if (url) this.navigateTab(id, url);
      else this.syncStage();
      return tab;
    },

    closeTab(id) {
      const idx = state.tabs.findIndex(t => t.id === id);
      if (idx === -1) return;
      const frame = $('wbFrames')?.querySelector(`[data-tid="${id}"]`);
      if (frame) {
        try { frame.src = 'about:blank'; } catch {}
        frame.remove();
      }
      state.tabs.splice(idx, 1);
      if (!state.tabs.length) {
        this.createTab(null, true);
      } else if (state.activeTabId === id) {
        state.activeTabId = state.tabs[Math.min(idx, state.tabs.length - 1)].id;
        this.renderTabs();
        this.syncStage();
      } else {
        this.renderTabs();
      }
      this.syncLiveDot();
    },

    switchTab(id) {
      state.activeTabId = id;
      this.renderTabs();
      this.syncStage();
    },

    getActiveTab() {
      return state.tabs.find(t => t.id === state.activeTabId) || null;
    },

    syncLiveDot() {
      const hasLive = state.tabs.some(t => Boolean(t.url));
      $('nav')?.querySelector('[data-go="web"]')?.classList.toggle('live', hasLive);
    },

    renderTabs() {
      const box = $('wbTabs');
      if (!box) return;
      box.innerHTML = state.tabs.map(t => `
        <button class="wb-gtab${t.id === state.activeTabId ? ' on' : ''}" type="button" data-sel="${esc(t.id)}">
          <span class="wb-gtab__fav">
            ${t.host ? `<img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(t.host)}&sz=32" alt="">` : PAL_ICONS.web}
          </span>
          <span class="wb-gtab__t">${esc(t.title || 'New Tab')}</span>
          <span class="wb-gtab__x" role="button" tabindex="0" data-close="${esc(t.id)}" aria-label="Close Tab">&times;</span>
        </button>
      `).join('');

      box.querySelectorAll('.wb-gtab').forEach(btn => {
        btn.addEventListener('click', e => {
          const cid = e.target?.closest?.('[data-close]')?.dataset?.close;
          if (cid) { e.stopPropagation(); this.closeTab(cid); return; }
          this.switchTab(btn.dataset.sel);
        });
      });
    },

    syncStage() {
      const tab = this.getActiveTab();
      const ntp = $('wbNtp');
      const frames = $('wbFrames');
      const bootEl = $('wBoot');
      const errEl = $('wErr');
      const urlIn = $('wbUrlInput');
      const bar = $('wBar');

      frames?.querySelectorAll('.wb-frame').forEach(f => f.classList.toggle('on', tab && f.dataset.tid === tab.id));

      if (!tab || !tab.url) {
        if (urlIn) urlIn.value = '';
        if (ntp) ntp.hidden = false;
        if (bootEl) bootEl.hidden = true;
        if (errEl) errEl.hidden = true;
        if (bar) bar.classList.remove('on');
        return;
      }

      if (ntp) ntp.hidden = true;
      if (urlIn) urlIn.value = tab.url;
      if (errEl) errEl.hidden = !tab.error;
      if ($('wErrT') && tab.error) $('wErrT').textContent = tab.error;
      if (bootEl) bootEl.hidden = !tab.loading;
      if (bar) bar.classList.toggle('on', Boolean(tab.loading));
    },

    async navigateTab(tabId, rawInput) {
      const url = normalizeQueryOrUrl(rawInput);
      const tab = state.tabs.find(t => t.id === tabId);
      if (!url || !tab) return;

      let host = url;
      try {
        host = new URL(url).hostname.replace(/^www\./, '');
        state.webRecent = [{ title: host, url }, ...state.webRecent.filter(x => x.url !== url)].slice(0, 8);
        localStorage.setItem(STORAGE.webRec, JSON.stringify(state.webRecent));
        renderWebRecent();
      } catch {}

      tab.url = url;
      tab.host = host;
      tab.title = host;
      tab.loading = true;
      tab.error = '';
      this.syncLiveDot();
      this.renderTabs();
      this.syncStage();

      try {
        const proxied = await encodeProxyUrl(url);
        const frames = $('wbFrames');
        if (!frames) return;
        let ifr = frames.querySelector(`[data-tid="${tab.id}"]`);
        if (!ifr) {
          ifr = document.createElement('iframe');
          ifr.className = 'wb-frame';
          ifr.dataset.tid = tab.id;
          ifr.allow = 'autoplay; fullscreen; gamepad; clipboard-read; clipboard-write';
          ifr.credentialless = true;
          frames.appendChild(ifr);
        }
        ifr.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-downloads allow-pointer-lock allow-presentation');
        const done = () => {
          tab.loading = false;
          try {
            const docTitle = ifr.contentDocument?.title;
            if (docTitle) tab.title = docTitle.slice(0, 42);
          } catch {}
          this.renderTabs();
          if (state.activeTabId === tab.id) this.syncStage();
        };
        ifr.onload = done;
        ifr.onerror = () => {
          tab.loading = false;
          tab.error = 'The page refused to load under this engine. Try another routing engine below.';
          if (state.activeTabId === tab.id) this.syncStage();
        };
        setTimeout(() => {
          try {
            if (ifr.contentDocument?.title === 'Connecting...' && !String(ifr.src).includes('/api/proxy?')) {
              ifr.src = '/api/proxy?url=' + encodeURIComponent(url);
              return;
            }
          } catch {}
          if (tab.loading) done();
        }, 3800);
        ifr.src = proxied;
        if (state.activeTabId === tab.id) this.syncStage();
      } catch (err) {
        tab.loading = false;
        tab.error = err.message || 'Connection failed.';
        if (state.activeTabId === tab.id) this.syncStage();
      }
    }
  };
  window.AsyncWeb = AsyncWeb;

  function openWeb(rawInput, opts = {}) {
    const url = normalizeQueryOrUrl(rawInput);
    if (!url) return;
    if (state.view !== 'web') goView('web');
    if (!state.tabs.length) AsyncWeb.createTab(url, true);
    else {
      const active = AsyncWeb.getActiveTab();
      if (opts.newTab || (active && active.url)) AsyncWeb.createTab(url, true);
      else AsyncWeb.navigateTab(active.id, url);
    }
  }

  function initWebSection() {
    ensureProxyReady().catch(() => {});

    $('wbForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const val = ($('wbUrlInput')?.value || '').trim();
      const tab = AsyncWeb.getActiveTab();
      if (val && tab) AsyncWeb.navigateTab(tab.id, val);
    });
    $('webForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const val = ($('webQ')?.value || '').trim();
      const tab = AsyncWeb.getActiveTab();
      if (val && tab) { $('webQ').value = ''; AsyncWeb.navigateTab(tab.id, val); }
    });
    $('wbShortcuts')?.addEventListener('click', e => {
      const b = e.target.closest('[data-sc-url]');
      const tab = AsyncWeb.getActiveTab();
      if (b && tab) AsyncWeb.navigateTab(tab.id, b.dataset.scUrl);
    });

    $('wbNewTab')?.addEventListener('click', () => AsyncWeb.createTab(null, true));

    $('wBack')?.addEventListener('click', () => {
      const f = $('wbFrames')?.querySelector(`.wb-frame[data-tid="${state.activeTabId}"]`);
      try { f?.contentWindow?.history?.back(); } catch {}
    });
    $('wFwd')?.addEventListener('click', () => {
      const f = $('wbFrames')?.querySelector(`.wb-frame[data-tid="${state.activeTabId}"]`);
      try { f?.contentWindow?.history?.forward(); } catch {}
    });
    $('wReload')?.addEventListener('click', () => {
      const f = $('wbFrames')?.querySelector(`.wb-frame[data-tid="${state.activeTabId}"]`);
      if (f) f.src = f.src;
    });
    $('wPop')?.addEventListener('click', openDetached);
    $('wLeave')?.addEventListener('click', triggerPanic);
    $('wFull')?.addEventListener('click', () => {
      const st = $('wStage');
      if (!document.fullscreenElement) st?.requestFullscreen?.();
      else document.exitFullscreen?.();
    });
    $('wRetry')?.addEventListener('click', () => {
      const tab = AsyncWeb.getActiveTab();
      if (tab?.url) AsyncWeb.navigateTab(tab.id, tab.url);
    });
    $('wErrHome')?.addEventListener('click', () => {
      const tab = AsyncWeb.getActiveTab();
      if (tab) { tab.url = ''; tab.host = ''; tab.title = 'New Tab'; tab.error = ''; AsyncWeb.renderTabs(); AsyncWeb.syncStage(); }
    });
    document.querySelectorAll('[data-sweng]').forEach(b => {
      b.addEventListener('click', () => {
        const eng = b.dataset.sweng;
        localStorage.setItem(STORAGE.engine, eng);
        $('routeSeg')?.querySelectorAll('button').forEach(x => x.classList.toggle('on', (x.dataset.eng || x.dataset.v) === eng));
        syncSeg($('routeSeg'));
        const tab = AsyncWeb.getActiveTab();
        if (tab?.url) AsyncWeb.navigateTab(tab.id, tab.url);
      });
    });
    $('webRecX')?.addEventListener('click', () => {
      state.webRecent = [];
      localStorage.removeItem(STORAGE.webRec);
      renderWebRecent();
    });
    renderWebRecent();
  }

  function renderWebRecent() {
    const sec = $('webRecS');
    const listEl = $('webRec');
    if (!sec || !listEl) return;
    if (!state.webRecent.length) { sec.hidden = true; return; }
    sec.hidden = false;
    listEl.innerHTML = state.webRecent.map(item => `
      <button class="wr" type="button" data-url="${esc(item.url)}">
        <span class="wr__i"><img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(item.title)}&sz=32" alt=""></span>
        <span class="wr__t"><b>${esc(item.title)}</b><span>${esc(item.url)}</span></span>
      </button>
    `).join('');
    listEl.querySelectorAll('.wr').forEach(btn => btn.addEventListener('click', () => openWeb(btn.dataset.url)));
  }

  /* =========================================================================
     LINKS & DYNAMIC FILTER PROFILE CHECKER / SCANNER
     ========================================================================= */
  function initLinkgenUi() {
    if (!state.lgInit) {
      state.lgInit = true;
      const menu = $('lgFilterMenu');
      if (menu) {
        menu.innerHTML = FILTER_PROFILES.map(name => `
          <button class="lg-dd__item${state.lgFilters.includes(name) ? ' on' : ''}" type="button" data-f="${esc(name)}">
            <span class="lg-check"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg></span>
            <span>${esc(name)}</span>
          </button>
        `).join('');
        menu.querySelectorAll('.lg-dd__item').forEach(item => {
          item.addEventListener('click', e => {
            e.stopPropagation();
            const name = item.dataset.f;
            const i = state.lgFilters.indexOf(name);
            if (i === -1) state.lgFilters.push(name);
            else if (state.lgFilters.length > 1) state.lgFilters.splice(i, 1);
            item.classList.toggle('on', state.lgFilters.includes(name));
            syncFilterLabel();
          });
        });
      }
      $('lgFilterBtn')?.addEventListener('click', e => { e.stopPropagation(); $('lgFilterDd')?.classList.toggle('open'); });
      document.addEventListener('click', () => $('lgFilterDd')?.classList.remove('open'));
      $('lgCountDec')?.addEventListener('click', () => { state.lgCount = Math.max(1, state.lgCount - 1); $('lgCount').textContent = state.lgCount; });
      $('lgCountInc')?.addEventListener('click', () => { state.lgCount = Math.min(5, state.lgCount + 1); $('lgCount').textContent = state.lgCount; });
      $('lgGenBtn')?.addEventListener('click', generateMirrors);
      $('lgScanBtn')?.addEventListener('click', scanDomain);
      $('ltQuickWeb')?.addEventListener('click', () => goView('web'));
      $('ltQuickDetach')?.addEventListener('click', openDetached);
    }
    syncFilterLabel();
  }

  function syncFilterLabel() {
    const lbl = $('lgFilterLabel');
    if (!lbl) return;
    lbl.textContent = state.lgFilters.length === 1 ? state.lgFilters[0] : `${state.lgFilters[0]} +${state.lgFilters.length - 1}`;
  }

  async function generateMirrors() {
    const out = $('lgResults');
    const byod = ($('lgByodInput')?.value || '').trim();
    if (!out) return;
    out.innerHTML = '<div style="font:500 12.5px var(--mono);color:var(--ink-3);padding:8px 2px;">Checking live mirrors...</div>';
    try {
      const res = await fetch('/api/linkgen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters: state.lgFilters, count: state.lgCount, byodDomain: byod })
      });
      const data = await res.json();
      const links = Array.isArray(data.links) ? data.links : [];
      out.innerHTML = links.map(item => `
        <div class="lg-res-item">
          <div class="lg-res-main">
            <div class="lg-res-meta"><span>${esc(item.provider)}</span><span>·</span><span>${esc(item.status || 'ok')}</span>${item.latency ? `<span>· ${item.latency}ms</span>` : ''}</div>
            <a class="lg-res-url" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.url)}</a>
          </div>
          <button class="btn btn--sm" type="button" data-copy="${esc(item.url)}">Copy</button>
        </div>
      `).join('');
      out.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => navigator.clipboard?.writeText(b.dataset.copy).then(() => toast('Copied Link'))));
    } catch {
      out.innerHTML = '<div style="font-size:13px;color:#ff8a8a;padding:8px 2px;">Could not reach mirror checker.</div>';
    }
  }

  async function scanDomain() {
    const out = $('lgScanResults');
    const target = ($('lgScanInput')?.value || '').trim();
    if (!out) return;
    if (!target) { toast('Enter a domain or URL'); return; }
    out.innerHTML = '<div style="font:500 12.5px var(--mono);color:var(--ink-3);padding:8px 2px;">Running live DNS + TLS + HTTP scan...</div>';
    try {
      const res = await fetch('/api/linkgen/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target })
      });
      const data = await res.json();
      const cards = (data.results || []).map(r => `
        <div class="lg-scan-card ${esc(r.status)}">
          <div class="lg-scan-head"><span>${esc(r.filter)}</span><span class="lg-scan-badge">${esc((r.status || 'ok').toUpperCase())}</span></div>
          <div class="lg-scan-detail">${esc(r.detail)}</div>
        </div>
      `).join('');
      out.innerHTML = `<div class="lg-scan-grid">${cards}</div>`;
    } catch {
      out.innerHTML = '<div style="font-size:13px;color:#ff8a8a;padding:8px 2px;">Scan failed.</div>';
    }
  }

  /* =========================================================================
     SETTINGS: CLOAK, ROUTING ENGINE, TYPEABLE PANIC INPUT, DETACH, EFFECTS
     ========================================================================= */
  function initSettings() {
    let savedCloakId = localStorage.getItem(STORAGE.cloak) || 'khan';
    if (!CLOAKS.some(c => c.id === savedCloakId)) savedCloakId = 'khan';

    const cloakBox = $('cloakPicks');
    if (cloakBox) {
      cloakBox.innerHTML = CLOAKS.map(c => `
        <button class="pick${c.id === savedCloakId ? ' on' : ''}" type="button" data-cloak="${c.id}">
          <img src="${esc(c.icon)}" alt="">
          <span>${esc(c.name)}</span>
          <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
        </button>
      `).join('');
      cloakBox.querySelectorAll('.pick').forEach(btn => btn.addEventListener('click', () => applyCloak(btn.dataset.cloak)));
    }
    applyCloak(savedCloakId, true);

    const routeSeg = $('routeSeg');
    const rawSavedEng = localStorage.getItem(STORAGE.engine);
    const savedEng = ['scramjet', 'rammerhead'].includes(rawSavedEng) ? rawSavedEng : 'scramjet';
    if (rawSavedEng && rawSavedEng !== savedEng) localStorage.setItem(STORAGE.engine, savedEng);
    const syncRouteNotes = eng => {
      document.querySelectorAll('#routeNotes .route-note').forEach(n => n.classList.toggle('on', n.dataset.engNote === eng));
    };
    syncRouteNotes(savedEng);
    routeSeg?.querySelectorAll('button').forEach(btn => {
      const val = btn.dataset.eng || btn.dataset.v || 'scramjet';
      btn.classList.toggle('on', val === savedEng);
      btn.addEventListener('click', () => {
        localStorage.setItem(STORAGE.engine, val);
        routeSeg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
        syncSeg(routeSeg);
        syncRouteNotes(val);
        toast(`Routing: ${btn.textContent}`);
      });
    });

    const escBox = $('escPicks');
    const savedEsc = localStorage.getItem(STORAGE.escapeUrl) || ESCAPES[0].url;
    if (escBox) {
      escBox.innerHTML = ESCAPES.map(e => `
        <button class="pick${savedEsc === e.url ? ' on' : ''}" type="button" data-esc="${esc(e.url)}">
          <img src="${esc(e.icon)}" alt="">
          <span>${esc(e.name)}</span>
          <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
        </button>
      `).join('');
      escBox.querySelectorAll('.pick').forEach(btn => {
        btn.addEventListener('click', () => {
          localStorage.setItem(STORAGE.escapeUrl, btn.dataset.esc);
          escBox.querySelectorAll('.pick').forEach(b => b.classList.toggle('on', b === btn));
          toast(`Panic Redirect: ${btn.querySelector('span')?.textContent}`);
        });
      });
    }

    const pkDisplay = $('panicKey');
    const pkInput = $('panicKeyInput');
    const setPanicKeyVal = (rawKey) => {
      const k = rawKey === 'Spacebar' ? ' ' : rawKey;
      if (!k) return;
      localStorage.setItem(STORAGE.panicKey, k);
      const label = k === ' ' ? 'Space' : k;
      if (pkDisplay) pkDisplay.textContent = label;
      if (pkInput) pkInput.value = label;
    };
    const savedPk = localStorage.getItem(STORAGE.panicKey) || '`';
    if (pkDisplay) pkDisplay.textContent = savedPk === ' ' ? 'Space' : savedPk;
    if (pkInput) pkInput.value = savedPk === ' ' ? 'Space' : savedPk;

    pkInput?.addEventListener('keydown', ev => {
      if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(ev.key)) return;
      if (ev.key === 'Backspace' || ev.key === 'Delete') return;
      if (ev.key === 'Enter') {
        ev.preventDefault();
        const v = pkInput.value.trim();
        if (v) { setPanicKeyVal(v === 'Space' ? ' ' : v); toast(`Panic key set to ${v}`); }
        return;
      }
      if (ev.key.length > 1 || ev.key === ' ') {
        ev.preventDefault();
        setPanicKeyVal(ev.key);
        toast(`Panic key set to ${ev.key === ' ' ? 'Space' : ev.key}`);
      }
    });
    pkInput?.addEventListener('input', () => {
      const val = pkInput.value;
      if (val.length === 1) setPanicKeyVal(val);
    });
    $('panicSave')?.addEventListener('click', () => {
      const v = (pkInput?.value || '').trim();
      if (!v) return;
      setPanicKeyVal(v.toLowerCase() === 'space' ? ' ' : v);
      toast(`Panic key set to ${v}`);
    });

    window.addEventListener('keydown', ev => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target?.tagName)) return;
      const pk = localStorage.getItem(STORAGE.panicKey) || '`';
      if (ev.key === pk) triggerPanic();
    });

    $('abBtn')?.addEventListener('click', openDetached);

    const fxSeg = $('fxSeg');
    const applyFx = (mode) => {
      state.fxMode = mode;
      localStorage.setItem(STORAGE.fxMode, mode);
      document.documentElement.classList.toggle('lite', mode === 'lite');
      fxSeg?.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === mode));
      syncSeg(fxSeg);
    };
    applyFx(state.fxMode);
    fxSeg?.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => applyFx(btn.dataset.v)));

    const togXmas = $('togXmas');
    if (togXmas) {
      togXmas.checked = localStorage.getItem('async_xmas') !== '0';
      document.documentElement.classList.toggle('xmas', togXmas.checked);
      togXmas.addEventListener('change', () => {
        document.documentElement.classList.toggle('xmas', togXmas.checked);
        localStorage.setItem('async_xmas', togXmas.checked ? '1' : '0');
      });
    }
    const togRain = $('togRain');
    if (togRain) {
      togRain.checked = state.rainOn;
      togRain.addEventListener('change', () => { state.rainOn = togRain.checked; localStorage.setItem(STORAGE.rain, state.rainOn ? '1' : '0'); });
    }
    const togSmooth = $('togSmooth');
    const applyGlass = () => document.documentElement.classList.toggle('no-glass', !state.smoothOn);
    applyGlass();
    if (togSmooth) {
      togSmooth.checked = state.smoothOn;
      togSmooth.addEventListener('change', () => {
        state.smoothOn = togSmooth.checked;
        localStorage.setItem(STORAGE.smooth, state.smoothOn ? '1' : '0');
        applyGlass();
      });
    }

    const selCursor = $('selCursor');
    const applyCursor = (val) => {
      document.documentElement.dataset.cursor = val || 'default';
      localStorage.setItem('async_cursor', val || 'default');
    };
    const savedCur = localStorage.getItem('async_cursor') || 'default';
    applyCursor(savedCur);
    if (selCursor) {
      selCursor.value = savedCur;
      selCursor.addEventListener('change', () => applyCursor(selCursor.value));
    }

    const selBg = $('selBg');
    const applyBg = (val) => {
      document.documentElement.dataset.bg = val || 'obsidian';
      localStorage.setItem('async_bg_style', val || 'obsidian');
    };
    const savedBg = localStorage.getItem('async_bg_style') || 'obsidian';
    applyBg(savedBg);
    if (selBg) {
      selBg.value = savedBg;
      selBg.addEventListener('change', () => applyBg(selBg.value));
    }
    const togFpSpoof = $('togFpSpoof');
    if (togFpSpoof) {
      togFpSpoof.checked = localStorage.getItem('async_fp_spoof') !== '0';
      togFpSpoof.addEventListener('change', () => {
        localStorage.setItem('async_fp_spoof', togFpSpoof.checked ? '1' : '0');
        toast(togFpSpoof.checked ? 'Fingerprint protection enabled' : 'Fingerprint protection disabled');
      });
    }
    const togStripRef = $('togStripRef');
    if (togStripRef) {
      togStripRef.checked = localStorage.getItem('async_strip_ref') !== '0';
      togStripRef.addEventListener('change', () => {
        localStorage.setItem('async_strip_ref', togStripRef.checked ? '1' : '0');
        toast(togStripRef.checked ? 'Referrer stripping enabled' : 'Referrer stripping disabled');
      });
    }

    initHoldWipe();
    updateDataCounts();
  }

  function applyCloak(id, silent) {
    const c = CLOAKS.find(x => x.id === id) || CLOAKS[0];
    localStorage.setItem(STORAGE.cloak, c.id);
    document.title = c.title;
    document.querySelectorAll("link[rel*='icon']").forEach(el => el.remove());
    const link = document.createElement('link');
    link.id = 'cloak-icon';
    link.rel = 'icon';
    link.href = c.icon;
    document.head.appendChild(link);
    if ($('mockTitle')) $('mockTitle').textContent = c.title;
    if ($('mockIcon')) $('mockIcon').src = c.icon;
    $('cloakPicks')?.querySelectorAll('.pick').forEach(b => b.classList.toggle('on', b.dataset.cloak === c.id));
    if (!silent) toast(`Disguise: ${c.name}`);
  }

  function triggerPanic() {
    const u = localStorage.getItem(STORAGE.escapeUrl) || 'https://www.khanacademy.org';
    window.location.replace(/^https?:\/\//i.test(u) ? u : 'https://' + u);
  }

  function openDetached() {
    const win = window.open('about:blank', '_blank');
    if (!win) { toast('Popup blocked — allow popups'); return; }
    const c = CLOAKS.find(x => x.id === (localStorage.getItem(STORAGE.cloak) || 'khan')) || CLOAKS[0];
    win.document.open();
    win.document.write(`<!doctype html><html><head><title>${esc(c.title)}</title><link rel="icon" href="${esc(c.icon)}"><style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;overflow:hidden;background:#0a0a0f}</style></head><body><iframe src="${esc(window.location.href)}" allowfullscreen></iframe></body></html>`);
    win.document.close();
  }

  function initHoldWipe() {
    const btn = $('wipeBtn');
    const bar = btn?.querySelector('i');
    if (!btn || !bar) return;
    let raf = 0, t0 = 0;
    const cancel = () => { cancelAnimationFrame(raf); bar.style.transform = 'scaleX(0)'; };
    const start = () => {
      t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / 1100);
        bar.style.transform = `scaleX(${p})`;
        if (p < 1) raf = requestAnimationFrame(step);
        else { localStorage.clear(); window.location.reload(); }
      };
      raf = requestAnimationFrame(step);
    };
    btn.addEventListener('pointerdown', start);
    btn.addEventListener('pointerup', cancel);
    btn.addEventListener('pointerleave', cancel);
    btn.addEventListener('pointercancel', cancel);
  }

  function updateDataCounts() {
    if ($('dataFav')) $('dataFav').textContent = state.favs.length;
    if ($('dataRec')) $('dataRec').textContent = state.recent.length;
  }

  /* =========================================================================
     COMMAND PALETTE (Ctrl+K) & DISCORD MODAL (#dc)
     ========================================================================= */
  function initPalette() {
    $('palBtn')?.addEventListener('click', openPalette);
    $('homeSearch')?.addEventListener('click', openPalette);
    $('palScrim')?.addEventListener('click', closePalette);
    $('palQ')?.addEventListener('input', () => renderPaletteRows($('palQ').value.trim()));

    window.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        state.palOpen ? closePalette() : openPalette();
      } else if (e.key === '/' && !state.palOpen && !['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) {
        e.preventDefault();
        openPalette();
      } else if (state.palOpen) {
        if (e.key === 'Escape') closePalette();
        else if (e.key === 'ArrowDown') { e.preventDefault(); movePalSelection(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); movePalSelection(-1); }
        else if (e.key === 'Enter') { e.preventDefault(); state.palItems[state.palIdx]?.run(); }
      }
    });
  }

  function openPalette() {
    const pal = $('pal');
    if (!pal) return;
    pal.hidden = false;
    state.palOpen = true;
    document.documentElement.classList.add('locked');
    if ($('palQ')) { $('palQ').value = ''; $('palQ').focus(); }
    renderPaletteRows('');
  }

  function closePalette() {
    if ($('pal')) $('pal').hidden = true;
    state.palOpen = false;
    document.documentElement.classList.remove('locked');
  }

  function renderPaletteRows(q) {
    const rows = $('palRows');
    if (!rows) return;
    const ql = q.toLowerCase();
    const actions = [];
    if (q) {
      actions.push({ label: `Open "${q}" in Browser`, meta: 'Browser', svg: PAL_ICONS.web, run: () => { closePalette(); openWeb(q, { newTab: true }); } });
    }
    const navActions = [
      { label: 'Browser', meta: 'App', svg: PAL_ICONS.web, run: () => { closePalette(); goView('web'); } },
      { label: 'Games', meta: 'Entertainment', svg: PAL_ICONS.games, run: () => { closePalette(); goView('games'); } },
      { label: 'Roblox', meta: 'Entertainment', svg: PAL_ICONS.games, run: () => { closePalette(); goView('roblox'); } },
      { label: 'Music', meta: 'Entertainment', svg: PAL_ICONS.music || PAL_ICONS.games, run: () => { closePalette(); goView('music'); } },
      { label: 'Cinema', meta: 'Entertainment', svg: PAL_ICONS.apps, run: () => { closePalette(); goView('movies'); } },
      { label: 'Aiden', meta: 'Assistant', svg: PAL_ICONS.ai, run: () => { closePalette(); goView('ai'); } },
      { label: 'Chat', meta: 'Social', svg: PAL_ICONS.chat, run: () => { closePalette(); goView('chat'); } },
      { label: 'Links & Mirrors', meta: 'System', svg: PAL_ICONS.links, run: () => { closePalette(); goView('links'); } },
      { label: 'Surprise Me', meta: 'Action', svg: PAL_ICONS.dice, run: () => { closePalette(); startSurpriseSpinner(); } },
      { label: state.user ? `Profile (@${state.user.username})` : 'Sign In / Create Account', meta: 'Account', svg: PAL_ICONS.user, run: () => { closePalette(); if (state.user) goView('profile'); else AsyncAuth.open('login'); } },
      { label: 'Settings', meta: 'System', svg: PAL_ICONS.set, run: () => { closePalette(); goView('set'); } },
      { label: 'Async Discord', meta: 'Community', svg: PAL_ICONS.discord, run: () => { closePalette(); openDiscord(); } }
    ];
    navActions.filter(a => !q || a.label.toLowerCase().includes(ql)).forEach(a => actions.push(a));

    const matchedGames = (q ? state.games.filter(g => g.name.toLowerCase().includes(ql)) : state.games)
      .slice(0, 12)
      .map(g => ({ label: g.name, meta: g.category, img: g.image, svg: PAL_ICONS.games, run: () => { closePalette(); launchGame(g); } }));

    state.palItems = [...actions, ...matchedGames];
    state.palIdx = 0;

    if (!state.palItems.length) {
      rows.innerHTML = '<div class="pal__none">Nothing matched that query.</div>';
      if ($('palHl')) $('palHl').style.opacity = '0';
      return;
    }

    rows.innerHTML = state.palItems.map((it, idx) => `
      <button class="pr${idx === 0 ? ' on' : ''}" type="button" data-idx="${idx}">
        <span class="pr__v">${it.img ? `<img src="${esc(it.img)}" alt="">` : (it.svg || PAL_ICONS.web)}</span>
        <span class="pr__t">${esc(it.label)}</span>
        <span class="pr__m">${esc(it.meta)}</span>
        <span class="pr__e"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/></svg></span>
      </button>
    `).join('');

    rows.querySelectorAll('.pr').forEach(btn => {
      const i = Number(btn.dataset.idx);
      btn.addEventListener('mouseenter', () => { state.palIdx = i; syncPalHighlight(); });
      btn.addEventListener('click', () => state.palItems[i]?.run());
    });
    requestAnimationFrame(() => syncPalHighlight());
  }

  function movePalSelection(delta) {
    if (!state.palItems.length) return;
    state.palIdx = (state.palIdx + delta + state.palItems.length) % state.palItems.length;
    syncPalHighlight();
  }

  function syncPalHighlight() {
    const hl = $('palHl');
    const row = $('palRows')?.querySelector(`.pr[data-idx="${state.palIdx}"]`);
    $('palRows')?.querySelectorAll('.pr').forEach(r => r.classList.toggle('on', Number(r.dataset.idx) === state.palIdx));
    if (hl && row) {
      hl.style.opacity = '1';
      hl.style.transform = `translate3d(0,${row.offsetTop}px,0)`;
      row.scrollIntoView({ block: 'nearest' });
    }
  }

  function initDiscordModal() {
    document.querySelectorAll('[data-dc]').forEach(el => el.addEventListener('click', openDiscord));
    $('dcClose')?.addEventListener('click', closeDiscord);
    $('dcScrim')?.addEventListener('click', closeDiscord);
    $('dcCopy')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(DISCORD_INVITE).then(() => {
        $('dcCopy')?.classList.add('ok');
        toast('Copied Invite Link');
        setTimeout(() => $('dcCopy')?.classList.remove('ok'), 1800);
      });
    });
  }

  function openDiscord() {
    if ($('dc')) $('dc').hidden = false;
    document.documentElement.classList.add('locked');
  }

  function closeDiscord() {
    if ($('dc')) $('dc').hidden = true;
    document.documentElement.classList.remove('locked');
  }

  /* =========================================================================
     BOOT
     ========================================================================= */
  const AsyncRoblox = {
    initialized: false,
    items: [],
    rbxSession: null,
    activeDetail: null,
    activePlace: null,
    pendingLaunch: null,

    getAsyncToken() {
      return localStorage.getItem('async_chat_token') || '';
    },

    getLocalRobloxCookie() {
      try {
        const jar = JSON.parse(localStorage.getItem('blox.cookies') || '[]');
        if (Array.isArray(jar)) {
          const hit = jar.find(c => c && c.name === '.ROBLOSECURITY' && c.value);
          if (hit) return String(hit.value);
        }
      } catch {}
      try {
        const ls = localStorage.getItem('roblosecurity') || '';
        if (ls) return ls;
      } catch {}
      try {
        const m = document.cookie.match(/(?:^|;\s*)\.ROBLOSECURITY=([^;]+)/);
        if (m && m[1]) return decodeURIComponent(m[1]);
      } catch {}
      return '';
    },

    saveRobloxCookie(cookieVal, username) {
      const val = String(cookieVal || '').trim();
      if (!val) return;
      try {
        let jar = [];
        try { jar = JSON.parse(localStorage.getItem('blox.cookies') || '[]'); } catch {}
        if (!Array.isArray(jar)) jar = [];
        jar = jar.filter(c => !(c && c.name === '.ROBLOSECURITY'));
        jar.push({ name: '.ROBLOSECURITY', value: val, domain: 'roblox.com', hostOnly: false, path: '/', expires: 0 });
        localStorage.setItem('blox.cookies', JSON.stringify(jar));
        localStorage.setItem('roblosecurity', val);
        if (username) localStorage.setItem('rbx_username', username);
      } catch {}
    },

    clearRobloxCookie() {
      try {
        let jar = [];
        try { jar = JSON.parse(localStorage.getItem('blox.cookies') || '[]'); } catch {}
        if (Array.isArray(jar)) {
          localStorage.setItem('blox.cookies', JSON.stringify(jar.filter(c => !(c && c.name === '.ROBLOSECURITY'))));
        }
        localStorage.removeItem('roblosecurity');
        localStorage.removeItem('rbx_username');
      } catch {}
    },

    updateAccountBar() {
      const cookie = this.getLocalRobloxCookie();
      const linked = Boolean(cookie || this.rbxSession?.linked);
      const uname = this.rbxSession?.robloxUsername || localStorage.getItem('rbx_username') || '';
      if ($('rbxAccountTitle')) {
        $('rbxAccountTitle').textContent = linked ? (uname ? `Roblox · @${uname}` : 'Roblox Connected') : 'WebBlox Ready';
      }
      if ($('rbxAccountSub')) {
        $('rbxAccountSub').textContent = linked
          ? 'Session active — click any game to launch instantly.'
          : 'Sign in with Roblox once to play any experience.';
      }
      if ($('rbxSignInOpenBtn')) $('rbxSignInOpenBtn').hidden = linked;
      if ($('robloxUnlinkBtn')) $('robloxUnlinkBtn').hidden = !linked;
    },

    async syncState() {
      const token = this.getAsyncToken();
      if (token) {
        try {
          const res = await fetch('/api/roblox/session', {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            this.rbxSession = data;
            if (data.linked && data.cookie) {
              this.saveRobloxCookie(data.cookie, data.robloxUsername || '');
            }
          }
        } catch {}
      }
      this.updateAccountBar();
    },

    activate() {
      if (!this.initialized) {
        this.initialized = true;
        this.bind();
      }
      if (!this.items.length) this.search('popular');
      this.syncState();
    },

    bind() {
      $('rbxSignInOpenBtn')?.addEventListener('click', () => this.openSignInModal('', 'WebBlox'));
      $('rbxModalCloseBtn')?.addEventListener('click', () => this.closeSignInModal());
      $('rbxModalSkipBtn')?.addEventListener('click', () => {
        const p = this.pendingLaunch || { placeId: '', title: 'WebBlox' };
        this.closeSignInModal();
        this.launchStage(p.placeId, p.title);
      });
      $('rbxModalCookieToggle')?.addEventListener('click', () => {
        const f = $('rbxManualLinkForm');
        if (f) f.hidden = !f.hidden;
      });
      $('rbxModalDoneBtn')?.addEventListener('click', async () => {
        const ok = await this.checkAndFinishModalSignIn(false);
        if (!ok && $('rbxModalStatus')) {
          $('rbxModalStatus').textContent = 'Still waiting for Roblox login — finish signing in above or paste cookie.';
        }
      });
      $('rbxManualLinkForm')?.addEventListener('submit', async e => {
        e.preventDefault();
        const cookieVal = ($('rbxCookieIn')?.value || '').trim();
        if (!cookieVal) return;
        await this.verifyAndLink(cookieVal);
      });
      $('robloxUnlinkBtn')?.addEventListener('click', async () => {
        const token = this.getAsyncToken();
        if (token) {
          await fetch('/api/roblox/unlink', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
          }).catch(() => {});
        }
        this.clearRobloxCookie();
        this.rbxSession = null;
        $('v-roblox')?.classList.remove('in-detail', 'in-stage');
        this.updateAccountBar();
        toast('Signed out of Roblox');
      });
      $('robloxSearchForm')?.addEventListener('submit', e => {
        e.preventDefault();
        const q = ($('robloxSearchIn')?.value || '').trim();
        this.search(q || 'popular');
      });
      $('robloxChips')?.addEventListener('click', e => {
        const b = e.target.closest('.mus-tab[data-rq]');
        if (!b) return;
        document.querySelectorAll('#robloxChips .mus-tab').forEach(x => x.classList.toggle('on', x === b));
        this.search(b.dataset.rq);
      });
      $('robloxLaunchBtn')?.addEventListener('click', () => this.openStage('', 'WebBlox'));
      $('rbxDetailBackBtn')?.addEventListener('click', () => $('v-roblox')?.classList.remove('in-detail'));
      $('rbxDetailPlayBtn')?.addEventListener('click', () => {
        if (this.activeDetail) this.openStage(this.activeDetail.placeId, this.activeDetail.name);
      });
      $('robloxBackBtn')?.addEventListener('click', () => $('v-roblox')?.classList.remove('in-stage'));
      $('robloxReloadBtn')?.addEventListener('click', () => {
        const f = $('robloxFrame');
        if (f && f.src) f.src = f.src;
      });
      $('robloxPopBtn')?.addEventListener('click', () => {
        const f = $('robloxFrame');
        window.open(f?.src || WEBBLOX_URL, '_blank', 'noopener');
      });
      $('robloxFullBtn')?.addEventListener('click', () => {
        const st = $('robloxStage');
        if (!document.fullscreenElement) st?.requestFullscreen?.();
        else document.exitFullscreen?.();
      });
    },

    openSignInModal(placeId, title) {
      this.pendingLaunch = { placeId: placeId || '', title: title || 'WebBlox' };
      const modal = $('rbxSignInModal');
      const frame = $('rbxSignInFrame');
      if (frame) frame.src = '/api/proxy?url=' + encodeURIComponent('https://www.roblox.com/login');
      if ($('rbxModalStatus')) $('rbxModalStatus').textContent = 'Sign in above (Email One-Time Code works fastest). Auto-detecting session...';
      if (modal) modal.hidden = false;
      this.startAutoLinkWatch();
    },

    closeSignInModal() {
      if (this._linkTimer) {
        clearInterval(this._linkTimer);
        this._linkTimer = null;
      }
      const modal = $('rbxSignInModal');
      const frame = $('rbxSignInFrame');
      if (modal) modal.hidden = true;
      if (frame) frame.src = 'about:blank';
    },

    startAutoLinkWatch() {
      if (this._linkTimer) clearInterval(this._linkTimer);
      let tries = 0;
      this._linkTimer = setInterval(async () => {
        tries += 1;
        if (tries > 150 || $('rbxSignInModal')?.hidden) {
          clearInterval(this._linkTimer);
          this._linkTimer = null;
          return;
        }
        await this.checkAndFinishModalSignIn(true);
      }, 2000);
    },

    async checkAndFinishModalSignIn(silent = true) {
      const localC = this.getLocalRobloxCookie();
      if (localC) {
        const p = this.pendingLaunch;
        this.closeSignInModal();
        this.updateAccountBar();
        if (p) this.launchStage(p.placeId, p.title);
        return true;
      }
      if (this.getAsyncToken()) {
        return await this.verifyAndLink('', silent);
      }
      return false;
    },

    async verifyAndLink(cookieVal, silent = false) {
      const token = this.getAsyncToken();
      const rawCookie = String(cookieVal || '').trim();
      if (rawCookie) {
        this.saveRobloxCookie(rawCookie, '');
        if ($('rbxCookieIn')) $('rbxCookieIn').value = '';
        toast('Roblox session saved');
        if (token) {
          fetch('/api/roblox/link', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ cookie: rawCookie })
          }).then(r => r.ok ? r.json() : null).then(d => {
            if (d?.linked) {
              this.rbxSession = d;
              if (d.robloxUsername) this.saveRobloxCookie(rawCookie, d.robloxUsername);
              this.updateAccountBar();
            }
          }).catch(() => {});
        }
        const p = this.pendingLaunch;
        this.closeSignInModal();
        this.updateAccountBar();
        if (p) this.launchStage(p.placeId, p.title);
        return true;
      }
      if (!token) return false;
      try {
        const res = await fetch('/api/roblox/link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ cookie: '' })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.linked) return false;
        this.rbxSession = data;
        if (data.cookie) this.saveRobloxCookie(data.cookie, data.robloxUsername || '');
        toast(`Signed in as @${data.robloxUsername || 'Roblox user'}`);
        const p = this.pendingLaunch;
        this.closeSignInModal();
        this.updateAccountBar();
        if (p) this.launchStage(p.placeId, p.title);
        return true;
      } catch {
        return false;
      }
    },

    async search(q) {
      const grid = $('robloxGrid');
      if (grid) grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--ink-3);">Searching Roblox experiences...</div>';
      try {
        const r = await fetch('/api/roblox/search?q=' + encodeURIComponent(q || 'popular'));
        const d = await r.json();
        this.items = Array.isArray(d.items) ? d.items : [];
        this.renderGrid();
      } catch {
        if (grid) grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:#ff9e9e;">Could not load Roblox experiences right now.</div>';
      }
    },

    renderGrid() {
      const grid = $('robloxGrid');
      if (!grid) return;
      if (!this.items.length) {
        grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--ink-3);">No Roblox experiences matched that search.</div>';
        return;
      }
      grid.innerHTML = this.items.map((g, i) => `
        <div class="rbx-card" data-rbx-card="${i}" style="cursor:pointer;">
          <div class="rbx-card__art">
            ${g.thumbnail ? `<img src="${esc(g.thumbnail)}" alt="${esc(g.name)}" loading="lazy" onerror="this.style.display='none'">` : ''}
          </div>
          <div class="rbx-card__name" title="${esc(g.name)}">${esc(g.name)}</div>
          <div class="rbx-card__sub">
            <span style="overflow:hidden;text-overflow:ellipsis;">by ${esc(g.creator)}</span>
            ${g.playing ? `<span style="color:#93c5fd;flex:none;">${g.playing >= 1000 ? (g.playing / 1000).toFixed(1) + 'K' : g.playing} playing</span>` : ''}
          </div>
          <button class="btn btn--solid btn--sm rbx-card__play" type="button" data-rbx-idx="${i}">View &amp; Play</button>
        </div>
      `).join('');

      grid.querySelectorAll('[data-rbx-card]').forEach(card => {
        card.addEventListener('click', e => {
          const item = this.items[Number(card.dataset.rbxCard)];
          if (!item) return;
          if (e.target.closest('[data-rbx-idx]')) {
            this.openDetail(item);
          } else {
            this.openDetail(item);
          }
        });
      });
    },

    async openDetail(item) {
      const sec = $('v-roblox');
      this.activeDetail = { ...item };
      sec?.classList.remove('in-stage');
      sec?.classList.add('in-detail');
      if ($('rbxDetailTitle')) $('rbxDetailTitle').textContent = item.name || 'Experience';
      if ($('rbxDetailCreator')) $('rbxDetailCreator').textContent = `by ${item.creator || 'Roblox Creator'}`;
      if ($('rbxDetailDesc')) $('rbxDetailDesc').textContent = 'Loading description and media...';
      if ($('rbxDetailStats')) $('rbxDetailStats').innerHTML = '';
      if ($('rbxDetailHero')) {
        $('rbxDetailHero').innerHTML = item.thumbnail
          ? `<img src="${esc(item.thumbnail)}" alt="${esc(item.name)}">`
          : '';
      }
      if ($('rbxDetailThumbs')) $('rbxDetailThumbs').innerHTML = '';

      if (!item.universeId) return;
      try {
        const res = await fetch('/api/roblox/game/' + encodeURIComponent(item.universeId));
        if (!res.ok) return;
        const d = await res.json();
        this.activeDetail = { ...item, ...d, placeId: d.placeId || item.placeId };
        if ($('rbxDetailTitle')) $('rbxDetailTitle').textContent = d.name || item.name;
        if ($('rbxDetailCreator')) $('rbxDetailCreator').textContent = `by ${d.creator || item.creator}${d.verified ? ' ✓' : ''}`;
        if ($('rbxDetailDesc')) $('rbxDetailDesc').textContent = d.description || 'No description provided.';
        if ($('rbxDetailStats')) {
          const fmt = n => n >= 1e9 ? (n / 1e9).toFixed(1) + 'B+' : (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M+' : (n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n || 0)));
          $('rbxDetailStats').innerHTML = `
            <div class="rbx-stat"><small>Active</small><b>${fmt(d.playing)}</b></div>
            <div class="rbx-stat"><small>Visits</small><b>${fmt(d.visits)}</b></div>
            <div class="rbx-stat"><small>Favorites</small><b>${fmt(d.favorites)}</b></div>
            <div class="rbx-stat"><small>Server Size</small><b>${d.maxPlayers || '—'}</b></div>
          `;
        }
        const media = Array.isArray(d.media) ? d.media : [];
        const renderHero = m => {
          const hero = $('rbxDetailHero');
          if (!hero || !m) return;
          if (m.type === 'video' && m.videoHash) {
            hero.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(m.videoHash)}?rel=0" allowfullscreen allow="autoplay; encrypted-media"></iframe>`;
          } else if (m.imageUrl) {
            hero.innerHTML = `<img src="${esc(m.imageUrl)}" alt="${esc(d.name)}">`;
          }
        };
        if (media.length) {
          renderHero(media[0]);
          const thumbs = $('rbxDetailThumbs');
          if (thumbs) {
            thumbs.innerHTML = media.map((m, idx) => {
              const imgUrl = m.type === 'video'
                ? `https://i.ytimg.com/vi/${encodeURIComponent(m.videoHash)}/mqdefault.jpg`
                : m.imageUrl;
              return `<button class="rbx-detail__thumb${idx === 0 ? ' on' : ''}" type="button" data-m-idx="${idx}"><img src="${esc(imgUrl)}" alt=""></button>`;
            }).join('');
            thumbs.querySelectorAll('[data-m-idx]').forEach(tb => {
              tb.addEventListener('click', () => {
                thumbs.querySelectorAll('.rbx-detail__thumb').forEach(x => x.classList.toggle('on', x === tb));
                renderHero(media[Number(tb.dataset.mIdx)]);
              });
            });
          }
        }
      } catch {}
    },

    openStage(placeId, title) {
      const hasSession = Boolean(this.getLocalRobloxCookie() || this.rbxSession?.linked);
      if (!hasSession) {
        this.openSignInModal(placeId, title);
        return;
      }
      this.launchStage(placeId, title);
    },

    launchStage(placeId, title) {
      if (this.rbxSession?.cookie) {
        this.saveRobloxCookie(this.rbxSession.cookie, this.rbxSession.robloxUsername || '');
      }
      this.activePlace = { placeId, title };
      const sec = $('v-roblox');
      const f = $('robloxFrame');
      const lbl = $('robloxStageTitle');
      const urlEl = $('robloxStageUrl');
      const bootEl = $('robloxBoot');
      if (lbl) lbl.textContent = title || 'WebBlox';
      if (urlEl) urlEl.textContent = '/blox/';
      if (bootEl) bootEl.hidden = true;
      const wispQs = `wisp=${encodeURIComponent(WEBBLOX_WISP)}`;
      if (f) {
        f.hidden = false;
        f.src = placeId ? `${WEBBLOX_URL}?placeId=${encodeURIComponent(placeId)}&${wispQs}` : `${WEBBLOX_URL}?${wispQs}`;
      }
      sec?.classList.add('in-stage');
    }
  };

  const AsyncVM = {
    started: false,
    booted: false,
    containerId: null,
    pollTimer: null,
    getHeaders() {
      const h = { 'Content-Type': 'application/json' };
      try {
        const k = localStorage.getItem('async_xcloud_key');
        if (k) h['x-xcloud-key'] = k;
      } catch {}
      return h;
    },
    log(msg) {
      const box = $('vmLogBox');
      if (!box) return;
      box.textContent += (box.textContent ? '\n' : '') + msg;
      box.scrollTop = box.scrollHeight;
    },
    setStatus(kind, label) {
      const pill = $('vmStatusPill');
      const txt = $('vmStatusText');
      if (pill) {
        pill.classList.remove('boot', 'run', 'err');
        if (kind) pill.classList.add(kind);
      }
      if (txt) txt.textContent = label;
    },
    async checkStatus() {
      try {
        const r = await fetch('/api/xcloud/status', { headers: this.getHeaders() });
        const d = await r.json();
        if ($('vmKeyBox')) $('vmKeyBox').hidden = Boolean(d.configured);
      } catch {}
    },
    connectStream(url, containerId) {
      const frame = $('vmFrame');
      if (!frame || !url) return;
      const finalUrl = url.endsWith('/') ? url : `${url}/`;
      this.containerId = containerId || this.containerId;
      this.booted = true;
      frame.src = finalUrl;
      if ($('vmOverlay')) $('vmOverlay').hidden = true;
      if ($('vmStopBtn')) $('vmStopBtn').hidden = !this.containerId;
      if ($('vmStartOverlayBtn')) $('vmStartOverlayBtn').disabled = false;
      this.setStatus('run', 'Running');
      this.log(`[xcloud] Connected to ${finalUrl}`);
    },
    async pollQueue(token) {
      clearTimeout(this.pollTimer);
      try {
        const r = await fetch(`/api/xcloud/queue?token=${encodeURIComponent(token)}`, { headers: this.getHeaders() });
        const d = await r.json();
        if (d.status === 'allocated' && d.url) {
          this.connectStream(d.url, d.container_id);
          return;
        }
        if (d.status === 'failed') {
          this.setStatus('err', 'Queue Failed');
          if ($('vmStatusLine')) $('vmStatusLine').textContent = d.reason || d.message || 'VM allocation failed.';
          if ($('vmStartOverlayBtn')) $('vmStartOverlayBtn').disabled = false;
          return;
        }
        const pos = d.position ? ` (Queue #${d.position})` : '';
        if ($('vmProgPhase')) $('vmProgPhase').textContent = `Queued${pos}`;
        if ($('vmStatusLine')) $('vmStatusLine').textContent = d.message || 'Waiting for XCloud VM slot…';
        this.pollTimer = setTimeout(() => this.pollQueue(token), 2200);
      } catch (err) {
        this.setStatus('err', 'Queue Error');
        if ($('vmStartOverlayBtn')) $('vmStartOverlayBtn').disabled = false;
      }
    },
    async launch(forceNew = false) {
      const frame = $('vmFrame');
      if (!frame) return;
      clearTimeout(this.pollTimer);
      if (forceNew && this.containerId) {
        fetch(`/api/xcloud/delete/${encodeURIComponent(this.containerId)}`, { method: 'POST', headers: this.getHeaders() }).catch(() => {});
        this.containerId = null;
      }
      this.booted = false;
      this.started = true;
      const os = $('vmOsSelect')?.value || 'linux';
      if ($('vmOverlay')) $('vmOverlay').hidden = false;
      if ($('vmProgFill')) { $('vmProgFill').classList.add('indet'); $('vmProgFill').style.width = ''; }
      if ($('vmProgPhase')) $('vmProgPhase').textContent = 'Provisioning…';
      if ($('vmProgPct')) $('vmProgPct').textContent = '';
      if ($('vmStatusLine')) $('vmStatusLine').textContent = `Requesting XCloud ${os === 'android' ? 'Android 14' : 'Linux'} VM…`;
      if ($('vmJspiAlert')) $('vmJspiAlert').hidden = true;
      this.setStatus('boot', 'Provisioning…');
      if ($('vmActionBtn')) $('vmActionBtn').innerHTML = '<i class="fa-solid fa-rotate-right"></i><span>New VM</span>';
      if ($('vmStartOverlayBtn')) $('vmStartOverlayBtn').disabled = true;
      this.log(`[xcloud] Creating ${os} instance…`);

      try {
        if (!forceNew) {
          const lr = await fetch('/api/xcloud/list', { headers: this.getHeaders() }).catch(() => null);
          const ld = lr && lr.ok ? await lr.json().catch(() => ({})) : {};
          const active = Array.isArray(ld.vms) ? ld.vms.find(v => v && (v.url || v.connect_code) && v.status !== 'stopped') : null;
          if (active) {
            const u = active.url || `https://xcloud.inknetworks.site/vm/${active.connect_code}/`;
            this.connectStream(u, active.container_id || active.id);
            return;
          }
        }
        const r = await fetch('/api/xcloud/create', {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify({ os, gpu: true })
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          const errMsg = d.message || d.detail || d.error || `Request failed (${r.status})`;
          this.setStatus('err', 'Error');
          if ($('vmJspiAlert')) { $('vmJspiAlert').hidden = false; $('vmJspiAlert').textContent = errMsg; }
          if ($('vmKeyBox') && /XCLOUD_API_KEY/i.test(errMsg)) $('vmKeyBox').hidden = false;
          if ($('vmStartOverlayBtn')) $('vmStartOverlayBtn').disabled = false;
          this.log(`[xcloud] Error: ${errMsg}`);
          return;
        }
        if (d.status === 'queued' && d.token) {
          this.log(`[xcloud] Queued at position ${d.position || '?'} (${d.token})`);
          this.pollQueue(d.token);
          return;
        }
        const streamUrl = d.url || (d.connect_code ? `https://xcloud.inknetworks.site/vm/${d.connect_code}/` : '');
        if (streamUrl) {
          this.connectStream(streamUrl, d.container_id);
        } else {
          throw new Error(d.message || 'No connect URL returned from XCloud.');
        }
      } catch (err) {
        this.setStatus('err', 'Connection Error');
        if ($('vmJspiAlert')) { $('vmJspiAlert').hidden = false; $('vmJspiAlert').textContent = err.message || 'Network error.'; }
        if ($('vmStartOverlayBtn')) $('vmStartOverlayBtn').disabled = false;
        this.log(`[xcloud] ${err.message}`);
      }
    },
    async deleteActive() {
      if (!this.containerId) return;
      const id = this.containerId;
      this.containerId = null;
      this.booted = false;
      this.started = false;
      if ($('vmFrame')) $('vmFrame').src = 'about:blank';
      if ($('vmOverlay')) $('vmOverlay').hidden = false;
      if ($('vmStopBtn')) $('vmStopBtn').hidden = true;
      this.setStatus('', 'Standby');
      if ($('vmActionBtn')) $('vmActionBtn').innerHTML = '<i class="fa-solid fa-play"></i><span>Launch VM</span>';
      await fetch(`/api/xcloud/delete/${encodeURIComponent(id)}`, { method: 'POST', headers: this.getHeaders() }).catch(() => {});
      this.log(`[xcloud] Deleted VM ${id}`);
    },
    activate() {
      this.checkStatus();
    },
    bind() {
      this.checkStatus();
      $('vmActionBtn')?.addEventListener('click', () => this.launch(this.started));
      $('vmStartOverlayBtn')?.addEventListener('click', () => this.launch(true));
      $('vmStopBtn')?.addEventListener('click', () => this.deleteActive());
      $('vmSaveKeyBtn')?.addEventListener('click', () => {
        const val = ($('vmXcloudKeyInput')?.value || '').trim();
        if (!val) return;
        try { localStorage.setItem('async_xcloud_key', val); } catch {}
        if ($('vmKeyBox')) $('vmKeyBox').hidden = true;
        if ($('vmJspiAlert')) $('vmJspiAlert').hidden = true;
        toast('XCloud API key saved');
      });
      $('vmLogsBtn')?.addEventListener('click', () => {
        const d = $('vmLogDrawer');
        if (d) d.hidden = !d.hidden;
      });
      $('vmLogCloseBtn')?.addEventListener('click', () => {
        if ($('vmLogDrawer')) $('vmLogDrawer').hidden = true;
      });
      $('vmFullBtn')?.addEventListener('click', () => {
        const st = $('vmStage');
        if (!st) return;
        if (document.fullscreenElement) document.exitFullscreen?.();
        else st.requestFullscreen?.();
      });
    }
  };

  function renderHomeShowcase() {
    if (!Array.isArray(state.games) || !state.games.length) return;
    const countTxt = `${state.games.length.toLocaleString()} titles`;
    if ($('heroCountPill')) $('heroCountPill').textContent = `${countTxt} ready`;
    if ($('ctaBannerCount')) $('ctaBannerCount').textContent = `${countTxt}. One tab.`;

    const withImg = state.games.filter(g => g.image || g.thumb || g.img);
    const pool = withImg.length ? withImg : state.games;

    // Angled hero mosaic
    const mosaic = $('heroMosaic');
    if (mosaic) {
      mosaic.innerHTML = pool.slice(0, 48).map(g => `<img src="${esc(g.image || g.thumb || g.img || '')}" alt="" loading="lazy">`).join('');
    }

    // Featured Coverflow
    const feat = pool.slice(0, 9);
    let cfIdx = Math.min(4, Math.max(0, feat.length - 1));
    const renderCf = () => {
      const st = $('cfStage');
      const bar = $('cfBar');
      if (!st || !bar || !feat.length) return;
      st.innerHTML = feat.map((g, i) => {
        const off = i - cfIdx;
        const abs = Math.abs(off);
        const tx = off * 145;
        const sc = Math.max(0.68, 1 - abs * 0.14);
        const op = abs > 3 ? 0 : Math.max(0.28, 1 - abs * 0.25);
        return `<button type="button" class="cf-card${off === 0 ? ' on' : ''}" data-cf="${i}" style="transform:translateX(${tx}px) scale(${sc});z-index:${10 - abs};opacity:${op}">
          <img src="${esc(g.image || g.thumb || g.img || '')}" alt="">
        </button>`;
      }).join('');
      const cur = feat[cfIdx];
      bar.innerHTML = `
        <div><b>${esc(cur.name)}</b><small>${esc(cur.category || 'Featured')}</small></div>
        <div class="cf-bar__r">
          <button type="button" class="btn btn--white btn--sm" id="cfPlayCur">Play</button>
        </div>`;
      st.querySelectorAll('.cf-card').forEach(b => b.addEventListener('click', () => { cfIdx = Number(b.dataset.cf); renderCf(); }));
      $('cfPlayCur')?.addEventListener('click', () => typeof launchGame === 'function' && launchGame(cur));
    };
    renderCf();
    if ($('cfPrev')) $('cfPrev').onclick = () => { cfIdx = (cfIdx - 1 + feat.length) % feat.length; renderCf(); };
    if ($('cfNext')) $('cfNext').onclick = () => { cfIdx = (cfIdx + 1) % feat.length; renderCf(); };

    // Collections Bento
    const colGrid = $('collectionsGrid');
    if (colGrid) {
      const cats = {};
      state.games.forEach(g => {
        const c = g.category || 'Classics';
        if (!cats[c]) cats[c] = [];
        cats[c].push(g);
      });
      const topCats = Object.entries(cats).sort((a, b) => b[1].length - a[1].length).slice(0, 8);
      colGrid.innerHTML = topCats.map(([name, list]) => `
        <button type="button" class="col-card" data-colcat="${esc(name)}">
          <div class="col-card__txt"><b>${esc(name)}</b><small>${list.length} titles</small></div>
          <div class="col-card__fan">
            ${list.filter(g => g.image || g.thumb || g.img).slice(0, 3).map(g => `<img src="${esc(g.image || g.thumb || g.img || '')}" alt="" loading="lazy">`).join('')}
          </div>
        </button>
      `).join('');
      colGrid.querySelectorAll('.col-card').forEach(b => b.addEventListener('click', () => {
        state.libCat = b.dataset.colcat || 'All';
        renderLibraryChips();
        renderLibraryGrid();
        goView('games');
      }));
    }

    // Drift Walls (Home + Games)
    const pickGame = (id, name) => {
      const g = state.games.find(x => String(x.id) === String(id) || x.name === name);
      if (g && typeof launchGame === 'function') launchGame(g);
    };
    window.AsyncBits?.initDriftWall?.('homeDriftWall', pool, pickGame);
    window.AsyncBits?.initDriftWall?.('gamesDriftWall', pool, pickGame);
  }

  function initLiquidOS() {
    const names = {
      home: 'Home', games: 'Games', roblox: 'Apps · Roblox', music: 'Entertainment · Music',
      movies: 'Entertainment · Cinema', ai: 'AI', chat: 'Apps · Chat', web: 'Apps · Browser',
      links: 'Apps · Links', plus: 'Apps · Async+', set: 'Settings', profile: 'Profile'
    };
    const updateClock = () => {
      const el = $('osClock');
      if (!el) return;
      const d = new Date();
      const dateStr = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
      const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      el.textContent = `${dateStr} · ${timeStr}`;
    };
    updateClock();
    setInterval(updateClock, 15000);

    if (navigator.getBattery) {
      navigator.getBattery().then(b => {
        const battEl = $('osBatt');
        if (!battEl) return;
        const renderBatt = () => {
          const pct = Math.round((b.level || 0) * 100);
          battEl.hidden = false;
          const bolt = b.charging ? '<svg class="ic os-batt__chg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/></svg>' : '';
          battEl.innerHTML = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="2" y="7" width="17" height="10" rx="2"/><path d="M21 10v4"/></svg><span>${pct}%</span>${bolt}`;
        };
        renderBatt();
        b.addEventListener('levelchange', renderBatt);
        b.addEventListener('chargingchange', renderBatt);
      }).catch(() => {});
    }

    const syncActiveLabel = () => {
      const active = document.querySelector('.view.on');
      const id = active ? active.id.replace('v-', '') : 'home';
      const label = names[id] || 'async';
      if ($('osAppTitle')) $('osAppTitle').textContent = label;
      if ($('diText')) $('diText').textContent = id === 'home' ? 'async' : label;
    };
    const obs = new MutationObserver(syncActiveLabel);
    document.querySelectorAll('.view').forEach(v => obs.observe(v, { attributes: true, attributeFilter: ['class'] }));
    syncActiveLabel();

    // Sub-hub buttons
    document.querySelectorAll('#subNavApps button, #subNavEnt button').forEach(b => {
      b.addEventListener('click', () => goView(b.dataset.go));
    });

    // Apply Theme, Wallpaper, Layout, Navigation
    const applyTheme = theme => {
      const t = theme === 'light' ? 'light' : 'dark';
      document.documentElement.dataset.theme = t;
      try { localStorage.setItem('async_theme', t); } catch {}
      if ($('ccThemeSw')) $('ccThemeSw').checked = t === 'light';
      document.querySelectorAll('#onbThemeJelly .jelly-opt').forEach(b => b.classList.toggle('on', b.dataset.theme === t));
    };
    const applyWp = wp => {
      const clean = ['heatwave', 'gradient-ascii', 'pattern-waves', 'micro-slats', 'dot-field'].includes(wp) ? wp : 'heatwave';
      document.body.dataset.wp = clean;
      try { localStorage.setItem('async_os_wp', clean); } catch {}
      document.querySelectorAll('.cc-wp, #onbWpJelly .jelly-opt').forEach(b => b.classList.toggle('on', b.dataset.wp === clean));
      window.AsyncBits?.startWallpaper?.(clean);
    };
    const applyLayout = layout => {
      const l = layout === 'os' ? 'os' : 'normal';
      document.body.dataset.layout = l;
      try { localStorage.setItem('async_layout', l); } catch {}
      document.querySelectorAll('#onbLayoutJelly .jelly-opt, [data-cclayout]').forEach(b => b.classList.toggle('on', (b.dataset.layout || b.dataset.cclayout) === l));
    };
    const applyNavPos = pos => {
      const p = ['dock', 'left', 'right', 'top'].includes(pos) ? pos : 'top';
      document.body.dataset.nav = p;
      try { localStorage.setItem('async_nav_pos', p); } catch {}
      document.querySelectorAll('#onbNavJelly .jelly-opt, [data-ccnav]').forEach(b => b.classList.toggle('on', (b.dataset.navpos || b.dataset.ccnav) === p));
    };

    if (!localStorage.getItem('async_ui_v75')) {
      try {
        localStorage.setItem('async_layout', 'normal');
        localStorage.setItem('async_nav_pos', 'top');
        localStorage.setItem('async_ui_v75', '1');
      } catch {}
    }

    applyTheme(localStorage.getItem('async_theme') || 'dark');
    applyWp(localStorage.getItem('async_os_wp') || 'heatwave');
    applyLayout(localStorage.getItem('async_layout') || 'normal');
    applyNavPos(localStorage.getItem('async_nav_pos') || 'top');

    document.querySelectorAll('[data-cclayout]').forEach(b => b.addEventListener('click', () => applyLayout(b.dataset.cclayout)));
    document.querySelectorAll('[data-ccnav]').forEach(b => b.addEventListener('click', () => applyNavPos(b.dataset.ccnav)));

    const heroSpan = document.querySelector('.hero-logo__shimmer');
    if (heroSpan) window.AsyncBits?.runTechText?.(heroSpan, 'async');

    renderHomeShowcase();
    $('homeSurpriseBtn')?.addEventListener('click', () => typeof startSurpriseSpinner === 'function' && startSurpriseSpinner());

    $('dynamicIsland')?.addEventListener('click', e => {
      e.stopPropagation();
      const pop = $('diPop');
      if (pop) pop.hidden = !pop.hidden;
      if ($('ccPanel')) $('ccPanel').hidden = true;
    });
    $('ccBtn')?.addEventListener('click', e => {
      e.stopPropagation();
      const cc = $('ccPanel');
      if (cc) cc.hidden = !cc.hidden;
      if ($('diPop')) $('diPop').hidden = true;
    });
    document.addEventListener('click', e => {
      if (!e.target.closest('#diPop, #dynamicIsland') && $('diPop')) $('diPop').hidden = true;
      if (!e.target.closest('#ccPanel, #ccBtn') && $('ccPanel')) $('ccPanel').hidden = true;
    });
    $('ccThemeSw')?.addEventListener('change', e => applyTheme(e.target.checked ? 'light' : 'dark'));
    $('ccWaveSw')?.addEventListener('change', e => window.AsyncBits?.setPaused?.(!e.target.checked));
    document.querySelectorAll('.cc-wp').forEach(b => b.addEventListener('click', () => applyWp(b.dataset.wp)));

    // Siri-like System-Wide AI (Strands + Glide Select + Lattice Loader + Thought Line + Prompt Bar)
    let siriTier = 'fast';
    const openSiriAi = () => {
      const m = $('strandsAiModal');
      if (!m) return;
      m.hidden = false;
      if ($('diPop')) $('diPop').hidden = true;
      window.AsyncBits?.startStrands?.('strandsCanvas');
      setTimeout(() => $('siriPromptInput')?.focus(), 50);
    };
    const closeSiriAi = () => { if ($('strandsAiModal')) $('strandsAiModal').hidden = true; };
    $('siriAiBtn')?.addEventListener('click', openSiriAi);
    $('diOpenSiri')?.addEventListener('click', openSiriAi);
    $('siriAiScrim')?.addEventListener('click', closeSiriAi);
    $('siriCloseBtn')?.addEventListener('click', closeSiriAi);
    $('siriOpenFull')?.addEventListener('click', () => { closeSiriAi(); goView('ai'); });
    window.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        if ($('strandsAiModal')?.hidden) openSiriAi(); else closeSiriAi();
      }
    });
    document.querySelectorAll('#siriGlideSelect button').forEach(b => {
      b.addEventListener('click', () => {
        siriTier = b.dataset.stier || 'fast';
        document.querySelectorAll('#siriGlideSelect button').forEach(x => x.classList.toggle('on', x === b));
      });
    });
    $('siriPromptForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const q = ($('siriPromptInput')?.value || '').trim();
      if (!q) return;
      $('siriPromptInput').value = '';
      if ($('siriLattice')) $('siriLattice').hidden = false;
      if ($('siriThought')) $('siriThought').hidden = true;
      if ($('siriReply')) $('siriReply').textContent = '';
      try {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: siriTier, tier: siriTier, stream: false, messages: [{ role: 'user', content: q }] })
        });
        const d = await res.json().catch(() => ({}));
        let raw = d.content || d.reply || d.choices?.[0]?.message?.content || 'No response received.';
        const th = raw.match(/<think>([\s\S]*?)<\/think>/i);
        if (th && th[1].trim() && $('siriThought') && $('siriThoughtTxt')) {
          $('siriThoughtTxt').textContent = th[1].trim();
          $('siriThought').hidden = false;
          raw = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
        }
        if ($('siriReply')) $('siriReply').textContent = raw;
      } catch {
        if ($('siriReply')) $('siriReply').textContent = 'Could not reach Aiden right now.';
      } finally {
        if ($('siriLattice')) $('siriLattice').hidden = true;
      }
    });

    // Mandatory 8-Step Onboarding Wizard
    const onb = $('onboardModal');
    let onbStep = 1;
    let challengeToken = '';
    const showStep = n => {
      onbStep = Math.max(1, Math.min(8, n));
      document.querySelectorAll('#onbBody .onb-step').forEach(s => s.classList.toggle('on', Number(s.dataset.step) === onbStep));
      if ($('onbProgBar')) $('onbProgBar').style.width = `${(onbStep / 8) * 100}%`;
      if (onbStep === 1) window.AsyncBits?.runTechText?.($('onbTechLogo'), 'async');
      if (onbStep === 4) window.AsyncBits?.renderWallpaperPreviews?.();
      if (onbStep === 8 && $('onbSummary')) {
        const t = localStorage.getItem('async_theme') || 'dark';
        const w = localStorage.getItem('async_os_wp') || 'heatwave';
        const l = localStorage.getItem('async_layout') || 'normal';
        const np = localStorage.getItem('async_nav_pos') || 'top';
        $('onbSummary').textContent = `${t} · ${w} · ${l} · ${np}`;
      }
    };
    const openOnboard = () => {
      if (!onb) return;
      onb.hidden = false;
      if ($('ccPanel')) $('ccPanel').hidden = true;
      showStep(1);
    };
    $('ccRunSetup')?.addEventListener('click', openOnboard);
    $('onbNext1')?.addEventListener('click', () => {
      if (state.user || localStorage.getItem('async_chat_token')) showStep(3);
      else showStep(2);
    });
    document.querySelectorAll('#onbBody [data-prev]').forEach(b => b.addEventListener('click', () => showStep(onbStep - 1)));
    document.querySelectorAll('#onbBody [data-next]').forEach(b => b.addEventListener('click', () => showStep(onbStep + 1)));

    // Auth toggle + Code Slots
    document.querySelectorAll('#onbAuthMode button').forEach(b => {
      b.addEventListener('click', () => {
        const m = b.dataset.amode;
        document.querySelectorAll('#onbAuthMode button').forEach(x => x.classList.toggle('on', x === b));
        if ($('onbSignupFields')) $('onbSignupFields').hidden = m !== 'signup';
        if ($('onbLoginFields')) $('onbLoginFields').hidden = m !== 'login';
        if ($('onbAuthErr')) $('onbAuthErr').hidden = true;
      });
    });

    const slots = Array.from(document.querySelectorAll('#onbCodeSlots input'));
    slots.forEach((inp, idx) => {
      inp.addEventListener('input', () => {
        inp.value = inp.value.replace(/\D/g, '').slice(0, 1);
        if (inp.value && idx < slots.length - 1) slots[idx + 1].focus();
      });
      inp.addEventListener('keydown', e => {
        if (e.key === 'Backspace' && !inp.value && idx > 0) slots[idx - 1].focus();
      });
      inp.addEventListener('paste', e => {
        const txt = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
        if (!txt) return;
        e.preventDefault();
        txt.split('').forEach((ch, j) => { if (slots[j]) slots[j].value = ch; });
        slots[Math.min(5, txt.length - 1)]?.focus();
      });
    });

    const setAuthErr = msg => {
      const el = $('onbAuthErr');
      if (!el) return;
      el.hidden = !msg;
      el.textContent = msg || '';
    };

    $('onbSendCodeBtn')?.addEventListener('click', async () => {
      setAuthErr('');
      const username = ($('onbUser')?.value || '').trim();
      const email = ($('onbEmail')?.value || '').trim();
      const password = $('onbPass')?.value || '';
      if (!username || !email || password.length < 4) {
        setAuthErr('Enter username, email, and a password (4+ chars).');
        return;
      }
      try {
        const r = await fetch('/api/async-chat/auth/send-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, email })
        });
        const d = await r.json();
        if (!r.ok) { setAuthErr(d.error || 'Could not send code.'); return; }
        challengeToken = d.challengeToken || '';
        if ($('onbOtpWrap')) $('onbOtpWrap').hidden = false;
        if ($('onbOtpHint')) {
          $('onbOtpHint').textContent = d.devCode
            ? `Verification code for ${email}: ${d.devCode} (preview mode)`
            : `Enter the 6-digit code sent to ${email}:`;
        }
        slots[0]?.focus();
      } catch {
        setAuthErr('Network error sending verification code.');
      }
    });

    $('onbVerifyBtn')?.addEventListener('click', async () => {
      setAuthErr('');
      const username = ($('onbUser')?.value || '').trim();
      const email = ($('onbEmail')?.value || '').trim();
      const password = $('onbPass')?.value || '';
      const code = slots.map(s => s.value).join('');
      if (code.length !== 6) { setAuthErr('Enter the full 6-digit verification code.'); return; }
      try {
        const vr = await fetch('/api/async-chat/auth/verify-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, code, challengeToken })
        });
        const vd = await vr.json();
        if (!vr.ok) { setAuthErr(vd.error || 'Verification failed.'); return; }
        const rr = await fetch('/api/async-chat/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, email, password, verifiedToken: vd.verifiedToken })
        });
        const rd = await rr.json();
        if (!rr.ok) { setAuthErr(rd.error || 'Registration failed.'); return; }
        if (rd.token) localStorage.setItem('async_chat_token', rd.token);
        try { localStorage.setItem('async_onboard_done', '1'); } catch {}
        if (rd.user) { state.user = rd.user; if ($('acctName')) $('acctName').textContent = rd.user.username; }
        showStep(3);
      } catch {
        setAuthErr('Network error during registration.');
      }
    });

    $('onbLoginBtn')?.addEventListener('click', async () => {
      setAuthErr('');
      const username = ($('onbLoginUser')?.value || '').trim();
      const password = $('onbLoginPass')?.value || '';
      if (!username || !password) { setAuthErr('Enter username and password.'); return; }
      try {
        const r = await fetch('/api/async-chat/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        const d = await r.json();
        if (!r.ok) { setAuthErr(d.error || 'Invalid credentials.'); return; }
        if (d.token) localStorage.setItem('async_chat_token', d.token);
        try { localStorage.setItem('async_onboard_done', '1'); } catch {}
        if (d.user) { state.user = d.user; if ($('acctName')) $('acctName').textContent = d.user.username; }
        showStep(3);
      } catch {
        setAuthErr('Network error signing in.');
      }
    });

    document.querySelectorAll('#onbThemeJelly .jelly-opt').forEach(b => b.addEventListener('click', () => applyTheme(b.dataset.theme)));
    document.querySelectorAll('#onbWpJelly .jelly-opt').forEach(b => b.addEventListener('click', () => applyWp(b.dataset.wp)));
    document.querySelectorAll('#onbLayoutJelly .jelly-opt').forEach(b => b.addEventListener('click', () => applyLayout(b.dataset.layout)));
    document.querySelectorAll('#onbNavJelly .jelly-opt').forEach(b => b.addEventListener('click', () => applyNavPos(b.dataset.navpos)));
    document.querySelectorAll('#onbFavs .jelly-opt').forEach(b => b.addEventListener('click', () => b.classList.toggle('on')));

    $('onbFinishBtn')?.addEventListener('click', () => {
      const favs = Array.from(document.querySelectorAll('#onbFavs .jelly-opt.on')).map(b => b.dataset.fav);
      try {
        localStorage.setItem('async_favs', JSON.stringify(favs));
        localStorage.setItem('async_onboard_done', '1');
      } catch {}
      if (onb) onb.hidden = true;
      toast('Welcome to Async');
    });

    if (!localStorage.getItem('async_onboard_done') && !localStorage.getItem('async_chat_token')) {
      setTimeout(openOnboard, 250);
    }
  }

  window.goView = goView;
  window.encodeProxyUrl = encodeProxyUrl;
  window.makeDraggable = function makeDraggable(el, handle) {
    if (!el || !handle || el.dataset.dragBound === '1') return;
    el.dataset.dragBound = '1';
    let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false;
    handle.addEventListener('pointerdown', e => {
      if (e.target.closest('button, a, input, select')) return;
      dragging = true;
      sx = e.clientX;
      sy = e.clientY;
      const tr = el.style.transform || '';
      const m = tr.match(/translate3d\(([-.\d]+)px,\s*([-.\d]+)px/);
      ox = m ? parseFloat(m[1]) : 0;
      oy = m ? parseFloat(m[2]) : 0;
      handle.setPointerCapture?.(e.pointerId);
    });
    handle.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = ox + (e.clientX - sx);
      const dy = oy + (e.clientY - sy);
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    });
    const end = () => { dragging = false; };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };

  function boot() {
    initNav();
    initLiquidOS();
    AsyncVM.bind();
    initRain();
    initSpotlightsAndParallax();
    initScrollbarAndWheel();
    initLibraryControls();
    initAppsSection();
    initPlayerControls();
    initWebSection();
    initSettings();
    initPalette();
    initDiscordModal();
    AsyncAuth.init();
    initAdMonetization();
    ensureProxyReady().catch(() => {});
    $('luckyBtn')?.addEventListener('click', startSurpriseSpinner);
    loadGamesCatalog();
    triggerReveals();
    window.AsyncApp = {
      goView,
      openWeb,
      renderRecent: renderRecentSection,
      getActiveTabUrl: () => AsyncWeb.getActiveTab()?.url || ''
    };
  }

  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
