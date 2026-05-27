import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  BootstrapResponse,
  GenerateAgentRequest,
  LlmSettingsResponse,
  RuntimeHealthResponse,
  RefineAgentRequest,
  RunTestRequest,
  RunTestResponse,
  SaveLlmSettingsRequest,
  UpsertAgentRequest,
} from '../../shared/api';
import { completeAiText, readAiConfig } from '../core/ai';
import { generateAgentFromPrompt, refineAgentFromPrompt } from '../core/agentBuilder';
import type { DiagnosticsResponse } from '../../shared/api';
import { loadTelemetry } from '../core/store';
import { runAgentFactory } from '../core/factory';
import { getStudioPostUrl } from '../core/post';
import {
  createAgentFromTemplate,
  createBlankAgent,
  clearAllAgents,
  clearAudit,
  deleteAgent,
  loadLlmSettings,
  loadAgents,
  loadAudit,
  pauseAllAgents,
  queueFromAudit,
  saveLlmSettings,
  templates,
  upsertAgent,
} from '../core/store';

export const api = new Hono();

function subredditName(): string {
  // When running locally in playtest, `context.subredditName` might be undefined, fallback to a safe default
  return context.subredditName || 'AIHackathons';
}

interface SubredditContext {
  name: string;
  description: string;
  rules: string;
}

async function getSubredditContext(): Promise<SubredditContext> {
  const name = subredditName();
  try {
    const sub = await reddit.getSubredditByName(name);
    const rulesList = await sub.getRules();
    return {
      name,
      description: sub.description || '',
      rules: rulesList.map(r => `- ${r.shortName}: ${r.description || ''}`).join('\n')
    };
  } catch (e) {
    // Fallback if API fails (e.g., unauthorized or mocked env)
    return { name, description: '', rules: '' };
  }
}

api.get('/bootstrap', async (c) => {
  const [agents, audit, username, aiConfig, studioPostUrl] = await Promise.all([
    loadAgents(subredditName()),
    loadAudit(subredditName()),
    reddit.getCurrentUsername(),
    readAiConfig(),
    getStudioPostUrl(subredditName()),
  ]);

  return c.json<BootstrapResponse>({
    subredditName: subredditName(),
    username: username ?? 'moderator',
    agents,
    templates: templates(),
    audit,
    queue: queueFromAudit(audit),
    aiConfigured: aiConfig.configured,
    modelName: aiConfig.model,
    aiProvider: aiConfig.provider,
    studioPostUrl,
  });
});

api.get('/settings/llm', async (c) => {
  const stored = await loadLlmSettings(subredditName());
  const aiConfig = await readAiConfig();
  return c.json<LlmSettingsResponse>({
    provider: stored?.provider ?? aiConfig.provider,
    baseUrl: stored?.baseUrl ?? aiConfig.baseUrl,
    modelName: stored?.modelName ?? aiConfig.model,
    apiKeyConfigured: stored?.apiKeyConfigured ?? aiConfig.configured,
  });
});

api.get('/settings/runtime-health', async (c) => {
  const aiConfig = await readAiConfig();
  const checkedAt = Date.now();

  if (!aiConfig.configured) {
    return c.json<RuntimeHealthResponse>({
      configured: false,
      provider: aiConfig.provider,
      modelName: aiConfig.model,
      baseUrl: aiConfig.baseUrl,
      ok: false,
      detail: 'No API key configured for the active provider.',
      checkedAt,
    });
  }

  try {
    await completeAiText({
      mode: 'text',
      temperature: 0,
      system: 'Return plain text only.',
      prompt: 'Reply with exactly: OK',
    });

    return c.json<RuntimeHealthResponse>({
      configured: true,
      provider: aiConfig.provider,
      modelName: aiConfig.model,
      baseUrl: aiConfig.baseUrl,
      ok: true,
      detail: 'Inference provider responded successfully.',
      checkedAt,
    });
  } catch (error) {
    return c.json<RuntimeHealthResponse>({
      configured: true,
      provider: aiConfig.provider,
      modelName: aiConfig.model,
      baseUrl: aiConfig.baseUrl,
      ok: false,
      detail:
        error instanceof Error && error.message
          ? error.message.slice(0, 200)
          : 'Inference provider check failed.',
      checkedAt,
    });
  }
});

