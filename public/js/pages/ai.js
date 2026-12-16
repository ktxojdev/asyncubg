/**
 * Async - Assistant Engine
 */
const aiPage = {
  currentModel: 'google/gemini-2.0-flash-exp:free',
  models: [
    { id: 'google/gemini-2.0-flash-exp:free', name: 'Gemini 2.0 Flash' },
    { id: 'meta-llama/llama-3.3-70b-instruct:free', name: 'Llama 3.3 70B' },
    { id: 'deepseek/deepseek-chat-v3-0324:free', name: 'DeepSeek V3' },
    { id: 'qwen/qwen3-32b:free', name: 'Qwen 3 32B' },
    { id: 'claude-opus-4-6-thinking', name: 'Claude Opus 4.6' },
    { id: 'gpt-6-sol', name: 'GPT Reasoning' }
  ],
  chats: [],
  currentChatId: null,
  messages: [],
  thinkingLevel: localStorage.getItem('midnight_ai_thinking_level') || 'medium',
  thinkingEnabled: (localStorage.getItem('midnight_ai_thinking_level') || 'medium') !== 'off',
  isGenerating: false,
  attachedImage: null,

  init() {
    this.loadChats();
    this.setupComposer();
    this.setThinkingLevel(this.thinkingLevel);
    this.renderSidebar();
    this.renderMessages();
  },

  setThinkingLevel(level) {
    this.thinkingLevel = level || 'medium';
    this.thinkingEnabled = this.thinkingLevel !== 'off';
    localStorage.setItem('midnight_ai_thinking_level', this.thinkingLevel);
    const sel = document.getElementById('ai-thinking-level-select');
    if (sel) sel.value = this.thinkingLevel;
  },

  setupComposer() {
    const form = document.getElementById('ai-chat-composer');
    if (form && !form.dataset.bound) {
      form.dataset.bound = '1';
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.handleSubmit(e);
        return false;
      });
    }

    const input = document.getElementById('ai-message-input');
    if (input && !input.dataset.bound) {
      input.dataset.bound = '1';
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          e.stopPropagation();
          this.handleSubmit(e);
          return false;
        }
      });
    }

    const pill = document.getElementById('ai-input-pill');
    if (pill && !pill.dataset.dndBound) {
      pill.dataset.dndBound = '1';
      ['dragenter', 'dragover'].forEach(evt => {
        pill.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          pill.classList.add('drag-over');
        });
      });
      ['dragleave', 'drop'].forEach(evt => {
        pill.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          pill.classList.remove('drag-over');
        });
      });
      pill.addEventListener('drop', (e) => {
        const files = e.dataTransfer?.files;
        if (files && files.length > 0) this.handleImageFiles(files);
      });
    }
  },

  triggerImageUpload() {
    const fileInput = document.getElementById('ai-image-file-input');
    if (fileInput) fileInput.click();
  },

  handleImageFiles(files) {
    if (!files || !files.length) return;
    const file = files[0];
    if (!file.type || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      this.attachedImage = {
        name: file.name,
        dataUrl: ev.target.result
      };
      this.renderAttachedPreview();
    };
    reader.readAsDataURL(file);
  },

  clearAttachedImage() {
    this.attachedImage = null;
    const fileInput = document.getElementById('ai-image-file-input');
    if (fileInput) fileInput.value = '';
    this.renderAttachedPreview();
  },

  renderAttachedPreview() {
    const box = document.getElementById('ai-attached-preview');
    if (!box) return;
    if (!this.attachedImage) {
      box.style.display = 'none';
      box.innerHTML = '';
      return;
    }
    box.style.display = 'flex';
    box.innerHTML = `
      <div class="ai-attached-chip">
        <img src="${this.attachedImage.dataUrl}" alt="Attached">
        <span>${this.escape(this.attachedImage.name || 'Image')}</span>
        <button type="button" onclick="aiPage.clearAttachedImage()" aria-label="Remove image">&times;</button>
      </div>
    `;
  },

  loadChats() {
    try {
      const raw = localStorage.getItem('midnight_ai_chats');
      if (raw) {
        this.chats = JSON.parse(raw) || [];
      } else {
        const oldMsg = localStorage.getItem('midnight_ai_simple_messages');
        if (oldMsg) {
          const parsed = JSON.parse(oldMsg);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const initialChat = {
              id: 'chat_' + Date.now(),
              title: parsed[0]?.content?.slice(0, 30) || 'Chat 1',
              messages: parsed,
              model: this.currentModel,
              updatedAt: Date.now()
            };
            this.chats = [initialChat];
          }
        }
      }

      if (this.chats.length > 0) {
        const lastActive = localStorage.getItem('midnight_ai_active_chat');
        const active = this.chats.find(c => c.id === lastActive) || this.chats[0];
        this.currentChatId = active.id;
        this.messages = active.messages || [];
        this.currentModel = active.model || this.currentModel;
      } else {
        this.currentChatId = null;
        this.messages = [];
      }
    } catch (e) {
      this.chats = [];
      this.messages = [];
      this.currentChatId = null;
    }
    this.updateModelBadge();
  },

  saveChats() {
    try {
      localStorage.setItem('midnight_ai_chats', JSON.stringify(this.chats));
      if (this.currentChatId) {
        localStorage.setItem('midnight_ai_active_chat', this.currentChatId);
      }
    } catch (e) {}
  },

  renderSidebar() {
    const list = document.getElementById('ai-chats-list');
    if (!list) return;

    if (!this.chats || this.chats.length === 0) {
      list.innerHTML = '';
      return;
    }

    list.innerHTML = this.chats.map(c => {
      const isActive = c.id === this.currentChatId;
      return `
        <div class="ai-chat-item ${isActive ? 'active' : ''}" onclick="aiPage.switchChat('${c.id}')" role="button" tabindex="0">
          <i data-lucide="message-square" style="width: 14px; height: 14px; flex-shrink: 0; opacity: ${isActive ? '1' : '0.6'};"></i>
          <span class="ai-chat-item-title">${this.escape(c.title || 'Untitled')}</span>
          <button type="button" class="ai-chat-delete-btn" onclick="aiPage.deleteChat('${c.id}', event)" title="Delete chat">
            <i class="fa-solid fa-trash" style="font-size: 11px;"></i>
          </button>
        </div>
      `;
    }).join('');

    if (window.lucide) lucide.createIcons();
  },

  startNewChat() {
    const newChat = {
      id: 'chat_' + Date.now(),
      title: 'New Chat',
      messages: [],
      model: this.currentModel,
      updatedAt: Date.now()
    };
    this.chats.unshift(newChat);
    this.currentChatId = newChat.id;
    this.messages = [];
    this.saveChats();
    this.renderSidebar();
    this.renderMessages();

    const input = document.getElementById('ai-message-input');
    if (input) input.focus();
  },

  switchChat(chatId) {
    const chat = this.chats.find(c => c.id === chatId);
    if (!chat) return;
    this.currentChatId = chat.id;
    this.messages = chat.messages || [];
    if (chat.model) {
      this.currentModel = chat.model;
      const select = document.getElementById('ai-model-select');
      if (select) select.value = chat.model;
    }
    this.saveChats();
    this.renderSidebar();
    this.renderMessages();
    this.updateModelBadge();
  },

  deleteChat(chatId, event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.chats = this.chats.filter(c => c.id !== chatId);
    if (this.currentChatId === chatId) {
      if (this.chats.length > 0) {
        this.switchChat(this.chats[0].id);
      } else {
        this.currentChatId = null;
        this.messages = [];
        this.saveChats();
        this.renderSidebar();
        this.renderMessages();
      }
    } else {
      this.saveChats();
      this.renderSidebar();
    }
  },

  changeModel(modelId) {
    this.currentModel = modelId;
    if (this.currentChatId) {
      const active = this.chats.find(c => c.id === this.currentChatId);
      if (active) active.model = modelId;
      this.saveChats();
    }
    this.updateModelBadge();
  },

  toggleThinking() {
    this.thinkingEnabled = !this.thinkingEnabled;
    const btn = document.getElementById('ai-thinking-toggle');
    if (btn) {
      if (this.thinkingEnabled) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    }
  },

  updateModelBadge() {
    const select = document.getElementById('ai-model-select');
    if (select) select.value = this.currentModel;
  },

  promptImageGen() {
    const prompt = window.prompt('Describe the image you want AI to generate:', 'cyberpunk futuristic night city in rain, neon cyan and purple reflection, cinematic lighting');
    if (prompt && prompt.trim()) {
      this.generateImage(prompt.trim());
    }
  },

  async generateImage(prompt) {
    if (!this.currentChatId) {
      const newChat = {
        id: 'chat_' + Date.now(),
        title: '🎨 ' + prompt.slice(0, 24),
        messages: [],
        model: this.currentModel,
        updatedAt: Date.now()
      };
      this.chats.unshift(newChat);
      this.currentChatId = newChat.id;
    }

    const userMsg = {
      role: 'user',
      content: `Generate image: ${prompt}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    this.messages.push(userMsg);
    this.renderMessages();
    this.renderSidebar();

    const assistantMsg = {
      role: 'assistant',
      content: '',
      loading: true,
      isImage: true,
      prompt,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    this.messages.push(assistantMsg);
    this.renderMessages();

    try {
      const seed = Math.floor(Math.random() * 999999);
      const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true&seed=${seed}`;
      
      // Preload image to verify
      await new Promise((resolve) => {
        const img = new Image();
        img.onload = resolve;
        img.onerror = resolve;
        img.src = imageUrl;
      });

      assistantMsg.loading = false;
      assistantMsg.content = `Here is your generated image for: **${prompt}**\n\n![${prompt}](${imageUrl})`;
      assistantMsg.imageUrl = imageUrl;
    } catch (e) {
      assistantMsg.loading = false;
      assistantMsg.content = `Failed to generate image: ${e.message}`;
    }

    if (this.currentChatId) {
      const active = this.chats.find(c => c.id === this.currentChatId);
      if (active) {
        active.messages = [...this.messages];
        active.updatedAt = Date.now();
      }
    }
    this.saveChats();
    this.renderMessages();
    this.renderSidebar();
  },

  sendPrompt(text) {
    const input = document.getElementById('ai-message-input');
    if (input) {
      input.value = text;
      this.handleSubmit();
    }
  },

  async handleSubmit(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (this.isGenerating) return false;

    const input = document.getElementById('ai-message-input');
    const text = (input?.value || '').trim();
    const attached = this.attachedImage;
    if (!text && !attached) return false;

    if (input) input.value = '';
    this.clearAttachedImage();

    // Check if user is asking to generate an image
    const lower = text.toLowerCase();
    if (lower.startsWith('/image ') || lower.startsWith('generate image of ') || lower.startsWith('generate an image of ') || lower.startsWith('draw ')) {
      const p = text.replace(/^\/image\s+/i, '').replace(/^generate (an )?image of\s+/i, '').replace(/^draw\s+/i, '');
      return this.generateImage(p);
    }

    // Ensure active chat exists
    if (!this.currentChatId) {
      const newChat = {
        id: 'chat_' + Date.now(),
        title: text.slice(0, 30),
        messages: [],
        model: this.currentModel,
        updatedAt: Date.now()
      };
      this.chats.unshift(newChat);
      this.currentChatId = newChat.id;
    } else {
      const active = this.chats.find(c => c.id === this.currentChatId);
      if (active && (!active.messages || active.messages.length === 0)) {
        active.title = text.slice(0, 30);
      }
    }

    const userContent = attached
      ? (text ? `${text}\n\n[Attached image: ${attached.name}]` : `[Attached image: ${attached.name}]`)
      : text;

    const userMsg = {
      role: 'user',
      content: userContent,
      image: attached ? attached.dataUrl : null,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    this.messages.push(userMsg);
    this.renderMessages();
    this.renderSidebar();

    // Placeholder assistant message
    const assistantMsg = {
      role: 'assistant',
      content: '',
      loading: true,
      startTime: Date.now(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    this.messages.push(assistantMsg);
    this.renderMessages();

    this.isGenerating = true;

    try {
      let data = null;
      const isImagePrompt = /^\/image\b/i.test(text) || /^generate\b.*\b(art|image|picture|photo|illustration|wallpaper|cyberpunk city)\b/i.test(text);
      if (isImagePrompt && !attached) {
        try {
          const cleanPrompt = text.replace(/^\/image\s*/i, '').trim();
          const imgRes = await fetch('/api/ai/image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: cleanPrompt })
          });
          if (imgRes.ok) {
            const imgData = await imgRes.json();
            if (imgData && imgData.imageUrl) {
              data = {
                model: imgData.model || 'FLUX Image',
                content: `![${cleanPrompt}](${imgData.imageUrl})`
              };
            }
          }
        } catch {}
      }

      if (!data) try {
        const response = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: this.currentModel,
            stream: true,
            messages: this.messages.filter(m => !m.loading).map(m => ({
              role: m.role,
              content: m.content
            })),
            thinking: this.thinkingEnabled,
            thinkingLevel: this.thinkingLevel,
            webSearch: false
          })
        });

        if (response.ok) {
          const ctype = response.headers.get('content-type') || '';
          if (ctype.includes('text/event-stream') && response.body) {
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let streamed = '';
            let streamModel = this.currentModel;
            let buf = '';
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buf += decoder.decode(value, { stream: true });
              const lines = buf.split('\n');
              buf = lines.pop() || '';
              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith('data:')) continue;
                const payload = trimmed.slice(5).trim();
                if (!payload || payload === '[DONE]') continue;
                try {
                  const parsed = JSON.parse(payload);
                  if (parsed.delta) {
                    streamed += parsed.delta;
                    if (parsed.model) streamModel = parsed.model;
                    assistantMsg.loading = false;
                    assistantMsg.content = streamed;
                    assistantMsg.model = streamModel;
                    this.renderMessages();
                  }
                } catch {}
              }
            }
            if (streamed) {
              data = { content: streamed, model: streamModel };
            }
          } else {
            data = await response.json();
          }
        }
      } catch (srvErr) {
        console.warn('Backend chat API offline, trying direct inference engine:', srvErr.message);
      }

      // If backend returned empty or errored, use high-speed direct Pollinations AI
      if (!data || !data.content || data.content.startsWith('I could not reach')) {
        try {
          const directResp = await fetch('https://text.pollinations.ai/openai/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: 'openai',
              messages: [
                { role: 'system', content: 'You are Async AI, a helpful assistant running on Async. Never claim to be Midnight AI or Dots Studio.' },
                ...this.messages.filter(m => !m.loading).map(m => ({
                  role: m.role,
                  content: m.content
                }))
              ]
            })
          });
          if (directResp.ok) {
            const pData = await directResp.json();
            if (pData?.choices?.[0]?.message?.content) {
              data = {
                content: pData.choices[0].message.content,
                model: this.currentModel
              };
            }
          }
        } catch (directErr) {
          console.warn('Direct AI inference error:', directErr.message);
        }
      }

      if (!data || !data.content) {
        throw new Error('AI could not generate a response. Please try another query.');
      }

      assistantMsg.loading = false;
      assistantMsg.content = data.content || data.choices?.[0]?.message?.content || data.message?.content || data.reply || 'No response received.';
      assistantMsg.thoughtDuration = ((Date.now() - assistantMsg.startTime) / 1000).toFixed(1);
    } catch (err) {
      assistantMsg.loading = false;
      assistantMsg.content = `I encountered an interruption (${err.message}). Resend your prompt or select another model above to try again.`;
    } finally {
      this.isGenerating = false;

      // Sync active chat in storage
      if (this.currentChatId) {
        const active = this.chats.find(c => c.id === this.currentChatId);
        if (active) {
          active.messages = [...this.messages];
          active.updatedAt = Date.now();
        }
      }
      this.saveChats();
      this.renderMessages();
      this.renderSidebar();
    }

    return false;
  },

  renderMessages() {
    const container = document.getElementById('ai-chat-messages-container');
    if (!container) return;

    if (!this.messages || this.messages.length === 0) {
      container.innerHTML = `
        <div class="normal-ai-welcome">
          <h1 class="welcome-title">Where should we start?</h1>
          <div class="welcome-suggestions">
            <button type="button" class="suggestion-chip spot" onclick="aiPage.sendPrompt('Create a playable Flappy Bird game in HTML and JS with canvas graphics and smooth physics')">
              <span class="suggestion-chip-icon">🎮</span>
              <span class="suggestion-chip-text">Code a Flappy Bird game with live preview</span>
            </button>
            <button type="button" class="suggestion-chip spot" onclick="aiPage.sendPrompt('Generate a high-resolution 3D cyberpunk city with cinematic volumetric lighting and neon reflections')">
              <span class="suggestion-chip-icon">🎨</span>
              <span class="suggestion-chip-text">Generate high-resolution AI art</span>
            </button>
            <button type="button" class="suggestion-chip spot" onclick="aiPage.sendPrompt('Build a sleek modern dark responsive web application with widgets and charts in HTML/CSS/JS')">
              <span class="suggestion-chip-icon">💻</span>
              <span class="suggestion-chip-text">Build a dark responsive web application</span>
            </button>
          </div>
        </div>
      `;
      if (window.lucide) lucide.createIcons();
      return;
    }

    container.innerHTML = this.messages.map((m, mIdx) => {
      const isUser = m.role === 'user';
      return `
        <div class="ai-message-row ${isUser ? 'user-row' : 'assistant-row'}">
          <div class="ai-bubble ${isUser ? 'user-bubble' : 'assistant-bubble'}">
            <div class="ai-bubble-content">
              ${m.image ? `<img src="${m.image}" alt="Uploaded" style="max-width:240px;max-height:180px;border-radius:10px;display:block;margin-bottom:8px;object-fit:cover;border:1px solid rgba(255,255,255,0.12);">` : ''}
              ${m.loading ? `
                <div class="ai-thinking-dots-container">
                  <div class="ai-thinking-dots-loader">
                    <span class="ai-thinking-dot dot-1"></span>
                    <span class="ai-thinking-dot dot-2"></span>
                    <span class="ai-thinking-dot dot-3"></span>
                  </div>
                  <span style="font-size: 12.5px; color: rgba(255,255,255,0.7);">${m.isImage ? 'Rendering high-resolution AI art...' : 'Thinking...'}</span>
                </div>
              ` : this.formatMarkdownWithThinking(m.content, m.thoughtDuration, mIdx)}
            </div>
            ${!isUser && !m.loading ? `
              <div class="bubble-actions">
                <button type="button" class="bubble-action-btn" onclick="aiPage.copyMessage(this)" title="Copy message">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                </button>
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    if (window.lucide) lucide.createIcons();
    container.scrollTop = container.scrollHeight;
  },

  formatMarkdownWithThinking(raw, thoughtDuration, mIdx = 0) {
    if (!raw) return '';

    let text = raw;
    let thinkText = '';

    text = text.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<think>[\s\S]*$/gi, '').trim();
    return this.formatMarkdown(text, mIdx);
  },

  formatMarkdown(text, mIdx = 0) {
    if (!text) return '';

    const codeBlocks = [];
    let processed = text.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (match, lang, code) => {
      const language = (lang || 'code').toLowerCase();
      const escapedCode = code
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

      const isWebExecutable = ['html', 'javascript', 'js', 'xml', 'svg', 'web'].includes(language) || code.includes('<!DOCTYPE') || code.includes('<html') || code.includes('<canvas');
      const bIdx = codeBlocks.length;

      codeBlocks.push(`
        <div class="code-block-wrap" data-lang="${language}">
          <div class="code-block-header">
            <span class="code-block-lang">${language}</span>
            <div style="display: flex; align-items: center; gap: 6px;">
              ${isWebExecutable ? `
                <button type="button" class="code-copy-btn ai-preview-btn" onclick="aiPage.toggleSandbox(this)">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                  <span>Preview</span>
                </button>
                <button type="button" class="code-copy-btn ai-zip-btn" onclick="aiPage.downloadZip(this)">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
                  <span>ZIP</span>
                </button>
              ` : ''}
              <button type="button" class="code-copy-btn" onclick="aiPage.copyCodeBlock(this)">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                <span>Copy</span>
              </button>
            </div>
          </div>
          <pre><code class="language-${language}">${escapedCode}</code></pre>
          ${isWebExecutable ? `
            <div class="ai-sandbox-wrap" style="display: none;">
              <div class="ai-sandbox-toolbar">
                <span style="font-size: 11px; font-weight: 700; color: #38bdf8;">⚡ Live App Sandbox</span>
                <div style="display: flex; gap: 6px;">
                  <button type="button" class="theme-btn" style="height: 24px; font-size: 10px; padding: 0 8px;" onclick="aiPage.reloadSandbox(this)">Reload</button>
                  <button type="button" class="theme-btn" style="height: 24px; font-size: 10px; padding: 0 8px;" onclick="aiPage.openSandboxNewWindow(this)">Open in Tab</button>
                </div>
              </div>
              <iframe class="ai-sandbox-frame" sandbox="allow-scripts allow-modals allow-same-origin" style="width: 100%; height: 380px; border: none; border-radius: 0 0 12px 12px; background: #fff;"></iframe>
            </div>
          ` : ''}
        </div>
      `);
      return `___CODE_BLOCK_${bIdx}___`;
    });

    // Detect images ![alt](url) before HTML escaping, store as tokens
    const imageBlocks = [];
    processed = processed.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, url) => {
      const imgIdx = imageBlocks.length;
      imageBlocks.push(`
        <div class="ai-image-card spot" style="margin: 14px 0; border-radius: 14px; overflow: hidden; border: 1px solid var(--border-subtle); background: rgba(0,0,0,0.4);">
          <img src="${url}" alt="${alt}" style="width: 100%; max-height: 520px; object-fit: contain; display: block; cursor: pointer;" onclick="window.open('${url}', '_blank')">
          <div style="padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(255,255,255,0.06);">
            <span style="font-size: 12px; color: var(--text-muted); font-weight: 500;">${alt || 'Generated Art'}</span>
            <div style="display: flex; gap: 8px;">
              <a href="${url}" download="async-ai-${Date.now()}.png" target="_blank" class="theme-btn" style="height: 28px; font-size: 11px; padding: 0 12px; text-decoration: none; display: flex; align-items: center; gap: 6px;">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
                Download PNG
              </a>
              <button type="button" class="theme-btn" style="height: 28px; font-size: 11px; padding: 0 12px;" onclick="window.open('${url}', '_blank')">Full Size</button>
            </div>
          </div>
        </div>
      `);
      return `___IMAGE_BLOCK_${imgIdx}___`;
    });

    processed = processed
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Parse Markdown tables into styled HTML tables before line-break conversion
    processed = processed.replace(/((?:^\|.*\|[ \t]*$\n?){2,})/gm, (tableBlock) => {
      const rows = tableBlock.trim().split('\n').map(r => r.trim()).filter(Boolean);
      if (rows.length < 2 || !/^\|[\s\-:|]+\|$/.test(rows[1])) return tableBlock;
      const parseCells = (r) => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const headers = parseCells(rows[0]);
      const bodyRows = rows.slice(2);
      const thead = `<thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${bodyRows.map(r => `<tr>${parseCells(r).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>`;
      return `<div class="ai-table-wrap"><table class="ai-table">${thead}${tbody}</table></div>`;
    });

    processed = processed.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
    processed = processed.replace(/^### (.*$)/gim, '<h4 class="ai-msg-h4">$1</h4>');
    processed = processed.replace(/^## (.*$)/gim, '<h3 class="ai-msg-h3">$1</h3>');
    processed = processed.replace(/^# (.*$)/gim, '<h2 class="ai-msg-h2">$1</h2>');
    processed = processed.replace(/^---+\s*$/gim, '<hr class="ai-hr">');
    processed = processed.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    processed = processed.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    processed = processed.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    processed = processed.replace(/_([^_]+)_/g, '<em>$1</em>');
    processed = processed.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color: #38bdf8; text-decoration: underline;">$1</a>');
    processed = processed.replace(/^&gt;\s?(.*$)/gim, '<blockquote class="ai-blockquote">$1</blockquote>');
    processed = processed.replace(/^\s*[-*]\s+(.*)$/gim, '<li class="ai-list-item">$1</li>');
    processed = processed.replace(/^\s*\d+\.\s+(.*)$/gim, '<li class="ai-list-item-num">$1</li>');
    processed = processed.replace(/\n\n+/g, '<div class="ai-msg-gap"></div>');
    processed = processed.replace(/\n/g, '<br>');

    // Restore Image Blocks
    imageBlocks.forEach((html, idx) => {
      processed = processed.replace(`___IMAGE_BLOCK_${idx}___`, html);
    });

    // Restore Code Blocks
    codeBlocks.forEach((html, idx) => {
      processed = processed.replace(`___CODE_BLOCK_${idx}___`, html);
    });

    return processed;
  },

  toggleSandbox(btn) {
    const wrap = btn.closest('.code-block-wrap');
    if (!wrap) return;
    const sandboxWrap = wrap.querySelector('.ai-sandbox-wrap');
    const iframe = wrap.querySelector('.ai-sandbox-frame');
    if (!sandboxWrap || !iframe) return;

    if (sandboxWrap.style.display === 'none') {
      sandboxWrap.style.display = 'block';
      btn.classList.add('active');
      const rawCode = wrap.querySelector('code')?.innerText || '';
      let doc = rawCode;
      if (!doc.includes('<!DOCTYPE') && !doc.includes('<html')) {
        doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;padding:16px;background:#111;color:#fff;font-family:sans-serif;}</style></head><body><script>${rawCode}<\/script></body></html>`;
      }
      iframe.srcdoc = doc;
    } else {
      sandboxWrap.style.display = 'none';
      btn.classList.remove('active');
    }
  },

  reloadSandbox(btn) {
    const wrap = btn.closest('.code-block-wrap');
    if (!wrap) return;
    const iframe = wrap.querySelector('.ai-sandbox-frame');
    const rawCode = wrap.querySelector('code')?.innerText || '';
    if (iframe) {
      let doc = rawCode;
      if (!doc.includes('<!DOCTYPE') && !doc.includes('<html')) {
        doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;padding:16px;background:#111;color:#fff;font-family:sans-serif;}</style></head><body><script>${rawCode}<\/script></body></html>`;
      }
      iframe.srcdoc = doc;
    }
  },

  openSandboxNewWindow(btn) {
    const wrap = btn.closest('.code-block-wrap');
    if (!wrap) return;
    const rawCode = wrap.querySelector('code')?.innerText || '';
    let doc = rawCode;
    if (!doc.includes('<!DOCTYPE') && !doc.includes('<html')) {
      doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;padding:16px;background:#111;color:#fff;font-family:sans-serif;}</style></head><body><script>${rawCode}<\/script></body></html>`;
    }
    const blob = new Blob([doc], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  },

  async downloadZip(btn) {
    const wrap = btn.closest('.code-block-wrap');
    if (!wrap) return;
    const rawCode = wrap.querySelector('code')?.innerText || '';

    if (typeof JSZip === 'undefined') {
      alert('JSZip library is loading. Please try again in a second.');
      return;
    }

    try {
      const zip = new JSZip();
      let htmlContent = rawCode;
      if (!htmlContent.includes('<!DOCTYPE') && !htmlContent.includes('<html')) {
        htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Async AI App</title>
  <style>
    body { margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; }
  </style>
</head>
<body>
  <div id="app"></div>
  <script>
${rawCode}
  <\/script>
</body>
</html>`;
      }

      zip.file('index.html', htmlContent);
      zip.file('README.md', '# Generated by Async AI\n\nRun this app by opening `index.html` in any web browser.');

      const content = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(content);
      a.download = `async-app-${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      const origText = btn.innerHTML;
      btn.innerHTML = `<span style="color:#4ade80;">Downloaded!</span>`;
      setTimeout(() => { btn.innerHTML = origText; }, 2000);
    } catch (e) {
      alert('Error creating ZIP: ' + e.message);
    }
  },

  copyCodeBlock(btn) {
    const wrap = btn.closest('.code-block-wrap');
    if (!wrap) return;
    const code = wrap.querySelector('code')?.innerText || '';
    navigator.clipboard.writeText(code).then(() => {
      const orig = btn.innerHTML;
      btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#4ade80" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg> <span style="color: #4ade80;">Copied</span>`;
      setTimeout(() => {
        btn.innerHTML = orig;
      }, 2000);
    });
  },

  copyMessage(btn) {
    const bubble = btn.closest('.ai-bubble');
    if (!bubble) return;
    const content = bubble.querySelector('.ai-bubble-content')?.innerText || '';
    navigator.clipboard.writeText(content).then(() => {
      const orig = btn.innerHTML;
      btn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4ade80" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
      setTimeout(() => { btn.innerHTML = orig; }, 1800);
    });
  },

  escape(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
};

window.aiPage = aiPage;
