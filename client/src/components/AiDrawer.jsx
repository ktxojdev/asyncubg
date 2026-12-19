import { useRef, useState } from 'react';
import { Brain, Check, ChevronUp, Cpu, FileText, Maximize2, Plus, Send, Sparkles, X } from 'lucide-react';
import { generateWebLlm, WEBLLM_MODELS } from '../lib/webllm';
import { useApp } from '../context/AppContext';

const THINK_LEVELS = [
  { id: 'off', label: 'Off' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' }
];

function stripOpenThink(raw) {
  const s = String(raw || '');
  return s.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export default function AiDrawer() {
  const { aiDrawerOpen, setAiDrawerOpen, navigate } = useApp();
  const fileRef = useRef(null);
  const [selectedModelId, setSelectedModelId] = useState(WEBLLM_MODELS[0].id);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [thinkIdx, setThinkIdx] = useState(0);
  const [messages, setMessages] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadStatus, setLoadStatus] = useState(null);

  if (!aiDrawerOpen) return null;

  const activeModel = WEBLLM_MODELS.find(m => m.id === selectedModelId) || WEBLLM_MODELS[0];
  const activeThink = THINK_LEVELS[thinkIdx] || THINK_LEVELS[0];

  const onFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    const added = [];
    for (const f of files.slice(0, 3)) {
      if (f.type.startsWith('image/')) {
        const url = await new Promise(res => {
          const r = new FileReader();
          r.onload = () => res(String(r.result || ''));
          r.readAsDataURL(f);
        });
        added.push({ name: f.name, type: f.type, url });
      } else {
        const text = await f.text().catch(() => '');
        added.push({ name: f.name, type: f.type || 'text/plain', text: text.slice(0, 16000) });
      }
    }
    setAttachments(prev => [...prev, ...added].slice(0, 3));
    e.target.value = '';
  };

  const send = async (e) => {
    e.preventDefault();
    const prompt = input.trim();
    if ((!prompt && !attachments.length) || sending) return;
    const atts = [...attachments];
    setInput('');
    setAttachments([]);
    setModelMenuOpen(false);

    const userMsg = {
      id: Date.now(),
      role: 'user',
      content: prompt || `Attached ${atts.map(a => a.name).join(', ')}`,
      attachments: atts.map(a => ({ name: a.name, type: a.type, url: a.url || '' }))
    };
    const aiId = Date.now() + 1;
    const next = [...messages, userMsg, { id: aiId, role: 'assistant', content: '' }];
    setMessages(next);
    setSending(true);
    try {
      const apiMsgs = [...messages, userMsg].map(m => ({ role: m.role, content: m.content }));
      const finalOut = await generateWebLlm({
        modelId: selectedModelId,
        messages: apiMsgs,
        thinkingLevel: activeThink.id,
        attachments: atts,
        onProgress: (p) => setLoadStatus(p),
        onDelta: (txt) => {
          setLoadStatus(null);
          setMessages(prev => prev.map(m => (m.id === aiId ? { ...m, content: txt } : m)));
        }
      });
      setLoadStatus(null);
      setMessages(prev => prev.map(m => (m.id === aiId ? { ...m, content: finalOut || 'Done.' } : m)));
    } catch (err) {
      setLoadStatus(null);
      setMessages(prev => prev.map(m => (m.id === aiId ? { ...m, content: `Error: ${err.message}` } : m)));
    } finally {
      setSending(false);
    }
  };

  return (
    <aside className="ai-drawer" aria-label="Quick AI Assistant">
      <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={16} style={{ color: 'var(--brand)' }} />
          <strong style={{ fontSize: 14 }}>Async AI</strong>
          <span className="badge" style={{ color: 'var(--brand)' }}>Unlimited</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="ibtn"
            title="Open Full AI View"
            onClick={() => { setAiDrawerOpen(false); navigate('ai'); }}
          >
            <Maximize2 size={14} />
          </button>
          <button type="button" className="ibtn" title="Close" onClick={() => setAiDrawerOpen(false)}>
            <X size={15} />
          </button>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {messages.length === 0 ? (
          <div style={{ margin: 'auto 0', textAlign: 'center', color: 'var(--ink2)', fontSize: 13 }}>
            Local WebLLM ready. Ask anything without limits.
          </div>
        ) : (
          messages.map(m => {
            const displayTxt = m.role === 'user' ? m.content : stripOpenThink(m.content);
            if (m.role !== 'user' && !displayTxt && !sending) return null;
            return (
              <div
                key={m.id}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: m.role === 'user' ? '85%' : '100%',
                  padding: m.role === 'user' ? '8px 12px' : '2px 0',
                  borderRadius: 10,
                  background: m.role === 'user' ? 'var(--composer)' : 'transparent',
                  border: m.role === 'user' ? '1px solid var(--line)' : 'none',
                  fontSize: 13.5,
                  lineHeight: 1.55,
                  whiteSpace: 'pre-wrap'
                }}
              >
                {Array.isArray(m.attachments) && m.attachments.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                    {m.attachments.map((att, idx) => (
                      <span
                        key={idx}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 7px', borderRadius: 6, background: 'var(--card)', border: '1px solid var(--line-hi)', fontSize: 11.5 }}
                      >
                        {att.url ? (
                          <img src={att.url} alt={att.name} style={{ width: 22, height: 22, borderRadius: 4, objectFit: 'cover' }} />
                        ) : (
                          <FileText size={12} style={{ color: 'var(--brand)' }} />
                        )}
                        <span>{att.name}</span>
                      </span>
                    ))}
                  </div>
                )}
                {displayTxt}
              </div>
            );
          })
        )}
        {sending && (
          <div className="ai-thinking-indicator">
            <span className="ai-thinking-dots"><span /><span /><span /></span>
            <span>{loadStatus ? `Loading model (${loadStatus.progress}%)` : 'Thinking'}</span>
          </div>
        )}
      </div>

      <div style={{ padding: 12, borderTop: '1px solid var(--line)' }}>
        {attachments.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {attachments.map((att, i) => (
              <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 7px', borderRadius: 6, background: 'var(--card-hi)', fontSize: 11.5 }}>
                <FileText size={12} /> {att.name}
                <button type="button" onClick={() => setAttachments(p => p.filter((_, idx) => idx !== i))}><X size={11} /></button>
              </span>
            ))}
          </div>
        )}
        <form className="ai-composer-box" style={{ padding: '8px 10px' }} onSubmit={send}>
          <input ref={fileRef} type="file" multiple accept="image/*,.txt,.md,.json,.js,.py,.csv" style={{ display: 'none' }} onChange={onFiles} />
          <input
            type="text"
            style={{ width: '100%', fontSize: 13.5, padding: '4px 2px', background: 'transparent', border: 0, outline: 0, color: 'var(--ink)' }}
            placeholder="Ask anything..."
            value={input}
            onChange={e => setInput(e.target.value)}
          />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, position: 'relative' }}>
              <button type="button" className="ibtn" style={{ width: 26, height: 26 }} onClick={() => fileRef.current?.click()} title="Upload file/image">
                <Plus size={14} />
              </button>
              <button type="button" className="ai-ctl-btn" style={{ height: 26, fontSize: 11.5 }} onClick={() => setModelMenuOpen(o => !o)}>
                <Cpu size={12} style={{ color: 'var(--brand)' }} />
                <span>{activeModel.name}</span>
                <ChevronUp size={11} />
              </button>
              {modelMenuOpen && (
                <div className="model-popover" style={{ left: 0, width: 230 }}>
                  {WEBLLM_MODELS.map(m => (
                    <button
                      key={m.id}
                      type="button"
                      className={`dd-item${selectedModelId === m.id ? ' on' : ''}`}
                      onClick={() => { setSelectedModelId(m.id); setModelMenuOpen(false); }}
                    >
                      <span>{m.name}</span>
                      {selectedModelId === m.id && <Check size={12} />}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className={`ai-ctl-btn${activeThink.id !== 'off' ? ' on' : ''}`}
                style={{ height: 26, fontSize: 11.5 }}
                onClick={() => setThinkIdx(i => (i + 1) % THINK_LEVELS.length)}
                title="Cycle thinking level"
              >
                <Brain size={12} />
                <span>{activeThink.label}</span>
              </button>
            </div>
            <button type="submit" className="btn btn--brand btn--sm" style={{ height: 26 }} disabled={sending || (!input.trim() && !attachments.length)}>
              <Send size={12} />
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
}
