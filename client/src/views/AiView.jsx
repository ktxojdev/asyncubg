import { useEffect, useRef, useState } from 'react';
import {
  Brain, Check, ChevronUp, Copy, Cpu, ExternalLink, FileText, Globe,
  Layers, MessageSquare, Monitor, PanelLeft, Plug, Plus, Send, Sparkles,
  Trash2, Wrench, X
} from 'lucide-react';
import { api, apiUrl, getAuthToken } from '../lib/api';
import { useApp } from '../context/AppContext';

const DEFAULT_OPENROUTER_MODELS = [
  { id: 'google/gemma-4-26b-a4b-it:free', provider: 'openrouter', providerLabel: 'OpenRouter', name: 'Gemma 4 26B', desc: 'Fast everyday chat model' },
  { id: 'google/gemma-4-31b-it:free', provider: 'openrouter', providerLabel: 'OpenRouter', name: 'Gemma 4 31B', desc: 'Strong writing and coding' },
  { id: 'nvidia/nemotron-3.5-lightning:free', provider: 'openrouter', providerLabel: 'OpenRouter', name: 'Nemotron 3.5 Lightning', desc: 'Quick instant replies' },
  { id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', provider: 'openrouter', providerLabel: 'OpenRouter', name: 'Nemotron 3 Nano', desc: 'Step-by-step logical reasoning' },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', provider: 'openrouter', providerLabel: 'OpenRouter', name: 'Nemotron 3 Ultra 550B', desc: 'Massive open flagship model' },
  { id: 'baidu/ernie-5.5-flash-preview:free', provider: 'openrouter', providerLabel: 'OpenRouter', name: 'ERNIE 5.5 Flash', desc: 'Balanced speed and clarity' },
  { id: 'navy:gpt-4o', provider: 'navy', providerLabel: 'NavyAI · 8/day', name: 'ChatGPT 4o', desc: 'Flagship all-around OpenAI model' },
  { id: 'navy:claude-sonnet-4', provider: 'navy', providerLabel: 'NavyAI · 8/day', name: 'Claude Sonnet', desc: 'Top writing and coding' },
  { id: 'navy:deepseek-r1', provider: 'navy', providerLabel: 'NavyAI · 8/day', name: 'DeepSeek R1', desc: 'Deep multi-step reasoning' }
];

const STARTERS = [
  'Explain quantum computing clearly in 3 steps',
  'Write a clean Python script to sort files by date',
  'Help me outline a study guide for AP US History',
  'Compare TCP vs UDP in a crisp Markdown table'
];

const THINK_STOPS = [
  { id: 'low', label: 'Low', sub: 'Quick reasoning' },
  { id: 'medium', label: 'Medium', sub: 'Balanced reasoning' },
  { id: 'high', label: 'High', sub: 'Deep reasoning', note: 'Uses limits faster', high: true }
];

function splitThought(raw) {
  const s = String(raw || '');
  const firstOpen = s.search(/<think>/i);
  if (firstOpen < 0) {
    return {
      thought: '',
      thinkingOpen: false,
      text: s.replace(/<\/?think>/gi, '').trim()
    };
  }
  const lower = s.toLowerCase();
  const lastClose = lower.lastIndexOf('</think>');
  if (lastClose > firstOpen) {
    const thought = s
      .slice(firstOpen + 7, lastClose)
      .replace(/<\/?think>/gi, '')
      .trim();
    const before = s.slice(0, firstOpen);
    const after = s.slice(lastClose + 8);
    const text = `${before}\n${after}`.replace(/<\/?think>/gi, '').trim();
    return { thought, thinkingOpen: false, text };
  }
  return {
    thought: s.slice(firstOpen + 7).replace(/<\/?think>/gi, '').trim(),
    thinkingOpen: true,
    text: s.slice(0, firstOpen).replace(/<\/?think>/gi, '').trim()
  };
}

function extractToolCall(raw) {
  const s = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const cands = [];
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) cands.push(fence[1].trim());
  const first = s.indexOf('{');
  const last = s.lastIndexOf('}');
  if (first >= 0 && last > first) cands.push(s.slice(first, last + 1));
  for (const c of cands) {
    try {
      const o = JSON.parse(c);
      if (o && typeof o.tool === 'string' && o.tool.trim()) {
        return { tool: o.tool.trim(), args: o.args && typeof o.args === 'object' ? o.args : {} };
      }
    } catch {}
  }
  return null;
}

function renderInlineMarkdown(text) {
  const tokens = String(text || '').split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g);
  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={i}
          style={{
            background: 'rgba(255,255,255,0.08)',
            border: '1px solid var(--line)',
            borderRadius: 6,
            padding: '1px 5px',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: '0.88em'
          }}
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return <strong key={i} style={{ color: 'var(--ink)', fontWeight: 600 }}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return <em key={i}>{tok.slice(1, -1)}</em>;
    }
    return tok;
  });
}

function MarkdownProse({ text }) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }
    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} style={{ border: 0, borderTop: '1px solid var(--line)', margin: '10px 0' }} />);
      i += 1;
      continue;
    }
    const hMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const size = level === 1 ? 17 : level === 2 ? 15 : 14;
      blocks.push(
        <div key={`h-${i}`} style={{ fontSize: size, fontWeight: 700, color: 'var(--ink)', margin: '10px 0 4px', lineHeight: 1.35 }}>
          {renderInlineMarkdown(hMatch[2])}
        </div>
      );
      i += 1;
      continue;
    }
    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      const start = i;
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${start}`} style={{ margin: '6px 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {items.map((item, j) => (
            <li key={j} style={{ lineHeight: 1.5 }}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
      continue;
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      const start = i;
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${start}`} style={{ margin: '6px 0', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {items.map((item, j) => (
            <li key={j} style={{ lineHeight: 1.5 }}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>
      );
      continue;
    }
    const paraLines = [];
    const start = i;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^#{1,3}\s+/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^---+$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={`p-${start}`} style={{ margin: '5px 0', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
        {renderInlineMarkdown(paraLines.join('\n'))}
      </p>
    );
  }
  return <>{blocks}</>;
}

