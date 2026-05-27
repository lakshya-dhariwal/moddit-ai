import { redis } from '@devvit/web/server';
import type {
  AgentFile,
  AuditRecord,
  LlmSettingsResponse,
  QueueColumns,
  SaveLlmSettingsRequest,
  TriggerTelemetryEvent,
} from '../../shared/api';
import { blankAgent, cloneTemplate, findTemplate, templateLibrary } from './templates';

function agentsKey(subredditName: string): string {
  return `modit:agents:${subredditName}`;
}

function auditKey(subredditName: string): string {
  return `modit:audit:${subredditName}`;
}

function defaultOffMigrationKey(subredditName: string): string {
  return `modit:migration:default-off:${subredditName}`;
}

function llmSettingsKey(subredditName: string): string {
  return `modit:llm-settings:${subredditName}`;
}

function telemetryKey(subredditName: string): string {
  return `modit:telemetry:${subredditName}`;
}

type TelemetryState = {
  events: TriggerTelemetryEvent[];
  counters: {
    onPostCreate: number;
    onCommentCreate: number;
    appliedActions: number;
  };
  lastFired: {
    onPostCreate: number | null;
    onCommentCreate: number | null;
    onAppInstall: number | null;
  };
  lastAppliedAt: number | null;
};

const defaultTelemetry: TelemetryState = {
  events: [],
  counters: { onPostCreate: 0, onCommentCreate: 0, appliedActions: 0 },
  lastFired: { onPostCreate: null, onCommentCreate: null, onAppInstall: null },
  lastAppliedAt: null,
};

export async function loadTelemetry(subredditName: string): Promise<TelemetryState> {
  const raw = await redis.get(telemetryKey(subredditName));
  if (!raw) {
    return defaultTelemetry;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<TelemetryState>;
    return {
      events: Array.isArray(parsed.events) ? parsed.events : [],
      counters: {
        onPostCreate: parsed.counters?.onPostCreate ?? 0,
        onCommentCreate: parsed.counters?.onCommentCreate ?? 0,
        appliedActions: parsed.counters?.appliedActions ?? 0,
      },
      lastFired: {
        onPostCreate: parsed.lastFired?.onPostCreate ?? null,
        onCommentCreate: parsed.lastFired?.onCommentCreate ?? null,
        onAppInstall: parsed.lastFired?.onAppInstall ?? null,
      },
      lastAppliedAt: parsed.lastAppliedAt ?? null,
    };
  } catch {
    return defaultTelemetry;
  }
}

export async function recordTriggerEvent(
  subredditName: string,
  event: TriggerTelemetryEvent
): Promise<void> {
  const state = await loadTelemetry(subredditName);
  const next: TelemetryState = {
    events: [event, ...state.events].slice(0, 25),
    counters: {
      onPostCreate:
        state.counters.onPostCreate + (event.kind === 'post' ? 1 : 0),
      onCommentCreate:
        state.counters.onCommentCreate + (event.kind === 'comment' ? 1 : 0),
      appliedActions: state.counters.appliedActions + (event.applied ? 1 : 0),
    },
    lastFired: {
      onPostCreate:
        event.kind === 'post' ? event.at : state.lastFired.onPostCreate,
      onCommentCreate:
        event.kind === 'comment' ? event.at : state.lastFired.onCommentCreate,
      onAppInstall:
        event.kind === 'install' ? event.at : state.lastFired.onAppInstall,
    },
    lastAppliedAt: event.applied ? event.at : state.lastAppliedAt,
  };
  await redis.set(telemetryKey(subredditName), JSON.stringify(next));
}

export async function clearTelemetry(subredditName: string): Promise<TelemetryState> {
  await redis.set(telemetryKey(subredditName), JSON.stringify(defaultTelemetry));
  return defaultTelemetry;
}

function seededAgents(): AgentFile[] {
  return templateLibrary
    .map((template) => cloneTemplate(template.id))
    .filter(Boolean) as AgentFile[];
}

