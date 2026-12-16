export const WEBLLM_MODELS = [
  { id: 'Qwen3-1.7B-q4f16_1-MLC', name: 'Qwen 3 1.7B', tag: 'Fast' },
  { id: 'Qwen3-4B-q4f16_1-MLC', name: 'Qwen 3 4B', tag: 'Balanced' },
  { id: 'DeepSeek-R1-Distill-Qwen-1.5B-q4f16_1-MLC', name: 'DeepSeek R1 1.5B', tag: 'Reasoning' },
  { id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC', name: 'Llama 3.2 3B', tag: 'General' },
  { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', name: 'Llama 3.2 1B', tag: 'Ultra Fast' },
  { id: 'SmolLM2-1.7B-Instruct-q4f16_1-MLC', name: 'SmolLM2 1.7B', tag: 'Light' }
];

let cachedEngine = null;
let cachedModelId = '';
let loadPromise = null;
let f16Supported = null;

async function resolveActualModelId(modelId) {
  if (f16Supported === null) {
    try {
      if (!navigator.gpu) throw new Error('WebGPU is not enabled in this browser.');
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) throw new Error('No WebGPU GPU adapter found.');
      f16Supported = adapter.features.has('shader-f16');
    } catch {
      f16Supported = true;
    }
  }
  if (!f16Supported && modelId.includes('q4f16_1')) {
    return modelId.replace('q4f16_1', 'q4f32_1');
  }
  return modelId;
}

export async function ensureWebLlmEngine(modelId, onProgress) {
  if (!navigator.gpu) {
    throw new Error('WebGPU is required to run local WebLLM models. Enable WebGPU or use Chrome/Edge 113+.');
  }
  const actualId = await resolveActualModelId(modelId);
  if (cachedEngine && cachedModelId === actualId) {
    return cachedEngine;
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = (async () => {
    const webllm = await import('@mlc-ai/web-llm');
    if (cachedEngine && typeof cachedEngine.unload === 'function') {
      try { await cachedEngine.unload(); } catch {}
      cachedEngine = null;
      cachedModelId = '';
    }
    const engine = await webllm.CreateMLCEngine(actualId, {
      initProgressCallback: (report) => {
        if (typeof onProgress === 'function') {
          onProgress({
            progress: Math.round((report?.progress || 0) * 100),
            text: report?.text || 'Loading model...'
          });
        }
      }
    });
    cachedEngine = engine;
    cachedModelId = actualId;
    return engine;
  })().finally(() => {
    loadPromise = null;
  });

  return loadPromise;
}

export async function generateWebLlm({
  modelId,
  messages,
  thinkingLevel = 'off',
  attachments = [],
  onProgress,
  onDelta
}) {
  const engine = await ensureWebLlmEngine(modelId, onProgress);

  const built = [];
  const baseSys = 'You are a helpful local AI assistant running in WebLLM. Answer clearly using Markdown when helpful.';
  const thinkPrompt = thinkingLevel === 'high'
    ? 'Think carefully step-by-step from multiple angles inside <think>...</think> tags before giving your final answer.'
    : thinkingLevel === 'medium'
    ? 'Think step-by-step inside <think>...</think> tags, then write your clear final answer after </think>.'
    : thinkingLevel === 'low'
    ? 'Briefly reason in 2-3 short lines inside <think>...</think> tags, then give your direct final answer.'
    : (modelId.startsWith('Qwen3') ? '/no_think' : 'Respond concisely and directly without <think> tags.');

  built.push({ role: 'system', content: `${baseSys}\n${thinkPrompt}` });

  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role === 'system') {
      built.push({ role: 'system', content: m.content });
      continue;
    }
    let content = typeof m.content === 'string' ? m.content : '';
    if (i === messages.length - 1 && m.role === 'user' && Array.isArray(attachments) && attachments.length > 0) {
      const attNotes = attachments.map(a =>
        a.text ? `\n\n[Attached File: ${a.name}]\n${a.text.slice(0, 8000)}` : `\n\n[Attached: ${a.name}]`
      ).join('');
      content = `${content}${attNotes}`;
    }
    built.push({ role: m.role, content });
  }

  const stream = await engine.chat.completions.create({
    messages: built,
    temperature: thinkingLevel === 'off' ? 0.6 : 0.7,
    max_tokens: 1536,
    stream: true
  });

  let full = '';
  for await (const chunk of stream) {
    const delta = chunk?.choices?.[0]?.delta?.content || '';
    if (delta) {
      full += delta;
      if (typeof onDelta === 'function') onDelta(full);
    }
  }

  if (thinkingLevel === 'off') {
    const cleaned = full.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    return cleaned || full.trim();
  }
  return full.trim();
}
