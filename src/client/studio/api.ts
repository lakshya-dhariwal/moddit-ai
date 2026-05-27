import type {
  AgentCapabilities,
  AgentFile,
  AgentMode,
  AgentTriggers,
  BootstrapResponse,
  DiagnosticsResponse,
  GenerateAgentRequest,
  LlmSettingsResponse,
  RuntimeHealthResponse,
  QueueColumns,
  RefineAgentRequest,
  RunTestResponse,
  SaveLlmSettingsRequest,
  UpsertAgentRequest,
} from '../../shared/api';
import type { AssistMode } from './config';

type AgentListResponse = {
  agents: AgentFile[];
};

type AgentMutationResponse = {
  agents: AgentFile[];
  audit: BootstrapResponse['audit'];
  queue: QueueColumns;
};

type GeneratedAgentResponse = {
  agents: AgentFile[];
  createdAgentId: string;
};

type RefinedAgentResponse = {
  agents: AgentFile[];
  agentId: string;
  audit: BootstrapResponse['audit'];
  queue: QueueColumns;
};

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    throw new Error(`Request failed with ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function fetchBootstrap(): Promise<BootstrapResponse> {
  return await readJson<BootstrapResponse>(await fetch('/api/bootstrap'));
}

export async function refreshBlankAgent(): Promise<AgentListResponse> {
  return await readJson<AgentListResponse>(
    await fetch('/api/agents/create-blank', { method: 'POST' })
  );
}

export async function createAgentFromTemplate(templateId: string): Promise<AgentListResponse> {
  return await readJson<AgentListResponse>(
    await fetch(`/api/agents/from-template/${templateId}`, {
      method: 'POST',
    })
  );
}

export async function generateAgent(request: GenerateAgentRequest): Promise<GeneratedAgentResponse> {
  return await readJson<GeneratedAgentResponse>(
    await fetch('/api/agents/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })
  );
}

export async function refineAgent(request: RefineAgentRequest): Promise<RefinedAgentResponse> {
  return await readJson<RefinedAgentResponse>(
    await fetch('/api/agents/refine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })
  );
}

export async function saveAgent(agent: AgentFile): Promise<AgentMutationResponse> {
  const payload: UpsertAgentRequest = { agent };
  return await readJson<AgentMutationResponse>(
    await fetch('/api/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  );
}

export async function deleteAgent(agentId: string): Promise<AgentListResponse> {
  return await readJson<AgentListResponse>(
    await fetch(`/api/agents/${agentId}`, { method: 'DELETE' })
  );
}

export async function pauseAllAgents(): Promise<AgentMutationResponse> {
  return await readJson<AgentMutationResponse>(
    await fetch('/api/agents/pause-all', { method: 'POST' })
  );
}

export async function clearAllAgents(): Promise<AgentMutationResponse> {
  return await readJson<AgentMutationResponse>(
    await fetch('/api/agents/clear-all', { method: 'POST' })
  );
}

export async function clearAuditTrail(): Promise<AgentMutationResponse> {
  return await readJson<AgentMutationResponse>(
    await fetch('/api/audit/clear', { method: 'POST' })
  );
}

export async function assistAgent(options: {
  mode: AssistMode;
  currentText: string;
  agentName: string;
}): Promise<{ text: string }> {
  return await readJson<{ text: string }>(
    await fetch('/api/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    })
  );
}

export async function runAgentTest(options: {
  agentId: string;
  kind: 'post' | 'comment';
  text: string;
  agentDraft?: AgentFile;
}): Promise<RunTestResponse> {
  return await readJson<RunTestResponse>(
    await fetch('/api/run-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    })
  );
}

export async function fetchLlmSettings(): Promise<LlmSettingsResponse> {
  return await readJson<LlmSettingsResponse>(await fetch('/api/settings/llm'));
}

export async function fetchRuntimeHealth(): Promise<RuntimeHealthResponse> {
  return await readJson<RuntimeHealthResponse>(await fetch('/api/settings/runtime-health'));
}

export async function fetchDiagnostics(): Promise<DiagnosticsResponse> {
  return await readJson<DiagnosticsResponse>(await fetch('/api/diagnostics'));
}

export async function saveLlmSettings(
  request: SaveLlmSettingsRequest
): Promise<LlmSettingsResponse> {
  return await readJson<LlmSettingsResponse>(
    await fetch('/api/settings/llm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })
  );
}

export type AgentBuilderForm = {
  agentId?: string;
  prompt: string;
  notes: string[];
  allowExamples: string[];
  flagExamples: string[];
  triggers: AgentTriggers;
  capabilities: AgentCapabilities;
  mode: AgentMode;
};