function normalizeAgent(agent: AgentFile): AgentFile {
  const template = agent.sourceTemplateId ? findTemplate(agent.sourceTemplateId) : null;
  const defaultBlank = blankAgent();
  const placeholderFlags = new Set([
    'Example content this agent should flag.',
    'Example content this agent should flag or escalate.',
    'Another in-scope example that would justify moderator action.',
    'Describe a post or comment this agent should catch.',
  ]);
  const placeholderAllows = new Set([
    'Example content this agent should allow.',
    'A close edge case that should stay visible.',
    'A neutral or educational example the agent should ignore.',
    'Describe a close edge case that should stay visible.',
  ]);
  const flagExamples = Array.isArray(agent.examples?.flag) ? agent.examples.flag : [];
  const allowExamples = Array.isArray(agent.examples?.allow) ? agent.examples.allow : [];
  const hasGenericFlagExamples =
    !flagExamples.length || flagExamples.every((item) => placeholderFlags.has(item));
  const hasGenericAllowExamples =
    !allowExamples.length || allowExamples.every((item) => placeholderAllows.has(item));
  const needsTemplateExampleRepair =
    hasGenericFlagExamples && hasGenericAllowExamples;

  const normalizedExamples = {
    flag: needsTemplateExampleRepair
      ? (template?.examples.flag ?? defaultBlank.examples.flag)
      : flagExamples.length
        ? flagExamples
        : defaultBlank.examples.flag,
    allow: needsTemplateExampleRepair
      ? (template?.examples.allow ?? defaultBlank.examples.allow)
      : allowExamples.length
        ? allowExamples
        : defaultBlank.examples.allow,
  };
  const normalizedSamples = agent.samples?.pass && agent.samples?.fail
    ? agent.samples
    : { pass: normalizedExamples.allow[0] || defaultBlank.samples.pass, fail: normalizedExamples.flag[0] || defaultBlank.samples.fail };

  return {
    ...agent,
    mode: agent.mode ?? 'ASSIST',
    examples: normalizedExamples,
    samples: normalizedSamples,
    confidenceThreshold: Math.max(
      1,
      Math.min(100, Math.round(agent.confidenceThreshold ?? 75))
    ),
  };
}

function normalizeAudit(record: AuditRecord): AuditRecord {
  return {
    ...record,
    mode: record.mode ?? 'ENFORCE',
    actionApplied: record.actionApplied ?? true,
    agentCategory: record.agentCategory ?? 'Custom',
    title: record.title ?? '',
    contentPreview: record.contentPreview ?? '',
    targetUrl: record.targetUrl ?? '',
  };
}

export function pauseAgents(agents: AgentFile[]): AgentFile[] {
  return agents.map((agent) =>
    agent.status === 'ACTIVE'
      ? {
          ...agent,
          status: 'PAUSED' as const,
          updatedAt: Date.now(),
        }
      : agent
  );
}

export function clearAuditRecords(): AuditRecord[] {
  return [];
}

export async function loadAgents(subredditName: string): Promise<AgentFile[]> {
  const raw = await redis.get(agentsKey(subredditName));
  if (!raw) {
    const seeded = seededAgents();
    await saveAgents(subredditName, seeded);
    return seeded;
  }

  const parsed = (JSON.parse(raw) as AgentFile[]).map(normalizeAgent);
  const defaultOffMigrated = await redis.get(defaultOffMigrationKey(subredditName));
  const looksLikeLegacyStarterSet =
    parsed.length <= templateLibrary.length &&
    parsed.length >= 5 &&
    parsed.every((agent) => agent.sourceTemplateId && agent.category !== 'Custom');

  if (!defaultOffMigrated && looksLikeLegacyStarterSet) {
    const paused = parsed.map((agent) => ({ ...agent, status: 'PAUSED' as const }));
    await saveAgents(subredditName, paused);
    await redis.set(defaultOffMigrationKey(subredditName), '1');
    return paused;
  }

  if (JSON.stringify(parsed) !== raw) {
    await saveAgents(subredditName, parsed);
  }
  return parsed;
}

export async function saveAgents(
  subredditName: string,
  agents: AgentFile[]
): Promise<void> {
  await redis.set(agentsKey(subredditName), JSON.stringify(agents));
}

