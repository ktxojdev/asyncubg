/**
 * Async - Community Chat, Roles, Moderation & Shop
 */
const chatPage = {
  token: localStorage.getItem('async_chat_token') || '',
  user: null,
  channels: [],
  members: [],
  roles: {},
  roleOrder: [],
  shopItems: [],
  currentChannelId: 'general',
  messages: [],
  lastMsgId: 0,
  replyTo: null,
  pendingImage: null,
  pendingGif: null,
  pollTimer: null,
  initialized: false,

  emojis: ['👍', '❤️', '😂', '🔥', '💀', '👀', '🎉', '😭', '💯', '🚀', '✨', '🤝'],

  async onActivated() {
    const params = new URLSearchParams(window.location.search);
    const chatTok = params.get('chat_token');
    if (chatTok) {
      this.token = chatTok;
      localStorage.setItem('async_chat_token', chatTok);
      window.history.replaceState({}, '', window.location.pathname);
    }
    if (!this.initialized) {
      this.initialized = true;
      this.renderShell();
      await this.bootstrap();
      await this.loadMessages(true);
    } else {
      await this.bootstrap();
    }
    this.startPolling();
  },

  startPolling() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => {
      const view = document.getElementById('view-chat');
      if (view && view.classList.contains('active')) {
        this.loadMessages(false);
      }
    }, 2800);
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

  escape(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  renderShell() {
    const root = document.getElementById('async-chat-root');
    if (!root) return;
    root.innerHTML = `
      <div class="ac-layout">
        <aside class="ac-channels-pane">
          <div class="ac-server-header">
            <div style="display:flex;align-items:center;gap:8px;">
              <img src="/assets/async-logo.jpg" alt="async" style="width:22px;height:22px;border-radius:6px;object-fit:cover;">
              <span>async</span>
            </div>
            <button type="button" class="ac-icon-btn" onclick="chatPage.openShop()" title="Cosmetic Shop">
              <i class="fa-solid fa-store"></i>
            </button>
          </div>
          <div class="ac-channels-list" id="ac-channels-list"></div>
          <div class="ac-user-bar" id="ac-user-bar"></div>
        </aside>

        <section class="ac-feed-pane">
          <header class="ac-feed-header" id="ac-feed-header"></header>
          <div class="ac-messages-scroll" id="ac-messages-scroll"></div>
          <div id="ac-typing-bar" class="ac-typing-bar"></div>
          <div id="ac-composer-extras" class="ac-composer-extras"></div>
          <form class="ac-composer" id="ac-composer" onsubmit="chatPage.sendMessage(event)">
            <input type="file" id="ac-image-input" accept="image/*" hidden onchange="chatPage.handleFileSelect(this.files)">
            <button type="button" class="ac-icon-btn" onclick="document.getElementById('ac-image-input').click()" title="Upload Image">
              <i class="fa-solid fa-plus"></i>
            </button>
            <button type="button" class="ac-icon-btn" onclick="chatPage.openGifPicker()" title="GIF">
              <span style="font-size:11px;font-weight:700;">GIF</span>
            </button>
            <button type="button" class="ac-icon-btn" onclick="chatPage.toggleEmojiBar()" title="Emoji">
              <i class="fa-regular fa-face-smile"></i>
            </button>
            <input type="text" id="ac-message-input" class="ac-input" placeholder="Message #general..." autocomplete="off" oninput="chatPage.notifyTyping()">
            <button type="submit" class="ac-send-btn" title="Send">
              <i class="fa-solid fa-paper-plane"></i>
            </button>
          </form>
        </section>

        <aside class="ac-members-pane">
          <div class="ac-members-header">Members</div>
          <div class="ac-members-list" id="ac-members-list"></div>
        </aside>
      </div>
      <div class="ac-modal-backdrop" id="ac-modal-backdrop" style="display:none;" onclick="if(event.target===this) chatPage.closeModal()">
        <div class="ac-modal-card" id="ac-modal-card"></div>
      </div>
    `;

    const feed = root.querySelector('.ac-feed-pane');
    if (feed && !feed.dataset.dnd) {
      feed.dataset.dnd = '1';
      feed.addEventListener('dragover', (e) => e.preventDefault());
      feed.addEventListener('drop', (e) => {
        e.preventDefault();
        if (e.dataTransfer?.files?.length) this.handleFileSelect(e.dataTransfer.files);
      });
    }
  },

  async bootstrap() {
    try {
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
      this.applyLocalCosmetics();
      if (this.channels.length && !this.channels.some(c => c.id === this.currentChannelId) && !(this.dms || []).some(d => d.id === this.currentChannelId)) {
        const gen = this.channels.find(c => String(c.name || '').includes('general')) || this.channels[0];
        if (gen) this.currentChannelId = gen.id;
      }
      this.renderChannels();
      this.renderUserBar();
      this.renderHeader();
      this.renderMembers();
    } catch (err) {
      console.error('Chat bootstrap error:', err);
    }
  },

  renderChannels() {
    const el = document.getElementById('ac-channels-list');
    if (!el) return;
    const isAdmin = this.user && this.roleRank(this.user.role) >= this.roleRank('admin');
    const grouped = {};
    this.channels.forEach(c => {
      if (!grouped[c.category]) grouped[c.category] = [];
      grouped[c.category].push(c);
    });

    const addBtn = isAdmin
      ? `<button type="button" class="ac-add-channel-btn" onclick="chatPage.openCreateChannel()"><i class="fa-solid fa-plus"></i> New Channel / Category</button>`
      : '';

    const dmBlock = (this.dms && this.dms.length)
      ? `<div class="ac-cat-label">DIRECT MESSAGES</div>` + this.dms.map(d => `
          <button type="button" class="ac-channel-btn ${d.id === this.currentChannelId ? 'active' : ''}" onclick="chatPage.switchChannel('${this.escape(d.id)}')">
            <span class="ac-hash">@</span>
            <span>${this.escape(d.name)}</span>
          </button>
        `).join('')
      : '';

    el.innerHTML = addBtn + Object.entries(grouped).map(([cat, list]) => `
      <div class="ac-cat-label">${this.escape(cat)}</div>
      ${list.map(c => `
        <button type="button" class="ac-channel-btn ${c.id === this.currentChannelId ? 'active' : ''}" onclick="chatPage.switchChannel('${this.escape(c.id)}')">
          <span class="ac-hash">#</span>
          <span>${this.escape(c.name)}</span>
          ${this.roleRank(c.min_post_role) > 0 ? '<i class="fa-solid fa-lock ac-lock-ico"></i>' : ''}
        </button>
      `).join('')}
    `).join('') + dmBlock;
  },

  renderUserBar() {
    const el = document.getElementById('ac-user-bar');
    if (!el) return;
    if (!this.user) {
      el.innerHTML = `
        <button type="button" class="ac-primary-btn" style="width:100%;" onclick="chatPage.openAuthModal('login')">Sign In / Register</button>
      `;
      return;
    }
    const rMeta = this.roles[this.user.role] || { label: 'Member', color: '#94a3b8' };
    const myPres = (this.presence && this.presence[this.user.id]) || { status: 'online', text: '' };
    el.innerHTML = `
      <div class="ac-me-info" onclick="chatPage.openProfileModal()" title="Edit Profile & Account">
        <div class="ac-avatar-wrap ${this.escape(this.user.avatar_frame || 'none')}" style="position:relative;flex-shrink:0;">
          <img src="${this.escape(this.user.avatar_url)}" alt="">
          <span class="ac-status-dot ${this.escape(myPres.status)}" onclick="event.stopPropagation();chatPage.openStatusModal()" title="Change Status"></span>
        </div>
        <div class="ac-me-text" style="min-width:0;flex:1;">
          <div class="ac-me-name" style="color:${this.escape(this.user.name_color || '#f8fafc')}">${this.escape(this.user.display_name)}</div>
          <div class="ac-me-meta">
            <span style="color:${rMeta.color}">${this.escape(rMeta.label)}</span>
            <span>· 🪙${this.user.coins || 0}</span>
          </div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:2px;flex-shrink:0;">
        <button type="button" class="ac-icon-btn" onclick="chatPage.openStatusModal()" title="Set Status">
          <i class="fa-solid fa-circle-dot"></i>
        </button>
        <button type="button" class="ac-icon-btn" onclick="chatPage.logout()" title="Sign Out">
          <i class="fa-solid fa-right-from-bracket"></i>
        </button>
      </div>
    `;
  },

  renderHeader() {
    const el = document.getElementById('ac-feed-header');
    if (!el) return;
    const ch = this.channels.find(c => c.id === this.currentChannelId) || { name: this.currentChannelId, topic: '', slowmode_sec: 0, min_post_role: 'member' };
    const isStaff = this.user && this.roleRank(this.user.role) >= this.roleRank('trial_mod');
    const isAdmin = this.user && this.roleRank(this.user.role) >= this.roleRank('admin');
    el.innerHTML = `
      <div class="ac-header-left">
        <span class="ac-hash">#</span>
        <strong>${this.escape(ch.name)}</strong>
        <span class="ac-topic">${this.escape(ch.topic || '')}</span>
      </div>
      <div class="ac-header-right">
        ${this.raidMode ? `<span class="ac-pill" style="color:#f87171;border-color:#f8717144;">Raid Mode</span>` : ''}
        ${ch.slowmode_sec > 0 ? `<span class="ac-pill">Slowmode ${ch.slowmode_sec}s</span>` : ''}
        ${this.roleRank(ch.min_post_role) > 0 ? `<span class="ac-pill">${this.escape(this.roles[ch.min_post_role]?.label || ch.min_post_role)}+ only</span>` : ''}
        <button type="button" class="ac-icon-btn" onclick="chatPage.openSearchModal()" title="Search Messages"><i class="fa-solid fa-magnifying-glass"></i></button>
        <button type="button" class="ac-icon-btn" onclick="chatPage.openPinsModal()" title="Pinned Messages"><i class="fa-solid fa-thumbtack"></i></button>
        <button type="button" class="ac-icon-btn" onclick="chatPage.openLeaderboard()" title="Coins Leaderboard"><i class="fa-solid fa-trophy"></i></button>
        ${isStaff ? `<button type="button" class="ac-icon-btn" onclick="chatPage.openModPanel()" title="Moderation Panel"><i class="fa-solid fa-shield-halved"></i></button>` : ''}
        ${isAdmin ? `<button type="button" class="ac-icon-btn" onclick="chatPage.openChannelSettings()" title="Channel Settings"><i class="fa-solid fa-gear"></i></button>` : ''}
      </div>
    `;
    const input = document.getElementById('ac-message-input');
    if (input) {
      if (!this.user) input.placeholder = 'Sign in to chat...';
      else if (this.roleRank(this.user.role) < this.roleRank(ch.min_post_role)) input.placeholder = `Only ${this.roles[ch.min_post_role]?.label || ch.min_post_role}+ can post here`;
      else input.placeholder = `Message #${ch.name}...`;
    }
  },

  renderMembers() {
    const el = document.getElementById('ac-members-list');
    if (!el) return;
    const groups = {};
    this.members.forEach(m => {
      const r = m.role || 'member';
      if (!groups[r]) groups[r] = [];
      groups[r].push(m);
    });

    const orderedRoles = [...this.roleOrder].reverse();
    el.innerHTML = orderedRoles.filter(r => groups[r]?.length).map(r => {
      const meta = this.roles[r] || { label: r, color: '#94a3b8' };
      return `
        <div class="ac-role-group-title" style="color:${meta.color}">${this.escape(meta.label)} — ${groups[r].length}</div>
        ${groups[r].map(m => {
          const p = (this.presence && this.presence[m.id]) || { status: 'invisible', text: '' };
          return `
          <div class="ac-member-row" onclick="chatPage.openMemberModal('${this.escape(m.id)}')">
            <div class="ac-avatar-wrap sm ${this.escape(m.avatar_frame || 'none')}" style="position:relative;">
              <img src="${this.escape(m.avatar_url)}" alt="">
              <span class="ac-status-dot sm ${this.escape(p.status)}"></span>
            </div>
            <div class="ac-member-info">
              <div class="ac-member-name" style="color:${this.escape(m.name_color || '#f8fafc')}">${this.escape(m.display_name || m.username)}</div>
              ${p.text ? `<div class="ac-member-status">${this.escape(p.text)}</div>` : (m.badge_title ? `<span class="ac-badge-pill">${this.escape(m.badge_title)}</span>` : '')}
            </div>
          </div>
        `;}).join('')}
      `;
    }).join('');
  },

  async switchChannel(id) {
    this.currentChannelId = id;
    this.messages = [];
    this.lastMsgId = 0;
    this.replyTo = null;
    this.renderChannels();
    this.renderHeader();
    this.renderComposerExtras();
    await this.loadMessages(true);
  },

  async loadMessages(reset = false) {
    try {
      const isDiscord = /^\d{15,22}$/.test(String(this.currentChannelId || ''));
      const since = (reset || isDiscord) ? 0 : this.lastMsgId;
      const data = await this.api(`/api/async-chat/messages?channel=${encodeURIComponent(this.currentChannelId)}&since=${since}`);
      const incoming = data.messages || [];
      const typingEl = document.getElementById('ac-typing-bar');
      if (typingEl) {
        const others = (data.typingUsers || []).filter(n => n !== (this.user?.display_name || this.user?.username));
        typingEl.textContent = others.length ? `${others.join(', ')} ${others.length === 1 ? 'is' : 'are'} typing...` : '';
      }
      if (reset || isDiscord) {
        const prevSig = this.messages.map(m => `${m.id}:${m.edited}:${m.content || ''}:${JSON.stringify(m.reactions || {})}`).join('|');
        const nextSig = incoming.map(m => `${m.id}:${m.edited}:${m.content || ''}:${JSON.stringify(m.reactions || {})}`).join('|');
        this.messages = incoming;
        if (reset || prevSig !== nextSig) this.renderMessages(reset);
      } else if (incoming.length > 0) {
        const seen = new Set(this.messages.map(m => m.id));
        incoming.forEach(m => { if (!seen.has(m.id)) this.messages.push(m); });
        this.lastMsgId = Math.max(...this.messages.map(m => Number(m.id) || 0));
        this.renderMessages(false);
      }
    } catch (err) {
      console.error('Load messages error:', err);
    }
  },

  renderMessages(scrollBottom = false) {
    const box = document.getElementById('ac-messages-scroll');
    if (!box) return;
    if (!this.messages.length) {
      box.innerHTML = `<div class="ac-empty-feed">No messages in #${this.escape(this.currentChannelId)} yet. Say hello!</div>`;
      return;
    }

    const msgMap = {};
    this.messages.forEach(m => { msgMap[m.id] = m; });
    const isStaff = this.user && this.roleRank(this.user.role) >= this.roleRank('trial_mod');

    box.innerHTML = this.messages.filter(m => !m.deleted).map(m => {
      const a = m.author || {};
      const rMeta = this.roles[a.role] || { label: 'Member', color: '#94a3b8' };
      const replyMsg = m.reply_to_id ? msgMap[m.reply_to_id] : null;
      const reactions = m.reactions || {};
      const canDelete = this.user && (m.user_id === this.user.id || isStaff);

      return `
        <div class="ac-msg-row" data-msg-id="${m.id}">
          <div class="ac-avatar-wrap ${this.escape(a.avatar_frame || 'none')}" onclick="chatPage.openMemberModal('${this.escape(a.id || m.user_id)}')" style="cursor:pointer;">
            <img src="${this.escape(a.avatar_url || '')}" alt="">
          </div>
          <div class="ac-msg-body">
            ${(replyMsg || m.reply_preview) ? `<div class="ac-reply-ref"><i class="fa-solid fa-reply"></i> <strong>${this.escape((replyMsg?.username || m.reply_preview?.username))}</strong>: ${this.escape(((replyMsg?.content || m.reply_preview?.content) || '[Media]').slice(0, 70))}</div>` : ''}
            <div class="ac-msg-meta">
              <span class="ac-msg-author" style="color:${this.escape(a.name_color || '#f8fafc')}" onclick="chatPage.openMemberModal('${this.escape(a.id || m.user_id)}')">${this.escape(a.display_name || m.username)}</span>
              <span class="ac-role-tag" style="color:${rMeta.color};border-color:${rMeta.color}33">${this.escape(rMeta.label)}</span>
              ${a.badge_title ? `<span class="ac-badge-pill">${this.escape(a.badge_title)}</span>` : ''}
              <span class="ac-msg-time">${new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${m.edited ? ' (edited)' : ''}</span>
            </div>
            ${m.content ? `<div class="ac-msg-text">${this.formatText(m.content)}</div>` : ''}
            ${Array.isArray(m.media_urls) && m.media_urls.length
              ? m.media_urls.map(u => `<img src="${this.escape(u)}" class="ac-msg-media" onclick="window.open('${this.escape(u)}','_blank')">`).join('')
              : (m.image_url ? `<img src="${this.escape(m.image_url)}" class="ac-msg-media" onclick="window.open('${this.escape(m.image_url)}','_blank')">` : '')}
            ${m.gif_url ? `<img src="${this.escape(m.gif_url)}" class="ac-msg-media">` : ''}
            ${Object.keys(reactions).length ? `
              <div class="ac-reactions-row">
                ${Object.entries(reactions).filter(([em]) => em !== '__pinned').map(([em, users]) => `
                  <button type="button" class="ac-react-pill ${this.user && users.includes(this.user.id) ? 'mine' : ''}" onclick="chatPage.react('${this.escape(m.id)}', '${this.escape(em)}')">
                    <span>${this.escape(em)}</span><span>${users.length}</span>
                  </button>
                `).join('')}
              </div>
            ` : ''}
          </div>
          <div class="ac-msg-actions">
            <button type="button" onclick="chatPage.react('${this.escape(m.id)}', '❤️')" title="React"><i class="fa-regular fa-heart"></i></button>
            <button type="button" onclick="chatPage.setReply('${this.escape(m.id)}', '${this.escape(a.display_name || m.username)}')" title="Reply"><i class="fa-solid fa-reply"></i></button>
            ${m.content ? `<button type="button" onclick="chatPage.copyMessage('${this.escape(m.id)}', this)" title="Copy Text"><i class="fa-regular fa-copy"></i></button>` : ''}
            ${this.user && (m.user_id === this.user.id || (m.author?.badge_title === 'BOT' && this.roleRank(this.user.role) >= this.roleRank('admin'))) && m.content ? `<button type="button" onclick="chatPage.editMessage('${this.escape(m.id)}')" title="Edit"><i class="fa-solid fa-pen"></i></button>` : ''}
            ${isStaff ? `<button type="button" onclick="chatPage.togglePin('${this.escape(m.id)}')" title="${reactions.__pinned ? 'Unpin' : 'Pin'}"><i class="fa-solid fa-thumbtack"></i></button>` : ''}
            ${canDelete ? `<button type="button" onclick="chatPage.deleteMessage('${this.escape(m.id)}')" title="Delete"><i class="fa-solid fa-trash"></i></button>` : ''}
            <button type="button" onclick="chatPage.reportMessage('${this.escape(m.id)}')" title="Report"><i class="fa-regular fa-flag"></i></button>
          </div>
        </div>
      `;
    }).join('');

    if (scrollBottom) box.scrollTop = box.scrollHeight;
  },

  formatText(txt) {
    if (!txt) return '';
    let out = this.escape(txt);
    // Discord channel mentions <#id>
    out = out.replace(/&lt;#(\d{15,22})&gt;/g, (_, cid) => {
      const ch = (this.channels || []).find(c => c.id === cid);
      const label = ch ? ch.name : 'channel';
      return `<span class="ac-mention ac-ch-mention" onclick="chatPage.switchChannel('${cid}')">#${this.escape(label)}</span>`;
    });
    // Discord user mentions <@id> or <@!id>
    out = out.replace(/&lt;@!?(\d{15,22})&gt;/g, (_, uid) => {
      const u = (this.members || []).find(m => m.id === uid);
      return `<span class="ac-mention">@${this.escape(u ? (u.display_name || u.username) : 'user')}</span>`;
    });
    // Discord role mentions <@&id>
    out = out.replace(/&lt;@&amp;(\d{15,22})&gt;/g, (_, rid) => {
      const r = (this.discordRoles && this.discordRoles[rid]) || null;
      const style = r && r.color ? `style="color:${r.color};background:${r.color}22;"` : '';
      return `<span class="ac-mention" ${style}>@${this.escape(r ? r.name : 'role')}</span>`;
    });
    // Discord custom emojis <:name:id> or <a:name:id>
    out = out.replace(/&lt;(a?):([a-zA-Z0-9_]+):(\d{15,22})&gt;/g, (_, anim, name, eid) => {
      const ext = anim ? 'gif' : 'webp';
      return `<img class="ac-discord-emoji" src="https://cdn.discordapp.com/emojis/${eid}.${ext}?size=48" alt=":${this.escape(name)}:" title=":${this.escape(name)}:">`;
    });
    // Headings (#, ##, ###)
    out = out.replace(/^### (.+)$/gm, '<div class="ac-md-h3">$1</div>');
    out = out.replace(/^## (.+)$/gm, '<div class="ac-md-h2">$1</div>');
    out = out.replace(/^# (.+)$/gm, '<div class="ac-md-h1">$1</div>');
    // Inline code, bold, italic, markdown links, bare URLs
    out = out.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="ac-msg-link">$1</a>');
    out = out.replace(/(^|[\s>])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer" class="ac-msg-link">$2</a>');
    // @everyone, @here, @user
    out = out.replace(/(@(?:everyone|here|[a-zA-Z0-9_.-]+))/g, '<span class="ac-mention">$1</span>');
    // Preserve newlines
    out = out.replace(/\n/g, '<br>');
    return out;
  },

  notifyTyping() {
    if (!this.user || !this.currentChannelId) return;
    const now = Date.now();
    if (this._lastTypingPing && now - this._lastTypingPing < 3500) return;
    this._lastTypingPing = now;
    this.api('/api/async-chat/typing', {
      method: 'POST',
      body: JSON.stringify({ channel_id: this.currentChannelId })
    }).catch(() => {});
  },

  setReply(id, username) {
    this.replyTo = { id, username };
    this.renderComposerExtras();
    document.getElementById('ac-message-input')?.focus();
  },

  renderComposerExtras() {
    const box = document.getElementById('ac-composer-extras');
    if (!box) return;
    const parts = [];
    if (this.replyTo) {
      parts.push(`<div class="ac-extra-chip">Replying to <strong>@${this.escape(this.replyTo.username)}</strong> <button type="button" onclick="chatPage.replyTo=null;chatPage.renderComposerExtras()">&times;</button></div>`);
    }
    if (this.pendingImage) {
      parts.push(`<div class="ac-extra-chip"><img src="${this.pendingImage}" style="width:24px;height:24px;border-radius:4px;object-fit:cover;"> Image attached <button type="button" onclick="chatPage.pendingImage=null;chatPage.renderComposerExtras()">&times;</button></div>`);
    }
    if (this.pendingGif) {
      parts.push(`<div class="ac-extra-chip"><img src="${this.pendingGif}" style="width:24px;height:24px;border-radius:4px;object-fit:cover;"> GIF attached <button type="button" onclick="chatPage.pendingGif=null;chatPage.renderComposerExtras()">&times;</button></div>`);
    }
    box.innerHTML = parts.join('');
  },

  async handleFileSelect(files) {
    if (!this.user) return this.openAuthModal('login');
    const file = files && files[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const up = await this.api('/api/async-chat/upload', {
          method: 'POST',
          body: JSON.stringify({ dataUrl: ev.target.result })
        });
        this.pendingImage = up.url;
        this.renderComposerExtras();
      } catch (err) {
        alert(err.message);
      }
    };
    reader.readAsDataURL(file);
  },

  async sendMessage(e) {
    if (e) e.preventDefault();
    if (!this.user) return this.openAuthModal('login');
    const input = document.getElementById('ac-message-input');
    const content = (input?.value || '').trim();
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
      if (input) input.value = '';
      this.replyTo = null;
      this.pendingImage = null;
      this.pendingGif = null;
      this.renderComposerExtras();
      if (res.coins !== undefined && this.user) {
        this.user.coins = res.coins;
        this.renderUserBar();
      }
      await this.loadMessages(false);
      const box = document.getElementById('ac-messages-scroll');
      if (box) box.scrollTop = box.scrollHeight;
    } catch (err) {
      alert(err.message);
    }
  },

  async react(msgId, emoji) {
    if (!this.user) return this.openAuthModal('login');
    try {
      await this.api(`/api/async-chat/messages/${msgId}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji, channel_id: this.currentChannelId })
      });
      await this.loadMessages(true);
    } catch (err) {
      alert(err.message);
    }
  },

  async deleteMessage(msgId) {
    try {
      await this.api(`/api/async-chat/messages/${msgId}?channel_id=${encodeURIComponent(this.currentChannelId)}`, { method: 'DELETE' });
      this.messages = this.messages.filter(m => m.id !== msgId);
      this.renderMessages(false);
    } catch (err) {
      alert(err.message);
    }
  },

  async reportMessage(msgId) {
    if (!this.user) return this.openAuthModal('login');
    const reason = prompt('Reason for reporting this message:');
    if (!reason) return;
    try {
      await this.api(`/api/async-chat/messages/${msgId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });
      alert('Message reported to staff.');
    } catch (err) {
      alert(err.message);
    }
  },

  toggleEmojiBar() {
    const box = document.getElementById('ac-composer-extras');
    if (!box) return;
    if (box.querySelector('.ac-emoji-bar')) {
      this.renderComposerExtras();
      return;
    }
    box.innerHTML = `<div class="ac-emoji-bar">${this.emojis.map(e => `<button type="button" onclick="chatPage.insertEmoji('${e}')">${e}</button>`).join('')}</div>`;
  },

  insertEmoji(em) {
    const input = document.getElementById('ac-message-input');
    if (input) {
      input.value += em;
      input.focus();
    }
    this.renderComposerExtras();
  },

  async openGifPicker() {
    if (!this.user) return this.openAuthModal('login');
    this.openModal(`
      <div class="ac-modal-head"><h3>Select GIF</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div>
      <input type="text" id="ac-gif-search" class="ac-modal-input" placeholder="Search GIFs..." oninput="chatPage.searchGifs(this.value)">
      <div id="ac-gif-grid" class="ac-gif-grid">Loading...</div>
    `);
    await this.searchGifs('');
  },

  async searchGifs(q) {
    const grid = document.getElementById('ac-gif-grid');
    if (!grid) return;
    try {
      const data = await this.api(`/api/async-chat/gifs?q=${encodeURIComponent(q || '')}`);
      grid.innerHTML = (data.gifs || []).map(g => `
        <img src="${this.escape(g.url)}" alt="${this.escape(g.title)}" onclick="chatPage.pendingGif='${this.escape(g.url)}';chatPage.closeModal();chatPage.renderComposerExtras();">
      `).join('');
    } catch {
      grid.innerHTML = 'Failed to load GIFs.';
    }
  },

  openAuthModal(mode = 'login') {
    const isReg = mode === 'register';
    this.openModal(`
      <div class="ac-modal-head"><h3>${isReg ? 'Create Async Account' : 'Sign In to Async Chat'}</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div>
      <div class="ac-modal-form">
        <button type="button" class="ac-discord-login-btn" onclick="window.location.href='/api/async-chat/auth/discord'">
          <i class="fa-brands fa-discord"></i> Continue with Discord
        </button>
        <div style="text-align:center;font-size:11px;color:#64748b;margin:2px 0;">or use username &amp; password</div>
      </div>
      <form onsubmit="chatPage.submitAuth(event, '${mode}')" class="ac-modal-form" style="margin-top:8px;">
        <input type="text" id="ac-auth-user" class="ac-modal-input" placeholder="Username (3-20 chars)" required>
        ${isReg ? `<input type="email" id="ac-auth-email" class="ac-modal-input" placeholder="Email (optional)">` : ''}
        <input type="password" id="ac-auth-pass" class="ac-modal-input" placeholder="Password (min 4 chars)" required>
        <button type="submit" class="ac-primary-btn">${isReg ? 'Register' : 'Sign In'}</button>
        <button type="button" class="ac-link-btn" onclick="chatPage.openAuthModal('${isReg ? 'login' : 'register'}')">
          ${isReg ? 'Already have an account? Sign In' : 'Need an account? Register'}
        </button>
      </form>
    `);
  },

  async submitAuth(e, mode) {
    e.preventDefault();
    const username = document.getElementById('ac-auth-user')?.value.trim();
    const password = document.getElementById('ac-auth-pass')?.value;
    try {
      const data = await this.api(`/api/async-chat/auth/${mode}`, {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });
      this.token = data.token;
      localStorage.setItem('async_chat_token', this.token);
      this.closeModal();
      await this.bootstrap();
      await this.loadMessages(true);
    } catch (err) {
      alert(err.message);
    }
  },

  logout() {
    this.token = '';
    this.user = null;
    localStorage.removeItem('async_chat_token');
    this.renderUserBar();
    this.renderHeader();
  },

  openShop(tab = 'all') {
    if (!this.user) return this.openAuthModal('login');
    this.shopTab = tab;
    const owned = this.user.owned_items || [];
    const tabs = [
      { id: 'all', label: 'All' },
      { id: 'color', label: 'Colours' },
      { id: 'frame', label: 'Effects' },
      { id: 'badge', label: 'Titles' },
      { id: 'title_color', label: 'Title Colours' },
      { id: 'bg', label: 'Backgrounds' },
      { id: 'cursor', label: 'Cursors' },
      { id: 'pet', label: 'Pets' },
      { id: 'boost', label: 'Boosts' }
    ];
    const items = tab === 'all' ? this.shopItems : this.shopItems.filter(i => i.category === tab);
    this.openModal(`
      <div class="ac-modal-head">
        <h3>Cosmetic Shop · 🪙 ${this.user.coins || 0}</h3>
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="ac-primary-btn sm" onclick="chatPage.claimDaily()">Daily +50</button>
          <button type="button" onclick="chatPage.closeModal()">&times;</button>
        </div>
      </div>
      <div class="ac-shop-tabs">
        ${tabs.map(t => `<button type="button" class="ac-shop-tab ${tab === t.id ? 'active' : ''}" onclick="chatPage.openShop('${t.id}')">${t.label}</button>`).join('')}
      </div>
      <div class="ac-shop-grid">
        ${items.map(item => {
          const isOwned = owned.includes(item.id);
          const itemVal = item.value || item.id;
          const localCosm = JSON.parse(localStorage.getItem('ac_cosmetics') || '{}');
          const isEquipped =
            (item.category === 'frame' && this.user.avatar_frame === itemVal) ||
            (item.category === 'color' && this.user.name_color === itemVal) ||
            (item.category === 'badge' && this.user.badge_title === itemVal) ||
            (localCosm[item.category] === itemVal);
          const canEquip = ['frame', 'color', 'badge', 'title_color', 'bg', 'cursor', 'pet', 'boost'].includes(item.category);
          return `
            <div class="ac-shop-card ${isEquipped ? 'equipped' : ''}">
              <div class="ac-shop-preview">
                ${item.category === 'frame' ? `<div class="ac-avatar-wrap ${item.id}"><img src="${this.escape(this.user.avatar_url)}" alt=""></div>` : ''}
                ${(item.category === 'color' || item.category === 'title_color') ? `<span style="color:${item.value};font-weight:700;">${this.escape(this.user.display_name)}</span>` : ''}
                ${item.category === 'badge' ? `<span class="ac-badge-pill">${this.escape(item.value)}</span>` : ''}
                ${!['frame', 'color', 'title_color', 'badge'].includes(item.category) ? `<span class="ac-badge-pill">${this.escape(item.value || item.name)}</span>` : ''}
              </div>
              <div class="ac-shop-name">${this.escape(item.name)}</div>
              <button type="button" class="ac-primary-btn sm" ${(isEquipped || (isOwned && !canEquip)) ? 'disabled' : ''} onclick="chatPage.${isOwned ? `equipItem('${item.category}','${this.escape(itemVal)}')` : `buyItem('${item.id}')`}">
                ${isEquipped ? 'Equipped' : (isOwned ? (canEquip ? 'Equip' : 'Owned') : `Buy · 🪙 ${item.price}`)}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `);
  },

  async claimDaily() {
    try {
      const data = await this.api('/api/async-chat/economy/claim', {
        method: 'POST',
        body: JSON.stringify({ type: 'daily' })
      });
      if (data.user) this.user = data.user;
      this.renderUserBar();
      this.openShop(this.shopTab || 'all');
    } catch (err) {
      alert(err.message);
    }
  },

  async buyItem(itemId) {
    try {
      const data = await this.api('/api/async-chat/shop/buy', {
        method: 'POST',
        body: JSON.stringify({ itemId })
      });
      this.user = data.user;
      this.renderUserBar();
      this.openShop();
    } catch (err) {
      alert(err.message);
    }
  },

  async equipItem(category, val) {
    if (['title_color', 'bg', 'cursor', 'pet', 'boost'].includes(category)) {
      const localCosm = JSON.parse(localStorage.getItem('ac_cosmetics') || '{}');
      localCosm[category] = val;
      localStorage.setItem('ac_cosmetics', JSON.stringify(localCosm));
      this.applyLocalCosmetics();
      this.openShop(this.shopTab || 'all');
      return;
    }
    const body = {};
    if (category === 'frame') body.avatar_frame = val;
    if (category === 'color') body.name_color = val;
    if (category === 'badge') body.badge_title = val;
    try {
      const data = await this.api('/api/async-chat/profile', { method: 'POST', body: JSON.stringify(body) });
      this.user = data.user;
      this.renderUserBar();
      this.closeModal();
      await this.bootstrap();
    } catch (err) {
      alert(err.message);
    }
  },

  applyLocalCosmetics() {
    const root = document.getElementById('async-chat-root');
    if (!root) return;
    const c = JSON.parse(localStorage.getItem('ac_cosmetics') || '{}');
    root.style.cursor = c.cursor || '';
    root.dataset.bg = c.bg || '';
  },

  async editMessage(id) {
    const m = this.messages.find(x => x.id === id);
    if (!m) return;
    const next = prompt('Edit message:', m.content || '');
    if (next === null || !next.trim() || next.trim() === m.content) return;
    try {
      await this.api(`/api/async-chat/messages/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ content: next.trim(), channel_id: this.currentChannelId })
      });
      await this.loadMessages(this.currentChannelId);
    } catch (err) {
      alert(err.message);
    }
  },

  openStatusModal() {
    if (!this.user) return this.openAuthModal('login');
    const cur = (this.presence && this.presence[this.user.id]) || { status: 'online', text: '' };
    this.openModal(`
      <div class="ac-modal-head"><h3>Your Status</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div>
      <form onsubmit="chatPage.saveStatus(event)" class="ac-modal-form">
        <label>Presence</label>
        ${this.renderSelect('ac-status-val', [
          { value: 'online', label: '🟢 Online' },
          { value: 'away', label: '🟡 Away' },
          { value: 'dnd', label: '🔴 Do Not Disturb' },
          { value: 'invisible', label: '⚫ Invisible' }
        ], cur.status || 'online')}
        <label>Custom Status</label>
        <input type="text" id="ac-status-text" class="ac-modal-input" maxlength="60" placeholder="What are you up to?" value="${this.escape(cur.text || '')}">
        <button type="submit" class="ac-primary-btn">Save Status</button>
      </form>
    `);
  },

  async saveStatus(e) {
    e.preventDefault();
    try {
      const status = document.getElementById('ac-status-val')?.value || 'online';
      const text = document.getElementById('ac-status-text')?.value || '';
      const d = await this.api('/api/async-chat/presence', { method: 'POST', body: JSON.stringify({ status, text }) });
      if (!this.presence) this.presence = {};
      this.presence[this.user.id] = d.presence;
      this.closeModal();
      this.renderUserBar();
      this.renderMembers();
    } catch (err) {
      alert(err.message);
    }
  },

  async startDm(targetUserId) {
    if (!this.user) return this.openAuthModal('login');
    try {
      const data = await this.api('/api/async-chat/dms/start', {
        method: 'POST',
        body: JSON.stringify({ targetUserId })
      });
      if (data.dm?.id) {
        this.currentChannelId = data.dm.id;
        this.closeModal();
        await this.bootstrap();
        await this.loadMessages(this.currentChannelId);
      }
    } catch (err) {
      alert(err.message);
    }
  },

  async togglePin(msgId) {
    try {
      await this.api(`/api/async-chat/messages/${msgId}/pin`, { method: 'POST' });
      await this.loadMessages(this.currentChannelId);
    } catch (err) {
      alert(err.message);
    }
  },

  openPinsModal() {
    const pinned = this.messages.filter(m => !m.deleted && m.reactions && m.reactions.__pinned);
    this.openModal(`
      <div class="ac-modal-head"><h3>📌 Pinned Messages (${pinned.length})</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div>
      <div class="ac-mod-list" style="max-height:360px;">
        ${pinned.length ? pinned.map(m => `
          <div class="ac-mod-list-item" style="flex-direction:column;align-items:flex-start;gap:4px;">
            <strong style="font-size:12px;">${this.escape(m.author?.display_name || m.username)}</strong>
            <span style="font-size:12.5px;color:#cbd5e1;">${this.escape(m.content || '[Media]')}</span>
          </div>
        `).join('') : '<div class="ac-mod-empty">No pinned messages in this channel.</div>'}
      </div>
    `);
  },

  openSearchModal() {
    this.openModal(`
      <div class="ac-modal-head"><h3>🔍 Search Messages</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div>
      <input type="text" id="ac-msg-search-input" class="ac-modal-input" placeholder="Type to search loaded messages..." oninput="chatPage.runMessageSearch(this.value)">
      <div id="ac-msg-search-results" class="ac-mod-list" style="max-height:300px;margin-top:10px;">
        <div class="ac-mod-empty">Enter keywords to search.</div>
      </div>
    `);
    setTimeout(() => document.getElementById('ac-msg-search-input')?.focus(), 50);
  },

  runMessageSearch(q) {
    const out = document.getElementById('ac-msg-search-results');
    if (!out) return;
    const term = String(q || '').toLowerCase().trim();
    if (!term) {
      out.innerHTML = '<div class="ac-mod-empty">Enter keywords to search.</div>';
      return;
    }
    const hits = this.messages.filter(m => !m.deleted && (
      (m.content || '').toLowerCase().includes(term) ||
      (m.username || '').toLowerCase().includes(term)
    ));
    out.innerHTML = hits.length ? hits.slice(-25).reverse().map(m => `
      <div class="ac-mod-list-item" style="flex-direction:column;align-items:flex-start;gap:3px;">
        <strong style="font-size:11.5px;color:#7dd3fc;">${this.escape(m.author?.display_name || m.username)}</strong>
        <span style="font-size:12px;">${this.escape(m.content)}</span>
      </div>
    `).join('') : '<div class="ac-mod-empty">No matching messages.</div>';
  },

  async toggleRaidMode() {
    try {
      const d = await this.api('/api/async-chat/mod/raid-mode', {
        method: 'POST',
        body: JSON.stringify({ enabled: !this.raidMode })
      });
      this.raidMode = Boolean(d.raidMode);
      this.renderHeader();
      this.openModPanel();
    } catch (err) {
      alert(err.message);
    }
  },

  openLeaderboard() {
    const top = [...this.members].sort((a, b) => (b.coins || 0) - (a.coins || 0)).slice(0, 15);
    this.openModal(`
      <div class="ac-modal-head"><h3>🏆 Coins Leaderboard</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div>
      <div class="ac-mod-list" style="max-height:360px;">
        ${top.map((m, idx) => {
          const rMeta = this.roles[m.role] || { label: 'Member', color: '#94a3b8' };
          return `
            <div class="ac-mod-list-item" style="cursor:pointer;" onclick="chatPage.openMemberModal('${this.escape(m.id)}')">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="width:20px;font-weight:700;color:${idx < 3 ? '#facc15' : '#94a3b8'};">#${idx + 1}</span>
                <span style="color:${this.escape(m.name_color || '#f8fafc')};font-weight:600;">${this.escape(m.display_name || m.username)}</span>
                <span style="font-size:10px;color:${rMeta.color};">${this.escape(rMeta.label)}</span>
              </div>
              <span style="font-weight:700;color:#facc15;">🪙 ${m.coins || 0}</span>
            </div>
          `;
        }).join('')}
      </div>
    `);
  },

  renderSelect(id, options, currentVal) {
    const selected = options.find(o => o.value === currentVal) || options[0] || { value: '', label: 'Select...' };
    return `
      <div class="ac-select" id="ac-sel-${id}" data-value="${this.escape(selected.value)}">
        <input type="hidden" id="${id}" value="${this.escape(selected.value)}">
        <button type="button" class="ac-select-trigger" onclick="chatPage.toggleSelect('${id}', event)">
          <span class="ac-select-label">${this.escape(selected.label)}</span>
          <i class="fa-solid fa-chevron-down"></i>
        </button>
        <div class="ac-select-menu">
          ${options.map(o => `
            <button type="button" class="ac-select-opt ${o.value === selected.value ? 'selected' : ''}" onclick="chatPage.pickSelect('${id}', '${this.escape(o.value)}', '${this.escape(o.label)}', event)">
              <span>${this.escape(o.label)}</span>
              ${o.value === selected.value ? '<i class="fa-solid fa-check"></i>' : ''}
            </button>
          `).join('')}
        </div>
      </div>
    `;
  },

  toggleSelect(id, e) {
    if (e) e.stopPropagation();
    const wrap = document.getElementById(`ac-sel-${id}`);
    if (!wrap) return;
    const isOpen = wrap.classList.contains('open');
    document.querySelectorAll('.ac-select.open').forEach(el => el.classList.remove('open'));
    if (!isOpen) wrap.classList.add('open');
  },

  pickSelect(id, val, label, e) {
    if (e) e.stopPropagation();
    const wrap = document.getElementById(`ac-sel-${id}`);
    const hidden = document.getElementById(id);
    if (hidden) hidden.value = val;
    if (wrap) {
      wrap.dataset.value = val;
      const lbl = wrap.querySelector('.ac-select-label');
      if (lbl) lbl.textContent = label;
      wrap.querySelectorAll('.ac-select-opt').forEach(btn => {
        const match = btn.textContent.trim() === label;
        btn.classList.toggle('selected', match);
      });
      wrap.classList.remove('open');
    }
  },

  copyText(txt, btn) {
    navigator.clipboard?.writeText(txt).then(() => {
      if (btn) {
        const prev = btn.innerHTML;
        btn.innerHTML = '<i class="fa-solid fa-check"></i>';
        setTimeout(() => { btn.innerHTML = prev; }, 1200);
      }
    }).catch(() => {});
  },

  copyMessage(id, btn) {
    const m = this.messages.find(x => x.id === id);
    if (m && m.content) this.copyText(m.content, btn);
  },

  async uploadProfileAvatar(files) {
    const file = files && files[0];
    if (!file) return;
    const statusEl = document.getElementById('ac-prof-avatar-status');
    if (statusEl) statusEl.textContent = 'Uploading...';
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const data = await this.api('/api/async-chat/upload', {
            method: 'POST',
            body: JSON.stringify({ dataUrl: reader.result })
          });
          const hidden = document.getElementById('ac-prof-avatar');
          const img = document.getElementById('ac-prof-avatar-preview');
          if (hidden) hidden.value = data.url;
          if (img) img.src = data.url;
          if (statusEl) statusEl.textContent = 'Uploaded';
        } catch (err) {
          if (statusEl) statusEl.textContent = err.message;
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      if (statusEl) statusEl.textContent = err.message;
    }
  },

  openProfileModal() {
    if (!this.user) return this.openAuthModal('login');
    const owned = this.user.owned_items || [];
    const frames = [{ value: '', label: 'None' }, ...this.shopItems.filter(i => i.category === 'frame' && owned.includes(i.id)).map(f => ({ value: f.id, label: f.name }))];
    const colors = [{ value: '', label: 'Default White' }, ...this.shopItems.filter(i => i.category === 'color' && owned.includes(i.id)).map(c => ({ value: c.value, label: c.name }))];
    const badges = [{ value: '', label: 'None' }, ...this.shopItems.filter(i => i.category === 'badge' && owned.includes(i.id)).map(b => ({ value: b.value, label: b.name }))];
    const rMeta = this.roles[this.user.role] || { label: 'Member', color: '#94a3b8' };
    const refUrl = `${window.location.origin}/?ref=${encodeURIComponent(this.user.username)}`;
    this.openModal(`
      <div class="ac-modal-head"><h3>Profile & Account</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div>
      <div class="ac-banner-card">
        <div class="ac-banner-bg"></div>
        <div class="ac-banner-body">
          <div class="ac-avatar-upload-wrap" onclick="document.getElementById('ac-prof-avatar-file').click()" title="Click to upload new avatar">
            <div class="ac-avatar-wrap lg ${this.escape(this.user.avatar_frame || '')}">
              <img id="ac-prof-avatar-preview" src="${this.escape(this.user.avatar_url)}" alt="">
            </div>
            <div class="ac-avatar-cam"><i class="fa-solid fa-camera"></i></div>
          </div>
          <input type="file" id="ac-prof-avatar-file" accept="image/*" hidden onchange="chatPage.uploadProfileAvatar(this.files)">
          <div class="ac-banner-meta">
            <div class="ac-banner-name" style="color:${this.escape(this.user.name_color || '#f8fafc')};">${this.escape(this.user.display_name)}</div>
            <div class="ac-banner-sub" onclick="chatPage.copyText('@${this.escape(this.user.username)}')" title="Click to copy @username">
              @${this.escape(this.user.username)} · <span style="color:${rMeta.color}">${this.escape(rMeta.label)}</span> · 🪙 ${this.user.coins || 0} · 🔥 ${this.user.streak || 1}d
            </div>
          </div>
        </div>
      </div>
      <div id="ac-prof-avatar-status" style="font-size:11px;color:#7dd3fc;margin:6px 0;"></div>
      <form onsubmit="chatPage.saveProfile(event)" class="ac-modal-form">
        <input type="hidden" id="ac-prof-avatar" value="${this.escape(this.user.avatar_url || '')}">
        <label>Display Name</label>
        <input type="text" id="ac-prof-name" class="ac-modal-input" value="${this.escape(this.user.display_name)}">
        <label>Bio</label>
        <textarea id="ac-prof-bio" class="ac-modal-input" rows="3" maxlength="180" placeholder="Write something about yourself...">${this.escape(this.user.bio || '')}</textarea>
        <label>Owned Avatar Frame</label>
        ${this.renderSelect('ac-prof-frame', frames, this.user.avatar_frame || '')}
        <label>Owned Name Color</label>
        ${this.renderSelect('ac-prof-color', colors, this.user.name_color || '')}
        <label>Owned Badge / Title</label>
        ${this.renderSelect('ac-prof-badge', badges, this.user.badge_title || '')}
        <label>Invite Link (+50 coins each)</label>
        <div style="display:flex;gap:6px;">
          <input type="text" class="ac-modal-input" readonly value="${this.escape(refUrl)}" style="flex:1;font-size:11.5px;color:#94a3b8;">
          <button type="button" class="ac-secondary-btn" onclick="chatPage.copyText('${this.escape(refUrl)}', this)">Copy</button>
        </div>
        <button type="submit" class="ac-primary-btn">Save Profile</button>
      </form>
    `);
  },

  async saveProfile(e) {
    e.preventDefault();
    try {
      const data = await this.api('/api/async-chat/profile', {
        method: 'POST',
        body: JSON.stringify({
          display_name: document.getElementById('ac-prof-name')?.value,
          avatar_url: document.getElementById('ac-prof-avatar')?.value,
          bio: document.getElementById('ac-prof-bio')?.value,
          avatar_frame: document.getElementById('ac-prof-frame')?.value || '',
          name_color: document.getElementById('ac-prof-color')?.value || '',
          badge_title: document.getElementById('ac-prof-badge')?.value || ''
        })
      });
      this.user = data.user;
      this.closeModal();
      await this.bootstrap();
    } catch (err) {
      alert(err.message);
    }
  },

  openMemberModal(userId) {
    const m = this.members.find(x => x.id === userId);
    if (!m) return;
    const rMeta = this.roles[m.role] || { label: 'Member', color: '#94a3b8' };
    const isStaff = this.user && this.roleRank(this.user.role) >= this.roleRank('trial_mod') && m.id !== this.user.id;
    const isAdmin = this.user && this.roleRank(this.user.role) >= this.roleRank('admin') && m.id !== this.user.id;

    const p = (this.presence && this.presence[m.id]) || { status: 'invisible', text: '' };
    this.openModal(`
      <div class="ac-modal-head"><h3>User Profile</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div>
      <div class="ac-banner-card">
        <div class="ac-banner-bg"></div>
        <div class="ac-banner-body">
          <div class="ac-avatar-wrap lg ${this.escape(m.avatar_frame || 'none')}" style="position:relative;">
            <img src="${this.escape(m.avatar_url)}" alt="">
            <span class="ac-status-dot ${this.escape(p.status)}"></span>
          </div>
          <div class="ac-banner-meta">
            <div class="ac-banner-name" style="color:${this.escape(m.name_color || '#f8fafc')}">${this.escape(m.display_name || m.username)}</div>
            <div class="ac-banner-sub" onclick="chatPage.copyText('@${this.escape(m.username)}')" title="Click to copy">@${this.escape(m.username)} · <span style="color:${rMeta.color}">${this.escape(rMeta.label)}</span> ${m.badge_title ? `· ${this.escape(m.badge_title)}` : ''}</div>
          </div>
        </div>
        ${p.text ? `<div class="ac-status-bubble">${this.escape(p.text)}</div>` : ''}
        <p class="ac-profile-bio" style="margin:10px 0 8px;">${this.escape(m.bio || 'No bio set.')}</p>
        <div class="ac-profile-stats"><span>🪙 ${m.coins || 0} Coins</span><span>🔥 ${m.streak || 1} Day Streak</span></div>
        ${this.user && m.id !== this.user.id ? `<div style="margin-top:12px;display:flex;justify-content:center;gap:8px;"><button type="button" class="ac-primary-btn sm" onclick="chatPage.startDm('${this.escape(m.id)}')"><i class="fa-solid fa-envelope"></i> Message</button></div>` : ''}
      </div>
      ${isStaff ? `
        <div class="ac-mod-box">
          <div class="ac-mod-title">Staff Moderation</div>
          ${isAdmin ? `
            <div class="ac-mod-row">
              <div style="flex:1;">${this.renderSelect('ac-mod-role', this.roleOrder.map(r => ({ value: r, label: this.roles[r]?.label || r })), m.role)}</div>
              <button type="button" class="ac-primary-btn sm" onclick="chatPage.modSetRole('${m.id}')">Set Role</button>
            </div>
          ` : ''}
          <div class="ac-mod-actions">
            <button type="button" class="ac-warn-btn" onclick="chatPage.modAction('${m.id}', 'timeout', 5)">5m</button>
            <button type="button" class="ac-warn-btn" onclick="chatPage.modAction('${m.id}', 'timeout', 10)">10m</button>
            <button type="button" class="ac-warn-btn" onclick="chatPage.modAction('${m.id}', 'timeout', 60)">1h</button>
            <button type="button" class="ac-warn-btn" onclick="chatPage.modAction('${m.id}', 'timeout', 1440)">24h</button>
            <button type="button" class="ac-secondary-btn sm" onclick="chatPage.modAction('${m.id}', 'unmute')">Unmute</button>
            <button type="button" class="ac-danger-btn" onclick="chatPage.modAction('${m.id}', '${m.banned ? 'unban' : 'ban'}')">${m.banned ? 'Unban' : 'Ban'}</button>
            ${isAdmin ? `<button type="button" class="ac-danger-btn" onclick="chatPage.modAction('${m.id}', 'ip_ban')">IP Ban</button>` : ''}
          </div>
        </div>
      ` : ''}
    `);
  },

  async openModPanel() {
    const isAdmin = this.user && this.roleRank(this.user.role) >= this.roleRank('admin');
    this.openModal(`<div class="ac-modal-head"><h3>Moderation Panel</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div><p style="font-size:12.5px;color:#94a3b8;">Loading reports &amp; bans...</p>`);
    try {
      const [repData, banData] = await Promise.all([
        this.api('/api/async-chat/mod/reports'),
        this.api('/api/async-chat/mod/bans')
      ]);
      const reports = repData.reports || [];
      const bannedUsers = banData.bannedUsers || [];
      const ipBans = banData.ipBans || [];
      this.openModal(`
        <div class="ac-modal-head"><h3>Moderation Panel</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div>
        ${isAdmin ? `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;padding:10px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);">
            <span style="font-size:12.5px;">Clear all messages in <strong>#${this.escape(this.currentChannelId)}</strong></span>
            <button type="button" class="ac-danger-btn" onclick="chatPage.purgeChannel('${this.escape(this.currentChannelId)}')">Purge Channel</button>
          </div>
        ` : ''}
        <div class="ac-mod-title" style="margin-bottom:6px;">Banned Users (${bannedUsers.length})</div>
        <div class="ac-mod-list" style="margin-bottom:12px;">
          ${bannedUsers.length ? bannedUsers.map(u => `
            <div class="ac-mod-list-item">
              <span>@${this.escape(u.username)}</span>
              <button type="button" class="ac-secondary-btn sm" onclick="chatPage.modAction('${this.escape(u.id)}', 'unban')">Unban</button>
            </div>
          `).join('') : '<div class="ac-mod-empty">No banned users.</div>'}
        </div>
        ${isAdmin ? `
          <div class="ac-mod-title" style="margin-bottom:6px;">IP Bans (${ipBans.length})</div>
          <div class="ac-mod-list" style="margin-bottom:12px;">
            ${ipBans.length ? ipBans.map(b => `
              <div class="ac-mod-list-item">
                <span>${this.escape((b.ip_hash || '').slice(0, 14))}... (${this.escape(b.reason || 'Banned')})</span>
                <button type="button" class="ac-secondary-btn sm" onclick="chatPage.unbanIp('${this.escape(b.ip_hash)}')">Unban IP</button>
              </div>
            `).join('') : '<div class="ac-mod-empty">No IP bans.</div>'}
          </div>
        ` : ''}
        <div class="ac-mod-title" style="margin-bottom:6px;">Recent Reports (${reports.length})</div>
        <div class="ac-mod-list">
          ${reports.length ? reports.map(r => `
            <div class="ac-mod-list-item">
              <span>Msg #${r.message_id} · ${this.escape(r.reason || 'Reported')}</span>
              <span style="font-size:11px;color:#94a3b8;">${new Date(r.created_at).toLocaleDateString()}</span>
            </div>
          `).join('') : '<div class="ac-mod-empty">No reports.</div>'}
        </div>
      `);
    } catch (err) {
      alert(err.message);
    }
  },

  async unbanIp(ipHash) {
    try {
      await this.api('/api/async-chat/mod/unban-ip', { method: 'POST', body: JSON.stringify({ ip_hash: ipHash }) });
      this.openModPanel();
    } catch (err) {
      alert(err.message);
    }
  },

  async syncDiscordChannels() {
    try {
      const d = await this.api('/api/async-chat/mod/discord-sync', { method: 'POST' });
      this.closeModal();
      await this.bootstrap();
      alert(`Synced ${d.synced || 0} channels from Discord!`);
    } catch (err) {
      alert(err.message);
    }
  },

  async purgeChannel(channelId) {
    if (!confirm(`Purge ALL messages in #${channelId}?`)) return;
    try {
      await this.api('/api/async-chat/mod/purge', { method: 'POST', body: JSON.stringify({ channel_id: channelId }) });
      this.closeModal();
      await this.loadMessages(channelId);
    } catch (err) {
      alert(err.message);
    }
  },

  async modSetRole(userId) {
    const role = document.getElementById('ac-mod-role')?.value;
    try {
      await this.api('/api/async-chat/mod/role', { method: 'POST', body: JSON.stringify({ userId, role }) });
      this.closeModal();
      await this.bootstrap();
    } catch (err) {
      alert(err.message);
    }
  },

  async modAction(userId, action, minutes = 10) {
    try {
      await this.api('/api/async-chat/mod/action', { method: 'POST', body: JSON.stringify({ userId, action, minutes }) });
      this.closeModal();
      await this.bootstrap();
    } catch (err) {
      alert(err.message);
    }
  },

  openCreateChannel() {
    const cats = [...new Set(this.channels.map(c => c.category))];
    this.openModal(`
      <div class="ac-modal-head"><h3>Create Channel / Category</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div>
      <form onsubmit="chatPage.createChannel(event)" class="ac-modal-form">
        <label>Channel Name</label>
        <input type="text" id="ac-newch-name" class="ac-modal-input" placeholder="e.g. clips-and-memes" required>
        <label>Category (type a new one or reuse: ${this.escape(cats.join(', '))})</label>
        <input type="text" id="ac-newch-cat" class="ac-modal-input" value="PUBLIC" required>
        <label>Topic</label>
        <input type="text" id="ac-newch-topic" class="ac-modal-input" placeholder="Short description">
        <label>Slowmode (seconds)</label>
        <input type="number" id="ac-newch-slow" class="ac-modal-input" min="0" max="300" value="0">
        <label>Minimum Role to Post</label>
        ${this.renderSelect('ac-newch-role', this.roleOrder.map(r => ({ value: r, label: this.roles[r]?.label || r })), 'member')}
        <button type="submit" class="ac-primary-btn">Create Channel</button>
      </form>
    `);
  },

  async createChannel(e) {
    e.preventDefault();
    try {
      const data = await this.api('/api/async-chat/mod/channels', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('ac-newch-name')?.value,
          category: document.getElementById('ac-newch-cat')?.value,
          topic: document.getElementById('ac-newch-topic')?.value,
          slowmode_sec: document.getElementById('ac-newch-slow')?.value,
          min_post_role: document.getElementById('ac-newch-role')?.value
        })
      });
      if (data.channel?.id) this.currentChannelId = data.channel.id;
      this.closeModal();
      await this.bootstrap();
    } catch (err) {
      alert(err.message);
    }
  },

  openChannelSettings() {
    const ch = this.channels.find(c => c.id === this.currentChannelId);
    if (!ch) return;
    this.openModal(`
      <div class="ac-modal-head"><h3>#${this.escape(ch.name)} Settings</h3><button type="button" onclick="chatPage.closeModal()">&times;</button></div>
      <form onsubmit="chatPage.saveChannelSettings(event)" class="ac-modal-form">
        <label>Channel Name</label>
        <input type="text" id="ac-ch-name" class="ac-modal-input" value="${this.escape(ch.name)}" required>
        <label>Category</label>
        <input type="text" id="ac-ch-cat" class="ac-modal-input" value="${this.escape(ch.category)}" required>
        <label>Topic</label>
        <input type="text" id="ac-ch-topic" class="ac-modal-input" value="${this.escape(ch.topic || '')}">
        <label>Slowmode (seconds)</label>
        <input type="number" id="ac-ch-slowmode" class="ac-modal-input" min="0" max="300" value="${ch.slowmode_sec || 0}">
        <label>Minimum Role to Post</label>
        ${this.renderSelect('ac-ch-role', this.roleOrder.map(r => ({ value: r, label: this.roles[r]?.label || r })), ch.min_post_role)}
        <div style="display:flex;gap:8px;">
          <button type="submit" class="ac-primary-btn" style="flex:1;">Save Channel</button>
          ${ch.id !== 'general' ? `<button type="button" class="ac-mod-btn danger" onclick="chatPage.deleteChannel('${this.escape(ch.id)}')">Delete</button>` : ''}
        </div>
      </form>
    `);
  },

  async saveChannelSettings(e) {
    e.preventDefault();
    try {
      await this.api('/api/async-chat/mod/channel', {
        method: 'POST',
        body: JSON.stringify({
          channel_id: this.currentChannelId,
          name: document.getElementById('ac-ch-name')?.value,
          category: document.getElementById('ac-ch-cat')?.value,
          topic: document.getElementById('ac-ch-topic')?.value,
          slowmode_sec: document.getElementById('ac-ch-slowmode')?.value,
          min_post_role: document.getElementById('ac-ch-role')?.value
        })
      });
      this.closeModal();
      await this.bootstrap();
    } catch (err) {
      alert(err.message);
    }
  },

  async deleteChannel(channelId) {
    if (!confirm(`Delete #${channelId}?`)) return;
    try {
      await this.api(`/api/async-chat/mod/channels/${encodeURIComponent(channelId)}`, { method: 'DELETE' });
      this.currentChannelId = 'general';
      this.closeModal();
      await this.bootstrap();
    } catch (err) {
      alert(err.message);
    }
  },

  openModal(html) {
    const bg = document.getElementById('ac-modal-backdrop');
    const card = document.getElementById('ac-modal-card');
    if (bg && card) {
      card.innerHTML = html;
      bg.style.display = 'flex';
    }
  },

  closeModal() {
    const bg = document.getElementById('ac-modal-backdrop');
    if (bg) bg.style.display = 'none';
  }
};