api.post('/settings/llm', async (c) => {
  const body = await c.req.json<SaveLlmSettingsRequest>();
  const defaultBaseUrl =
    body.provider === 'gemini'
      ? 'https://generativelanguage.googleapis.com/v1beta'
      : 'https://api.openai.com/v1';

  const next = await saveLlmSettings(
    subredditName(),
    {
      provider: body.provider,
      baseUrl: (body.baseUrl || defaultBaseUrl).trim(),
      modelName: body.modelName.trim(),
      apiKey: body.apiKey?.trim(),
    },
    Boolean(body.apiKey?.trim()) || (await readAiConfig()).configured
  );
  return c.json<LlmSettingsResponse>(next);
});

api.post('/agents', async (c) => {
  const body = await c.req.json<UpsertAgentRequest>();
  const agents = await upsertAgent(subredditName(), body.agent);
  const audit = await loadAudit(subredditName());
  return c.json({
    agents,
    audit,
    queue: queueFromAudit(audit),
  });
});

api.post('/agents/create-blank', async (c) => {
  const agents = await createBlankAgent(subredditName());
  return c.json({ agents });
});

api.post('/agents/generate', async (c) => {
  const body = await c.req.json<GenerateAgentRequest>();
  const subCtx = await getSubredditContext();
  const agent = await generateAgentFromPrompt(body, subCtx);
  const agents = await upsertAgent(subredditName(), agent);
  return c.json({ agents, createdAgentId: agent.id });
});

api.post('/agents/refine', async (c) => {
  const body = await c.req.json<RefineAgentRequest>();
  const subCtx = await getSubredditContext();
  const agent = await refineAgentFromPrompt(body, subCtx);
  const agents = await upsertAgent(subredditName(), agent);
  const audit = await loadAudit(subredditName());
  return c.json({
    agents,
    agentId: agent.id,
    audit,
    queue: queueFromAudit(audit),
  });
});

api.post('/agents/from-template/:templateId', async (c) => {
  const agents = await createAgentFromTemplate(
    subredditName(),
    c.req.param('templateId')
  );
  return c.json({ agents });
});

api.delete('/agents/:agentId', async (c) => {
  const agents = await deleteAgent(subredditName(), c.req.param('agentId'));
  return c.json({ agents });
});

api.post('/agents/pause-all', async (c) => {
  const agents = await pauseAllAgents(subredditName());
  const audit = await loadAudit(subredditName());
  return c.json({
    agents,
    audit,
    queue: queueFromAudit(audit),
  });
});

api.post('/agents/clear-all', async (c) => {
  const [agents, audit] = await Promise.all([
    clearAllAgents(subredditName()),
    clearAudit(subredditName()),
  ]);
  return c.json({
    agents,
    audit,
    queue: queueFromAudit(audit),
  });
});

api.post('/audit/clear', async (c) => {
  const [agents, audit] = await Promise.all([
    loadAgents(subredditName()),
    clearAudit(subredditName()),
  ]);
  return c.json({
    agents,
    audit,
    queue: queueFromAudit(audit),
  });
});

api.post('/run-test', async (c) => {
  const body = await c.req.json<RunTestRequest>();
  const agents = await loadAgents(subredditName());
  const subCtx = await getSubredditContext();
  
  const draft = body.agentDraft;
  const testAgents = body.agentId === '__all__'
    ? agents.map(a => (draft && a.id === draft.id ? draft : a)).concat(draft && !agents.some(a => a.id === draft.id) ? [draft] : [])
    : draft 
      ? [draft] 
      : agents.filter((agent) => agent.id === body.agentId);

  const run = await runAgentFactory({
    agents: testAgents,
    kind: body.kind,
    text: body.text,
    subredditName: subCtx.name,
    subredditDescription: subCtx.description,
    includePaused: body.agentId !== '__all__',
  });

  const audit = await loadAudit(subredditName());

  return c.json<RunTestResponse>({
    winner: run.winner
      ? {
          agentId: run.winner?.agentId ?? '',
          agentName: run.winner?.agentName ?? '',
          action: run.winner?.action ?? 'ALLOW',
          confidence: run.winner?.confidence ?? 0,
          threshold:
            run.decisions.find((decision) => decision.agentId === run.winner?.agentId)
              ?.threshold ?? 0,
          mode: run.winner?.mode ?? 'ASSIST',
          source:
            run.decisions.find((decision) => decision.agentId === run.winner?.agentId)
              ?.source ?? 'none',
          reason: run.winner?.reason ?? 'No match.',
        }
      : null,
    decisions: run.decisions,
    audit,
    queue: queueFromAudit(audit),
  });
});

