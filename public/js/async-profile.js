/**
 * Async Profile & Customization Studio (Fern-inspired customization parity)
 * Supports live ProfileCard preview, 1:1 & 10:3 interactive canvas croppers,
 * banner swatches/gradients/URLs, card backgrounds with auto-contrast,
 * 9 username fonts + solid/gradient/glow styles, avatar decorations,
 * card overlay effects, custom name tags, privacy toggles, and public popouts.
 */
(function () {
  const BANNER_SWATCHES = [
    '#ff4d6d', '#ffb86c', '#f1fa8c', '#8be9fd',
    '#50fa7b', '#bd93f9', '#ff79c6', '#6272a4',
    'linear-gradient(135deg,#1d4ed8,#0ea5e9)',
    'linear-gradient(135deg,#7c3aed,#ec4899)'
  ];

  const PROFILE_FONTS = [
    { id: 'default', label: 'Default' },
    { id: 'Bungee', label: 'Bungee' },
    { id: 'Caveat', label: 'Caveat' },
    { id: 'Silkscreen', label: 'Silkscreen' },
    { id: 'Pacifico', label: 'Pacifico' },
    { id: 'Gochi Hand', label: 'Gochi Hand' },
    { id: 'Playfair Display', label: 'Playfair' },
    { id: 'Press Start 2P', label: '8-Bit' },
    { id: 'Space Mono', label: 'Space Mono' }
  ];

  const AVATAR_DECOS = [
    { id: 'none', name: 'None' },
    { id: 'neon', name: 'Neon Ring' },
    { id: 'flame', name: 'Flame' },
    { id: 'stars', name: 'Stars' },
    { id: 'petals', name: 'Petals' },
    { id: 'frost', name: 'Frost' },
    { id: 'prism', name: 'Prism' },
    { id: 'void', name: 'Sapphire' }
  ];

  const PROFILE_EFFECTS = [
    { id: 'none', name: 'None' },
    { id: 'aurora', name: 'Aurora' },
    { id: 'grid', name: 'Cyber Grid' },
    { id: 'sparkles', name: 'Sparkles' },
    { id: 'confetti', name: 'Confetti' },
    { id: 'starfield', name: 'Starfield' }
  ];

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function hashGradient(name) {
    let h = 2166136261;
    const s = String(name || 'async');
    for (let i = 0; i < s.length; i++) {
      h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    }
    const h1 = Math.abs(h) % 360;
    const h2 = (h1 + 48) % 360;
    return `linear-gradient(135deg,hsl(${h1} 65% 42%),hsl(${h2} 70% 26%))`;
  }

  function hexLuminance(hex) {
    const clean = String(hex || '').replace('#', '');
    if (clean.length !== 6) return 0.1;
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function fontClass(font) {
    if (!font || font === 'default') return '';
    return 'u-font-' + String(font).replace(/\s+/g, '_');
  }

  function normalizeProfile(user) {
    const p = (user && user.profile && typeof user.profile === 'object') ? user.profile : {};
    const ns = (p.name_style && typeof p.name_style === 'object') ? p.name_style : {};
    return {
      display_name: user?.display_name || user?.username || 'Member',
      username: user?.username || 'user',
      bio: user?.bio || '',
      avatar_url: user?.avatar_url || `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(user?.username || 'async')}`,
      pronouns: p.pronouns || '',
      banner: p.banner || '',
      card_gradient: Array.isArray(p.card_gradient) && p.card_gradient.length >= 2 ? [...p.card_gradient] : null,
      name_style: {
        mode: ns.mode === 'gradient' ? 'gradient' : 'solid',
        color: ns.color || user?.name_color || '#eef4ff',
        color2: ns.color2 || '#60a5fa',
        font: ns.font || 'default',
        glow: Boolean(ns.glow)
      },
      avatar_decoration: p.avatar_decoration || user?.avatar_frame || 'none',
      profile_effect: p.profile_effect || 'none',
      name_tags: Array.isArray(p.name_tags) ? p.name_tags.map(t => ({ ...t })).slice(0, 2) : [],
      friend_requests: p.friend_requests === 'closed' ? 'closed' : 'open',
      activity_scope: ['everyone', 'friends', 'nobody'].includes(p.activity_scope) ? p.activity_scope : 'everyone'
    };
  }

  const AsyncProfile = {
    draft: null,
    saving: false,

    renderNameHtml(user) {
      const p = normalizeProfile(user);
      const ns = p.name_style;
      const cls = ['u-name', fontClass(ns.font)];
      const styles = [];
      if (ns.mode === 'gradient') {
        cls.push('u-name-grad');
        styles.push(`background:linear-gradient(90deg,${ns.color},${ns.color2})`);
      } else {
        styles.push(`color:${ns.color}`);
      }
      if (ns.glow) {
        styles.push(`text-shadow:0 0 12px ${ns.color}88`);
      }
      const tagsHtml = p.name_tags.map(t =>
        `<span class="pcard__tag" style="background:${esc(t.color)}2b;border:1px solid ${esc(t.color)}88;color:${esc(t.color)}">${esc(t.text)}</span>`
      ).join('');
      return `<span class="${cls.filter(Boolean).join(' ')}" style="${styles.join(';')}">${esc(p.display_name)}</span>${tagsHtml}`;
    },

    renderAvatarHtml(user, extraClass = '') {
      const p = normalizeProfile(user);
      const deco = p.avatar_decoration && p.avatar_decoration !== 'none' ? ` av-deco av-deco--${esc(p.avatar_decoration)}` : '';
      return `<span class="av-deco${deco} ${extraClass}" style="display:block;width:100%;height:100%;"><img src="${esc(p.avatar_url)}" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;"></span>`;
    },

    renderProfileCard(user, { draft = null, showActions = false } = {}) {
      const base = user || {};
      const p = draft || normalizeProfile(base);
      const banner = p.banner;
      let bannerStyle = '';
      if (banner && /^https?:\/\//i.test(banner)) {
        bannerStyle = `background-image:url('${esc(banner)}');background-size:cover;background-position:center;`;
      } else if (banner) {
        bannerStyle = `background:${esc(banner)};`;
      } else {
        bannerStyle = `background:${hashGradient(p.username)};`;
      }

      const top = p.card_gradient ? p.card_gradient[0] : '#12121a';
      const bot = p.card_gradient ? p.card_gradient[1] : '#0b0b10';
      const avgLum = (hexLuminance(top) + hexLuminance(bot)) / 2;
      const isLight = p.card_gradient && avgLum > 0.56;
      const ink = isLight ? '#06060a' : '#f4f4f7';
      const scrim = isLight ? 'rgba(255,255,255,.18)' : 'rgba(10,10,15,.22)';

      const virtualUser = { ...base, display_name: p.display_name, username: p.username, avatar_url: p.avatar_url, bio: p.bio, profile: p };
      const fxClass = p.profile_effect && p.profile_effect !== 'none' ? `pcard__fx pcard__fx--${esc(p.profile_effect)}` : '';

      const pencilSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>';
      const editable = Boolean(draft && draft._editable);

      return `
        <div class="pcard" style="--pc-top:${esc(top)};--pc-bot:${esc(bot)};--pc-ink:${ink};--pc-scrim:${scrim};">
          ${fxClass ? `<div class="${fxClass}" aria-hidden="true"></div>` : ''}
          <div class="pcard__scrim">
            <div class="pcard__banner" style="${bannerStyle}">
              ${editable ? `<button class="pcard__edit" type="button" data-edit-media="banner" title="Edit Banner" aria-label="Edit Banner">${pencilSvg}</button>` : ''}
            </div>
            <div class="pcard__body">
              <div class="pcard__av-wrap">
                ${this.renderAvatarHtml(virtualUser)}
                ${editable ? `<button class="pcard__edit" type="button" data-edit-media="avatar" title="Edit Avatar" aria-label="Edit Avatar">${pencilSvg}</button>` : ''}
              </div>
              <div class="pcard__name">${this.renderNameHtml(virtualUser)}</div>
              <div class="pcard__handle">
                <span>@${esc(p.username)}</span>
                ${p.pronouns ? `<span>&middot; ${esc(p.pronouns)}</span>` : ''}
                ${base.badge_title ? `<span class="ch-badge">${esc(base.badge_title)}</span>` : ''}
                ${base.role && base.role !== 'member' ? `<span class="ch-role">${esc(base.role.toUpperCase())}</span>` : ''}
              </div>
              ${p.bio ? `<div class="pcard__bio">${esc(p.bio)}</div>` : ''}
              <div class="pcard__stats">
                <div class="pcard__stat"><b>${Number(base.coins || 0)}</b><span>Coins</span></div>
                <div class="pcard__stat"><b>${Number(base.streak || 1)}d</b><span>Streak</span></div>
                <div class="pcard__stat"><b>${p.friend_requests === 'closed' ? 'Closed' : 'Open'}</b><span>Requests</span></div>
              </div>
              ${showActions ? `
                <div style="display:flex;gap:8px;margin-top:12px;">
                  <button class="btn btn--sm btn--solid" id="popCloseBtn" type="button" style="flex:1;">Done</button>
                </div>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    },

    activate() {
      const user = window.AsyncAuth?.getUser?.();
      const root = document.getElementById('profileRoot');
      if (!root) return;
      if (!user) {
        root.innerHTML = `
          <div class="panel sp" style="max-width:480px;margin:40px auto;text-align:center;align-items:center;">
            <h2>Sign In / Sign Up</h2>
            <p style="margin:8px 0 18px;">Sign in or create an account to customize your avatar, banner, card gradient, username font, and effects.</p>
            <button class="btn btn--solid" id="profSignInBtn" type="button" style="margin:0 auto;">Sign In / Sign Up</button>
          </div>
        `;
        document.getElementById('profSignInBtn')?.addEventListener('click', () => window.AsyncAuth?.open('login'));
        return;
      }

      this.draft = normalizeProfile(user);
      this.renderStudio(user);
    },

    refreshPreview(user) {
      const box = document.getElementById('profPreviewCard');
      if (box && this.draft) {
        this.draft._editable = true;
        box.innerHTML = this.renderProfileCard(user, { draft: this.draft });
        box.querySelectorAll('[data-edit-media]').forEach(btn => {
          btn.addEventListener('click', e => {
            e.stopPropagation();
            this.openMediaPicker(btn.dataset.editMedia, user);
          });
        });
      }
    },

    openMediaPicker(kind, user) {
      const modal = document.getElementById('cropModal');
      const box = document.getElementById('cropModalBox');
      if (!modal || !box) return;
      const isAvatar = kind === 'avatar';
      modal.hidden = false;
      box.innerHTML = `
        <div class="ch-modal-head">
          <h3>${isAvatar ? 'Edit Avatar' : 'Edit Banner'}</h3>
          <button type="button" id="mpClose">&times;</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
          <button class="btn btn--solid btn--sm" id="mpUploadBtn" type="button">Upload from Device</button>
          ${!isAvatar ? '<button class="btn btn--sm" id="mpResetBtn" type="button">Auto Gradient</button>' : ''}
        </div>
        <input type="text" id="mpGifQ" class="ch-modal-input" placeholder="Search GIFs (e.g. anime, cyber, neon)...">
        <div id="mpGifGrid" class="ch-gif-grid"></div>
      `;
      const close = () => { modal.hidden = true; box.innerHTML = ''; };
      document.getElementById('mpClose')?.addEventListener('click', close);
      document.getElementById('mpUploadBtn')?.addEventListener('click', () => {
        close();
        document.getElementById(isAvatar ? 'prAvFile' : 'prBanFile')?.click();
      });
      document.getElementById('mpResetBtn')?.addEventListener('click', () => {
        this.draft.banner = '';
        const bIn = document.getElementById('prBannerUrl');
        if (bIn) bIn.value = '';
        this.refreshPreview(user);
        close();
      });
      const loadGifs = async (q) => {
        const g = document.getElementById('mpGifGrid');
        if (!g) return;
        g.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:24px;color:var(--ink-3);font-size:13px;">Loading GIFs...</div>';
        try {
          const r = await fetch(`/api/async-chat/gifs?q=${encodeURIComponent(q || (isAvatar ? 'pfp avatar' : 'aesthetic dark'))}`);
          const d = await r.json();
          const list = d.gifs || [];
          g.innerHTML = list.length
            ? list.map(x => `<img src="${esc(x.url)}" alt="${esc(x.title || '')}" data-gurl="${esc(x.url)}">`).join('')
            : '<div style="grid-column:1/-1;text-align:center;padding:24px;color:var(--ink-3);font-size:13px;">No GIFs found.</div>';
          g.querySelectorAll('[data-gurl]').forEach(img => {
            img.addEventListener('click', () => {
              if (isAvatar) {
                this.draft.avatar_url = img.dataset.gurl;
              } else {
                this.draft.banner = img.dataset.gurl;
                const bIn = document.getElementById('prBannerUrl');
                if (bIn) bIn.value = img.dataset.gurl;
              }
              this.refreshPreview(user);
              close();
            });
          });
        } catch {
          g.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:24px;color:#fca5a5;font-size:13px;">Could not load GIFs.</div>';
        }
      };
      let gifTimer = 0;
      document.getElementById('mpGifQ')?.addEventListener('input', e => {
        clearTimeout(gifTimer);
        gifTimer = setTimeout(() => loadGifs(e.target.value), 300);
      });
      loadGifs('');
    },

    renderStudio(user) {
      const root = document.getElementById('profileRoot');
      if (!root || !this.draft) return;
      const d = this.draft;
      const topHex = d.card_gradient ? d.card_gradient[0] : '#12121a';
      const botHex = d.card_gradient ? d.card_gradient[1] : '#0b0b10';
      const tag0 = d.name_tags[0] || { text: '', color: '#7dd3fc' };
      const tag1 = d.name_tags[1] || { text: '', color: '#c084fc' };

      root.innerHTML = `
        <header class="phead phead--row">
          <div>
            <span class="eyebrow">Profile</span>
            <h1 class="h1">@${esc(user.username)}</h1>
            <p class="sub">Customize your profile card, badge, and chat identity.</p>
          </div>
          <div class="phead__r">
            <button class="btn btn--sm" id="profResetBtn" type="button">Reset Style</button>
            <button class="btn btn--sm" id="profSignOutBtn" type="button">Sign Out</button>
            <button class="btn btn--solid btn--sm" id="profSaveBtn" type="button">Save Profile</button>
          </div>
        </header>

        <div class="prof-layout">
          <div class="prof-editor">
            <div class="prof-sec">
              <h3>Identity &amp; About</h3>
              <p class="prof-sub">Display name (max 32), pronouns (max 24), and bio (max 350).</p>
              <div class="prof-row">
                <div>
                  <label class="prof-lbl">Display Name</label>
                  <input class="prof-in" id="prDispName" maxlength="32" value="${esc(d.display_name)}">
                </div>
                <div>
                  <label class="prof-lbl">Pronouns</label>
                  <input class="prof-in" id="prPronouns" maxlength="24" placeholder="e.g. they/them" value="${esc(d.pronouns)}">
                </div>
              </div>
              <div style="margin-top:12px;">
                <label class="prof-lbl">Bio / About Me</label>
                <textarea class="prof-ta" id="prBio" maxlength="350" placeholder="Tell people a bit about yourself...">${esc(d.bio)}</textarea>
              </div>
            </div>

            <div class="prof-sec">
              <h3>Banner Theme &amp; Swatches</h3>
              <p class="prof-sub">Click the pencil icons on your live preview card to upload or pick a GIF for your avatar or banner.</p>
              <input type="file" id="prAvFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
              <input type="file" id="prBanFile" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
              <div>
                <label class="prof-lbl">Banner Color / Gradient / Image URL</label>
                <input class="prof-in" id="prBannerUrl" maxlength="500" placeholder="#3b82f6, linear-gradient(...), or https://..." value="${esc(d.banner)}">
                <div class="swatches" id="prSwatches">
                  ${BANNER_SWATCHES.map(sw => `<button class="swatch${d.banner === sw ? ' on' : ''}" type="button" data-sw="${esc(sw)}" style="background:${esc(sw)}" title="${esc(sw)}"></button>`).join('')}
                </div>
              </div>
            </div>

            <div class="prof-sec">
              <h3>Card Background Gradient</h3>
              <p class="prof-sub">Two-stop card background with automatic text contrast adaptation.</p>
              <div class="prof-row" style="align-items:end;">
                <div>
                  <label class="prof-lbl">Top Color</label>
                  <input class="prof-in" id="prCardTop" type="color" value="${esc(topHex)}" style="height:42px;padding:4px;">
                </div>
                <div>
                  <label class="prof-lbl">Bottom Color</label>
                  <input class="prof-in" id="prCardBot" type="color" value="${esc(botHex)}" style="height:42px;padding:4px;">
                </div>
              </div>
            </div>

            <div class="prof-sec">
              <h3>Username Color, Glow &amp; Font</h3>
              <p class="prof-sub">Solid or 2-stop gradient display name styling across cards and Chat.</p>
              <div class="prof-row">
                <div>
                  <label class="prof-lbl">Primary Color</label>
                  <input class="prof-in" id="prNameC1" type="color" value="${esc(d.name_style.color)}" style="height:42px;padding:4px;">
                </div>
                <div>
                  <label class="prof-lbl">Gradient End Color</label>
                  <input class="prof-in" id="prNameC2" type="color" value="${esc(d.name_style.color2)}" style="height:42px;padding:4px;">
                </div>
              </div>
              <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-top:12px;">
                <label style="display:inline-flex;align-items:center;gap:7px;font-size:13px;cursor:pointer;">
                  <input id="prNameGrad" type="checkbox" ${d.name_style.mode === 'gradient' ? 'checked' : ''}> Two-stop gradient name
                </label>
                <label style="display:inline-flex;align-items:center;gap:7px;font-size:13px;cursor:pointer;">
                  <input id="prNameGlow" type="checkbox" ${d.name_style.glow ? 'checked' : ''}> Name glow shadow
                </label>
              </div>
              <div class="font-grid" id="prFontGrid">
                ${PROFILE_FONTS.map(f => `<button class="font-opt ${fontClass(f.id)}${d.name_style.font === f.id ? ' on' : ''}" type="button" data-font="${esc(f.id)}">${esc(f.label)}</button>`).join('')}
              </div>
            </div>

            <div class="prof-sec">
              <h3>Decorations, Card Effects &amp; Name Tags</h3>
              <p class="prof-sub">Choose an avatar ring, card overlay pattern, and up to 2 custom pill tags.</p>
              <label class="prof-lbl">Avatar Decoration</label>
              <div class="deco-grid" id="prDecoGrid">
                ${AVATAR_DECOS.map(dc => `<button class="deco-opt${d.avatar_decoration === dc.id ? ' on' : ''}" type="button" data-deco="${esc(dc.id)}">${esc(dc.name)}</button>`).join('')}
              </div>
              <label class="prof-lbl" style="margin-top:14px;">Profile Effect</label>
              <div class="deco-grid" id="prFxGrid">
                ${PROFILE_EFFECTS.map(fx => `<button class="deco-opt${d.profile_effect === fx.id ? ' on' : ''}" type="button" data-fx="${esc(fx.id)}">${esc(fx.name)}</button>`).join('')}
              </div>
              <div class="prof-row" style="margin-top:14px;">
                <div>
                  <label class="prof-lbl">Tag 1 (max 14)</label>
                  <div style="display:flex;gap:6px;">
                    <input class="prof-in" id="prTag0Txt" maxlength="14" placeholder="e.g. DEV" value="${esc(tag0.text)}">
                    <input class="prof-in" id="prTag0Col" type="color" value="${esc(tag0.color)}" style="width:48px;padding:4px;flex:none;">
                  </div>
                </div>
                <div>
                  <label class="prof-lbl">Tag 2 (max 14)</label>
                  <div style="display:flex;gap:6px;">
                    <input class="prof-in" id="prTag1Txt" maxlength="14" placeholder="e.g. VIP" value="${esc(tag1.text)}">
                    <input class="prof-in" id="prTag1Col" type="color" value="${esc(tag1.color)}" style="width:48px;padding:4px;flex:none;">
                  </div>
                </div>
              </div>
            </div>

            <div class="prof-sec">
              <h3>Privacy</h3>
              <div class="prof-row">
                <div>
                  <label class="prof-lbl">Friend Requests</label>
                  <select class="prof-in" id="prPrivReq">
                    <option value="open"${d.friend_requests === 'open' ? ' selected' : ''}>Open</option>
                    <option value="closed"${d.friend_requests === 'closed' ? ' selected' : ''}>Closed</option>
                  </select>
                </div>
                <div>
                  <label class="prof-lbl">Activity Visibility</label>
                  <select class="prof-in" id="prPrivAct">
                    <option value="everyone"${d.activity_scope === 'everyone' ? ' selected' : ''}>Everyone</option>
                    <option value="friends"${d.activity_scope === 'friends' ? ' selected' : ''}>Friends Only</option>
                    <option value="nobody"${d.activity_scope === 'nobody' ? ' selected' : ''}>Nobody</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div class="prof-preview-col">
            <span class="eyebrow" style="margin:0;">Live Preview</span>
            <div id="profPreviewCard"></div>
          </div>
        </div>
      `;

      this.refreshPreview(user);
      this.bindEditorEvents(user);
    },

    bindEditorEvents(user) {
      const syncTags = () => {
        const list = [];
        const t0 = (document.getElementById('prTag0Txt')?.value || '').trim().slice(0, 14);
        const c0 = document.getElementById('prTag0Col')?.value || '#60a5fa';
        const t1 = (document.getElementById('prTag1Txt')?.value || '').trim().slice(0, 14);
        const c1 = document.getElementById('prTag1Col')?.value || '#c084fc';
        if (t0) list.push({ text: t0, color: c0 });
        if (t1) list.push({ text: t1, color: c1 });
        this.draft.name_tags = list;
        this.refreshPreview(user);
      };

      document.getElementById('prDispName')?.addEventListener('input', e => { this.draft.display_name = e.target.value; this.refreshPreview(user); });
      document.getElementById('prPronouns')?.addEventListener('input', e => { this.draft.pronouns = e.target.value; this.refreshPreview(user); });
      document.getElementById('prBio')?.addEventListener('input', e => { this.draft.bio = e.target.value; this.refreshPreview(user); });
      document.getElementById('prBannerUrl')?.addEventListener('input', e => { this.draft.banner = e.target.value; this.refreshPreview(user); });

      document.getElementById('prSwatches')?.addEventListener('click', e => {
        const sw = e.target.closest('.swatch[data-sw]');
        if (!sw) return;
        this.draft.banner = sw.dataset.sw;
        const inEl = document.getElementById('prBannerUrl');
        if (inEl) inEl.value = this.draft.banner;
        document.querySelectorAll('#prSwatches .swatch').forEach(x => x.classList.toggle('on', x === sw));
        this.refreshPreview(user);
      });
      document.getElementById('prBanClear')?.addEventListener('click', () => {
        this.draft.banner = '';
        const inEl = document.getElementById('prBannerUrl');
        if (inEl) inEl.value = '';
        document.querySelectorAll('#prSwatches .swatch').forEach(x => x.classList.remove('on'));
        this.refreshPreview(user);
      });

      const updCardGrad = () => {
        const t = document.getElementById('prCardTop')?.value || '#12121a';
        const b = document.getElementById('prCardBot')?.value || '#0b0b10';
        this.draft.card_gradient = [t, b];
        this.refreshPreview(user);
      };
      document.getElementById('prCardTop')?.addEventListener('input', updCardGrad);
      document.getElementById('prCardBot')?.addEventListener('input', updCardGrad);

      const updNameStyle = () => {
        this.draft.name_style.color = document.getElementById('prNameC1')?.value || '#eef4ff';
        this.draft.name_style.color2 = document.getElementById('prNameC2')?.value || '#60a5fa';
        this.draft.name_style.mode = document.getElementById('prNameGrad')?.checked ? 'gradient' : 'solid';
        this.draft.name_style.glow = Boolean(document.getElementById('prNameGlow')?.checked);
        this.refreshPreview(user);
      };
      ['prNameC1', 'prNameC2'].forEach(id => document.getElementById(id)?.addEventListener('input', updNameStyle));
      ['prNameGrad', 'prNameGlow'].forEach(id => document.getElementById(id)?.addEventListener('change', updNameStyle));

      document.getElementById('prFontGrid')?.addEventListener('click', e => {
        const b = e.target.closest('[data-font]');
        if (!b) return;
        this.draft.name_style.font = b.dataset.font;
        document.querySelectorAll('#prFontGrid .font-opt').forEach(x => x.classList.toggle('on', x === b));
        this.refreshPreview(user);
      });
      document.getElementById('prDecoGrid')?.addEventListener('click', e => {
        const b = e.target.closest('[data-deco]');
        if (!b) return;
        this.draft.avatar_decoration = b.dataset.deco;
        document.querySelectorAll('#prDecoGrid .deco-opt').forEach(x => x.classList.toggle('on', x === b));
        this.refreshPreview(user);
      });
      document.getElementById('prFxGrid')?.addEventListener('click', e => {
        const b = e.target.closest('[data-fx]');
        if (!b) return;
        this.draft.profile_effect = b.dataset.fx;
        document.querySelectorAll('#prFxGrid .deco-opt').forEach(x => x.classList.toggle('on', x === b));
        this.refreshPreview(user);
      });

      ['prTag0Txt', 'prTag0Col', 'prTag1Txt', 'prTag1Col'].forEach(id => document.getElementById(id)?.addEventListener('input', syncTags));
      document.getElementById('prPrivReq')?.addEventListener('change', e => { this.draft.friend_requests = e.target.value; this.refreshPreview(user); });
      document.getElementById('prPrivAct')?.addEventListener('change', e => { this.draft.activity_scope = e.target.value; });

      document.getElementById('prAvBtn')?.addEventListener('click', () => document.getElementById('prAvFile')?.click());
      document.getElementById('prBanBtn')?.addEventListener('click', () => document.getElementById('prBanFile')?.click());

      document.getElementById('prAvFile')?.addEventListener('change', e => {
        const f = e.target.files?.[0];
        if (!f) return;
        this.openCropper({
          file: f,
          title: 'Crop Avatar (1:1)',
          aspect: 1,
          circular: true,
          outW: 320,
          outH: 320,
          onDone: url => { this.draft.avatar_url = url; this.refreshPreview(user); }
        });
      });
      document.getElementById('prBanFile')?.addEventListener('change', e => {
        const f = e.target.files?.[0];
        if (!f) return;
        this.openCropper({
          file: f,
          title: 'Crop Banner (10:3)',
          aspect: 10 / 3,
          circular: false,
          outW: 900,
          outH: 270,
          onDone: url => {
            this.draft.banner = url;
            const bIn = document.getElementById('prBannerUrl');
            if (bIn) bIn.value = url;
            this.refreshPreview(user);
          }
        });
      });

      document.getElementById('profResetBtn')?.addEventListener('click', () => {
        this.draft.card_gradient = null;
        this.draft.banner = '';
        this.draft.name_style = { mode: 'solid', color: '#eef4ff', color2: '#60a5fa', font: 'default', glow: false };
        this.draft.avatar_decoration = 'none';
        this.draft.profile_effect = 'none';
        this.draft.name_tags = [];
        this.renderStudio(user);
      });

      document.getElementById('profSignOutBtn')?.addEventListener('click', () => {
        window.AsyncAuth?.signOut?.();
      });

      document.getElementById('profSaveBtn')?.addEventListener('click', () => this.saveDraft());
    },

    async saveDraft() {
      if (this.saving || !this.draft) return;
      const tok = localStorage.getItem('async_chat_token') || '';
      if (!tok) return window.AsyncAuth?.open?.('login');
      const btn = document.getElementById('profSaveBtn');
      this.saving = true;
      if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }

      try {
        const d = this.draft;
        const res = await fetch('/api/async-chat/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({
            display_name: d.display_name,
            bio: d.bio,
            avatar_url: d.avatar_url,
            avatar_frame: d.avatar_decoration,
            name_color: d.name_style.color,
            profile: {
              pronouns: d.pronouns,
              banner: d.banner,
              card_gradient: d.card_gradient,
              name_style: d.name_style,
              avatar_decoration: d.avatar_decoration,
              profile_effect: d.profile_effect,
              name_tags: d.name_tags,
              friend_requests: d.friend_requests,
              activity_scope: d.activity_scope
            }
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Save failed (${res.status})`);
        if (data.user) {
          window.AsyncAuth?.setUser?.(data.user, false);
          this.draft = normalizeProfile(data.user);
          this.refreshPreview(data.user);
        }
        window.toast?.('Profile saved') || console.log('Profile saved');
      } catch (err) {
        alert(err.message || 'Could not save profile');
      } finally {
        this.saving = false;
        if (btn) { btn.disabled = false; btn.textContent = 'Save Profile'; }
      }
    },

    openCropper({ file, title, aspect, circular, outW, outH, onDone }) {
      const modal = document.getElementById('cropModal');
      const box = document.getElementById('cropModalBox');
      if (!modal || !box) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          let zoom = 1;
          let offX = 0;
          let offY = 0;
          box.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <h3 style="margin:0;font-size:17px;">${esc(title)}</h3>
              <button class="ibtn" id="cropCancelBtn" type="button">&times;</button>
            </div>
            <div class="crop-stage" id="cropStage"><canvas id="cropCanvas" width="420" height="${Math.round(420 / Math.max(1, aspect / 1.5))}"></canvas></div>
            <div style="display:flex;align-items:center;gap:12px;margin:8px 0 14px;">
              <span style="font:500 11.5px var(--mono);color:var(--ink-3);">Zoom</span>
              <input id="cropZoom" type="range" min="1" max="3" step="0.05" value="1" style="flex:1;accent-color:#93c5fd;">
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;">
              <button class="btn btn--sm" id="cropCancel2" type="button">Cancel</button>
              <button class="btn btn--solid btn--sm" id="cropApplyBtn" type="button">Apply &amp; Upload</button>
            </div>
          `;
          modal.hidden = false;
          const canvas = document.getElementById('cropCanvas');
          const ctx = canvas.getContext('2d');
          const cw = canvas.width;
          const ch = canvas.height;
          const frameW = aspect >= 1 ? Math.min(cw - 40, (ch - 30) * aspect) : cw * 0.7;
          const frameH = frameW / aspect;
          const fx = (cw - frameW) / 2;
          const fy = (ch - frameH) / 2;

          const draw = () => {
            ctx.clearRect(0, 0, cw, ch);
            const baseScale = Math.max(frameW / img.width, frameH / img.height);
            const scale = baseScale * zoom;
            const dw = img.width * scale;
            const dh = img.height * scale;
            const dx = (cw - dw) / 2 + offX;
            const dy = (ch - dh) / 2 + offY;
            ctx.drawImage(img, dx, dy, dw, dh);
            ctx.save();
            ctx.fillStyle = 'rgba(3,7,18,0.62)';
            ctx.beginPath();
            ctx.rect(0, 0, cw, ch);
            if (circular) ctx.arc(cw / 2, ch / 2, frameW / 2, 0, Math.PI * 2, true);
            else ctx.rect(fx, fy, frameW, frameH);
            ctx.fill('evenodd');
            ctx.strokeStyle = '#93c5fd';
            ctx.lineWidth = 2;
            ctx.beginPath();
            if (circular) ctx.arc(cw / 2, ch / 2, frameW / 2, 0, Math.PI * 2);
            else ctx.rect(fx, fy, frameW, frameH);
            ctx.stroke();
            ctx.restore();
          };
          draw();

          let dragging = false, lx = 0, ly = 0;
          canvas.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
          canvas.addEventListener('pointermove', e => { if (!dragging) return; offX += e.clientX - lx; offY += e.clientY - ly; lx = e.clientX; ly = e.clientY; draw(); });
          canvas.addEventListener('pointerup', () => { dragging = false; });
          document.getElementById('cropZoom')?.addEventListener('input', e => { zoom = Number(e.target.value) || 1; draw(); });

          const close = () => { modal.hidden = true; };
          document.getElementById('cropCancelBtn')?.addEventListener('click', close);
          document.getElementById('cropCancel2')?.addEventListener('click', close);
          document.getElementById('cropScrim')?.addEventListener('click', close, { once: true });

          document.getElementById('cropApplyBtn')?.addEventListener('click', async () => {
            const btn = document.getElementById('cropApplyBtn');
            if (btn) { btn.disabled = true; btn.textContent = 'Uploading...'; }
            const out = document.createElement('canvas');
            out.width = outW;
            out.height = outH;
            const octx = out.getContext('2d');
            const baseScale = Math.max(frameW / img.width, frameH / img.height);
            const scale = baseScale * zoom;
            const dw = img.width * scale;
            const dh = img.height * scale;
            const dx = (cw - dw) / 2 + offX;
            const dy = (ch - dh) / 2 + offY;
            const ratio = outW / frameW;
            octx.drawImage(img, (dx - fx) * ratio, (dy - fy) * ratio, dw * ratio, dh * ratio);
            const dataUrl = out.toDataURL('image/png', 0.92);
            try {
              const tok = localStorage.getItem('async_chat_token') || '';
              const r = await fetch('/api/async-chat/upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                body: JSON.stringify({ dataUrl })
              });
              const d = await r.json();
              if (!r.ok || !d.url) throw new Error(d.error || 'Upload failed');
              onDone(d.url);
              close();
            } catch (err) {
              alert(err.message || 'Upload failed');
              if (btn) { btn.disabled = false; btn.textContent = 'Apply & Upload'; }
            }
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    },

    async openPublicProfile(usernameOrUser) {
      const modal = document.getElementById('profilePopModal');
      const body = document.getElementById('profilePopBody');
      if (!modal || !body) return;
      let userObj = typeof usernameOrUser === 'object' ? usernameOrUser : null;
      const handle = typeof usernameOrUser === 'string' ? usernameOrUser : (userObj?.username || '');
      modal.hidden = false;
      if (handle) {
        body.innerHTML = '<div style="padding:36px;text-align:center;color:var(--ink-3);">Loading profile...</div>';
        try {
          const r = await fetch('/api/async-chat/profile/' + encodeURIComponent(handle));
          const d = await r.json();
          if (r.ok && d.user) userObj = d.user;
        } catch {}
      }
      if (!userObj) {
        body.innerHTML = '<div style="padding:28px;text-align:center;"><p>Profile unavailable for this Discord guest.</p><button class="btn btn--sm" id="popCloseBtn" type="button" style="margin-top:12px;">Close</button></div>';
      } else {
        body.innerHTML = this.renderProfileCard(userObj, { showActions: true });
      }
      document.getElementById('popCloseBtn')?.addEventListener('click', () => { modal.hidden = true; });
      document.getElementById('profilePopScrim')?.addEventListener('click', () => { modal.hidden = true; }, { once: true });
    }
  };

  window.AsyncProfile = AsyncProfile;
})();
