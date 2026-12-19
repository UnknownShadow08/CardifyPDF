export interface FlashcardAiResponse {
  status: 'ok' | 'partial_no_answer' | 'failed';
  question: string;
  answer: string;
  modelUsed?: string;
  fallbackReason?: string;
  error?: string;
}

const OPENROUTER_KEY_STORAGE = 'folio_openrouter_api_key';
const OPENROUTER_MODEL_STORAGE = 'folio_openrouter_model';

export const DEFAULT_OPENROUTER_MODEL = 'auto-byok-chain';

export interface ByokModelSpec {
  id: string;
  providerLabel: 'Cloudflare' | 'Groq' | 'Gemini Studio';
  providerOrder: string[];
  supportsVision: boolean;
}

/**
 * Ordered BYOK priority chain:
 * 1. Cloudflare Workers AI (vision models first, then text)
 * 2. Groq (gpt-oss-120b -> gpt-oss-20b -> gpt-oss-safeguard-20b)
 * 3. Google Gemini API Studio (3.8 -> 3.7 -> 3.6 -> 3.5 -> 3 preview -> Gemma 4 -> Flash Lite)
 */
export const BYOK_MODEL_CHAIN: readonly ByokModelSpec[] = [
  // 1. Cloudflare
  {
    id: 'google/gemma-4-26b-a4b-it',
    providerLabel: 'Cloudflare',
    providerOrder: ['Cloudflare'],
    supportsVision: true,
  },
  {
    id: 'mistralai/mistral-small-3.1-24b-instruct',
    providerLabel: 'Cloudflare',
    providerOrder: ['Cloudflare'],
    supportsVision: true,
  },
  {
    id: 'qwen/qwen3.8-27b',
    providerLabel: 'Cloudflare',
    providerOrder: ['Cloudflare'],
    supportsVision: false,
  },
  {
    id: 'z-ai/glm-4.7-flash',
    providerLabel: 'Cloudflare',
    providerOrder: ['Cloudflare'],
    supportsVision: false,
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct',
    providerLabel: 'Cloudflare',
    providerOrder: ['Cloudflare'],
    supportsVision: false,
  },

  // 2. Groq
  {
    id: 'openai/gpt-oss-120b',
    providerLabel: 'Groq',
    providerOrder: ['Groq'],
    supportsVision: false,
  },
  {
    id: 'openai/gpt-oss-20b',
    providerLabel: 'Groq',
    providerOrder: ['Groq'],
    supportsVision: false,
  },
  {
    id: 'openai/gpt-oss-safeguard-20b',
    providerLabel: 'Groq',
    providerOrder: ['Groq'],
    supportsVision: false,
  },

  // 3. Google Gemini API Studio
  {
    id: 'google/gemini-3.8-flash',
    providerLabel: 'Gemini Studio',
    providerOrder: ['Google AI Studio', 'Google'],
    supportsVision: true,
  },
  {
    id: 'google/gemini-3.7-flash',
    providerLabel: 'Gemini Studio',
    providerOrder: ['Google AI Studio', 'Google'],
    supportsVision: true,
  },
  {
    id: 'google/gemini-3.6-flash',
    providerLabel: 'Gemini Studio',
    providerOrder: ['Google AI Studio', 'Google'],
    supportsVision: true,
  },
  {
    id: 'google/gemini-3.5-flash',
    providerLabel: 'Gemini Studio',
    providerOrder: ['Google AI Studio', 'Google'],
    supportsVision: true,
  },
  {
    id: 'google/gemini-3-flash-preview',
    providerLabel: 'Gemini Studio',
    providerOrder: ['Google AI Studio', 'Google'],
    supportsVision: true,
  },
  {
    id: 'google/gemma-4-26b-a4b-it:free',
    providerLabel: 'Gemini Studio',
    providerOrder: ['Google AI Studio', 'Google'],
    supportsVision: true,
  },
  {
    id: 'google/gemma-4-31b-it:free',
    providerLabel: 'Gemini Studio',
    providerOrder: ['Google AI Studio', 'Google'],
    supportsVision: true,
  },
  {
    id: 'google/gemini-3.1-flash-lite-preview',
    providerLabel: 'Gemini Studio',
    providerOrder: ['Google AI Studio', 'Google'],
    supportsVision: true,
  },
  {
    id: 'google/gemini-2.5-flash-lite',
    providerLabel: 'Gemini Studio',
    providerOrder: ['Google AI Studio', 'Google'],
    supportsVision: true,
  },
] as const;

