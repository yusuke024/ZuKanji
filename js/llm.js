/**
 * Minimal, zero-dependency BYOK Vision LLM adapter for ZuKanji.
 * Calls Google Gemini, OpenAI (GPT), Anthropic (Claude), or any OpenAI-compatible
 * endpoint directly from the browser using the user's own API key (stored locally).
 */

const STORAGE_KEY = 'zukanji_ai_config_v1';

export const PROVIDERS = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    tagline: 'Fast & generous free tier',
    defaultModel: 'gemini-2.5-flash',
    presets: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash-lite'],
    keyPlaceholder: 'AIza…',
    requiresKey: true,
    guide: {
      url: 'https://aistudio.google.com/apikey',
      urlLabel: 'Open Google AI Studio',
      steps: [
        'Sign in with your Google account in Google AI Studio (or Google Cloud Credentials).',
        'Click "Create API key" and copy the key starting with AIza…',
        'Paste it above. Tip: in GCP you can restrict the key to Generative Language API and this site.',
      ],
    },
  },
  openai: {
    id: 'openai',
    label: 'OpenAI (GPT)',
    shortLabel: 'OpenAI',
    tagline: 'GPT-4o & GPT-4.1 vision',
    defaultModel: 'gpt-4o-mini',
    presets: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
    keyPlaceholder: 'sk-…',
    requiresKey: true,
    guide: {
      url: 'https://platform.openai.com/api-keys',
      urlLabel: 'Open OpenAI API Keys',
      steps: [
        'Sign in to OpenAI Platform and ensure API billing credits are available.',
        'Click "Create new secret key" and copy the key starting with sk-…',
        'Paste it above, then pick a vision-capable model like gpt-4o-mini or gpt-4.1-mini.',
      ],
    },
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    shortLabel: 'Claude',
    tagline: 'Claude 4.5 vision OCR',
    defaultModel: 'claude-sonnet-4-5',
    presets: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-5', 'claude-3-5-sonnet-latest'],
    keyPlaceholder: 'sk-ant-…',
    requiresKey: true,
    guide: {
      url: 'https://console.anthropic.com/settings/keys',
      urlLabel: 'Open Anthropic Console',
      steps: [
        'Sign in to the Anthropic Console and open Settings → API Keys.',
        'Click "Create Key" and copy the key starting with sk-ant-…',
        'Paste it above. Direct browser requests are supported automatically.',
      ],
    },
  },
  custom: {
    id: 'custom',
    label: 'Custom / Local',
    shortLabel: 'Custom',
    tagline: 'OpenRouter, Groq, Ollama',
    defaultModel: 'google/gemini-2.5-flash',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    presets: ['google/gemini-2.5-flash', 'openai/gpt-4o-mini', 'anthropic/claude-sonnet-4.5'],
    keyPlaceholder: 'Paste key (or enable local no-key mode)',
    requiresKey: false,
    guide: {
      url: 'https://openrouter.ai/keys',
      urlLabel: 'Open OpenRouter Keys',
      steps: [
        'Enter any OpenAI-compatible Base URL (e.g. https://openrouter.ai/api/v1 or http://localhost:11434/v1).',
        'Paste your provider API key, or check "Local server without API key" for Ollama / LM Studio.',
        'Click "Fetch models" or select/type a vision model ID below.',
      ],
    },
  },
};

const EXTRACTION_SYSTEM_PROMPT =
  'You are a precise Japanese OCR assistant. Read every visible Japanese text element in the image (horizontal or vertical, printed or handwritten) and return strict JSON with no markdown or extra commentary.';

const EXTRACTION_USER_PROMPT =
  'Extract all Japanese kanji characters visible in this image in natural reading order. ' +
  'Return ONLY a JSON object in this exact shape: {"text":"full transcribed Japanese text","kanji":["漢","字"]}. ' +
  'Include only kanji characters in the "kanji" array (no kana, punctuation, or Latin letters), deduplicated in order of appearance. ' +
  'If no kanji are visible, return {"text":"","kanji":[]}.';

const HANDWRITING_SYSTEM_PROMPT =
  'You are a Japanese kanji handwriting recognition expert. Identify a single hand-drawn Japanese kanji from a sketch and return strict JSON with no markdown or extra commentary.';

const HANDWRITING_USER_PROMPT =
  'Identify the single hand-drawn Japanese kanji in this image. ' +
  'Return ONLY a JSON object in this exact shape: {"kanji":["最","似","候","補"]} ' +
  'listing up to 8 most likely Japanese kanji candidates ordered from most likely to least likely (include Jōyō kanji first when plausible). ' +
  'Include only single kanji characters in the "kanji" array.';

