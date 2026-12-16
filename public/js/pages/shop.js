/**
 * Midnight - Rewards & Customization Shop
 */
const shopPage = {
  currentTab: 'All',
  userCoins: 136,
  userStreak: 1,
  freezesSaved: 3,
  userInventory: ['color-sky'],
  equipped: {
    color: 'color-sky',
    title: 'title-gamer',
    titleColor: 'tc-sky',
    effect: '',
    background: 'aurora'
  },
  itemsCatalog: null,
  referralCode: 'uwiu1e',
  tasks: {
    dailyRewardClaimed: true,
    chatMessages: 0,
    chatMax: 10,
    gameMinutes: 0,
    gameMax: 60,
    watchMinutes: 0,
    watchMax: 30
  },

  async init() {
    await this.loadStats();
    await this.loadShopCatalog();
    this.restoreEquipped();
    this.render();
  },

  restoreEquipped() {
    try {
      const saved = localStorage.getItem('midnight_equipped_cosmetics');
      if (saved) {
        this.equipped = { ...this.equipped, ...JSON.parse(saved) };
      }
    } catch (e) {}
  },

  async loadStats() {
    const currentUser = (window.app && window.app.currentUser) || { username: 'Guest' };
    const username = currentUser.username || 'Guest';
    try {
      const res = await fetch(`/api/chat/stats?username=${encodeURIComponent(username)}`);
      const data = await res.json();
      if (data.coins !== undefined) this.userCoins = data.coins;
      if (data.streak !== undefined) this.userStreak = data.streak;
      if (Array.isArray(data.inventory)) {
        this.userInventory = Array.from(new Set([...this.userInventory, ...data.inventory]));
      }

      const rRes = await fetch(`/api/chat/recruiters?username=${encodeURIComponent(username)}`);
      if (rRes.ok) {
        this.recruitStats = await rRes.json();
      }
    } catch (e) {}
  },

  async loadShopCatalog() {
    try {
      const res = await fetch('/api/shop/items');
      this.itemsCatalog = await res.json();
    } catch (e) {
      console.error('Failed to load shop catalog:', e);
    }
  },

  switchCategory(catName) {
    this.currentTab = catName;
    this.render();
  },

  render() {
    const container = document.getElementById('shop-items-container');
    const coinsEl = document.getElementById('shop-coin-balance');
    if (coinsEl) coinsEl.textContent = `${this.userCoins} Coins`;
    if (!container) return;

    const days = [
      { name: 'M', active: true },
      { name: 'T', active: false },
      { name: 'W', active: false },
      { name: 'T', active: false },
      { name: 'F', active: false },
      { name: 'S', active: false },
      { name: 'S', active: false }
    ];

    const categories = ['All', 'Colours', 'Effects', 'Titles', 'Title colours', 'Backgrounds', 'Boosts'];

    let html = `
      <!-- STREAK & ECONOMY HEADER -->
      <div class="shop-streak-card">
        <div class="shop-streak-top">
          <div>
            <h2 class="shop-streak-title">${this.userStreak}-day streak</h2>
            <p class="shop-streak-subtitle">Today counted. Tomorrow pays 24 coins.</p>
          </div>
          <div class="shop-balance-pill">
            <span style="font-size: 16px;">🪙</span>
            <span style="font-size: 20px; font-weight: 800; color: #fff;">${this.userCoins}</span>
          </div>
        </div>

        <div class="shop-days-strip">
          ${days.map(d => `
            <div class="shop-day-chip ${d.active ? 'active' : ''}">
              <span class="shop-day-letter">${d.name}</span>
              ${d.active ? '<span class="shop-day-flame">🔥</span>' : '<span class="shop-day-empty"></span>'}
            </div>
          `).join('')}
        </div>

        <div class="shop-streak-footer">
          <span style="color: rgba(255,255,255,0.6); font-size: 13px;">6 more days to the 7-day bonus of 50 coins.</span>
          <span class="shop-freezes-badge">${this.freezesSaved} freezes saved</span>
        </div>
      </div>

      <!-- TODAY TASKS GRID -->
      <div class="shop-tasks-section">
        <h3 class="shop-section-heading">Today</h3>
        <div class="shop-tasks-grid">
          <div class="shop-task-card">
            <div class="shop-task-info">
              <span class="shop-task-name">Daily reward</span>
              <span class="shop-task-sub">Grows by 4 a day with your streak, up to 40</span>
            </div>
            <button type="button" class="shop-task-status-btn collected" disabled>Collected</button>
          </div>

          <div class="shop-task-card">
            <div class="shop-task-info">
              <span class="shop-task-name">Chatting</span>
              <span class="shop-task-sub">1 coin for every 5 messages</span>
            </div>
            <span class="shop-task-counter">${this.tasks.chatMessages} of ${this.tasks.chatMax}</span>
          </div>

          <div class="shop-task-card">
            <div class="shop-task-info">
              <span class="shop-task-name">Playing games</span>
              <span class="shop-task-sub">3 coins for every 5 minutes</span>
            </div>
            <span class="shop-task-counter">${this.tasks.gameMinutes} of ${this.tasks.gameMax}</span>
          </div>

          <div class="shop-task-card">
            <div class="shop-task-info">
              <span class="shop-task-name">Watching</span>
              <span class="shop-task-sub">3 coins for every 10 minutes on Movies</span>
            </div>
            <span class="shop-task-counter">${this.tasks.watchMinutes} of ${this.tasks.watchMax}</span>
          </div>
        </div>
      </div>

      <!-- INVITE FRIENDS / RECRUITER SECTION -->
      <div class="shop-invite-card">
        <div class="shop-invite-content">
          <h3 style="font-size: 17px; font-weight: 800; color: #fff; margin: 0 0 4px;">Invite friends</h3>
          <div style="font-size: 14px; font-weight: 700; color: #38bdf8;">You both get 150 coins</div>
          <p style="font-size: 12.5px; color: rgba(255,255,255,0.65); margin: 6px 0 14px; line-height: 1.5;">When a friend signs up with your link and keeps a 3-day streak. Your first one also earns the Recruiter title.</p>
          
          <div class="shop-referral-input-box">
            <span class="shop-referral-link">${this.getReferralUrl()}</span>
            <button type="button" class="shop-copy-btn" onclick="shopPage.copyReferralLink()">Copy</button>
          </div>

          <div style="font-size: 12px; color: rgba(255,255,255,0.5); margin-top: 10px;">
            ${this.recruitStats?.joined || 0} joined with your link, ${this.recruitStats?.rewarded || 0} earned the reward.
          </div>

          <div class="shop-recruiters-box">
            <span style="font-size: 12px; font-weight: 700; color: rgba(255,255,255,0.7); text-transform: uppercase; letter-spacing: 0.06em;">Top recruiters this month</span>
            ${(this.recruitStats?.topRecruiters && this.recruitStats.topRecruiters.length > 0) ? this.recruitStats.topRecruiters.map((r, i) => `
              <div class="shop-recruiter-row">
                <span class="shop-recruiter-rank">${i + 1}</span>
                <span class="shop-recruiter-name">${r.name}</span>
                <span class="shop-recruiter-count">${r.count}</span>
              </div>
            `).join('') : `
              <div style="font-size: 12px; color: rgba(255,255,255,0.45); padding: 8px 0;">No recruiters yet this month. Share your invite link to earn 150 coins!</div>
            `}
          </div>
        </div>
      </div>

      <!-- SHOP CATALOG SECTION -->
      <div class="shop-main-section">
        <div class="shop-main-header">
          <h2 style="font-size: 22px; font-weight: 800; color: #fff; margin: 0;">Shop</h2>
        </div>

        <!-- CATEGORY TABS -->
        <div class="shop-tabs-bar">
          ${categories.map(c => `
            <button type="button" class="shop-tab-pill ${this.currentTab === c ? 'active' : ''}" onclick="shopPage.switchCategory('${c}')">
              ${c}
            </button>
          `).join('')}
        </div>

        <!-- STREAK FREEZE SPECIAL PERK -->
        <div class="shop-freeze-card">
          <div style="display: flex; align-items: center; gap: 14px;">
            <div style="width: 44px; height: 44px; border-radius: 12px; background: rgba(56, 189, 248, 0.15); border: 1px solid rgba(56, 189, 248, 0.3); display: flex; align-items: center; justify-content: center; font-size: 20px;">
              ❄️
            </div>
            <div>
              <div style="font-weight: 700; color: #fff; font-size: 15px;">Streak freeze</div>
              <div style="font-size: 12.5px; color: rgba(255,255,255,0.6);">You have ${this.freezesSaved}</div>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 12px;">
            <span style="font-size: 14px; font-weight: 800; color: #38bdf8;">🪙 50</span>
            <button type="button" class="shop-btn-freeze" disabled>Holding 3</button>
          </div>
        </div>

        <!-- ITEMS GRID -->
        <div class="shop-items-grid">
          ${this.getFilteredItems().map(item => this.renderItemCard(item)).join('')}
        </div>
      </div>
    `;

    container.innerHTML = html;
  },

  getFilteredItems() {
    if (!this.itemsCatalog) return [];
    let items = [];
    const cat = this.currentTab;

    if (cat === 'All' || cat === 'Colours') {
      items = items.concat(this.itemsCatalog.colours || []);
    }
    if (cat === 'All' || cat === 'Effects') {
      items = items.concat(this.itemsCatalog.effects || []);
    }
    if (cat === 'All' || cat === 'Titles') {
      items = items.concat(this.itemsCatalog.titles || []);
    }
    if (cat === 'All' || cat === 'Title colours') {
      items = items.concat(this.itemsCatalog.titleColours || []);
    }
    if (cat === 'All' || cat === 'Backgrounds') {
      items = items.concat(this.itemsCatalog.backgrounds || []);
    }
    if (cat === 'All' || cat === 'Boosts') {
      items = items.concat(this.itemsCatalog.boosts || []);
    }
    return items;
  },

  renderItemCard(item) {
    const isOwned = this.userInventory.includes(item.id);
    const isEquipped = Object.values(this.equipped).includes(item.id);

    // Style mock preview based on cosmetic type
    const previewNameStyle = item.category === 'Colours' ? `color: ${item.color};` :
      (item.category === 'Effects' ? (item.css || '') : 'color: #38bdf8;');
    
    const previewTitleStyle = item.category === 'Title colours' ? `color: ${item.color}; border-color: ${item.color};` :
      'color: #38bdf8; border-color: #38bdf8;';

    const titleBadgeText = item.category === 'Titles' ? item.titleText : (this.equipped.titleText || 'Rookie');

    return `
      <div class="shop-product-card ${isEquipped ? 'equipped-card' : ''}">
        <!-- MOCK CHAT PREVIEW -->
        <div class="shop-preview-bubble">
          <div class="shop-preview-author">
            <span class="shop-preview-name" style="${previewNameStyle}">la midnight 🌙✨</span>
            ${item.category === 'Titles' || item.category === 'Title colours' ? `
              <span class="shop-preview-title" style="${previewTitleStyle}">${titleBadgeText}</span>
            ` : ''}
          </div>
          <div class="shop-preview-text">anyone up for slope?</div>
        </div>

        <div class="shop-product-info">
          <div class="shop-product-name">${this.escape(item.name)}</div>
          <div class="shop-product-desc">${this.escape(item.desc || '')}</div>
          <div class="shop-product-footer">
            <span class="shop-product-price">${isOwned ? 'Owned' : `🪙 ${item.price}`}</span>
            ${isEquipped ? `
              <button type="button" class="shop-action-btn equipped" disabled>Equipped</button>
            ` : (isOwned ? `
              <button type="button" class="shop-action-btn equip" onclick="shopPage.equipItem('${item.id}', '${item.category}')">Equip</button>
            ` : `
              <button type="button" class="shop-action-btn buy" onclick="shopPage.buyItem('${item.id}')">Buy</button>
            `)}
          </div>
        </div>
      </div>
    `;
  },

  getReferralUrl() {
    const origin = (typeof window !== 'undefined' && window.location.origin) || 'https://midnightdsc.vercel.app';
    const user = (window.app && window.app.currentUser?.username) || localStorage.getItem('midnight_username') || this.referralCode || 'midnight';
    return `${origin}/?ref=${encodeURIComponent(user)}`;
  },

  copyReferralLink() {
    const link = this.getReferralUrl();
    navigator.clipboard.writeText(link).then(() => {
      if (window.app && typeof window.app.showSitewideNotification === 'function') {
        window.app.showSitewideNotification({
          title: 'Invite Link Copied',
          subtitle: 'Share with friends',
          message: 'Both of you get 150 coins when they join!'
        });
      } else {
        alert('Invite link copied: ' + link);
      }
    }).catch(() => {
      prompt('Copy invite link:', link);
    });
  },

  async buyItem(itemId) {
    const currentUser = (window.app && window.app.currentUser) || { username: 'Guest' };
    const username = currentUser.username || 'Guest';

    try {
      const res = await fetch('/api/shop/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, itemId })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Could not complete purchase');
        return;
      }
      this.userCoins = data.remainingCoins;
      this.userInventory = data.inventory || [];
      this.equipItem(itemId, data.item?.category);
      this.render();
    } catch (err) {
      alert('Network error while purchasing item');
    }
  },

  equipItem(itemId, category) {
    if (!category) {
      const all = this.getFilteredItems();
      const found = all.find(i => i.id === itemId);
      category = found ? found.category : 'Colours';
    }

    if (category === 'Colours') this.equipped.color = itemId;
    if (category === 'Effects') this.equipped.effect = itemId;
    if (category === 'Titles') this.equipped.title = itemId;
    if (category === 'Title colours') this.equipped.titleColor = itemId;
    if (category === 'Backgrounds') {
      this.equipped.background = itemId;
      const bgScene = itemId.replace('bg-', '');
      if (window.app && typeof window.app.setBackgroundScene === 'function') {
        window.app.setBackgroundScene(bgScene);
      }
    }

    localStorage.setItem('midnight_equipped_cosmetics', JSON.stringify(this.equipped));
    this.render();
    if (window.app && typeof window.app.showToast === 'function') {
      window.app.showToast('Equipped cosmetic successfully!');
    }
  },

  escape(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
};

window.shopPage = shopPage;
