import { useEffect, useMemo, useState } from 'react';
import type {
  AgentCapabilities,
  AgentFile,
  AgentMode,
  AgentTriggers,
  AuditRecord,
  BootstrapResponse,
  QueueColumns,
  RunTestDecision,
  TemplateCard,
} from '../../shared/api';
import {
  assistAgent,
  clearAllAgents as clearAllAgentsRequest,
  clearAuditTrail as clearAuditTrailRequest,
  createAgentFromTemplate as createAgentFromTemplateRequest,
  deleteAgent as deleteAgentRequest,
  fetchBootstrap,
  generateAgent,
  pauseAllAgents as pauseAllAgentsRequest,
  refineAgent,
  runAgentTest,
  saveAgent as saveAgentRequest,
} from './api';
import {
  capabilityMeta,
  emptyQueue,
  filters,
  type AssistMode,
  type TestScope,
  type ViewId,
} from './config';
import { agentSummary, cloneAgent } from './formatters';

const defaultCapabilities: AgentCapabilities = {
  filter: true,
  remove: false,
  approve: false,
  lockThread: false,
  sendModmailAlert: true,
  modNote: true,
};

const defaultTriggers: AgentTriggers = {
  onCommentCreate: true,
  onPostCreate: true,
};

function splitLines(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function firstMatch(agent: AgentFile | null): string {
  if (!agent) return '';
  return agent.samples?.fail || agent.samples?.pass || agent.examples.flag[0] || agent.examples.allow[0] || '';
}

export function useStudioController() {
  const [subredditName, setSubredditName] = useState('AIHackathons');
  const [username, setUsername] = useState('moderator');
  const [studioPostUrl, setStudioPostUrl] = useState<string | null>(null);
  const [templates, setTemplates] = useState<TemplateCard[]>([]);
  const [agents, setAgents] = useState<AgentFile[]>([]);
  const [audit, setAudit] = useState<AuditRecord[]>([]);
  const [queue, setQueue] = useState<QueueColumns>(emptyQueue);
  const [view, setView] = useState<ViewId>('studio');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] =
    useState<(typeof filters)[number]>('All');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AgentFile | null>(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [promptInput, setPromptInput] = useState('');
  const [previewInstructions, setPreviewInstructions] = useState(false);
  const [testKind, setTestKind] = useState<'post' | 'comment'>('post');
  const [testScope, setTestScope] = useState<TestScope>('current');
  const [testText, setTestText] = useState('');
  const [testOutput, setTestOutput] = useState(
    'Run a sample item to see the moderation decision and reason.'
  );
  const [testDecisions, setTestDecisions] = useState<RunTestDecision[]>([]);
  const [generatingAgent, setGeneratingAgent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runningTest, setRunningTest] = useState(false);
  const [assistMode, setAssistMode] = useState<AssistMode | null>(null);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiProvider, setAiProvider] = useState<'gemini' | 'openai'>('openai');
  const [modelName, setModelName] = useState('gpt-4o-mini');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  function showToast(message: string) {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 3000);
  }

  function assignDraft(agent: AgentFile) {
    setSelectedAgentId(agent.id);
    setDraft(cloneAgent(agent));
    setPreviewInstructions(false);
    setTestDecisions([]);
    setTestText(firstMatch(agent));
    setTestOutput('Run a sample item to see the moderation decision and reason.');
  }

  function applyBootstrap(
    data: BootstrapResponse,
    preferredAgentId?: string | null,
    keepCurrentDraft = true
  ) {
    setSubredditName(data.subredditName);
    setUsername(data.username);
    setTemplates(data.templates);
    setAgents(data.agents);
    setAudit(data.audit);
    setQueue(data.queue);
    setAiConfigured(data.aiConfigured);
    setAiProvider(data.aiProvider);
    setModelName(data.modelName);
    setStudioPostUrl(data.studioPostUrl);

    const wantedId = preferredAgentId ?? (keepCurrentDraft ? selectedAgentId : null);
    if (wantedId) {
      const found = data.agents.find((agent) => agent.id === wantedId);
      if (found) {
        assignDraft(found);
      }
    }
  }

  async function loadBootstrap(preferredAgentId?: string | null) {
    setLoadingBootstrap(true);
    applyBootstrap(await fetchBootstrap(), preferredAgentId);
    setLoadingBootstrap(false);
  }

  useEffect(() => {
    let cancelled = false;

    void fetchBootstrap().then((data) => {
      if (cancelled) return;
      setSubredditName(data.subredditName);
      setUsername(data.username);
      setTemplates(data.templates);
      setAgents(data.agents);
      setAudit(data.audit);
      setQueue(data.queue);
      setAiConfigured(data.aiConfigured);
      setAiProvider(data.aiProvider);
      setModelName(data.modelName);
      setStudioPostUrl(data.studioPostUrl);
      setLoadingBootstrap(false);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredTemplates = useMemo(() => {
    const query = search.trim().toLowerCase();
    return templates.filter((template) => {
      const matchesFilter =
        categoryFilter === 'All' || template.category === categoryFilter;
      const haystack =
        `${template.name} ${template.category} ${template.description}`.toLowerCase();
      return matchesFilter && (!query || haystack.includes(query));
    });
  }, [categoryFilter, search, templates]);

  const filteredAgents = useMemo(() => {
    const query = search.trim().toLowerCase();
    return agents.filter((agent) => {
      const matchesFilter =
        categoryFilter === 'All' || agent.category === categoryFilter;
      const haystack =
        `${agent.name} ${agent.category} ${agentSummary(agent)} ${agent.body}`.toLowerCase();
      return matchesFilter && (!query || haystack.includes(query));
    });
  }, [agents, categoryFilter, search]);

  const activeAgentCount = agents.filter((agent) => agent.status === 'ACTIVE').length;
  const liveActionAgentCount = agents.filter(
    (agent) => agent.status === 'ACTIVE' && agent.mode === 'ENFORCE'
  ).length;
  const totalQueueCount =
    queue.actNow.length + queue.reviewNext.length;

  const hasUnsavedChanges = useMemo(() => {
    if (!draft) return false;
    const selected = agents.find((agent) => agent.id === draft.id);
    if (!selected) return true;
    return JSON.stringify(draft) !== JSON.stringify(selected);
  }, [agents, draft]);

  function openStudioWithAgent(agentId: string) {
    const agent = agents.find((item) => item.id === agentId);
    if (!agent) return;
    assignDraft(agent);
    setView('studio');
  }

  function createBlankAgent() {
    setDraft(null);
    setSelectedAgentId(null);
    setView('studio');
  }

  async function createFromTemplate(templateId: string) {
    const data = await createAgentFromTemplateRequest(templateId);
    setAgents(data.agents);
    if (data.agents[0]) {
      assignDraft(data.agents[0]);
    }
    setView('studio');
  }

  function updateDraft(next: Partial<AgentFile>) {
    if (!draft) return;
    setDraft({ ...draft, ...next });
  }

  function updateTrigger(key: keyof AgentTriggers, checked: boolean) {
    if (!draft) return;
    setDraft({
      ...draft,
      triggers: { ...draft.triggers, [key]: checked },
    });
  }

  function updateCapability(key: keyof AgentCapabilities, checked: boolean) {
    if (!draft) return;
    setDraft({
      ...draft,
      capabilities: { ...draft.capabilities, [key]: checked },
    });
  }

  function updateExamples(key: keyof AgentFile['examples'], value: string) {
    if (!draft) return;
    setDraft({
      ...draft,
      examples: {
        ...draft.examples,
        [key]: splitLines(value),
      },
    });
  }

  function updateFailsafeKeywords(value: string) {
    if (!draft) return;
    setDraft({
      ...draft,
      failsafeKeywords: splitLines(value),
    });
  }

  async function generateCustomAgent(promptText?: string) {
    const prompt = (promptText ?? promptInput).trim();
    if (!prompt) return;

    setGeneratingAgent(true);
    const request = {
      prompt,
      allowExamples: draft?.examples.allow ?? [],
      flagExamples: draft?.examples.flag ?? [],
      triggers: draft?.triggers ?? defaultTriggers,
      capabilities: draft?.capabilities ?? defaultCapabilities,
      mode: draft?.mode ?? ('ASSIST' as AgentMode),
      ...(draft?.id ? { agentId: draft.id } : {}),
    };
    const data = await generateAgent(request);
    setGeneratingAgent(false);
    setPromptInput('');
    setAgents(data.agents);

    const nextAgent = data.agents.find((agent) => agent.id === data.createdAgentId);
    if (nextAgent) {
      assignDraft(nextAgent);
    }
    setView('studio');
  }

  async function refineDraft(promptText?: string) {
    if (!draft) return;
    const prompt = (promptText ?? promptInput).trim();
    if (!prompt) return;

    setGeneratingAgent(true);
    const data = await refineAgent({
      agent: draft,
      prompt,
    });
    setGeneratingAgent(false);
    setPromptInput('');
    setAgents(data.agents);
    setAudit(data.audit);
    setQueue(data.queue);

    const nextAgent = data.agents.find((agent) => agent.id === data.agentId);
    if (nextAgent) {
      assignDraft(nextAgent);
    }
  }

  async function saveAgent() {
    if (!draft) return;
    setSaving(true);
    const data = await saveAgentRequest(draft);
    setSaving(false);
    setAgents(data.agents);
    setAudit(data.audit);
    setQueue(data.queue);

    const next = data.agents.find((agent) => agent.id === draft.id);
    if (next) {
      assignDraft(next);
    }
    showToast('Agent saved.');
  }

  async function publishDraft() {
    await saveAgent();
    showToast('Agent published to Moddit.');
    setView('my-agents');
  }

  async function toggleAgentStatus(agent: AgentFile) {
    const data = await saveAgentRequest({
      ...agent,
      status: agent.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE',
    });
    setAgents(data.agents);
    setAudit(data.audit);
    setQueue(data.queue);

    const refreshed = data.agents.find((item) => item.id === agent.id);
    if (draft?.id === agent.id && refreshed) {
      assignDraft(refreshed);
    }
    showToast(`Agent ${agent.status === 'ACTIVE' ? 'paused' : 'resumed'}.`);
  }

  async function pauseAllLiveAgents() {
    const data = await pauseAllAgentsRequest();
    setAgents(data.agents);
    setAudit(data.audit);
    setQueue(data.queue);

    if (draft) {
      const refreshed = data.agents.find((item) => item.id === draft.id);
      if (refreshed) {
        assignDraft(refreshed);
      }
    }
  }

  async function clearAuditTrail() {
    const data = await clearAuditTrailRequest();
    setAgents(data.agents);
    setAudit(data.audit);
    setQueue(data.queue);
  }

  async function clearAllSavedAgents() {
    const data = await clearAllAgentsRequest();
    setAgents(data.agents);
    setAudit(data.audit);
    setQueue(data.queue);
    setDraft(null);
    setSelectedAgentId(null);
    setView('my-agents');
  }

  async function deleteCurrentAgent() {
    if (!draft) return;
    const data = await deleteAgentRequest(draft.id);
    setAgents(data.agents);
    setDraft(null);
    setSelectedAgentId(null);
    setView('my-agents');
  }

  async function assist(mode: AssistMode) {
    if (!draft) return;
    setAssistMode(mode);
    const data = await assistAgent({
      mode,
      currentText: draft.body,
      agentName: draft.name,
    });
    setAssistMode(null);

    if (mode === 'keywords') {
      updateFailsafeKeywords(data.text);
      return;
    }

    updateDraft({ body: data.text });
  }

  async function runTest() {
    if (!draft) return;
    setRunningTest(true);
    const data = await runAgentTest({
      agentId: testScope === 'all' ? '__all__' : draft.id,
      kind: testKind,
      text: testText,
      agentDraft: draft,
    });
    setRunningTest(false);
    setTestDecisions(data.decisions);
    setAudit(data.audit);
    setQueue(data.queue);
    setTestOutput(
      data.winner
        ? `${data.winner.agentName}\n${data.winner.action} · ${data.winner.confidence}% · ${data.winner.mode === 'ENFORCE' ? 'Live actions' : 'Review only'} · ${data.winner.source === 'keyword' ? 'Failsafe keyword' : 'AI evaluation'}\n${data.winner.reason}`
        : 'No action required. The content looks fine to all agents.'
    );
  }

  function focusAuditItem(item: AuditRecord) {
    const agent = agents.find((entry) => entry.id === item.agentId);
    setTestOutput(
      `${item.agentName}\n${item.action} · ${item.confidence}% · ${item.actionApplied ? 'Applied live' : 'Review only'}\n${item.reason}`
    );
    if (agent) {
      assignDraft(agent);
      setView('studio');
    } else {
      setView('actions');
    }
  }

  return {
    activeAgentCount,
    agents,
    aiConfigured,
    aiProvider,
    modelName,
    toastMessage,
    showToast,
    assist,
    assistMode,
    audit,
    capabilityMeta,
    categoryFilter,
    createBlankAgent,
    clearAuditTrail,
    clearAllSavedAgents,
    createFromTemplate,
    deleteCurrentAgent,
    draft,
    filteredAgents,
    filteredTemplates,
    focusAuditItem,
    generatingAgent,
    generateCustomAgent,
    hasUnsavedChanges,
    liveActionAgentCount,
    loadingBootstrap,
    loadBootstrap,
    openStudioWithAgent,
    previewInstructions,
    promptInput,
    publishDraft,
    queue,
    refineDraft,
    runTest,
    runningTest,
    saveAgent,
    saving,
    search,
    selectedAgentId,
    setSelectedAgentId,
    setCategoryFilter,
    setPreviewInstructions,
    setPromptInput,
    setSearch,
    setTestKind,
    setTestScope,
    setTestText,
    setView,
    studioPostUrl,
    subredditName,
    templates,
    testDecisions,
    testKind,
    testOutput,
    testScope,
    testText,
    pauseAllLiveAgents,
    toggleAgentStatus,
    totalQueueCount,
    updateCapability,
    updateDraft,
    updateExamples,
    updateFailsafeKeywords,
    updateTrigger,
    username,
    view,
  };
}