export async function upsertAgent(
  subredditName: string,
  agent: AgentFile
): Promise<AgentFile[]> {
  const existing = await loadAgents(subredditName);
  const index = existing.findIndex((item) => item.id === agent.id);
  const now = Date.now();

  const normalized: AgentFile = {
    ...agent,
    createdAt: index === -1 ? (agent.createdAt || now) : existing[index]!.createdAt,
    updatedAt: now,
  };

  if (index === -1) {
    existing.unshift(normalized);
  } else {
    existing[index] = normalized;
  }

  await saveAgents(subredditName, existing);
  return existing;
}

export async function createAgentFromTemplate(
  subredditName: string,
  templateId: string
): Promise<AgentFile[]> {
  const agent = cloneTemplate(templateId) ?? blankAgent();
  return await upsertAgent(subredditName, agent);
}

export async function createBlankAgent(
  subredditName: string
): Promise<AgentFile[]> {
  return await upsertAgent(subredditName, blankAgent());
}

export async function deleteAgent(
  subredditName: string,
  agentId: string
): Promise<AgentFile[]> {
  const existing = await loadAgents(subredditName);
  const next = existing.filter((item) => item.id !== agentId);
  await saveAgents(subredditName, next);
  return next;
}

export async function clearAllAgents(subredditName: string): Promise<AgentFile[]> {
  const next: AgentFile[] = [];
  await saveAgents(subredditName, next);
  return next;
}

export async function pauseAllAgents(subredditName: string): Promise<AgentFile[]> {
  const existing = await loadAgents(subredditName);
  const next = pauseAgents(existing);
  await saveAgents(subredditName, next);
  return next;
}

export async function loadAudit(subredditName: string): Promise<AuditRecord[]> {
  const raw = await redis.get(auditKey(subredditName));
  if (!raw) {
    return [];
  }

  const parsed = (JSON.parse(raw) as AuditRecord[]).map(normalizeAudit);
  if (JSON.stringify(parsed) !== raw) {
    await redis.set(auditKey(subredditName), JSON.stringify(parsed));
  }
  return parsed;
}

export async function appendAudit(
  subredditName: string,
  record: AuditRecord
): Promise<AuditRecord[]> {
  const existing = await loadAudit(subredditName);
  const next = [record, ...existing].slice(0, 60);
  await redis.set(auditKey(subredditName), JSON.stringify(next));
  return next;
}

export async function clearAudit(subredditName: string): Promise<AuditRecord[]> {
  const next = clearAuditRecords();
  await redis.set(auditKey(subredditName), JSON.stringify(next));
  return next;
}

export function queueFromAudit(audit: AuditRecord[]): QueueColumns {
  return {
    actNow: audit.filter((item) => item.lane === 'ACT_NOW').slice(0, 8),
    reviewNext: audit.filter((item) => item.lane === 'REVIEW_NEXT').slice(0, 8),
  };
}

export function templates() {
  return templateLibrary;
}

export async function loadLlmSettings(
  subredditName: string
): Promise<LlmSettingsResponse | null> {
  const raw = await redis.get(llmSettingsKey(subredditName));
  if (!raw) return null;
  return JSON.parse(raw) as LlmSettingsResponse;
}

export async function saveLlmSettings(
  subredditName: string,
  settings: SaveLlmSettingsRequest,
  apiKeyConfigured: boolean
): Promise<LlmSettingsResponse> {
  const next: LlmSettingsResponse = {
    provider: settings.provider,
    baseUrl: settings.baseUrl,
    modelName: settings.modelName,
    apiKeyConfigured,
  };
  await redis.set(
    llmSettingsKey(subredditName),
    JSON.stringify({
      ...next,
      apiKey: settings.apiKey?.trim() || undefined,
    })
  );
  return next;
}

export async function loadRawLlmSettings(
  subredditName: string
): Promise<(LlmSettingsResponse & { apiKey?: string }) | null> {
  const raw = await redis.get(llmSettingsKey(subredditName));
  if (!raw) return null;
  return JSON.parse(raw) as LlmSettingsResponse & { apiKey?: string };
}
