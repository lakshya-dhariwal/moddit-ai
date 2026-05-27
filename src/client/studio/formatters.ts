import type { AgentFile, RunTestDecision } from '../../shared/api';

export function cloneAgent(agent: AgentFile): AgentFile {
  return JSON.parse(JSON.stringify(agent)) as AgentFile;
}

export function classNames(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

export function formatRelativeTime(timestamp: number): string {
  const delta = Math.max(0, Date.now() - timestamp);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (delta < minute) return 'updated now';
  if (delta < hour) return `updated ${Math.max(1, Math.floor(delta / minute))}m ago`;
  if (delta < day) return `updated ${Math.floor(delta / hour)}h ago`;
  return `updated ${Math.floor(delta / day)}d ago`;
}

export function formatEventAge(timestamp: number): string {
  const delta = Math.max(0, Date.now() - timestamp);
  const minute = 60_000;
  const hour = 60 * minute;

  if (delta < hour) return `${Math.max(1, Math.floor(delta / minute))}m ago`;
  return `${Math.floor(delta / hour)}h ago`;
}

export function agentSummary(agent: Pick<AgentFile, 'body' | 'description'>): string {
  if (agent.description?.trim()) {
    return agent.description.trim();
  }

  const lines = agent.body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !line.startsWith('-'));

  return lines[0] ?? 'Describe what this agent should monitor.';
}

export function toneClasses(category: string): string {
  switch (category) {
    case 'Moderation':
      return 'bg-[rgba(220,120,60,0.12)] text-[#dc783c]';
    case 'Content Safety':
      return 'bg-[rgba(76,175,106,0.12)] text-[#4caf6a]';
    case 'Spam Prevention':
      return 'bg-[rgba(196,92,85,0.12)] text-[#c45c55]';
    case 'Community Health':
      return 'bg-[rgba(90,155,207,0.12)] text-[#5a9bcf]';
    case 'Engagement':
      return 'bg-[rgba(139,126,200,0.12)] text-[#8b7ec8]';
    case 'Custom':
      return 'bg-[rgba(207,143,62,0.12)] text-[#cf8f3e]';
    default:
      return 'bg-[rgba(255,255,255,0.06)] text-[#d4cfc6]';
  }
}

export function iconPanelClasses(category: string): string {
  switch (category) {
    case 'Content Safety':
      return 'from-emerald-50 via-lime-50 to-emerald-100 text-emerald-950';
    case 'Spam Prevention':
      return 'from-amber-50 via-orange-50 to-amber-100 text-amber-950';
    case 'Community Health':
      return 'from-sky-50 via-cyan-50 to-blue-100 text-sky-950';
    case 'Engagement':
      return 'from-rose-50 via-pink-50 to-rose-100 text-rose-950';
    case 'Custom':
      return 'from-violet-50 via-fuchsia-50 to-violet-100 text-violet-950';
    default:
      return 'from-stone-50 via-stone-50 to-stone-100 text-stone-900';
  }
}

export function statusTone(status: AgentFile['status']): string {
  return status === 'ACTIVE'
    ? 'bg-[rgba(76,175,106,0.12)] text-[#4caf6a]'
    : 'bg-[rgba(255,255,255,0.06)] text-[#d4cfc6]';
}

export function modeTone(mode: AgentFile['mode']): string {
  return mode === 'ENFORCE'
    ? 'bg-[#cf8f3e] text-[#141414]'
    : 'bg-[rgba(90,155,207,0.12)] text-[#5a9bcf]';
}

export function actionTone(action: string): string {
  switch (action) {
    case 'REMOVE':
      return 'bg-[rgba(196,92,85,0.12)] text-[#c45c55]';
    case 'LOCK_THREAD':
      return 'bg-[rgba(207,143,62,0.12)] text-[#cf8f3e]';
    case 'FILTER':
      return 'bg-[rgba(90,155,207,0.12)] text-[#5a9bcf]';
    case 'APPROVE':
      return 'bg-[rgba(76,175,106,0.12)] text-[#4caf6a]';
    case 'SEND_MODMAIL_ALERT':
      return 'bg-[rgba(139,126,200,0.12)] text-[#8b7ec8]';
    default:
      return 'bg-[rgba(255,255,255,0.06)] text-[#d4cfc6]';
  }
}

export function decisionTone(decision: RunTestDecision): string {
  if (decision.action === 'ALLOW') {
    return 'border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)]';
  }
  if (decision.confidence < decision.threshold) {
    return 'border-[rgba(207,143,62,0.18)] bg-[rgba(207,143,62,0.08)]';
  }
  return decision.mode === 'ENFORCE'
    ? 'border-[rgba(76,175,106,0.18)] bg-[rgba(76,175,106,0.08)]'
    : 'border-[rgba(90,155,207,0.18)] bg-[rgba(90,155,207,0.08)]';
}