export const OPENROUTER_PRESET_MODELS = [
  'auto-byok-chain',
  'google/gemma-4-26b-a4b-it',
  'openai/gpt-oss-120b',
  'google/gemini-3.8-flash',
  'openrouter/free',
] as const;

export function getSavedOpenRouterApiKey(): string {
  try {
    return localStorage.getItem(OPENROUTER_KEY_STORAGE)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveOpenRouterApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(OPENROUTER_KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(OPENROUTER_KEY_STORAGE);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSavedOpenRouterModel(): string {
  try {
    return localStorage.getItem(OPENROUTER_MODEL_STORAGE)?.trim() || DEFAULT_OPENROUTER_MODEL;
  } catch {
    return DEFAULT_OPENROUTER_MODEL;
  }
}

export function saveOpenRouterModel(model: string): void {
  try {
    const trimmed = model.trim();
    if (trimmed) {
      localStorage.setItem(OPENROUTER_MODEL_STORAGE, trimmed);
    } else {
      localStorage.removeItem(OPENROUTER_MODEL_STORAGE);
    }
  } catch {
    // Ignore
  }
}

const FIXED_FLASHCARD_PROMPT = [
  'You are an expert study flashcard creator for Physics, Chemistry, and Mathematics.',
  'Convert the provided PDF excerpt (image and/or extracted text) into a single high-yield flashcard JSON object with keys "question" and "answer".',
  'Rules:',
  '1. "question": Rewrite the key concept, formula, law, reaction, or problem into a clear, direct flashcard question. Do NOT give away the answer inside the question.',
  '2. "answer": If the provided content contains the answer, formula, definition, or final result, write a concise 1-liner or 1-word flashcard answer. If NO answer is present in the provided content, return "" (empty string) for "answer".',
  '3. Use clean LaTeX wrapped in $...$ (inline) or $$...$$ (display) for equations, fractions (\\frac{...}{...}), subscripts, superscripts, and scientific symbols.',
  '4. Ignore any faint diagonal background watermarks.',
  '5. Output ONLY valid JSON matching {"question": "...", "answer": "..."}.',
].join('\n');

async function blobToDataUrl(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:image/png;base64,${btoa(binary)}`;
}

export function parseFlashcardAiJson(rawText: string): { question: string; answer: string } | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const question = typeof parsed.question === 'string' ? parsed.question.trim() : '';
    const answer = typeof parsed.answer === 'string' ? parsed.answer.trim() : '';
    if (!question) return null;
    return { question, answer };
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      const parsed = JSON.parse(match[0]) as Record<string, unknown>;
      const question = typeof parsed.question === 'string' ? parsed.question.trim() : '';
      const answer = typeof parsed.answer === 'string' ? parsed.answer.trim() : '';
      if (!question) return null;
      return { question, answer };
    } catch {
      return null;
    }
  }
}

async function callOpenRouter(
  model: string,
  apiKey: string,
  content: string | Array<Record<string, unknown>>,
  providerOrder?: string[]
): Promise<{ ok: true; text: string } | { ok: false; status: number; message: string }> {
  const body: Record<string, unknown> = {
    model,
    temperature: 0.2,
    max_tokens: 512,
    messages: [
      { role: 'system', content: FIXED_FLASHCARD_PROMPT },
      { role: 'user', content },
    ],
  };

  if (providerOrder && providerOrder.length > 0) {
    body.provider = {
      order: providerOrder,
      allow_fallbacks: true,
    };
  }

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'X-Title': 'CardifyPDF Flash-Vault',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let errMsg = `HTTP ${response.status}`;
    try {
      const errJson = (await response.json()) as {
        error?: { message?: string };
      };
      if (errJson.error?.message) {
        errMsg = errJson.error.message;
      }
    } catch {
      // Ignore
    }
    return { ok: false, status: response.status, message: errMsg };
  }

  const json = (await response.json()) as {
    choices?: Array<{
      message?: { content?: string };
    }>;
  };

  const text = json.choices?.[0]?.message?.content ?? '';
  return { ok: true, text };
}

export async function testOpenRouterApiKey(
  apiKey: string,
  model: string
): Promise<{ ok: boolean; model?: string; error?: string }> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { ok: false, error: 'Please enter an OpenRouter API key.' };
  }

  const chosen = model.trim();
  const candidates: ByokModelSpec[] =
    chosen && chosen !== 'auto-byok-chain'
      ? [
          {
            id: chosen,
            providerLabel: 'Cloudflare',
            providerOrder: [],
            supportsVision: true,
          },
          ...BYOK_MODEL_CHAIN.slice(0, 3),
        ]
      : [...BYOK_MODEL_CHAIN];

  let lastErr = 'No model responded.';
  for (const spec of candidates) {
    try {
      const res = await callOpenRouter(spec.id, trimmedKey, 'Reply with {"question":"OK","answer":"OK"}', spec.providerOrder);
      if (res.ok) {
        return { ok: true, model: `${spec.providerLabel}: ${spec.id}` };
      }
      lastErr = `${spec.id}: ${res.message}`;
      if (res.status === 401 || res.status === 403) {
        return { ok: false, error: res.message };
      }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error',
      };
    }
  }

  return { ok: false, error: lastErr };
}

export async function generateFlashcardFromCapture(params: {
  apiKey: string;
  model?: string;
  ocrText?: string;
  imageBlob?: Blob;
}): Promise<FlashcardAiResponse> {
  const apiKey = params.apiKey.trim();
  if (!apiKey) {
    return {
      status: 'failed',
      question: '',
      answer: '',
      error: 'No OpenRouter API key configured (click Key icon in FLASH-VAULT).',
    };
  }

  const preferred = params.model?.trim() || getSavedOpenRouterModel();
  const chain: ByokModelSpec[] =
    preferred && preferred !== 'auto-byok-chain'
      ? [
          {
            id: preferred,
            providerLabel: 'Cloudflare',
            providerOrder: [],
            supportsVision: true,
          },
          ...BYOK_MODEL_CHAIN.filter((m) => m.id !== preferred),
        ]
      : [...BYOK_MODEL_CHAIN];

  try {
    const hasOcrText = Boolean(params.ocrText && params.ocrText.trim().length > 0);
    const userText = hasOcrText
      ? `Extracted PDF text:\n${params.ocrText!.trim()}`
      : 'Convert the attached PDF image into a flashcard.';

    const imageDataUrl = params.imageBlob
      ? await blobToDataUrl(params.imageBlob)
      : null;

    const multimodalContent: Array<Record<string, unknown>> = [
      { type: 'text', text: userText },
      ...(imageDataUrl
        ? [{ type: 'image_url', image_url: { url: imageDataUrl } }]
        : []),
    ];

    const fallbackErrors: string[] = [];

    for (let i = 0; i < chain.length; i++) {
      const spec = chain[i]!;

      // Skip text-only models if we have NO OCR text (pure image crop with no text)
      if (!spec.supportsVision && !hasOcrText) {
        continue;
      }

      const payload =
        spec.supportsVision && imageDataUrl ? multimodalContent : userText;

      const result = await callOpenRouter(
        spec.id,
        apiKey,
        payload,
        spec.providerOrder
      );

      if (!result.ok) {
        fallbackErrors.push(`${spec.providerLabel} (${spec.id}): ${result.message}`);
        if (result.status === 401 || result.status === 403) {
          return {
            status: 'failed',
            question: '',
            answer: '',
            error: result.message,
          };
        }
        continue;
      }

      const parsed = parseFlashcardAiJson(result.text);
      if (!parsed) {
        fallbackErrors.push(`${spec.providerLabel} (${spec.id}): invalid JSON output`);
        continue;
      }

      const modelTag = `${spec.providerLabel} · ${spec.id}`;
      const fallbackReason =
        fallbackErrors.length > 0
          ? `Fallback to ${modelTag} after: ${fallbackErrors.join(' -> ')}`
          : undefined;

      if (!parsed.answer) {
        return {
          status: 'partial_no_answer',
          question: parsed.question,
          answer: '',
          modelUsed: modelTag,
          fallbackReason,
        };
      }

      return {
        status: 'ok',
        question: parsed.question,
        answer: parsed.answer,
        modelUsed: modelTag,
        fallbackReason,
      };
    }

    return {
      status: 'failed',
      question: '',
      answer: '',
      error: fallbackErrors.join(' | ') || 'All BYOK providers & models failed.',
    };
  } catch (err) {
    return {
      status: 'failed',
      question: '',
      answer: '',
      error: err instanceof Error ? err.message : 'Network error calling OpenRouter.',
    };
  }
}
