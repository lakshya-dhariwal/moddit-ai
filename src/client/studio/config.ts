import type { AgentCapabilities, QueueColumns } from '../../shared/api';

export const emptyQueue: QueueColumns = {
  actNow: [],
  reviewNext: [],
};

export const filters = [
  'All',
  'Moderation',
  'Content Safety',
  'Spam Prevention',
  'Community Health',
  'Engagement',
  'Custom',
] as const;

export const navItems = [
  { id: 'studio', label: 'Agent Studio', description: 'Prompt, inspect, publish' },
  { id: 'templates', label: 'Template Library', description: 'Moderation starters' },
  { id: 'my-agents', label: 'My Agents', description: 'Saved moderation agents' },
  { id: 'actions', label: 'Agent Actions', description: 'Queue and live trail' },
  { id: 'settings', label: 'Settings', description: 'Runtime and AI configuration' },
] as const;

export const examples = [
  'No crypto shills, catch wallet bait and Telegram funnel posts, ignore neutral education.',
  'Catch low-effort founder self-promo dressed up as discussion, but allow honest feedback asks.',
  'Surface thoughtful newcomer questions for mods, but filter suspicious DM bait from first-time posters.',
  'Escalate heated pile-ons in comments and lock threads only when personal attacks start.',
] as const;

export const capabilityMeta: Array<{
  key: keyof AgentCapabilities;
  label: string;
  detail: string;
}> = [
  {
    key: 'remove',
    label: 'Remove content',
    detail: 'Use for obvious policy violations or high-confidence abuse.',
  },
  {
    key: 'filter',
    label: 'Filter content',
    detail: 'Queue suspicious content for moderator review instead of leaving it live.',
  },
  {
    key: 'approve',
    label: 'Approve content',
    detail: 'Allow good-faith edge cases when the rules say they should stay up.',
  },
  {
    key: 'lockThread',
    label: 'Lock thread',
    detail: 'Cool down escalating conversations or pile-ons.',
  },
  {
    key: 'sendModmailAlert',
    label: 'Send modmail',
    detail: 'Alert moderators when something needs eyes quickly.',
  },
  {
    key: 'modNote',
    label: 'Save mod note',
    detail: 'Preserve context about repeat behavior patterns.',
  },
];

export type ViewId = (typeof navItems)[number]['id'];
export type AssistMode = 'enhance' | 'tighten' | 'clarify' | 'strict' | 'keywords';
export type EditorTab = 'instructions' | 'settings' | 'simulator';
export type TestScope = 'current' | 'all';
