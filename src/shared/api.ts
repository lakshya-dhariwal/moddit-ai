export type AgentCapabilities = {
  filter: boolean;
  remove: boolean;
  approve: boolean;
  lockThread: boolean;
  sendModmailAlert: boolean;
  modNote: boolean;
};

export type AgentExamples = {
  allow: string[];
  flag: string[];
};

export type AgentMode = 'ASSIST' | 'ENFORCE';

export type AgentTriggers = {
  onCommentCreate: boolean;
  onPostCreate: boolean;
};

export type AgentFile = {
  id: string;
  name: string;
  icon: string;
  category: string;
  status: 'ACTIVE' | 'PAUSED';
  mode: AgentMode;
  description?: string;
  body: string;
  triggers: AgentTriggers;
  capabilities: AgentCapabilities;
  examples: AgentExamples;
  samples: { pass: string; fail: string };
  failsafeKeywords: string[];
  confidenceThreshold: number;
  sourceTemplateId?: string | null;
  createdAt: number;
  updatedAt: number;
};

export type TemplateCard = AgentFile & {
  description: string;
};

export type AuditRecord = {
  id: string;
  agentId: string;
  agentName: string;
  agentCategory?: string;
  entityId?: string;
  entityType: 'post' | 'comment' | 'thread';
  title?: string;
  contentPreview?: string;
  targetUrl?: string;
  lane: 'ACT_NOW' | 'REVIEW_NEXT';
  action: string;
  reason: string;
  confidence: number;
  mode: AgentMode;
  actionApplied: boolean;
  createdAt: number;
};

export type QueueColumns = {
  actNow: AuditRecord[];
  reviewNext: AuditRecord[];
};

export type BootstrapResponse = {
  subredditName: string;
  username: string;
  agents: AgentFile[];
  templates: TemplateCard[];
  audit: AuditRecord[];
  queue: QueueColumns;
  aiConfigured: boolean;
  modelName: string;
  aiProvider: 'gemini' | 'openai';
  studioPostUrl: string | null;
};

export type LlmSettingsResponse = {
  provider: 'gemini' | 'openai';
  baseUrl: string;
  modelName: string;
  apiKeyConfigured: boolean;
};

export type RuntimeHealthResponse = {
  configured: boolean;
  provider: 'gemini' | 'openai';
  modelName: string;
  baseUrl: string;
  ok: boolean;
  detail: string;
  checkedAt: number;
};

export type TriggerTelemetryEvent = {
  id: string;
  kind: 'post' | 'comment' | 'install';
  at: number;
  evaluatedAgentCount: number;
  winnerAgentId?: string;
  winnerAgentName?: string;
  winnerAction?: string;
  applied?: boolean;
  reason?: string;
};

export type DiagnosticsResponse = {
  subredditName: string;
  appVersion: string;
  triggers: {
    onPostCreate: { registered: boolean; lastFiredAt: number | null; totalFired: number };
    onCommentCreate: { registered: boolean; lastFiredAt: number | null; totalFired: number };
    onAppInstall: { registered: boolean; lastFiredAt: number | null };
  };
  agents: {
    total: number;
    active: number;
    onPostTrigger: number;
    onCommentTrigger: number;
    enforce: number;
    assist: number;
  };
  actions: {
    totalApplied: number;
    totalAudited: number;
    lastAppliedAt: number | null;
  };
  recentEvents: TriggerTelemetryEvent[];
  ai: { configured: boolean; provider: 'gemini' | 'openai'; model: string };
  checkedAt: number;
};

export type SaveLlmSettingsRequest = {
  provider: 'gemini' | 'openai';
  baseUrl: string;
  modelName: string;
  apiKey?: string;
};

export type UpsertAgentRequest = {
  agent: AgentFile;
};

export type GenerateAgentRequest = {
  agentId?: string;
  prompt: string;
  notes?: string[];
  allowExamples?: string[];
  flagExamples?: string[];
  triggers?: Partial<AgentTriggers>;
  capabilities?: Partial<AgentCapabilities>;
  mode?: AgentMode;
  confidenceThreshold?: number;
};

export type RefineAgentRequest = {
  agent: AgentFile;
  prompt: string;
};

export type SubredditContext = {
  name: string;
  description: string;
  rules: string;
};

export type RunTestRequest = {
  agentId: string;
  kind: 'post' | 'comment';
  text: string;
  agentDraft?: AgentFile;
};

export type RunTestDecision = {
  agentId: string;
  agentName: string;
  action: string;
  confidence: number;
  threshold: number;
  mode: AgentMode;
  source: 'keyword' | 'ai' | 'none';
  reason: string;
};

export type RunTestResponse = {
  winner: RunTestDecision | null;
  decisions: RunTestDecision[];
  queue: QueueColumns;
  audit: AuditRecord[];
};