function createDefaultConfig() {
  return {
    provider: 'gemini',
    apiKeys: {
      gemini: '',
      openai: '',
      anthropic: '',
      custom: '',
    },
    models: {
      gemini: '',
      openai: '',
      anthropic: '',
      custom: '',
    },
    customBaseUrl: PROVIDERS.custom.defaultBaseUrl,
    customLocalNoKey: false,
  };
}

export function loadAiConfig() {
  const defaults = createDefaultConfig();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const provider = PROVIDERS[parsed.provider] ? parsed.provider : defaults.provider;
    const apiKeys = { ...defaults.apiKeys, ...(parsed.apiKeys || {}) };
    const customBaseUrl = typeof parsed.customBaseUrl === 'string' && parsed.customBaseUrl.trim()
      ? parsed.customBaseUrl.trim()
      : defaults.customBaseUrl;
    const customLocalNoKey = Boolean(parsed.customLocalNoKey);
    const rawModels = { ...defaults.models, ...(parsed.models || {}) };

    // Do not retain a preset/stale model for providers that have no credentials configured
    const models = {};
    for (const id of Object.keys(PROVIDERS)) {
      const hasKey = Boolean(String(apiKeys[id] || '').trim());
      const authed = id === 'custom'
        ? Boolean(customBaseUrl) && (hasKey || customLocalNoKey)
        : hasKey;
      models[id] = authed ? String(rawModels[id] || '').trim() : '';
    }

    return {
      provider,
      apiKeys,
      models,
      customBaseUrl,
      customLocalNoKey,
    };
  } catch {
    return defaults;
  }
}

export function saveAiConfig(config) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore private-mode storage quota failures
  }
}

export function clearAiConfig() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return createDefaultConfig();
}

export function clearAllApiKeys(config) {
  const next = {
    ...(config || createDefaultConfig()),
    apiKeys: {
      gemini: '',
      openai: '',
      anthropic: '',
      custom: '',
    },
    models: {
      gemini: '',
      openai: '',
      anthropic: '',
      custom: '',
    },
    customLocalNoKey: false,
  };
  saveAiConfig(next);
  return next;
}

export function getActiveProviderState(config) {
  const providerId = PROVIDERS[config?.provider] ? config.provider : 'gemini';
  const spec = PROVIDERS[providerId];
  const apiKey = (config?.apiKeys?.[providerId] || '').trim();
  const model = (config?.models?.[providerId] || '').trim();
  const baseUrl = (config?.customBaseUrl || PROVIDERS.custom.defaultBaseUrl).trim().replace(/\/+$/, '');
  const customLocalNoKey = Boolean(config?.customLocalNoKey);
  const hasAuth = providerId === 'custom'
    ? Boolean(baseUrl) && (Boolean(apiKey) || customLocalNoKey)
    : Boolean(apiKey);
  const isReady = Boolean(model) && hasAuth;
  const hasAnySavedKey = Object.values(config?.apiKeys || {}).some((k) => Boolean(String(k || '').trim())) || customLocalNoKey;
  return { providerId, spec, apiKey, model, baseUrl, customLocalNoKey, hasAuth, isReady, hasAnySavedKey };
}

export function isAiConfigured(config) {
  return getActiveProviderState(config).isReady;
}

/**
 * Pick a sensible vision-capable default model strictly from the live fetched list.
 */
export function pickDefaultFetchedModel(providerId, fetchedModels) {
  if (!Array.isArray(fetchedModels) || fetchedModels.length === 0) return '';
  const spec = PROVIDERS[providerId];
  const preferred = spec?.presets || [];

  // 1. Exact match against preferred vision models
  for (const pref of preferred) {
    if (fetchedModels.includes(pref)) return pref;
  }

  // 2. Prefix match (e.g. dated Claude/OpenAI snapshots or Gemini preview tags)
  for (const pref of preferred) {
    const match = fetchedModels.find((id) => id.startsWith(pref));
    if (match) return match;
  }

  // 3. Provider-specific vision heuristic
  if (providerId === 'gemini') {
    const flash = fetchedModels.find((id) => /^gemini-.*flash/i.test(id) && !/tts|audio|image-gen|embedding/i.test(id));
    if (flash) return flash;
    const gem = fetchedModels.find((id) => /^gemini-/i.test(id) && !/embedding/i.test(id));
    if (gem) return gem;
  } else if (providerId === 'openai') {
    const gpt = fetchedModels.find((id) => /^gpt-(4\.1|4o|5)/i.test(id));
    if (gpt) return gpt;
  } else if (providerId === 'anthropic') {
    const sonnet = fetchedModels.find((id) => /claude.*sonnet/i.test(id));
    if (sonnet) return sonnet;
  }

  return fetchedModels[0];
}

