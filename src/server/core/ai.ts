import { settings } from '@devvit/web/server';
import { context } from '@devvit/web/server';
import { loadRawLlmSettings } from './store';

export type AiRuntimeConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
  configured: boolean;
  provider: 'gemini' | 'openai';
};

type GeminiTextResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
};

type OpenAiTextResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

export function isGeminiBaseUrl(baseUrl: string): boolean {
  return baseUrl.includes('generativelanguage.googleapis.com');
}

async function readSetting(name: string): Promise<string | undefined> {
  try {
    return await settings.get<string>(name);
  } catch {
    return undefined;
  }
}

export async function readAiConfig(): Promise<AiRuntimeConfig> {
  const subredditName = context.subredditName || 'AIHackathons';
  const stored = await loadRawLlmSettings(subredditName);
  const configuredBaseUrl =
    stored?.baseUrl ??
    (await readSetting('openaiBaseUrl')) ??
    process.env.OPENAI_BASE_URL ??
    process.env.OPENAI_COMPAT_BASE_URL ??
    (process.env.GEMINI_API_KEY
      ? 'https://generativelanguage.googleapis.com/v1beta'
      : 'https://api.openai.com/v1');
  const provider = isGeminiBaseUrl(configuredBaseUrl) ? 'gemini' : 'openai';
  const configuredApiKey = stored?.apiKey ?? (await readSetting('openaiApiKey'));
  const apiKey =
    configuredApiKey ??
    (provider === 'gemini'
      ? (process.env.GEMINI_API_KEY ??
        process.env.OPENAI_API_KEY ??
        process.env.MINIMAX_API_KEY ??
        '')
      : (process.env.OPENAI_API_KEY ??
        process.env.MINIMAX_API_KEY ??
        process.env.GEMINI_API_KEY ??
        ''));
  const model =
    stored?.modelName ??
    (await readSetting('llmModelName')) ??
    process.env.LLM_MODEL_NAME ??
    process.env.OPENAI_COMPAT_MODEL ??
    process.env.GEMINI_MODEL ??
    (provider === 'gemini' ? 'gemini-flash-latest' : 'gpt-4o-mini');

  return {
    apiKey,
    baseUrl: configuredBaseUrl.replace(/\/$/, ''),
    model,
    configured: Boolean(apiKey),
    provider,
  };
}

function extractJsonString(content: string): string {
  const trimmed = content.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return trimmed;
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    return fenceMatch[1].trim();
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return trimmed;
}

export function parseJsonResponse<T>(content: string): T | null {
  try {
    return JSON.parse(extractJsonString(content)) as T;
  } catch {
    return null;
  }
}

async function completeWithGemini(options: {
  config: AiRuntimeConfig;
  prompt: string;
  system: string;
  mode: 'json' | 'text';
  temperature?: number;
}): Promise<string> {
  const response = await fetch(
    `${options.config.baseUrl}/models/${options.config.model.replace(/^models\//, '')}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': options.config.apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `${options.system}\n\n${options.prompt}`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: options.temperature ?? 0.15,
          ...(options.mode === 'json'
            ? { responseMimeType: 'application/json' }
            : {}),
        },
      }),
    }
  );

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Gemini request failed with ${response.status}: ${body.slice(0, 200)}`);
  }

  const json = (await response.json()) as GeminiTextResponse;
  const text = json.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('Gemini returned no content.');
  }

  return text;
}

async function completeWithOpenAi(options: {
  config: AiRuntimeConfig;
  prompt: string;
  system: string;
  mode: 'json' | 'text';
  temperature?: number;
}): Promise<string> {
  const response = await fetch(`${options.config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: options.config.model,
      temperature: options.temperature ?? 0.15,
      ...(options.mode === 'json'
        ? { response_format: { type: 'json_object' } }
        : {}),
      messages: [
        { role: 'system', content: options.system },
        { role: 'user', content: options.prompt },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`OpenAI-compatible request failed with ${response.status}: ${body.slice(0, 200)}`);
  }

  const json = (await response.json()) as OpenAiTextResponse;
  const text = json.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error('OpenAI-compatible provider returned no content.');
  }
  return text;
}

export async function completeAiText(options: {
  prompt: string;
  system: string;
  mode?: 'json' | 'text';
  temperature?: number;
}): Promise<{ text: string; config: AiRuntimeConfig }> {
  const config = await readAiConfig();

  if (!config.configured) {
    throw new Error('AI provider is not configured.');
  }

  const text =
    config.provider === 'gemini'
      ? await completeWithGemini({
          config,
          prompt: options.prompt,
          system: options.system,
          mode: options.mode ?? 'text',
          temperature: options.temperature,
        })
      : await completeWithOpenAi({
          config,
          prompt: options.prompt,
          system: options.system,
          mode: options.mode ?? 'text',
          temperature: options.temperature,
        });

  return { text, config };
}
