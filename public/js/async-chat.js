/**
 * Async Community Chat Module
 * Connects to /api/async-chat/* (Discord 2-way bridge, channels, DMs, shop, moderation).
 */
(function () {
  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function cleanChName(n) {
    return String(n || '').replace(/^[^\w#@-]+/u, '').replace(/^[・·\-_\s]+/u, '').trim() || String(n || '');
  }

  const ICONS = {
    shop: '<i class="fa-solid fa-bag-shopping"></i>',
    search: '<i class="fa-solid fa-magnifying-glass"></i>',
    pin: '<i class="fa-solid fa-thumbtack"></i>',
    trophy: '<i class="fa-solid fa-trophy"></i>',
    shield: '<i class="fa-solid fa-shield-halved"></i>',
    gear: '<i class="fa-solid fa-gear"></i>',
    plus: '<i class="fa-solid fa-plus"></i>',
    menu: '<i class="fa-solid fa-bars"></i>',
    smile: '<i class="fa-regular fa-face-smile"></i>',
    send: '<i class="fa-solid fa-paper-plane"></i>',
    reply: '<i class="fa-solid fa-reply"></i>',
    heart: '<i class="fa-regular fa-heart"></i>',
    pen: '<i class="fa-solid fa-pen"></i>',
    trash: '<i class="fa-solid fa-trash"></i>',
    flag: '<i class="fa-solid fa-flag"></i>',
    signOut: '<i class="fa-solid fa-right-from-bracket"></i>'
  };

  const AsyncChat = {
    initialized: false,
    bootError: '',
    token: localStorage.getItem('async_chat_token') || '',
    user: null,
    channels: [],
    dms: [],
    members: [],
    discordRoles: {},
    presence: {},
    raidMode: false,
    roles: {},
    roleOrder: [],
    shopItems: [],
    currentChannelId: '',
    messages: [],
    lastMsgId: 0,
    replyTo: null,
    pendingImage: null,
    pendingGif: null,
    pollTimer: 0,
    emojis: ['👍', '❤️', '😂', '🔥', '💀', '👀', '🎉', '😭', '💯', '🚀', '✨', '🤝'],

    async activate() {
      this.token = localStorage.getItem('async_chat_token') || '';
      if (!this.initialized) {
        this.initialized = true;
        this.renderShell();
      }
      const ok = await this.bootstrap();
      if (ok && this.currentChannelId) {
        await this.loadMessages(true);
      }
      this.startPolling();
    },

    async syncAuth(user, token) {
      this.token = token || localStorage.getItem('async_chat_token') || '';
      this.user = user || null;
      if (this.initialized) {
        const ok = await this.bootstrap();
        if (ok && this.currentChannelId) await this.loadMessages(true);
      }
    },

    startPolling() {
      clearInterval(this.pollTimer);
      this.pollTimer = setInterval(() => {
        const view = document.getElementById('v-chat');
        if (view?.classList.contains('on') && !document.hidden && this.currentChannelId) {
          this.loadMessages(false);
        }
      }, 3000);
    },

    async api(path, opts = {}) {
      const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
      if (this.token) headers.Authorization = `Bearer ${this.token}`;
      const res = await fetch(path, { ...opts, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      return data;
    },

    roleRank(role) {
      const idx = this.roleOrder.indexOf(role);
      return idx === -1 ? 0 : idx;
    },

    renderShell() {
      const root = document.getElementById('chatRoot');
      if (!root) return;
      root.innerHTML = `
        <aside class="ch-side" id="chSide">
          <div class="ch-side__h">
            <span>Async Chat</span>
            <button class="ibtn" type="button" id="chShopBtn" title="Cosmetic Shop">${ICONS.shop}</button>
          </div>
          <div class="ch-channels" id="chChannelsList"></div>
          <div class="ch-userbar" id="chUserBar"></div>
        </aside>

        <div class="ch-main">
          <header class="ch-head" id="chFeedHead"></header>
          <div class="ch-feed" id="chFeed">
            <div class="ch-empty">Connecting to Async Chat...</div>
          </div>
          <div class="ch-typing" id="chTyping"></div>
          <div class="ch-extras" id="chExtras"></div>
          <form class="ch-composer" id="chComposer">
            <input type="file" id="chImgInput" accept="image/*" hidden>
            <button class="ibtn" type="button" id="chImgBtn" title="Upload Image">${ICONS.plus}</button>
            <button class="ibtn" type="button" id="chGifBtn" title="GIF"><span style="font:600 10px var(--mono);">GIF</span></button>
            <button class="ibtn" type="button" id="chEmojiBtn" title="Emoji">${ICONS.smile}</button>
            <input type="text" id="chMsgInput" placeholder="Message..." autocomplete="off">
            <button class="btn btn--solid btn--sm" type="submit">${ICONS.send}</button>
          </form>
        </div>

        <aside class="ch-members">
          <div class="ch-members__h">Members</div>
          <div class="ch-members__list" id="chMembersList"></div>
        </aside>

        <div class="ch-modal-bg" id="chModalBg">
          <div class="ch-modal-card" id="chModalCard"></div>
        </div>
      `;

      document.getElementById('chShopBtn')?.addEventListener('click', () => this.openShop());
      document.getElementById('chImgBtn')?.addEventListener('click', () => document.getElementById('chImgInput')?.click());
      document.getElementById('chImgInput')?.addEventListener('change', e => this.handleFileSelect(e.target.files));
      document.getElementById('chGifBtn')?.addEventListener('click', () => this.openGifPicker());
      document.getElementById('chEmojiBtn')?.addEventListener('click', () => this.toggleEmojiBar());
      document.getElementById('chMsgInput')?.addEventListener('input', () => this.notifyTyping());
      document.getElementById('chComposer')?.addEventListener('submit', e => this.sendMessage(e));
      document.getElementById('chModalBg')?.addEventListener('click', e => {
        if (e.target.id === 'chModalBg') this.closeModal();
      });
    },

    async bootstrap() {
      try {
        this.bootError = '';
        const data = await this.api('/api/async-chat/bootstrap');
        this.user = data.user || null;
        this.channels = data.channels || [];
        this.dms = data.dms || [];
        this.members = data.members || [];
        this.discordRoles = data.discordRoles || {};
        this.presence = data.presence || {};
        this.raidMode = Boolean(data.raidMode);
        this.roles = data.roles || {};
        this.roleOrder = data.roleOrder || [];
        this.shopItems = data.shopItems || [];
        if (window.AsyncAuth?.setUser) window.AsyncAuth.setUser(this.user, true);

        const validCurrent = this.currentChannelId && (this.channels.some(c => c.id === this.currentChannelId) || this.dms.some(d => d.id === this.currentChannelId));
        if (!validCurrent && this.channels.length) {
          const picked =
            this.channels.find(c => this.roleRank(c.min_post_role) === 0 && /general|chat|lounge/i.test(c.name)) ||
            this.channels.find(c => this.roleRank(c.min_post_role) === 0) ||
            this.channels[0];
          if (picked) this.currentChannelId = picked.id;
        }
        this.renderChannels();
        this.renderUserBar();
        this.renderHeader();
        this.renderMembers();
        return true;
      } catch (err) {
        this.bootError = err.message || 'Could not load community chat.';
        const box = document.getElementById('chFeed');
        if (box) {
          box.innerHTML = `<div class="ch-empty"><div>${esc(this.bootError)}</div><button type="button" class="btn btn--solid btn--sm" id="chRetryBoot">Retry</button></div>`;
          document.getElementById('chRetryBoot')?.addEventListener('click', () => this.activate());
        }
        return false;
      }
    },

    renderChannels() {
      const el = document.getElementById('chChannelsList');
      if (!el) return;
      const isAdmin = this.user && this.roleRank(this.user.role) >= this.roleRank('admin');
      const grouped = {};
      this.channels.forEach(c => {
        if (!grouped[c.category]) grouped[c.category] = [];
        grouped[c.category].push(c);
      });

      el.innerHTML = (isAdmin ? `<button class="btn btn--sm" type="button" id="chNewChanBtn" style="width:100%;margin-bottom:6px;">${ICONS.plus}<span>New Channel</span></button>` : '')
        + Object.entries(grouped).map(([cat, list]) => `
          <div class="ch-cat">${esc(cat)}</div>
          ${list.map(c => `<button type="button" class="ch-ch ${c.id === this.currentChannelId ? 'on' : ''}" data-chid="${esc(c.id)}"><i class="fa-solid fa-hashtag" style="font-size:11px;opacity:.65"></i><span>${esc(cleanChName(c.name))}</span></button>`).join('')}
        `).join('')
        + (this.dms.length ? `<div class="ch-cat">Direct Messages</div>` + this.dms.map(d => `<button type="button" class="ch-ch ${d.id === this.currentChannelId ? 'on' : ''}" data-chid="${esc(d.id)}"><i class="fa-solid fa-at" style="font-size:11px;opacity:.65"></i><span>${esc(cleanChName(d.name))}</span></button>`).join('') : '');

      el.querySelectorAll('.ch-ch').forEach(btn => {
        btn.addEventListener('click', () => {
          document.getElementById('chSide')?.classList.remove('open');
          this.switchChannel(btn.dataset.chid);
        });
      });
      document.getElementById('chNewChanBtn')?.addEventListener('click', () => this.openCreateChannel());
    },

    renderUserBar() {
      const el = document.getElementById('chUserBar');
      if (!el) return;
      if (!this.user) {
        el.innerHTML = `<button class="btn btn--solid btn--sm" type="button" id="chSignInBtn" style="width:100%;">Sign In to Chat</button>`;
        document.getElementById('chSignInBtn')?.addEventListener('click', () => window.AsyncAuth?.open('login'));
        return;
      }
      const rMeta = this.roles[this.user.role] || { label: 'Member', color: '#94a3b8' };
      const pres = this.presence[this.user.id] || { status: 'online' };
      const meAvHtml = window.AsyncProfile?.renderAvatarHtml
        ? window.AsyncProfile.renderAvatarHtml(this.user)
        : `<img src="${esc(this.user.avatar_url)}" alt="">`;
      const meNameHtml = window.AsyncProfile?.renderNameHtml
        ? window.AsyncProfile.renderNameHtml(this.user)
        : `<span style="color:${esc(this.user.name_color || '#f8fafc')}">${esc(this.user.display_name)}</span>`;
      el.innerHTML = `
        <div class="ch-me" id="chMeProfile" title="Customize Profile">
          <div class="ch-av">
            ${meAvHtml}
            <span class="ch-dot ${esc(pres.status)}"></span>
          </div>
          <div class="ch-me__meta">
            <div class="ch-me__n">${meNameHtml}</div>
            <div class="ch-me__s"><span style="color:${rMeta.color}">${esc(rMeta.label)}</span> · ${this.user.coins || 0}c</div>
          </div>
        </div>
        <button class="ibtn" type="button" id="chSignOutBtn" title="Sign Out">${ICONS.signOut}</button>
      `;
      document.getElementById('chMeProfile')?.addEventListener('click', () => this.openProfileModal());
      document.getElementById('chSignOutBtn')?.addEventListener('click', () => window.AsyncAuth?.signOut());
    },

    renderHeader() {
      const el = document.getElementById('chFeedHead');
      if (!el) return;
      const ch = this.channels.find(c => c.id === this.currentChannelId) || this.dms.find(d => d.id === this.currentChannelId) || { name: 'chat', topic: '', slowmode_sec: 0, min_post_role: 'member' };
      const isStaff = this.user && this.roleRank(this.user.role) >= this.roleRank('trial_mod');
      const isAdmin = this.user && this.roleRank(this.user.role) >= this.roleRank('admin');

      const cleanName = String(ch.name || '').replace(/^[^\w#@-]+/u, '').replace(/^[・·\-_\s]+/u, '').trim() || String(ch.name || '');
      el.innerHTML = `
        <div class="ch-head__l">
          <button class="ibtn ch-mob-btn" type="button" id="chMobMenu" aria-label="Channels">${ICONS.menu}</button>
          <i class="fa-solid fa-hashtag" style="color:var(--ink-3);font-size:13px"></i>
          <b>${esc(cleanName)}</b>
          <span class="ch-head__topic">${esc(ch.topic || '')}</span>
        </div>
        <div class="ch-head__r">
          ${this.raidMode ? '<span class="ch-pill" style="color:#f87171;">Raid Mode</span>' : ''}
          ${ch.slowmode_sec > 0 ? `<span class="ch-pill">Slow ${ch.slowmode_sec}s</span>` : ''}
          <button class="ibtn" type="button" id="chSearchBtn" title="Search Messages">${ICONS.search}</button>
          <button class="ibtn" type="button" id="chPinsBtn" title="Pinned Messages">${ICONS.pin}</button>
          <button class="ibtn" type="button" id="chLbBtn" title="Leaderboard">${ICONS.trophy}</button>
          ${isStaff ? `<button class="ibtn" type="button" id="chModBtn" title="Moderation">${ICONS.shield}</button>` : ''}
          ${isAdmin ? `<button class="ibtn" type="button" id="chSetBtn" title="Channel Settings">${ICONS.gear}</button>` : ''}
        </div>
      `;

      document.getElementById('chMobMenu')?.addEventListener('click', () => document.getElementById('chSide')?.classList.toggle('open'));
      document.getElementById('chSearchBtn')?.addEventListener('click', () => this.openSearchModal());
      document.getElementById('chPinsBtn')?.addEventListener('click', () => this.openPinsModal());
      document.getElementById('chLbBtn')?.addEventListener('click', () => this.openLeaderboard());
      document.getElementById('chModBtn')?.addEventListener('click', () => this.openModPanel());
      document.getElementById('chSetBtn')?.addEventListener('click', () => this.openChannelSettings());

      const input = document.getElementById('chMsgInput');
      if (input) {
        input.placeholder = !this.user ? 'Sign in to chat...' : `Message #${cleanChName(ch.name)}...`;
      }
    },

    renderMembers() {
      const el = document.getElementById('chMembersList');
      if (!el) return;
      const groups = {};
      this.members.forEach(m => {
        const r = m.role || 'member';
        if (!groups[r]) groups[r] = [];
        groups[r].push(m);
      });
      const ordered = [...this.roleOrder].reverse();
      el.innerHTML = ordered.filter(r => groups[r]?.length).map(r => {
        const meta = this.roles[r] || { label: r, color: '#94a3b8' };
        return `
          <div class="ch-mgroup" style="color:${meta.color}">${esc(meta.label)} — ${groups[r].length}</div>
          ${groups[r].map(m => {
            const p = this.presence[m.id] || { status: 'invisible', text: '' };
            const avHtml = window.AsyncProfile?.renderAvatarHtml
              ? window.AsyncProfile.renderAvatarHtml(m)
              : `<img src="${esc(m.avatar_url)}" alt="">`;
            const nmHtml = window.AsyncProfile?.renderNameHtml
              ? window.AsyncProfile.renderNameHtml(m)
              : `<span style="color:${esc(m.name_color || '#eef3ff')}">${esc(m.display_name || m.username)}</span>`;
            return `
              <div class="ch-mrow" data-mid="${esc(m.id)}">
                <div class="ch-av sm">
                  ${avHtml}
                  <span class="ch-dot ${esc(p.status)}"></span>
                </div>
                <div style="min-width:0;flex:1;">
                  <div class="ch-mrow__n">${nmHtml}</div>
                  ${p.text ? `<div class="ch-mrow__s">${esc(p.text)}</div>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        `;
      }).join('');

      el.querySelectorAll('.ch-mrow').forEach(row => {
        row.addEventListener('click', () => this.openMemberModal(row.dataset.mid));
      });
    },

    async switchChannel(id) {
      this.currentChannelId = id;
      this.messages = [];
      this.lastMsgId = 0;
      this.replyTo = null;
      this.renderChannels();
      this.renderHeader();
      this.renderExtras();
      const box = document.getElementById('chFeed');
      if (box) box.innerHTML = '<div class="ch-empty">Loading messages...</div>';
      await this.loadMessages(true);
    },

    async loadMessages(reset = false) {
      if (!this.currentChannelId) return;
      try {
        const isDiscord = /^\d{15,22}$/.test(String(this.currentChannelId || ''));
        const since = (reset || isDiscord) ? 0 : this.lastMsgId;
        const data = await this.api(`/api/async-chat/messages?channel=${encodeURIComponent(this.currentChannelId)}&since=${since}`);
        const incoming = data.messages || [];
        const typingEl = document.getElementById('chTyping');
        if (typingEl) {
          const others = (data.typingUsers || []).filter(n => n !== (this.user?.display_name || this.user?.username));
          typingEl.textContent = others.length ? `${others.join(', ')} ${others.length === 1 ? 'is' : 'are'} typing...` : '';
        }
        if (reset || isDiscord) {
          const prevSig = this.messages.map(m => `${m.id}:${m.edited}:${m.content || ''}`).join('|');
          const nextSig = incoming.map(m => `${m.id}:${m.edited}:${m.content || ''}`).join('|');
          this.messages = incoming;
          if (reset || prevSig !== nextSig) this.renderMessages(reset);
        } else if (incoming.length) {
          const seen = new Set(this.messages.map(m => m.id));
          incoming.forEach(m => { if (!seen.has(m.id)) this.messages.push(m); });
          this.lastMsgId = Math.max(...this.messages.map(m => Number(m.id) || 0));
          this.renderMessages(false);
        } else if (reset) {
          this.renderMessages(false);
        }
      } catch (err) {
        if (reset) {
          const box = document.getElementById('chFeed');
          if (box) box.innerHTML = `<div class="ch-empty">${esc(err.message || 'Could not load messages.')}</div>`;
        }
      }
    },

    formatText(txt) {
      if (!txt) return '';
      let out = esc(txt);
      out = out.replace(/&lt;#(\d{15,22})&gt;/g, (_, cid) => {
        const ch = this.channels.find(c => c.id === cid);
        return `<span class="ch-mention" data-chjump="${cid}">#${esc(ch ? ch.name : 'channel')}</span>`;
      });
      out = out.replace(/&lt;@!?(\d{15,22})&gt;/g, (_, uid) => {
        const u = this.members.find(m => m.id === uid);
        return `<span class="ch-mention">@${esc(u ? (u.display_name || u.username) : 'user')}</span>`;
      });
      out = out.replace(/&lt;(a?):([a-zA-Z0-9_]+):(\d{15,22})&gt;/g, (_, anim, name, eid) => {
        return `<img class="ch-discord-emoji" src="https://cdn.discordapp.com/emojis/${eid}.${anim ? 'gif' : 'webp'}?size=48" alt=":${esc(name)}:">`;
      });
      out = out.replace(/(^|\s)(@(?:everyone|here))\b/g, '$1<span class="ch-mention">$2</span>');
      out = out.replace(/`([^`]+)`/g, '<code class="inline">$1</code>');
      out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">$1</a>');
      out = out.split('\n').map(line => {
        if (/^###\s+(.+)$/.test(line)) return line.replace(/^###\s+(.+)$/, '<h3>$1</h3>');
        if (/^##\s+(.+)$/.test(line)) return line.replace(/^##\s+(.+)$/, '<h2>$1</h2>');
        if (/^#\s+(.+)$/.test(line)) return line.replace(/^#\s+(.+)$/, '<h1>$1</h1>');
        return line;
      }).join('<br>').replace(/<\/h([123])><br>/g, '</h$1>');
      return out;
    },

    renderMessages(scrollBottom = false) {
      const box = document.getElementById('chFeed');
      if (!box) return;
      const list = this.messages.filter(m => !m.deleted);
      const chName = this.channels.find(c => c.id === this.currentChannelId)?.name || 'channel';
      if (!list.length) {
        box.innerHTML = `<div class="ch-empty">No messages in #${esc(chName)} yet. Say hello!</div>`;
        return;
      }

      const map = {};
      this.messages.forEach(m => { map[m.id] = m; });
      const isStaff = this.user && this.roleRank(this.user.role) >= this.roleRank('trial_mod');

      box.innerHTML = list.map(m => {
        const rawU = String(m.author?.username || m.username || '').toLowerCase();
        const rawD = String(m.author?.display_name || '').toLowerCase();
        const isMe = Boolean(this.user && (
          m.user_id === this.user.id ||
          (rawU && rawU === String(this.user.username || '').toLowerCase()) ||
          (rawU && rawU === String(this.user.display_name || '').toLowerCase()) ||
          (rawD && rawD === String(this.user.username || '').toLowerCase()) ||
          (rawD && rawD === String(this.user.display_name || '').toLowerCase())
        ));
        const cachedMember = this.members.find(x =>
          x.id === (m.author?.id || m.user_id) ||
          (rawU && String(x.username || '').toLowerCase() === rawU) ||
          (rawU && String(x.display_name || '').toLowerCase() === rawU) ||
          (rawD && String(x.display_name || '').toLowerCase() === rawD)
        ) || (isMe ? this.user : null);
        const a = cachedMember ? { ...m.author, ...cachedMember } : (m.author || {});
        const rMeta = this.roles[a.role] || { label: 'Member', color: '#94a3b8' };
        const rep = m.reply_to_id ? map[m.reply_to_id] : null;
        const reacts = m.reactions || {};
        const canDel = this.user && (isMe || isStaff);
        const avHtml = window.AsyncProfile?.renderAvatarHtml
          ? window.AsyncProfile.renderAvatarHtml(a)
          : `<img src="${esc(a.avatar_url || '')}" alt="">`;
        const authHtml = window.AsyncProfile?.renderNameHtml
          ? window.AsyncProfile.renderNameHtml(a)
          : `<span style="color:${esc(a.name_color || '#f8fafc')}">${esc(a.display_name || m.username)}</span>`;

        return `
          <div class="ch-msg" data-msgid="${esc(m.id)}">
            <div class="ch-av" data-mid="${esc(a.id || m.user_id)}" style="cursor:pointer;">
              ${avHtml}
            </div>
            <div class="ch-msg__b">
              ${(rep || m.reply_preview) ? `<div class="ch-reply-ref"><span>@${esc(rep?.username || m.reply_preview?.username)}: ${esc((rep?.content || m.reply_preview?.content || '[Media]').slice(0, 60))}</span></div>` : ''}
              <div class="ch-msg__meta">
                <span class="ch-msg__auth" data-mid="${esc(a.id || m.user_id)}">${authHtml}</span>
                <span class="ch-role" style="color:${rMeta.color}">${esc(rMeta.label)}</span>
                ${a.badge_title ? `<span class="ch-badge">${esc(a.badge_title)}</span>` : ''}
                <span class="ch-time">${new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${m.edited ? ' (edited)' : ''}</span>
              </div>
              ${m.content ? `<div class="ch-msg__txt">${this.formatText(m.content)}</div>` : ''}
              ${Array.isArray(m.media_urls) && m.media_urls.length
                ? m.media_urls.map(u => `<img src="${esc(u)}" class="ch-msg__media" alt="">`).join('')
                : (m.image_url ? `<img src="${esc(m.image_url)}" class="ch-msg__media" alt="">` : '')}
              ${m.gif_url ? `<img src="${esc(m.gif_url)}" class="ch-msg__media" alt="">` : ''}
              ${Object.keys(reacts).filter(k => k !== '__pinned').length ? `
                <div class="ch-reacts">
                  ${Object.entries(reacts).filter(([em]) => em !== '__pinned').map(([em, users]) => `
                    <button type="button" class="ch-react ${this.user && users.includes(this.user.id) ? 'mine' : ''}" data-react-id="${esc(m.id)}" data-em="${esc(em)}">${esc(em)} ${users.length}</button>
                  `).join('')}
                </div>
              ` : ''}
            </div>
            <div class="ch-msg__acts">
              <button type="button" data-act="react" data-id="${esc(m.id)}" title="React">${ICONS.heart}</button>
              <button type="button" data-act="reply" data-id="${esc(m.id)}" data-user="${esc(a.display_name || m.username)}" title="Reply">${ICONS.reply}</button>
              ${this.user && m.user_id === this.user.id && m.content ? `<button type="button" data-act="edit" data-id="${esc(m.id)}" title="Edit">${ICONS.pen}</button>` : ''}
              ${isStaff ? `<button type="button" data-act="pin" data-id="${esc(m.id)}" title="Pin">${ICONS.pin}</button>` : ''}
              ${canDel ? `<button type="button" data-act="del" data-id="${esc(m.id)}" title="Delete">${ICONS.trash}</button>` : ''}
              <button type="button" data-act="report" data-id="${esc(m.id)}" title="Report">${ICONS.flag}</button>
            </div>
          </div>
        `;
      }).join('');

      box.querySelectorAll('[data-mid]').forEach(el => el.addEventListener('click', () => this.openMemberModal(el.dataset.mid)));
      box.querySelectorAll('[data-chjump]').forEach(el => el.addEventListener('click', () => this.switchChannel(el.dataset.chjump)));
      box.querySelectorAll('.ch-react').forEach(btn => btn.addEventListener('click', () => this.react(btn.dataset.reactId, btn.dataset.em)));
      box.querySelectorAll('[data-act]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.id;
          const act = btn.dataset.act;
          if (act === 'react') this.react(id, '❤️');
          else if (act === 'reply') this.setReply(id, btn.dataset.user);
          else if (act === 'edit') this.editMessage(id);
          else if (act === 'pin') this.togglePin(id);
          else if (act === 'del') this.deleteMessage(id);
          else if (act === 'report') this.reportMessage(id);
        });
      });

      if (scrollBottom) box.scrollTop = box.scrollHeight;
    },

    notifyTyping() {
      if (!this.user || !this.currentChannelId) return;
      const now = Date.now();
      if (this._lastTyp && now - this._lastTyp < 3500) return;
      this._lastTyp = now;
      this.api('/api/async-chat/typing', { method: 'POST', body: JSON.stringify({ channel_id: this.currentChannelId }) }).catch(() => {});
    },

    setReply(id, username) {
      this.replyTo = { id, username };
      this.renderExtras();
      document.getElementById('chMsgInput')?.focus();
    },

    renderExtras() {
      const box = document.getElementById('chExtras');
      if (!box) return;
      const parts = [];
      if (this.replyTo) parts.push(`<span class="ch-extra">Replying to @${esc(this.replyTo.username)} <button type="button" id="chClrRep">&times;</button></span>`);
      if (this.pendingImage) parts.push(`<span class="ch-extra">Image attached <button type="button" id="chClrImg">&times;</button></span>`);
      if (this.pendingGif) parts.push(`<span class="ch-extra">GIF attached <button type="button" id="chClrGif">&times;</button></span>`);
      box.innerHTML = parts.join('');
      document.getElementById('chClrRep')?.addEventListener('click', () => { this.replyTo = null; this.renderExtras(); });
      document.getElementById('chClrImg')?.addEventListener('click', () => { this.pendingImage = null; this.renderExtras(); });
      document.getElementById('chClrGif')?.addEventListener('click', () => { this.pendingGif = null; this.renderExtras(); });
    },

    toggleEmojiBar() {
      const box = document.getElementById('chExtras');
      if (!box) return;
      if (box.querySelector('.ch-emoji-bar')) { this.renderExtras(); return; }
      box.innerHTML = `<div class="ch-emoji-bar">${this.emojis.map(e => `<button type="button" data-iem="${e}">${e}</button>`).join('')}</div>`;
      box.querySelectorAll('[data-iem]').forEach(b => {
        b.addEventListener('click', () => {
          const inp = document.getElementById('chMsgInput');
          if (inp) { inp.value += b.dataset.iem; inp.focus(); }
          this.renderExtras();
        });
      });
    },

    handleFileSelect(files) {
      if (!this.user) return window.AsyncAuth?.open('login');
      const file = files?.[0];
      if (!file || !file.type?.startsWith('image/')) return;
      const r = new FileReader();
      r.onload = async () => {
        try {
          const up = await this.api('/api/async-chat/upload', { method: 'POST', body: JSON.stringify({ dataUrl: r.result }) });
          this.pendingImage = up.url;
          this.renderExtras();
        } catch (err) { window.toast?.(err.message); }
      };
      r.readAsDataURL(file);
    },

    async sendMessage(e) {
      e?.preventDefault();
      if (!this.user) return window.AsyncAuth?.open('login');
      const inp = document.getElementById('chMsgInput');
      const content = (inp?.value || '').trim();
      if (!content && !this.pendingImage && !this.pendingGif) return;
      try {
        const res = await this.api('/api/async-chat/messages', {
          method: 'POST',
          body: JSON.stringify({
            channel_id: this.currentChannelId,
            content,
            image_url: this.pendingImage,
            gif_url: this.pendingGif,
            reply_to_id: this.replyTo?.id || null
          })
        });
        if (inp) inp.value = '';
        this.replyTo = null;
        this.pendingImage = null;
        this.pendingGif = null;
        this.renderExtras();
        if (res.coins !== undefined && this.user) {
          this.user.coins = res.coins;
          this.renderUserBar();
        }
        await this.loadMessages(true);
        const feed = document.getElementById('chFeed');
        if (feed) feed.scrollTop = feed.scrollHeight;
      } catch (err) {
        window.toast?.(err.message);
      }
    },

    async react(id, emoji) {
      if (!this.user) return window.AsyncAuth?.open('login');
      try {
        await this.api(`/api/async-chat/messages/${id}/react`, { method: 'POST', body: JSON.stringify({ emoji, channel_id: this.currentChannelId }) });
        await this.loadMessages(true);
      } catch (err) { window.toast?.(err.message); }
    },

    async editMessage(id) {
      const m = this.messages.find(x => x.id === id);
      if (!m) return;
      const next = prompt('Edit message:', m.content || '');
      if (next === null || !next.trim() || next.trim() === m.content) return;
      try {
        await this.api(`/api/async-chat/messages/${id}`, { method: 'PATCH', body: JSON.stringify({ content: next.trim(), channel_id: this.currentChannelId }) });
        await this.loadMessages(true);
      } catch (err) { window.toast?.(err.message); }
    },

    async deleteMessage(id) {
      try {
        await this.api(`/api/async-chat/messages/${id}?channel_id=${encodeURIComponent(this.currentChannelId)}`, { method: 'DELETE' });
        this.messages = this.messages.filter(m => m.id !== id);
        this.renderMessages(false);
      } catch (err) { window.toast?.(err.message); }
    },

    async togglePin(id) {
      try {
        await this.api(`/api/async-chat/messages/${id}/pin`, { method: 'POST' });
        await this.loadMessages(true);
      } catch (err) { window.toast?.(err.message); }
    },

    async reportMessage(id) {
      if (!this.user) return window.AsyncAuth?.open('login');
      const reason = prompt('Reason for reporting this message:');
      if (!reason) return;
      try {
        await this.api(`/api/async-chat/messages/${id}/report`, { method: 'POST', body: JSON.stringify({ reason }) });
        window.toast?.('Report submitted');
      } catch (err) { window.toast?.(err.message); }
    },

    openModal(html) {
      const bg = document.getElementById('chModalBg');
      const card = document.getElementById('chModalCard');
      if (bg && card) { card.innerHTML = html; bg.style.display = 'flex'; }
    },

    closeModal() {
      const bg = document.getElementById('chModalBg');
      if (bg) bg.style.display = 'none';
    },

    async openGifPicker() {
      if (!this.user) return window.AsyncAuth?.open('login');
      this.openModal(`<div class="ch-modal-head"><h3>Select GIF</h3><button type="button" id="chCloseM">&times;</button></div><input type="text" id="chGifQ" class="ch-modal-input" placeholder="Search GIFs..."><div id="chGifGrid" class="ch-gif-grid"></div>`);
      document.getElementById('chCloseM')?.addEventListener('click', () => this.closeModal());
      const run = async (q) => {
        const g = document.getElementById('chGifGrid');
        if (!g) return;
        const d = await this.api(`/api/async-chat/gifs?q=${encodeURIComponent(q || '')}`).catch(() => ({ gifs: [] }));
        g.innerHTML = (d.gifs || []).map(x => `<img src="${esc(x.url)}" alt="${esc(x.title)}" data-gurl="${esc(x.url)}">`).join('');
        g.querySelectorAll('[data-gurl]').forEach(img => img.addEventListener('click', () => {
          this.pendingGif = img.dataset.gurl;
          this.closeModal();
          this.renderExtras();
        }));
      };
      document.getElementById('chGifQ')?.addEventListener('input', e => run(e.target.value));
      run('');
    },

    openSearchModal() {
      this.openModal(`<div class="ch-modal-head"><h3>Search Messages</h3><button type="button" id="chCloseM">&times;</button></div><input type="text" id="chMSQ" class="ch-modal-input" placeholder="Type keywords..."><div id="chMSR" class="ch-mod-list" style="margin-top:10px;"></div>`);
      document.getElementById('chCloseM')?.addEventListener('click', () => this.closeModal());
      document.getElementById('chMSQ')?.addEventListener('input', e => {
        const q = e.target.value.toLowerCase().trim();
        const out = document.getElementById('chMSR');
        if (!out) return;
        if (!q) { out.innerHTML = ''; return; }
        const hits = this.messages.filter(m => !m.deleted && ((m.content || '').toLowerCase().includes(q) || (m.username || '').toLowerCase().includes(q))).slice(-25).reverse();
        out.innerHTML = hits.map(m => `<div class="ch-mod-item" style="flex-direction:column;align-items:flex-start;"><b>${esc(m.author?.display_name || m.username)}</b><span style="font-size:12.5px;color:var(--ink-2)">${esc(m.content)}</span></div>`).join('') || '<div style="color:var(--ink-3);font-size:13px;">No matches.</div>';
      });
    },

    openPinsModal() {
      const pinned = this.messages.filter(m => !m.deleted && m.reactions?.__pinned);
      this.openModal(`<div class="ch-modal-head"><h3>Pinned Messages (${pinned.length})</h3><button type="button" id="chCloseM">&times;</button></div><div class="ch-mod-list">${pinned.map(m => `<div class="ch-mod-item" style="flex-direction:column;align-items:flex-start;"><b>${esc(m.author?.display_name || m.username)}</b><span>${esc(m.content || '[Media]')}</span></div>`).join('') || '<div style="color:var(--ink-3);">No pinned messages.</div>'}</div>`);
      document.getElementById('chCloseM')?.addEventListener('click', () => this.closeModal());
    },

    openLeaderboard() {
      const top = [...this.members].sort((a, b) => (b.coins || 0) - (a.coins || 0)).slice(0, 15);
      this.openModal(`<div class="ch-modal-head"><h3>Coins Leaderboard</h3><button type="button" id="chCloseM">&times;</button></div><div class="ch-mod-list">${top.map((m, idx) => `<div class="ch-mod-item"><span>#${idx + 1} · ${esc(m.display_name || m.username)}</span><b>${m.coins || 0} Coins</b></div>`).join('')}</div>`);
      document.getElementById('chCloseM')?.addEventListener('click', () => this.closeModal());
    },

    openShop(tab = 'all') {
      const owned = this.user?.owned_items || [];
      const coins = this.user?.coins || 0;
      const tabs = ['all', 'color', 'frame', 'badge'];
      const items = tab === 'all' ? this.shopItems : this.shopItems.filter(i => i.category === tab);
      this.openModal(`
        <div class="ch-modal-head"><h3><i class="fa-solid fa-bag-shopping" style="margin-right:8px;color:#93c5fd"></i>Cosmetic Shop &middot; ${coins} Coins</h3><div style="display:flex;gap:8px;"><button class="btn btn--solid btn--sm" id="chDailyBtn" type="button"><i class="fa-solid fa-coins"></i><span>Daily +50</span></button><button type="button" id="chCloseM">&times;</button></div></div>
        <div class="ch-shop-tabs">${tabs.map(t => `<button type="button" class="ch-shop-tab ${t === tab ? 'on' : ''}" data-stab="${t}">${t === 'all' ? 'All' : t.toUpperCase()}</button>`).join('')}</div>
        <div class="ch-shop-grid">${items.map(it => {
          const isOwned = owned.includes(it.id);
          const sampleName = esc(this.user?.display_name || this.user?.username || 'async');
          const sampleAv = esc(this.user?.avatar_url || 'https://api.dicebear.com/7.x/bottts/svg?seed=async');
          let prevHtml = '';
          if (it.category === 'frame') {
            prevHtml = `<div style="width:42px;height:42px;border-radius:50%;padding:3px;background:${esc(it.preview || 'linear-gradient(135deg,#38bdf8,#818cf8)')};box-shadow:0 0 14px rgba(129,140,248,.45);"><img src="${sampleAv}" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;background:#091024;"></div>`;
          } else if (it.category === 'color') {
            prevHtml = `<span style="font-size:15px;font-weight:750;color:${esc(it.value || '#38bdf8')};text-shadow:0 0 14px ${esc(it.value || '#38bdf8')}55;">@${sampleName}</span>`;
          } else if (it.category === 'badge') {
            prevHtml = `<span class="ch-badge" style="font-size:11.5px;padding:3px 10px;border:1px solid rgba(147,197,253,.35);color:#e0f2fe;"><i class="fa-solid fa-award" style="margin-right:4px"></i>${esc(it.value || it.name)}</span>`;
          } else {
            prevHtml = `<span style="font-size:13px;font-weight:700;color:${esc(it.value || '#93c5fd')};">${esc(it.name)}</span>`;
          }
          return `<div class="ch-shop-card"><div class="ch-shop-prev">${prevHtml}</div><b>${esc(it.name)}</b><span style="font-size:11.5px;color:var(--ink-3);text-transform:uppercase;letter-spacing:.05em">${esc(it.category)}</span><button type="button" class="btn btn--sm ${isOwned ? '' : 'btn--solid'}" data-sbuy="${esc(it.id)}" data-sact="${isOwned ? 'equip' : 'buy'}">${isOwned ? 'Owned / Equip' : `Buy · ${it.price}c`}</button></div>`;
        }).join('')}</div>
      `);
      document.getElementById('chCloseM')?.addEventListener('click', () => this.closeModal());
      document.getElementById('chDailyBtn')?.addEventListener('click', async () => {
        if (!this.user) { this.closeModal(); return window.AsyncAuth?.open('login'); }
        try { const d = await this.api('/api/async-chat/economy/claim', { method: 'POST', body: JSON.stringify({ type: 'daily' }) }); if (d.user) this.user = d.user; this.renderUserBar(); this.openShop(tab); } catch (err) { window.toast?.(err.message); }
      });
      document.querySelectorAll('[data-stab]').forEach(b => b.addEventListener('click', () => this.openShop(b.dataset.stab)));
      document.querySelectorAll('[data-sbuy]').forEach(b => b.addEventListener('click', async () => {
        if (!this.user) { this.closeModal(); return window.AsyncAuth?.open('login'); }
        const id = b.dataset.sbuy;
        const item = this.shopItems.find(x => x.id === id);
        if (!item) return;
        try {
          if (b.dataset.sact === 'buy') {
            const d = await this.api('/api/async-chat/shop/buy', { method: 'POST', body: JSON.stringify({ itemId: id }) });
            this.user = d.user;
          } else {
            const body = {};
            if (item.category === 'frame') body.avatar_frame = item.id;
            if (item.category === 'color') body.name_color = item.value;
            if (item.category === 'badge') body.badge_title = item.value;
            if (Object.keys(body).length) {
              const d = await this.api('/api/async-chat/profile', { method: 'POST', body: JSON.stringify(body) });
              this.user = d.user;
            }
          }
          await this.bootstrap();
          this.openShop(tab);
        } catch (err) { window.toast?.(err.message); }
      }));
    },

    openProfileModal() {
      if (!this.user) return window.AsyncAuth?.open('login');
      this.openModal(`
        <div class="ch-modal-head"><h3>Edit Profile</h3><button type="button" id="chCloseM">&times;</button></div>
        <form class="ch-modal-form" id="chProfForm">
          <label>Display Name</label>
          <input type="text" id="chProfName" class="ch-modal-input" value="${esc(this.user.display_name)}" required>
          <label>Bio</label>
          <textarea id="chProfBio" class="ch-modal-input" rows="3">${esc(this.user.bio || '')}</textarea>
          <button type="submit" class="btn btn--solid btn--sm">Save Profile</button>
        </form>
      `);
      document.getElementById('chCloseM')?.addEventListener('click', () => this.closeModal());
      document.getElementById('chProfForm')?.addEventListener('submit', async e => {
        e.preventDefault();
        try {
          const d = await this.api('/api/async-chat/profile', {
            method: 'POST',
            body: JSON.stringify({
              display_name: document.getElementById('chProfName')?.value,
              bio: document.getElementById('chProfBio')?.value
            })
          });
          this.user = d.user;
          this.closeModal();
          await this.bootstrap();
        } catch (err) { window.toast?.(err.message); }
      });
    },

    openMemberModal(userId) {
      const m = this.members.find(x => x.id === userId);
      if (!m) return;
      const rMeta = this.roles[m.role] || { label: 'Member', color: '#94a3b8' };
      const isStaff = this.user && this.roleRank(this.user.role) >= this.roleRank('trial_mod') && m.id !== this.user.id;
      const cardHtml = window.AsyncProfile?.renderProfileCard ? window.AsyncProfile.renderProfileCard(m) : '';
      this.openModal(`
        <div class="ch-modal-head"><h3>Member Profile</h3><button type="button" id="chCloseM">&times;</button></div>
        ${cardHtml || `
          <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;">
            <div class="ch-av lg"><img src="${esc(m.avatar_url)}" alt=""></div>
            <div>
              <b style="font-size:17px;color:${esc(m.name_color || '#f8fafc')}">${esc(m.display_name || m.username)}</b>
              <div style="font:500 12px var(--mono);color:var(--ink-3)">@${esc(m.username)} · <span style="color:${rMeta.color}">${esc(rMeta.label)}</span></div>
            </div>
          </div>
          <p style="font-size:13.5px;color:var(--ink-2);margin-bottom:14px;">${esc(m.bio || 'No bio set.')}</p>
        `}
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;">
          ${this.user && m.id === this.user.id ? `<button class="btn btn--solid btn--sm" type="button" id="chOpenStudioBtn">Open Profile Studio</button>` : ''}
          ${this.user && m.id !== this.user.id ? `<button class="btn btn--solid btn--sm" type="button" id="chDmBtn">Direct Message</button>` : ''}
          ${isStaff ? `<button class="btn btn--sm" type="button" id="chMuteBtn">Mute 10m</button><button class="btn btn--sm" type="button" id="chBanBtn">${m.banned ? 'Unban' : 'Ban'}</button>` : ''}
        </div>
      `);
      document.getElementById('chCloseM')?.addEventListener('click', () => this.closeModal());
      document.getElementById('chOpenStudioBtn')?.addEventListener('click', () => { this.closeModal(); document.getElementById('acctBtn')?.click(); });
      document.getElementById('chDmBtn')?.addEventListener('click', async () => {
        const d = await this.api('/api/async-chat/dms/start', { method: 'POST', body: JSON.stringify({ targetUserId: m.id }) });
        if (d.dm?.id) { this.currentChannelId = d.dm.id; this.closeModal(); await this.bootstrap(); await this.loadMessages(true); }
      });
      document.getElementById('chMuteBtn')?.addEventListener('click', async () => {
        await this.api('/api/async-chat/mod/action', { method: 'POST', body: JSON.stringify({ userId: m.id, action: 'timeout', minutes: 10 }) });
        this.closeModal();
      });
      document.getElementById('chBanBtn')?.addEventListener('click', async () => {
        await this.api('/api/async-chat/mod/action', { method: 'POST', body: JSON.stringify({ userId: m.id, action: m.banned ? 'unban' : 'ban' }) });
        this.closeModal();
        await this.bootstrap();
      });
    },

    async openModPanel() {
      this.openModal(`<div class="ch-modal-head"><h3>Moderation Panel</h3><button type="button" id="chCloseM">&times;</button></div><p style="font-size:13px;color:var(--ink-2)">Purge channel or manage reports.</p><button class="btn btn--sm" id="chPurgeBtn" type="button" style="margin-top:12px;">Purge Current Channel</button>`);
      document.getElementById('chCloseM')?.addEventListener('click', () => this.closeModal());
      document.getElementById('chPurgeBtn')?.addEventListener('click', async () => {
        if (!confirm(`Purge all messages in #${this.currentChannelId}?`)) return;
        await this.api('/api/async-chat/mod/purge', { method: 'POST', body: JSON.stringify({ channel_id: this.currentChannelId }) });
        this.closeModal();
        await this.loadMessages(true);
      });
    },

    openCreateChannel() {
      this.openModal(`<div class="ch-modal-head"><h3>New Channel</h3><button type="button" id="chCloseM">&times;</button></div><form class="ch-modal-form" id="chCreateChForm"><label>Name</label><input id="chNewName" class="ch-modal-input" required><label>Category</label><input id="chNewCat" class="ch-modal-input" value="PUBLIC" required><button class="btn btn--solid btn--sm" type="submit">Create</button></form>`);
      document.getElementById('chCloseM')?.addEventListener('click', () => this.closeModal());
      document.getElementById('chCreateChForm')?.addEventListener('submit', async e => {
        e.preventDefault();
        const d = await this.api('/api/async-chat/mod/channels', { method: 'POST', body: JSON.stringify({ name: document.getElementById('chNewName').value, category: document.getElementById('chNewCat').value }) });
        if (d.channel?.id) this.currentChannelId = d.channel.id;
        this.closeModal();
        await this.bootstrap();
      });
    },

    openChannelSettings() {
      const ch = this.channels.find(c => c.id === this.currentChannelId);
      if (!ch) return;
      this.openModal(`<div class="ch-modal-head"><h3>#${esc(ch.name)} Settings</h3><button type="button" id="chCloseM">&times;</button></div><form class="ch-modal-form" id="chSaveChForm"><label>Name</label><input id="chEdName" class="ch-modal-input" value="${esc(ch.name)}" required><label>Topic</label><input id="chEdTopic" class="ch-modal-input" value="${esc(ch.topic || '')}"><button class="btn btn--solid btn--sm" type="submit">Save</button></form>`);
      document.getElementById('chCloseM')?.addEventListener('click', () => this.closeModal());
      document.getElementById('chSaveChForm')?.addEventListener('submit', async e => {
        e.preventDefault();
        await this.api('/api/async-chat/mod/channel', { method: 'POST', body: JSON.stringify({ channel_id: ch.id, name: document.getElementById('chEdName').value, category: ch.category, topic: document.getElementById('chEdTopic').value }) });
        this.closeModal();
        await this.bootstrap();
      });
    }
  };

  window.AsyncChat = AsyncChat;
})();