/**
 * Downscale and JPEG-compress an uploaded/pasted image in the browser so phone
 * camera photos stay crisp for kanji OCR while staying small (~150-300 KB).
 */
export async function prepareImageForVision(file, { maxDimension = 1600, quality = 0.86 } = {}) {
  if (!file || !(file instanceof Blob)) {
    throw new Error('Please choose a valid image file.');
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported or corrupted image format.'));
    el.src = dataUrl;
  });

  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  // Fill white behind transparent PNGs so dark strokes stay legible in JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const mimeType = 'image/jpeg';
  const outDataUrl = canvas.toDataURL(mimeType, quality);
  const commaIdx = outDataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? outDataUrl.slice(commaIdx + 1) : '';
  if (!base64) {
    throw new Error('Could not encode image for upload.');
  }

  return { base64, mimeType, dataUrl: outDataUrl, width, height };
}

/**
 * Extract unique Han/Kanji characters in reading order from a model's JSON or plain-text reply.
 */
export function parseKanjiResponse(rawText) {
  const raw = String(rawText || '').trim();
  let transcribedText = '';
  let candidateSource = raw;

  // Try parsing raw JSON or fenced ```json ... ``` block
  const candidates = [raw];
  const fenceMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    candidates.unshift(fenceMatch[1].trim());
  }
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(raw.slice(firstBrace, lastBrace + 1));
  }

  for (const cand of candidates) {
    try {
      const obj = JSON.parse(cand);
      if (obj && typeof obj === 'object') {
        if (typeof obj.text === 'string') {
          transcribedText = obj.text.trim();
        }
        const fromArr = Array.isArray(obj.kanji) ? obj.kanji.join('') : '';
        candidateSource = fromArr + (transcribedText ? `\n${transcribedText}` : '');
        break;
      }
    } catch {
      // Try next candidate
    }
  }

  const seen = new Set();
  const kanji = [];
  const matches = candidateSource.match(/\p{Script=Han}/gu) || [];
  for (const ch of matches) {
    // Skip iteration mark 々 when standalone or keep? Keep real Han characters, skip 々 (U+3005 is Script=Common anyway)
    if (!seen.has(ch)) {
      seen.add(ch);
      kanji.push(ch);
    }
  }

  return { kanji, text: transcribedText };
}

/**
 * Build provider-specific HTTP request URL, headers, and JSON body for vision extraction.
 */