api.get('/diagnostics', async (c) => {
  const sub = subredditName();
  const [agents, aiConfig, telemetry] = await Promise.all([
    loadAgents(sub),
    readAiConfig(),
    loadTelemetry(sub),
  ]);
  const active = agents.filter((a) => a.status === 'ACTIVE');
  return c.json<DiagnosticsResponse>({
    subredditName: sub,
    appVersion: 'modditai-v0.1.0',
    triggers: {
      onPostCreate: {
        registered: true,
        lastFiredAt: telemetry.lastFired.onPostCreate ?? null,
        totalFired: telemetry.counters.onPostCreate,
      },
      onCommentCreate: {
        registered: true,
        lastFiredAt: telemetry.lastFired.onCommentCreate ?? null,
        totalFired: telemetry.counters.onCommentCreate,
      },
      onAppInstall: {
        registered: true,
        lastFiredAt: telemetry.lastFired.onAppInstall ?? null,
      },
    },
    agents: {
      total: agents.length,
      active: active.length,
      onPostTrigger: active.filter((a) => a.triggers.onPostCreate).length,
      onCommentTrigger: active.filter((a) => a.triggers.onCommentCreate).length,
      enforce: active.filter((a) => a.mode === 'ENFORCE').length,
      assist: active.filter((a) => a.mode === 'ASSIST').length,
    },
    actions: {
      totalApplied: telemetry.counters.appliedActions,
      totalAudited: (await loadAudit(sub)).length,
      lastAppliedAt: telemetry.lastAppliedAt ?? null,
    },
    recentEvents: telemetry.events,
    ai: {
      configured: aiConfig.configured,
      provider: aiConfig.provider,
      model: aiConfig.model,
    },
    checkedAt: Date.now(),
  });
});

api.post('/assist', async (c) => {
  const body = await c.req.json<{
    mode: 'enhance' | 'tighten' | 'clarify' | 'strict' | 'keywords';
    currentText: string;
    agentName: string;
  }>();

  const aiConfig = await readAiConfig();

  if (!aiConfig.apiKey) {
    if (body.mode === 'keywords') {
      return c.json({
        text: 'dm me\ntelegram\njoin my discord\npresale live\nclaim reward',
      });
    }

    const fallback =
      body.mode === 'tighten'
        ? body.currentText.replaceAll('\n\n\n', '\n\n').trim()
        : body.mode === 'strict'
          ? `${body.currentText.trim()}\n- Default to review when the signal is ambiguous.\n- Escalate repeated behavior or private-channel bait quickly.`
          : body.mode === 'clarify'
            ? body.currentText
                .replace('# Goal', '# Goal\n- State the exact moderation problem in one sentence.')
                .trim()
        : `${body.currentText.trim()}\n\n# Examples\n- Add one case that should be escalated.\n- Add one case that should be ignored.`;
    return c.json({ text: fallback });
  }

  try {
    const prompt =
      body.mode === 'keywords'
        ? `Suggest 6 short failsafe keywords or phrases, one per line, for a Reddit moderation agent named ${body.agentName}.\n\nAgent file:\n${body.currentText}`
        : `Rewrite this Reddit moderation agent file for ${body.agentName}. Mode: ${body.mode}.

Mode guidance:
- enhance: strengthen coverage without making it broad or vague
- tighten: shorten and de-duplicate
- clarify: make rules, escalate cases, and ignore cases easier for moderators to inspect
- strict: raise caution, reduce loopholes, and prefer review when ambiguous

Keep it concise, moderator-facing, and operational.

${body.currentText}`;

    const { text } = await completeAiText({
      mode: 'text',
      temperature: 0.2,
      system:
        'You help moderators write clean, trustworthy agent instructions. Return plain text only.',
      prompt,
    });

    return c.json({ text });
  } catch {
    return c.json({ text: body.currentText }, 500);
  }
});
