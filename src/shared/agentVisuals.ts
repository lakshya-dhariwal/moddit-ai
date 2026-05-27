import type { BackgroundType } from '@dicebear/core';
import type { AgentFile } from './api';

export const supportedDicebearIcons = [
  'cashCoin',
  'flag',
  'lightningCharge',
  'megaphone',
  'paperclip',
  'gift',
  'magic',
  'lock',
  'search',
  'globe2',
  'bug',
  'wallet',
  'envelope',
  'bell',
  'send',
] as const;

export type SupportedDicebearIcon = (typeof supportedDicebearIcons)[number];

const categoryBackgrounds: Record<string, string[]> = {
  'Content Safety': ['2a2a2a', '242424', '343434'],
  'Spam Prevention': ['302b27', '2a2724', '3a312b'],
  'Community Health': ['25282c', '23262a', '31363b'],
  Engagement: ['2c272b', '262327', '363136'],
  Custom: ['262629', '232326', '323238'],
};

function backgroundForCategory(category: string): string[] {
  return categoryBackgrounds[category] ?? ['262625', '232322', '31312f'];
}

export function sanitizeIconName(input: string | null | undefined): SupportedDicebearIcon | null {
  if (!input) {
    return null;
  }

  const normalized = input.trim();
  return supportedDicebearIcons.includes(normalized as SupportedDicebearIcon)
    ? (normalized as SupportedDicebearIcon)
    : null;
}

export function inferIconName(text: string, category = 'Custom'): SupportedDicebearIcon {
  const lower = text.toLowerCase();

  if (lower.includes('crypto') || lower.includes('token') || lower.includes('wallet')) {
    return 'cashCoin';
  }
  if (lower.includes('self-promo') || lower.includes('self promo') || lower.includes('launch')) {
    return 'megaphone';
  }
  if (lower.includes('link') || lower.includes('domain') || lower.includes('url')) {
    return 'paperclip';
  }
  if (
    lower.includes('tox') ||
    lower.includes('harass') ||
    lower.includes('abuse') ||
    lower.includes('heated')
  ) {
    return 'lightningCharge';
  }
  if (lower.includes('modmail') || lower.includes('alert')) {
    return 'bell';
  }
  if (lower.includes('new user') || lower.includes('gate') || lower.includes('trust')) {
    return 'flag';
  }
  if (lower.includes('giveaway') || lower.includes('reward') || lower.includes('prize')) {
    return 'gift';
  }
  if (lower.includes('people') || lower.includes('community')) {
    return 'globe2';
  }

  switch (category) {
    case 'Content Safety':
      return 'lock';
    case 'Spam Prevention':
      return 'paperclip';
    case 'Community Health':
      return 'flag';
    case 'Engagement':
      return 'gift';
    default:
      return 'magic';
  }
}

export function agentIconOptions(agent: Pick<AgentFile, 'icon' | 'name' | 'category'>) {
  return {
    seed: `${agent.name}:${agent.category}`,
    icon: [sanitizeIconName(agent.icon) ?? inferIconName(agent.name, agent.category)],
    backgroundType: ['gradientLinear' as BackgroundType],
    backgroundColor: backgroundForCategory(agent.category),
    size: 72,
    scale: 58,
    radius: 18,
    translateY: 0,
    translateX: 0,
  };
}