export function buildProviderRequest(
  config,
  image,
  { systemPrompt = EXTRACTION_SYSTEM_PROMPT, userPrompt = EXTRACTION_USER_PROMPT } = {}
) {
  const { providerId, spec, apiKey, model, baseUrl } = getActiveProviderState(config);
  if (!model) {
    throw new Error(`Enter a model name for ${spec.label}.`);
  }
  if (spec.requiresKey && !apiKey) {
    throw new Error(`Enter your ${spec.label} API key in Model Settings.`);
  }

  if (providerId === 'gemini') {
    const encodedModel = encodeURIComponent(model.replace(/^models\//, ''));
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}:generateContent`,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: {
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [
              { text: userPrompt },
              {
                inlineData: {
                  mimeType: image.mimeType,
                  data: image.base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
        },
      },
    };
  }

  if (providerId === 'anthropic') {
    return {
      url: 'https://api.anthropic.com/v1/messages',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: {
        model,
        max_tokens: 1024,
        temperature: 0,
        system: systemPrompt,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: image.mimeType,
                  data: image.base64,
                },
              },
              {
                type: 'text',
                text: userPrompt,
              },
            ],
          },
        ],
      },
    };
  }

  // OpenAI or Custom OpenAI-compatible (OpenRouter, Groq, Ollama, LM Studio, etc.)
  const root = providerId === 'openai' ? 'https://api.openai.com/v1' : baseUrl;
  if (!root) {
    throw new Error('Enter a Base URL for your custom OpenAI-compatible provider.');
  }
  const headers = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  return {
    url: `${root}/chat/completions`,
    headers,
    body: {
      model,
      temperature: 0,
      max_tokens: 1024,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: userPrompt },
            {
              type: 'image_url',
              image_url: {
                url: `data:${image.mimeType};base64,${image.base64}`,
                detail: 'high',
              },
            },
          ],
        },
      ],
    },
  };
}

function extractResponseText(providerId, payload) {
  if (providerId === 'gemini') {
    const parts = payload?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      return parts.map((p) => p?.text || '').join('\n');
    }
    return '';
  }

  if (providerId === 'anthropic') {
    const content = payload?.content;
    if (Array.isArray(content)) {
      return content.filter((b) => b?.type === 'text').map((b) => b.text || '').join('\n');
    }
    return '';
  }

  // OpenAI / Custom OpenAI-compatible
  const msg = payload?.choices?.[0]?.message?.content;
  if (typeof msg === 'string') return msg;
  if (Array.isArray(msg)) {
    return msg.map((part) => (typeof part === 'string' ? part : part?.text || '')).join('\n');
  }
  return '';
}

function formatApiError(status, payload, providerLabel) {
  const detail =
    payload?.error?.message ||
    (typeof payload?.error === 'string' ? payload.error : '') ||
    payload?.message ||
    '';
  if (status === 401 || status === 403) {
    return detail || `${providerLabel} rejected the API key (HTTP ${status}).`;
  }
  if (status === 404) {
    return detail || `Model or endpoint not found on ${providerLabel} (HTTP 404).`;
  }
  if (status === 429) {
    return detail || `${providerLabel} rate limit or quota exceeded (HTTP 429).`;
  }
  return detail || `${providerLabel} request failed (HTTP ${status}).`;
}

async function runVisionKanjiRequest(config, image, { signal, systemPrompt, userPrompt } = {}) {
  const { providerId, spec } = getActiveProviderState(config);
  const req = buildProviderRequest(config, image, { systemPrompt, userPrompt });

  let resp;
  try {
    resp = await fetch(req.url, {
      method: 'POST',
      headers: req.headers,
      body: JSON.stringify(req.body),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new Error(
      `Could not reach ${spec.label}. Check your internet connection, Base URL, or CORS settings.`
    );
  }

  const payload = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(formatApiError(resp.status, payload, spec.label));
  }

  const rawText = extractResponseText(providerId, payload);
  return parseKanjiResponse(rawText);
}

export async function extractKanjiFromImage(config, image, { signal } = {}) {
  return runVisionKanjiRequest(config, image, {
    signal,
    systemPrompt: EXTRACTION_SYSTEM_PROMPT,
    userPrompt: EXTRACTION_USER_PROMPT,
  });
}

export async function recognizeHandwrittenKanji(config, image, { signal } = {}) {
  return runVisionKanjiRequest(config, image, {
    signal,
    systemPrompt: HANDWRITING_SYSTEM_PROMPT,
    userPrompt: HANDWRITING_USER_PROMPT,
  });
}

/**
 * Fetch available model IDs from the selected provider so users can pick any live model.
 */
export async function fetchProviderModels(config, { signal } = {}) {
  const { providerId, spec, apiKey, baseUrl } = getActiveProviderState(config);
  if (spec.requiresKey && !apiKey) {
    throw new Error(`Enter your ${spec.label} API key first to fetch models.`);
  }

  let url;
  const headers = {};

  if (providerId === 'gemini') {
    url = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100';
    headers['x-goog-api-key'] = apiKey;
  } else if (providerId === 'anthropic') {
    url = 'https://api.anthropic.com/v1/models?limit=100';
    headers['x-api-key'] = apiKey;
    headers['anthropic-version'] = '2023-06-01';
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
  } else {
    const root = providerId === 'openai' ? 'https://api.openai.com/v1' : baseUrl;
    if (!root) throw new Error('Enter a Base URL first.');
    url = `${root}/models`;
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  }

  let resp;
  try {
    resp = await fetch(url, { method: 'GET', headers, signal });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new Error(`Could not fetch models from ${spec.label}.`);
  }

  const payload = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(formatApiError(resp.status, payload, spec.label));
  }

  if (providerId === 'gemini') {
    const models = (payload?.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter(Boolean);
    return Array.from(new Set(models));
  }

  const list = Array.isArray(payload?.data) ? payload.data : [];
  const ids = list.map((m) => String(m?.id || '')).filter(Boolean);
  return Array.from(new Set(ids)).sort();
}