function FormattedMessage({ content, onCopy }) {
  const parts = String(content || '').split(/(```[\s\S]*?```)/g);
  return (
    <div>
      {parts.map((part, idx) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const inner = part.slice(3, -3);
          const nl = inner.indexOf('\n');
          const lang = nl >= 0 ? inner.slice(0, nl).trim() || 'code' : 'code';
          const code = nl >= 0 ? inner.slice(nl + 1) : inner;
          return (
            <div key={idx} className="ai-code">
              <div className="ai-code__hd">
                <span>{lang}</span>
                <button type="button" onClick={() => onCopy(code)} style={{ color: '#fff', fontSize: 11.5 }}>
                  Copy
                </button>
              </div>
              <pre><code>{code}</code></pre>
            </div>
          );
        }
        if (!part.trim()) return null;
        return <MarkdownProse key={idx} text={part} />;
      })}
    </div>
  );
}

export default function AiView() {
  const { showToast, navigate } = useApp();
  const fileInputRef = useRef(null);
  const composerBarRef = useRef(null);

  const [chats, setChats] = useState(() => {
    try { return JSON.parse(localStorage.getItem('async_ai_chats_v2') || '[]'); } catch { return []; }
  });
  const [activeChatId, setActiveChatId] = useState(null);
  const [sideOpen, setSideOpen] = useState(true);
  const [mode, setMode] = useState('chat');

  const [models, setModels] = useState(DEFAULT_OPENROUTER_MODELS);
  const [selectedModelId, setSelectedModelId] = useState(DEFAULT_OPENROUTER_MODELS[0].id);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);

  const [usage, setUsage] = useState(null);
  const [thinkIdx, setThinkIdx] = useState(0);
  const [thinkPopOpen, setThinkPopOpen] = useState(false);

  const [attachments, setAttachments] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  // Work Agent State
  const [workTab, setWorkTab] = useState('steps');
  const [workSteps, setWorkSteps] = useState([]);
  const [workSources, setWorkSources] = useState([]);
  const [workArtifacts, setWorkArtifacts] = useState([]);
  const [vmMode, setVmMode] = useState('reader');
  const [vmRawUrl, setVmRawUrl] = useState('');
  const [vmProxiedUrl, setVmProxiedUrl] = useState('');
  const [vmSnapshot, setVmSnapshot] = useState(null);

  // MCP State
  const [mcpUrl, setMcpUrl] = useState(() => localStorage.getItem('async_mcp_url') || '');
  const [mcpAuth, setMcpAuth] = useState(() => localStorage.getItem('async_mcp_auth') || '');
  const [mcpSessionId, setMcpSessionId] = useState(() => localStorage.getItem('async_mcp_sid') || '');
  const [mcpTools, setMcpTools] = useState([]);
  const [mcpBusy, setMcpBusy] = useState(false);
  const [mcpStatus, setMcpStatus] = useState('');
  const [mcpTestTool, setMcpTestTool] = useState('');
  const [mcpTestArgs, setMcpTestArgs] = useState('{}');
  const [mcpTestResult, setMcpTestResult] = useState('');
  const [mcpTestBusy, setMcpTestBusy] = useState(false);

  useEffect(() => {
    try { localStorage.setItem('async_ai_chats_v2', JSON.stringify(chats.slice(0, 30))); } catch {}
  }, [chats]);

  const refreshUsage = () => {
    api('/api/ai/usage').then(u => setUsage(u)).catch(() => {});
  };

  useEffect(() => {
    api('/api/ai/models')
      .then(d => {
        if (Array.isArray(d?.selectableModels) && d.selectableModels.length > 0) {
          setModels(d.selectableModels);
          setSelectedModelId(prev => (d.selectableModels.some(m => m.id === prev) ? prev : (d.default || d.selectableModels[0].id)));
        }
      })
      .catch(() => {});
    refreshUsage();
  }, []);

  useEffect(() => {
    const onDocDown = (e) => {
      if (composerBarRef.current && !composerBarRef.current.contains(e.target)) {
        setModelMenuOpen(false);
        setThinkPopOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  const currentChat = chats.find(c => c.id === activeChatId) || null;
  const messages = currentChat?.messages || [];
  const activeModel = models.find(m => m.id === selectedModelId) || models[0];
  const activeThink = THINK_STOPS[thinkIdx] || THINK_STOPS[0];
  const thinkFrac = thinkIdx / 2;

  const openUrlInWorkBrowser = async (targetUrl, opts = {}) => {
    const s = String(targetUrl || '').trim();
    if (!s) return;
    const normalized = /^https?:\/\//i.test(s) ? s : 'https://' + s;
    setVmRawUrl(normalized);
    setVmProxiedUrl(normalized);
    if (opts.switchTab !== false) setWorkTab('vm');
    setVmSnapshot({ loading: true, url: normalized, title: normalized, status: null, text: '', error: '' });
    try {
      const d = await api('/api/ai/scrape', { method: 'POST', body: { url: normalized } });
      setVmSnapshot({
        loading: false,
        url: d?.url || normalized,
        title: d?.title || normalized,
        status: d?.status || 200,
        text: d?.text || '',
        error: ''
      });
    } catch (err) {
      setVmSnapshot({
        loading: false,
        url: normalized,
        title: normalized,
        status: null,
        text: '',
        error: err.message || 'Could not load reader view'
      });
    }
  };

  const connectMcp = async (e) => {
    e?.preventDefault?.();
    if (!mcpUrl.trim()) return;
    setMcpBusy(true);
    setMcpStatus('');
    try {
      const res = await api('/api/mcp/tools', {
        method: 'POST',
        body: { serverUrl: mcpUrl.trim(), authHeader: mcpAuth.trim() }
      });
      const tools = Array.isArray(res.tools) ? res.tools : [];
      const sid = String(res.sessionId || '');
      setMcpTools(tools);
      setMcpSessionId(sid);
      setMcpStatus(`Connected · ${tools.length} tool${tools.length === 1 ? '' : 's'} ready`);
      try {
        localStorage.setItem('async_mcp_url', mcpUrl.trim());
        localStorage.setItem('async_mcp_auth', mcpAuth.trim());
        if (sid) localStorage.setItem('async_mcp_sid', sid);
        else localStorage.removeItem('async_mcp_sid');
      } catch {}
      showToast(`MCP connected (${tools.length} tools)`);
    } catch (err) {
      setMcpTools([]);
      setMcpSessionId('');
      setMcpStatus(`Failed: ${err.message}`);
      showToast(err.message);
    } finally {
      setMcpBusy(false);
    }
  };

  const disconnectMcp = () => {
    setMcpTools([]);
    setMcpSessionId('');
    setMcpStatus('');
    setMcpTestTool('');
    setMcpTestResult('');
    try { localStorage.removeItem('async_mcp_sid'); } catch {}
    showToast('MCP disconnected');
  };

  const runMcpTestTool = async (toolName) => {
    if (!mcpUrl.trim() || !toolName) return;
    let parsedArgs = {};
    try {
      parsedArgs = mcpTestArgs.trim() ? JSON.parse(mcpTestArgs) : {};
    } catch {
      setMcpTestResult('Invalid JSON arguments');
      return;
    }
    setMcpTestBusy(true);
    setMcpTestResult('');
    try {
      const res = await api('/api/mcp/call', {
        method: 'POST',
        body: {
          serverUrl: mcpUrl.trim(),
          authHeader: mcpAuth.trim(),
          sessionId: mcpSessionId,
          name: toolName,
          arguments: parsedArgs
        }
      });
      if (res?.sessionId) {
        setMcpSessionId(res.sessionId);
        try { localStorage.setItem('async_mcp_sid', res.sessionId); } catch {}
      }
      setMcpTestResult(typeof res.result === 'string' ? res.result : JSON.stringify(res.result, null, 2));
    } catch (err) {
      setMcpTestResult(`Error: ${err.message}`);
    } finally {
      setMcpTestBusy(false);
    }
  };

  const startNewChat = () => {
    setActiveChatId(null);
    setInput('');
    setAttachments([]);
  };

  const deleteChat = (id) => {
    setChats(prev => prev.filter(c => c.id !== id));
    if (activeChatId === id) setActiveChatId(null);
  };

  const handleFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const added = [];
    for (const f of files.slice(0, 4)) {
      if (f.type.startsWith('image/')) {
        const url = await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result || ''));
          r.readAsDataURL(f);
        });
        added.push({ name: f.name, type: f.type, url });
      } else {
        const text = await f.text().catch(() => '');
        added.push({ name: f.name, type: f.type || 'text/plain', text: text.slice(0, 24000) });
      }
    }
    setAttachments(prev => [...prev, ...added].slice(0, 4));
    e.target.value = '';
  };

  const updateAssistantMsg = (chatId, msgId, content) => {
    setChats(prev =>
      prev.map(c =>
        c.id === chatId
          ? { ...c, messages: c.messages.map(m => (m.id === msgId ? { ...m, content } : m)) }
          : c
      )
    );
  };

  const executeWorkTool = async (call, collectedSources, collectedArtifacts) => {
    const t0 = Date.now();
    let status = 'done';
    let title = call.tool;
    let outputStr = '';
    try {
      if (call.tool === 'web_search') {
        const q = String(call.args?.query || '').trim();
        title = `Search: ${q}`;
        const d = await api(`/api/ai/search?q=${encodeURIComponent(q)}`);
        const hits = d?.results || [];
        for (const h of hits) {
          if (h.url && !collectedSources.some(s => s.url === h.url)) {
            collectedSources.push(h);
          }
        }
        outputStr = JSON.stringify(hits, null, 2);
      } else if (call.tool === 'web_scrape') {
        const targetUrl = String(call.args?.url || '').trim();
        title = `Scrape: ${targetUrl}`;
        const d = await api('/api/ai/scrape', { method: 'POST', body: { url: targetUrl } });
        if (d?.url && !collectedSources.some(s => s.url === d.url)) {
          collectedSources.push({ title: d.title || d.url, url: d.url, snippet: (d.text || '').slice(0, 180) });
        }
        outputStr = JSON.stringify(d, null, 2);
      } else if (call.tool === 'vm_open') {
        const targetUrl = String(call.args?.url || '').trim();
        title = `Open in Browser: ${targetUrl}`;
        await openUrlInWorkBrowser(targetUrl);
        outputStr = JSON.stringify({ opened: targetUrl });
      } else if (call.tool === 'create_artifact') {
        const artTitle = String(call.args?.title || 'Artifact');
        title = `Artifact: ${artTitle}`;
        collectedArtifacts.push({
          title: artTitle,
          language: String(call.args?.language || 'markdown'),
          content: String(call.args?.content || '')
        });
        outputStr = JSON.stringify({ saved: artTitle });
      } else if (call.tool === 'mcp_call') {
        const name = String(call.args?.name || '');
        title = `MCP: ${name}`;
        if (!mcpUrl.trim()) throw new Error('No MCP server connected. Open the MCP tab to connect one.');
        const d = await api('/api/mcp/call', {
          method: 'POST',
          body: {
            serverUrl: mcpUrl.trim(),
            authHeader: mcpAuth.trim(),
            sessionId: mcpSessionId,
            name,
            arguments: call.args?.arguments || {}
          }
        });
        if (d?.sessionId) {
          setMcpSessionId(d.sessionId);
          try { localStorage.setItem('async_mcp_sid', d.sessionId); } catch {}
        }
        outputStr = typeof d.result === 'string' ? d.result : JSON.stringify(d.result, null, 2);
      } else {
        status = 'error';
        outputStr = `Unknown tool: ${call.tool}`;
      }
    } catch (err) {
      status = 'error';
      outputStr = err.message;
    }
    return {
      step: {
        id: `step_${Date.now()}_${Math.random()}`,
        tool: call.tool,
        title,
        status,
        durationMs: Date.now() - t0,
        input: call.args || {},
        output: outputStr.slice(0, 2400)
      },
      outputStr
    };
  };

  const callOpenRouterStream = async (apiMsgs, modelId, thinkLevel, attList, onDelta) => {
    const tok = getAuthToken();
    const res = await fetch(apiUrl('/api/ai/chat'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(tok ? { Authorization: `Bearer ${tok}` } : {})
      },
      body: JSON.stringify({
        messages: apiMsgs,
        model: modelId,
        thinking: thinkLevel !== 'off',
        thinkingLevel: thinkLevel,
        attachments: attList,
        stream: true
      })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `AI error HTTP ${res.status}`);
    }
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('text/event-stream')) {
      const d = await res.json();
      const txt = d.content || '';
      if (onDelta) onDelta(txt, d.modelLabel);
      return txt;
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let acc = '';
    let label = '';
    let buf = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const raw = line.slice(6).trim();
        if (!raw || raw === '[DONE]') continue;
        try {
          const j = JSON.parse(raw);
          if (j.modelLabel) label = j.modelLabel;
          if (j.delta) {
            acc += j.delta;
            if (onDelta) onDelta(acc, label);
          }
        } catch {}
      }
    }
    return acc;
  };

  const sendMessage = async (textOverride) => {
    const prompt = String(textOverride ?? input).trim();
    if ((!prompt && attachments.length === 0) || sending) return;
    const sentAttachments = [...attachments];
    setInput('');
    setAttachments([]);
    setModelMenuOpen(false);
    setThinkPopOpen(false);

    let chatId = activeChatId;
    const displayPrompt = prompt || `Attached ${sentAttachments.map(a => a.name).join(', ')}`;
    const userMsg = {
      id: Date.now(),
      role: 'user',
      content: displayPrompt,
      attachments: sentAttachments.map(a => ({ name: a.name, type: a.type, url: a.url || '' }))
    };
    const aiMsgId = Date.now() + 1;
    const placeholderAi = { id: aiMsgId, role: 'assistant', content: '', model: activeModel.name };

    let nextHistory = [...messages, userMsg, placeholderAi];
    if (!chatId) {
      chatId = 'c_' + Date.now();
      setActiveChatId(chatId);
      setChats(prev => [{ id: chatId, title: displayPrompt.slice(0, 42), messages: nextHistory }, ...prev]);
    } else {
      setChats(prev => prev.map(c => (c.id === chatId ? { ...c, messages: nextHistory } : c)));
    }

    setSending(true);
    try {
      const apiMsgs = [...messages, userMsg].map(m => ({ role: m.role, content: m.content }));
      if (mode === 'work') {
        const stepsAcc = [];
        const sourcesAcc = [];
        const artifactsAcc = [];
        const mcpDesc = mcpUrl.trim() && mcpTools.length
          ? `\nConnected MCP Server tools (call with {"tool":"mcp_call","args":{"name":"<tool>","arguments":{...}}}):\n` +
            mcpTools.slice(0, 15).map(t => {
              const schemaHint = t.inputSchema ? ` | schema: ${JSON.stringify(t.inputSchema).slice(0, 240)}` : '';
              return `- ${t.name}: ${t.description || 'No description'}${schemaHint}`;
            }).join('\n')
          : '';
        const workSys = {
          role: 'system',
          content: `You are Async Work Agent. You can call live tools by replying ONLY with a single JSON object {"tool":"...","args":{...}} (no extra prose outside JSON):
- web_search: {"query":"..."}
- web_scrape: {"url":"https://..."}
- vm_open: {"url":"https://..."} (opens the URL in the user's Browser/VM preview pane)
- create_artifact: {"title":"...","language":"markdown","content":"..."}
${mcpDesc}
Otherwise reply clearly in Markdown citing real observed results.`
        };
        const convo = [workSys, ...apiMsgs];
        let finalReply = '';

        for (let stepIdx = 0; stepIdx < 4; stepIdx++) {
          const out = await callOpenRouterStream(
            convo,
            selectedModelId,
            activeThink.id,
            stepIdx === 0 ? sentAttachments : [],
            (txt) => {
              const trimmed = txt.trim();
              if (!trimmed.startsWith('{') && !trimmed.startsWith('```json')) {
                updateAssistantMsg(chatId, aiMsgId, txt);
              }
            }
          );
          const call = extractToolCall(out);
          if (!call) {
            finalReply = out;
            break;
          }
          const { step, outputStr } = await executeWorkTool(call, sourcesAcc, artifactsAcc);
          stepsAcc.push(step);
          setWorkSteps([...stepsAcc]);
          setWorkSources([...sourcesAcc]);
          setWorkArtifacts([...artifactsAcc]);
          convo.push({ role: 'assistant', content: out });
          convo.push({
            role: 'user',
            content: `[Tool Result ${call.tool}]\n${outputStr.slice(0, 4500)}\n\nContinue with another tool JSON if needed, or write your final Markdown answer now.`
          });
        }

        if (!finalReply) {
          finalReply = await callOpenRouterStream(
            [...convo, { role: 'user', content: 'Write your final Markdown answer now without calling tools.' }],
            selectedModelId,
            activeThink.id,
            [],
            (txt) => updateAssistantMsg(chatId, aiMsgId, txt)
          );
        }
        updateAssistantMsg(chatId, aiMsgId, finalReply || 'Done.');
      } else {
        const finalText = await callOpenRouterStream(
          apiMsgs,
          selectedModelId,
          activeThink.id,
          sentAttachments,
          (txt) => updateAssistantMsg(chatId, aiMsgId, txt)
        );
        updateAssistantMsg(chatId, aiMsgId, finalText || 'Done.');
      }
      refreshUsage();
    } catch (err) {
      updateAssistantMsg(chatId, aiMsgId, `Error: ${err.message}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="workspace view-wrap">
      <div className="ai-layout">
        {sideOpen && (
          <aside className="ai-side">
            <button type="button" className="btn btn--primary btn--sm btn--full" onClick={startNewChat}>
              <Plus size={14} /> New Chat
            </button>
            <div className="ai-chats">
              {chats.map(c => (
                <div
                  key={c.id}
                  className={`ai-chat-row${c.id === activeChatId ? ' on' : ''}`}
                  onClick={() => setActiveChatId(c.id)}
                >
                  <MessageSquare size={14} />
                  <span className="ai-chat-row__t">{c.title}</span>
                  <button
                    type="button"
                    className="ibtn"
                    style={{ width: 22, height: 22 }}
                    onClick={e => { e.stopPropagation(); deleteChat(c.id); }}
                    aria-label="Delete chat"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
            <div className="card" style={{ padding: 12, fontSize: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>Free Tier</strong>
                <span style={{ fontSize: 11, color: 'var(--ink3)' }}>{usage?.rateLimit || '20 req/min'}</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                  <span style={{ color: 'var(--ink2)' }}>Daily Limit</span>
                  <span style={{ fontWeight: 600, color: 'var(--brand)' }}>
                    {usage?.requests ? `${usage.requests.remaining}/${usage.requests.limit} left` : '50/50 left'}
                  </span>
                </div>
                <div style={{ height: 5, borderRadius: 999, background: 'var(--bg-hover)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${usage?.requests ? Math.min(100, Math.round((usage.requests.used / Math.max(1, usage.requests.limit)) * 100)) : 2}%`,
                      background: 'var(--brand)',
                      borderRadius: 999
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                  <span style={{ color: 'var(--ink2)' }}>5h Limit</span>
                  <span style={{ fontWeight: 600, color: 'var(--ink)' }}>
                    {Math.max(0, (usage?.window5h?.limit ?? 20) - (usage?.window5h?.used ?? 0))}/{usage?.window5h?.limit ?? 20} left
                  </span>
                </div>
                <div style={{ height: 5, borderRadius: 999, background: 'var(--bg-hover)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${usage?.window5h ? Math.min(100, Math.round((usage.window5h.used / Math.max(1, usage.window5h.limit)) * 100)) : 2}%`,
                      background: 'rgba(255, 255, 255, 0.45)',
                      borderRadius: 999
                    }}
                  />
                </div>
              </div>
            </div>
          </aside>
        )}

        <div className="ai-main">
          <div className="ai-top">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button type="button" className="ibtn" onClick={() => setSideOpen(s => !s)} aria-label="Toggle Sidebar">
                <PanelLeft size={16} />
              </button>
              <div className="seg">
                <button type="button" className={mode === 'chat' ? 'on' : ''} onClick={() => setMode('chat')}>Chat</button>
                <button type="button" className={mode === 'work' ? 'on' : ''} onClick={() => setMode('work')}>
                  <Layers size={13} aria-hidden="true" />
                  <span>Work</span>
                </button>
              </div>
            </div>

            {mode === 'work' && mcpTools.length > 0 && (
              <button type="button" className="badge" onClick={() => setWorkTab('mcp')}>
                <Plug size={11} style={{ marginRight: 4 }} />
                MCP: {mcpTools.length} tools
              </button>
            )}
          </div>

          <div className="ai-split">
            <>
            <div className="ai-col">
              <div className="ai-feed">
                {messages.length === 0 ? (
                  <div className="ai-welcome">
                    <Sparkles size={28} style={{ color: 'var(--brand)' }} strokeWidth={1.5} />
                    <h1 className="serif">How can I help you today?</h1>
                    <div className="ai-prompts">
                      {STARTERS.map(p => (
                        <button key={p} type="button" className="ai-prompt" onClick={() => sendMessage(p)}>
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map(m => {
                    const parsed = splitThought(m.content);
                    const isUser = m.role === 'user';
                    return (
                      <div key={m.id} className={`ai-msg ai-msg--${isUser ? 'user' : 'ai'}`}>
                        {!isUser && (
                          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink3)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            {m.model || 'OpenRouter'}
                          </span>
                        )}
                        {parsed.thought && (
                          <details className="ai-think" open={parsed.thinkingOpen || undefined}>
                            <summary>{parsed.thinkingOpen ? 'Thinking...' : 'Thought process'}</summary>
                            <div className="ai-think__body">{parsed.thought}</div>
                          </details>
                        )}
                        {(parsed.text || isUser || (m.attachments && m.attachments.length > 0)) && (
                          <div className="ai-msg__bubble">
                            {Array.isArray(m.attachments) && m.attachments.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                {m.attachments.map((att, idx) => (
                                  <span
                                    key={idx}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: 8, background: 'var(--card)', border: '1px solid var(--line-hi)', fontSize: 12 }}
                                  >
                                    {att.url ? (
                                      <img src={att.url} alt={att.name} style={{ width: 28, height: 28, borderRadius: 4, objectFit: 'cover' }} />
                                    ) : (
                                      <FileText size={13} style={{ color: 'var(--brand)' }} />
                                    )}
                                    <span>{att.name}</span>
                                  </span>
                                ))}
                              </div>
                            )}
                            <FormattedMessage
                              content={parsed.text}
                              onCopy={txt => { navigator.clipboard?.writeText(txt); showToast('Copied'); }}
                            />
                          </div>
                        )}
                        {m.content && (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn--sm"
                              style={{ height: 24, fontSize: 11.5, background: 'transparent', border: '1px solid transparent', color: 'var(--ink3)' }}
                              onClick={() => { navigator.clipboard?.writeText(m.content); showToast('Copied message'); }}
                            >
                              <Copy size={12} /> Copy
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                {sending && (
                  <div className="ai-thinking-indicator">
                    <span className="ai-thinking-dots"><span /><span /><span /></span>
                    <span>{mode === 'work' ? 'Running agent steps' : 'Thinking'}</span>
                  </div>
                )}
              </div>

              <div className="ai-composer-wrap" ref={composerBarRef}>
                {attachments.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {attachments.map((att, idx) => (
                      <span
                        key={idx}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: 8, background: 'var(--card)', border: '1px solid var(--line-hi)', fontSize: 12 }}
                      >
                        {att.url ? (
                          <img src={att.url} alt="" style={{ width: 20, height: 20, borderRadius: 4, objectFit: 'cover' }} />
                        ) : (
                          <FileText size={14} style={{ color: 'var(--brand)' }} />
                        )}
                        <span>{att.name}</span>
                        <button
                          type="button"
                          onClick={() => setAttachments(prev => prev.filter((_, i) => i !== idx))}
                          style={{ color: 'var(--ink3)', display: 'inline-flex' }}
                          aria-label="Remove attachment"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <form
                  className="ai-composer-box"
                  onSubmit={e => { e.preventDefault(); sendMessage(); }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,.txt,.md,.json,.js,.jsx,.ts,.tsx,.py,.css,.html,.csv"
                    style={{ display: 'none' }}
                    onChange={handleFilesSelected}
                  />
                  <textarea
                    rows={1}
                    placeholder={mode === 'work' ? 'Give the agent a task (search, scrape, MCP, VM)...' : 'Ask anything...'}
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        sendMessage();
                      }
                    }}
                  />

                  <div className="ai-composer-bar">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="ibtn"
                        style={{ width: 30, height: 30 }}
                        onClick={() => fileInputRef.current?.click()}
                        title="Upload images or files"
                        aria-label="Upload images or files"
                      >
                        <Plus size={16} />
                      </button>

                      <div style={{ position: 'relative' }}>
                        <button
                          type="button"
                          className="ai-ctl-btn"
                          onClick={() => { setModelMenuOpen(o => !o); setThinkPopOpen(false); }}
                        >
                          <Cpu size={13} style={{ color: 'var(--brand)' }} />
                          <span>{activeModel.name}</span>
                          <ChevronUp size={13} style={{ color: 'var(--ink3)' }} />
                        </button>

                        {modelMenuOpen && (
                          <div className="model-popover">
                            {(() => {
                              const groups = [];
                              const seenGroups = new Map();
                              for (const m of models) {
                                const lbl = m.providerLabel || 'Models';
                                if (!seenGroups.has(lbl)) {
                                  const arr = [];
                                  seenGroups.set(lbl, arr);
                                  groups.push([lbl, arr]);
                                }
                                seenGroups.get(lbl).push(m);
                              }
                              return groups.map(([groupLabel, items]) => (
                                <div key={groupLabel} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                  <div className="model-group-hd">{groupLabel}</div>
                                  {items.map(m => (
                                    <button
                                      key={m.id}
                                      type="button"
                                      className={`dd-item${selectedModelId === m.id ? ' on' : ''}`}
                                      style={{ alignItems: 'center', padding: '7px 10px' }}
                                      onClick={() => { setSelectedModelId(m.id); setModelMenuOpen(false); }}
                                    >
                                      <div style={{ textAlign: 'left', minWidth: 0, flex: 1 }}>
                                        <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.25 }}>{m.name}</div>
                                        {(m.desc || m.tag) && (
                                          <div style={{ fontSize: 11, color: 'var(--ink3)', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {m.desc || m.tag}
                                          </div>
                                        )}
                                      </div>
                                      {selectedModelId === m.id && <Check size={13} style={{ flexShrink: 0 }} />}
                                    </button>
                                  ))}
                                </div>
                              ));
                            })()}
                          </div>
                        )}
                      </div>

                      <div style={{ position: 'relative' }}>
                        <button
                          type="button"
                          className={`ai-ctl-btn on${activeThink.high ? ' is-high' : ''}`}
                          onClick={() => { setThinkPopOpen(o => !o); setModelMenuOpen(false); }}
                        >
                          <Brain size={13} />
                          <span>Thinking: {activeThink.label}</span>
                        </button>

                        {thinkPopOpen && (
                          <div className={`think-popover${activeThink.high ? ' is-high' : ''}`}>
                            <div className="think-popover__title">{activeThink.label}</div>
                            <div className="think-popover__sub">{activeThink.sub}</div>
                            <div className="think-slider">
                              <div
                                className="think-slider__fill"
                                style={{ width: `calc(30px + ${thinkFrac} * (100% - 30px))` }}
                              />
                              {[0, 1, 2].map(idx => (
                                <span
                                  key={idx}
                                  className={`think-slider__dot${idx <= thinkIdx ? ' on' : ''}`}
                                  style={{ left: `calc(15px + ${idx / 2} * (100% - 30px))` }}
                                />
                              ))}
                              <div
                                className="think-slider__thumb"
                                style={{ left: `calc(2px + ${thinkFrac} * (100% - 30px))` }}
                              />
                              <input
                                type="range"
                                min={0}
                                max={2}
                                step={1}
                                value={thinkIdx}
                                aria-label="Thinking level"
                                onChange={e => setThinkIdx(Number(e.target.value))}
                              />
                            </div>
                            {activeThink.note && (
                              <div className="think-popover__warn">{activeThink.note}</div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="btn btn--brand btn--sm"
                      disabled={sending || (!input.trim() && attachments.length === 0)}
                    >
                      <Send size={13} /> Send
                    </button>
                  </div>
                </form>
              </div>
            </div>

            {mode === 'work' && (
              <aside className="ai-work">
                <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <div className="seg">
                    <button type="button" className={workTab === 'steps' ? 'on' : ''} onClick={() => setWorkTab('steps')}>Steps</button>
                    <button type="button" className={workTab === 'vm' ? 'on' : ''} onClick={() => setWorkTab('vm')}>Browser / VM</button>
                    <button type="button" className={workTab === 'mcp' ? 'on' : ''} onClick={() => setWorkTab('mcp')}>MCP</button>
                  </div>
                </div>

                <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'auto', padding: 14, gap: 12 }}>
                  {workTab === 'steps' && (
                    <>
                      {sending && (
                        <div className="ai-thinking-indicator">
                          <span className="ai-thinking-dots"><span /><span /><span /></span>
                          <span>Executing tools...</span>
                        </div>
                      )}

                      {workSteps.length === 0 && !sending ? (
                        <div style={{ color: 'var(--ink2)', fontSize: 13, lineHeight: 1.55 }}>
                          Run any task in Work mode with <strong>Async Work Agent</strong>. Executes live <strong>web search</strong>, <strong>page scraping</strong>, <strong>Browser/VM preview</strong>, and connected <strong>MCP tools</strong>.
                        </div>
                      ) : (
                        workSteps.map(st => (
                          <div key={st.id} className="work-step">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                                <Wrench size={13} style={{ color: 'var(--brand)' }} />
                                <span>{st.title || st.tool}</span>
                              </span>
                              <span className="badge" style={{ color: st.status === 'error' ? 'var(--danger)' : 'var(--ok)' }}>
                                {st.status} · {st.durationMs}ms
                              </span>
                            </div>
                            <details>
                              <summary style={{ fontSize: 11.5, color: 'var(--ink3)', cursor: 'pointer', marginTop: 4 }}>Inspect input &amp; output</summary>
                              <pre style={{ margin: '6px 0 0', padding: 8, borderRadius: 6, background: '#141414', fontSize: 11, color: 'var(--ink2)', overflow: 'auto', maxHeight: 160, whiteSpace: 'pre-wrap' }}>
                                {JSON.stringify(st.input, null, 2)}{'\n\n'}{st.output}
                              </pre>
                            </details>
                          </div>
                        ))
                      )}

                      {workSources.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <strong style={{ fontSize: 12, color: 'var(--ink2)' }}>Sources ({workSources.length})</strong>
                          {workSources.map((src, i) => (
                            <div key={i} className="work-step" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{src.title}</div>
                                <div style={{ fontSize: 11, color: 'var(--ink3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{src.url}</div>
                              </div>
                              <button type="button" className="btn btn--sm" onClick={() => { setWorkTab('vm'); openUrlInWorkBrowser(src.url); }}>
                                <ExternalLink size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {workArtifacts.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <strong style={{ fontSize: 12, color: 'var(--ink2)' }}>Artifacts ({workArtifacts.length})</strong>
                          {workArtifacts.map((art, i) => (
                            <div key={i} className="work-step">
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                <strong style={{ fontSize: 12.5 }}>{art.title}</strong>
                                <button type="button" className="btn btn--sm" onClick={() => { navigator.clipboard?.writeText(art.content); showToast('Artifact copied'); }}>
                                  <Copy size={12} /> Copy
                                </button>
                              </div>
                              <pre style={{ margin: 0, padding: 8, borderRadius: 6, background: '#141414', fontSize: 11.5, color: 'var(--ink2)', overflow: 'auto', maxHeight: 180, whiteSpace: 'pre-wrap' }}>
                                {art.content}
                              </pre>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  {workTab === 'vm' && (
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 320 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                        <div className="seg">
                          <button type="button" className={vmMode === 'reader' ? 'on' : ''} onClick={() => setVmMode('reader')}>
                            <FileText size={12} /> Reader
                          </button>
                          <button type="button" className={vmMode === 'embed' ? 'on' : ''} onClick={() => setVmMode('embed')}>
                            <Globe size={12} /> Embed
                          </button>
                          <button type="button" className={vmMode === 'vm' ? 'on' : ''} onClick={() => setVmMode('vm')}>
                            <Monitor size={12} /> Firefox VM
                          </button>
                        </div>
                        {vmProxiedUrl && (
                          <a
                            href={vmProxiedUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn--sm"
                            style={{ height: 28, fontSize: 11.5 }}
                          >
                            <ExternalLink size={12} /> Open
                          </a>
                        )}
                      </div>

                      {vmMode !== 'vm' && (
                        <form style={{ display: 'flex', gap: 6 }} onSubmit={e => { e.preventDefault(); openUrlInWorkBrowser(vmRawUrl, { switchTab: false }); }}>
                          <input
                            className="input"
                            style={{ height: 34, fontSize: 12.5 }}
                            placeholder="https://example.com"
                            value={vmRawUrl}
                            onChange={e => setVmRawUrl(e.target.value)}
                          />
                          <button type="submit" className="btn btn--brand btn--sm" style={{ height: 34 }}>Go</button>
                        </form>
                      )}

                      {vmMode === 'vm' ? (
                        <iframe
                          src={apiUrl('/firefox-vm/index.html')}
                          title="Async Firefox VM"
                          style={{ flex: 1, minHeight: 320, width: '100%', borderRadius: 10, border: '1px solid var(--line)', background: '#000' }}
                          allowFullScreen
                          allow="autoplay; fullscreen; clipboard-read; clipboard-write"
                        />
                      ) : vmMode === 'embed' ? (
                        vmProxiedUrl ? (
                          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minHeight: 280 }}>
                            <iframe
                              key={`vmxo-${vmProxiedUrl}`}
                              ref={el => { if (el) el.credentialless = true; }}
                              credentialless=""
                              src={vmProxiedUrl}
                              title="Agent Preview"
                              style={{ flex: 1, minHeight: 260, width: '100%', borderRadius: 10, border: '1px solid var(--line)', background: '#000' }}
                              allowFullScreen
                              allow="autoplay; fullscreen"
                            />
                            <div style={{ fontSize: 11, color: 'var(--ink3)' }}>
                              If a site refuses to embed (X-Frame-Options), switch to <strong>Reader</strong> or <strong>Firefox VM</strong>.
                            </div>
                          </div>
                        ) : (
                          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, border: '1px dashed var(--line-hi)', color: 'var(--ink3)', fontSize: 12.5, padding: 16, textAlign: 'center' }}>
                            Enter a URL above or let the agent open one here.
                          </div>
                        )
                      ) : vmSnapshot?.loading ? (
                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, border: '1px solid var(--line)', color: 'var(--ink2)', fontSize: 13 }}>
                          Loading readable page view...
                        </div>
                      ) : vmSnapshot?.error ? (
                        <div className="work-step" style={{ fontSize: 12.5, color: 'var(--danger)' }}>
                          Failed to load {vmSnapshot.url}: {vmSnapshot.error}
                        </div>
                      ) : vmSnapshot?.url ? (
                        <div className="work-step" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, overflow: 'auto' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <strong style={{ fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{vmSnapshot.title}</strong>
                            {vmSnapshot.status && <span className="badge">{vmSnapshot.status}</span>}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{vmSnapshot.url}</div>
                          <div style={{ fontSize: 12.5, color: 'var(--ink2)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                            {vmSnapshot.text || 'No readable text extracted from this page.'}
                          </div>
                        </div>
                      ) : (
                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, border: '1px dashed var(--line-hi)', color: 'var(--ink3)', fontSize: 12.5, padding: 16, textAlign: 'center' }}>
                          Enter a URL above to view it in Reader mode, or switch to <strong>Firefox VM</strong> for a full browser.
                        </div>
                      )}
                    </div>
                  )}

                  {workTab === 'mcp' && (
                    <form style={{ display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={connectMcp}>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 4 }}>MCP Server Endpoint</label>
                        <input
                          className="input"
                          placeholder="https://your-mcp-server.example.com/mcp"
                          value={mcpUrl}
                          onChange={e => setMcpUrl(e.target.value)}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--ink2)', marginBottom: 4 }}>Authorization Header (Optional)</label>
                        <input
                          className="input"
                          placeholder="Bearer token..."
                          value={mcpAuth}
                          onChange={e => setMcpAuth(e.target.value)}
                        />
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button type="submit" className="btn btn--brand btn--sm" disabled={mcpBusy} style={{ flex: 1 }}>
                          <Plug size={13} /> {mcpBusy ? 'Connecting...' : 'Connect & Discover Tools'}
                        </button>
                        {mcpTools.length > 0 && (
                          <button type="button" className="btn btn--sm" onClick={disconnectMcp}>
                            Disconnect
                          </button>
                        )}
                      </div>
                      {mcpStatus && <div style={{ fontSize: 12, color: mcpTools.length ? 'var(--ok)' : 'var(--danger)' }}>{mcpStatus}</div>}
                      {mcpSessionId && <div style={{ fontSize: 11, color: 'var(--ink3)' }}>Session: {mcpSessionId.slice(0, 18)}{mcpSessionId.length > 18 ? '…' : ''}</div>}
                      {mcpTools.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {mcpTools.map((t, i) => {
                            const testing = mcpTestTool === t.name;
                            return (
                              <div key={i} className="work-step" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                  <strong style={{ fontSize: 12.5 }}>{t.name}</strong>
                                  <button
                                    type="button"
                                    className="btn btn--sm"
                                    style={{ height: 24, fontSize: 11, padding: '0 9px' }}
                                    onClick={() => {
                                      setMcpTestTool(testing ? '' : t.name);
                                      setMcpTestResult('');
                                    }}
                                  >
                                    {testing ? 'Close' : 'Test'}
                                  </button>
                                </div>
                                {t.description && <div style={{ fontSize: 11.5, color: 'var(--ink3)' }}>{t.description}</div>}
                                {testing && (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 2 }}>
                                    <textarea
                                      className="textarea"
                                      style={{ minHeight: 58, fontSize: 11.5, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', padding: '8px 10px', borderRadius: 8 }}
                                      value={mcpTestArgs}
                                      onChange={e => setMcpTestArgs(e.target.value)}
                                      placeholder='{"query": "hello"}'
                                    />
                                    <button
                                      type="button"
                                      className="btn btn--brand btn--sm"
                                      disabled={mcpTestBusy}
                                      onClick={() => runMcpTestTool(t.name)}
                                    >
                                      {mcpTestBusy ? 'Running...' : `Run ${t.name}`}
                                    </button>
                                    {mcpTestResult && (
                                      <pre style={{ margin: 0, padding: 8, borderRadius: 6, background: '#141414', fontSize: 11, color: 'var(--ink2)', overflow: 'auto', maxHeight: 160, whiteSpace: 'pre-wrap' }}>
                                        {mcpTestResult}
                                      </pre>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </form>
                  )}
                </div>
              </aside>
            )}
            </>
          </div>
        </div>
      </div>
    </div>
  );
}
