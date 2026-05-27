import type {
  AgentCapabilities,
  AgentExamples,
  AgentFile,
  AgentMode,
  RefineAgentRequest,
  AgentTriggers,
  GenerateAgentRequest,
  SubredditContext,
} from '../../shared/api';
import {
  inferIconName,
  sanitizeIconName,
  supportedDicebearIcons,
} from '../../shared/agentVisuals';
import { completeAiText, parseJsonResponse } from './ai';
import { blankAgent } from './templates';

const stopWords = new Set([
  'about',
  'agent',
  'alerts',
  'allow',
  'and',
  'behavior',
  'create',
  'custom',
  'detect',
  'discussion',
  'flag',
  'for',
  'from',
  'ignore',
  'into',
  'moderation',
  'moderator',
  'neutral',
  'obvious',
  'people',
  'post',
  'posts',
  'reddit',
  'remove',
  'request',
  'that',
  'the',
  'their',
  'them',
  'this',
  'users',
  'wallet',
  'wallets',
  'with',
]);

function derivePromptKeywords(prompt: string): string[] {
  const lower = prompt.toLowerCase();
  if (lower.includes('self-promo') || lower.includes('self promo') || lower.includes('launch')) {
    return [
      'sign up now',
      'waitlist',
      'just launched',
      'limited offer',
      'founder',
      'check out my tool',
      'product launch',
      'early access',
    ];
  }

  if (lower.includes('tox') || lower.includes('harass') || lower.includes('abuse')) {
    return [
      'idiot',
      'shut up',
      'trash',
      'fraud',
      'stupid',
      'kill yourself',
      'get lost',
      'nobody wants you here',
    ];
  }

  const phraseMatches = [
    'telegram',
    'discord',
    'dm',
    'dm me',
    'wallet drain',
    'wallet signup',
    'presale',
    'airdrop',
    'crypto',
    'token sale',
    'contract address',
    'guaranteed returns',
    'affiliate',
    'bit.ly',
    'tinyurl',
  ].filter((phrase) => lower.includes(phrase));

  if (phraseMatches.length) {
    return [...new Set(phraseMatches)].slice(0, 8);
  }

  const wordMatches = lower
    .split(/[^a-z0-9./]+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 4 && !stopWords.has(item));

  return [...new Set([...phraseMatches, ...wordMatches])].slice(0, 8);
}

function normalizeKeywords(keywords: string[], prompt: string): string[] {
  const derived = derivePromptKeywords(prompt);
  const cleaned = keywords
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return [...new Set(cleaned.length ? cleaned : derived)].slice(0, 8);
}

function inferAgentName(prompt: string): string {
  const lower = prompt.toLowerCase();
  if (lower.includes('crypto')) return 'Crypto Funnel Watch';
  if (lower.includes('self-promo') || lower.includes('self promo')) {
    return 'Self-Promo Watch';
  }
  if (lower.includes('link spam') || lower.includes('bit.ly') || lower.includes('tinyurl')) {
    return 'Link Spam Watch';
  }
  if (lower.includes('tox') || lower.includes('harass') || lower.includes('abuse')) {
    return 'Toxicity Watch';
  }

  const tokens = prompt
    .split(/[^a-z0-9]+/i)
    .map((item) => item.trim())
    .filter((item) => item.length >= 4 && !stopWords.has(item.toLowerCase()))
    .slice(0, 4)
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1).toLowerCase());

  return tokens.length ? `${tokens.join(' ')} Agent` : 'Custom Agent';
}

function inferCapabilitiesFromPrompt(prompt: string): Partial<AgentCapabilities> {
  const lower = prompt.toLowerCase();

  return {
    filter: true,
    remove:
      lower.includes('remove') ||
      lower.includes('scam') ||
      lower.includes('crypto') ||
      lower.includes('malware'),
    approve: lower.includes('approve') || lower.includes('allow edge'),
    lockThread:
      lower.includes('lock thread') ||
      lower.includes('heated') ||
      lower.includes('dogpile') ||
      lower.includes('tox'),
    sendModmailAlert:
      lower.includes('alert') || lower.includes('escalate') || lower.includes('notify'),
    modNote:
      lower.includes('repeat') || lower.includes('history') || lower.includes('pattern'),
  };
}

function inferTriggersFromPrompt(prompt: string): Partial<AgentTriggers> {
  const lower = prompt.toLowerCase();

  return {
    onPostCreate: !lower.includes('comments only'),
    onCommentCreate: !lower.includes('posts only'),
  };
}

function normalizedRequest(input: string | GenerateAgentRequest): GenerateAgentRequest {
  return typeof input === 'string' ? { prompt: input } : input;
}

function mergeTriggers(input?: Partial<AgentTriggers>): AgentTriggers {
  return {
    onPostCreate: input?.onPostCreate ?? true,
    onCommentCreate: input?.onCommentCreate ?? true,
  };
}

function mergeCapabilities(input?: Partial<AgentCapabilities>): AgentCapabilities {
  return {
    filter: input?.filter ?? true,
    remove: input?.remove ?? false,
    approve: input?.approve ?? false,
    lockThread: input?.lockThread ?? false,
    sendModmailAlert: input?.sendModmailAlert ?? true,
    modNote: input?.modNote ?? true,
  };
}

function cleanExampleLines(items: string[]): string[] {
  return [...new Set(items.map((item) => item.trim()).filter(Boolean))].slice(0, 3);
}

function inferExamples(prompt: string, notes: string[]): AgentExamples {
  const lower = `${prompt}\n${notes.join('\n')}`.toLowerCase();
  const snippet = prompt.slice(0, 80).trim();
  const noteSnippet = notes.join(', ').slice(0, 80).trim();

  function makeExamples(flag: string[], allow: string[]): AgentExamples {
    return { flag, allow };
  }

  if (lower.includes('crypto') || lower.includes('scam') || lower.includes('wallet') || lower.includes('pump') || lower.includes('token')) {
    return makeExamples(
      [
        'Bro I guarantee 100x returns on this coin if you buy right now, join my private telegram alpha chat!',
        'Honestly the best way to secure your bags right now is to use this new dex. Here is my invite link.',
      ],
      [
        'I think the new SEC rulings might actually provide some clarity for stablecoin issuers in the long run.',
        'A quick guide on hardware wallets vs hot wallets. Stay safe out there.',
      ]
    );
  }

  if (
    lower.includes('self-promo') || lower.includes('self promo') || lower.includes('launch') ||
    lower.includes('promo') || lower.includes('advertise') || lower.includes('selfpromo')
  ) {
    return makeExamples(
      [
        'Hey guys we just launched our new AI tool, it does everything! Sign up now at the link below!',
        'What do you guys think is the best way to manage your tasks? Btw I built this new app, check it out here!',
      ],
      [
        'Hey r/startups, I built this landing page for my indie app. I am struggling with the hero section. Thoughts?',
        'Thanks for the feedback on my last post! I updated the design based on your suggestions.',
      ]
    );
  }

  if (lower.includes('link') || lower.includes('domain') || lower.includes('bit.ly') || lower.includes('tinyurl') || lower.includes('referral')) {
    return makeExamples(
      [
        'Claim your free reward now!! bit.ly/spam-link-123',
        'If you want to earn fast cash online just click here tinyurl.com/earn-now',
      ],
      [
        'If you are looking for the official docs on this API, you can find them here.',
        'I wrote a blog post explaining how the React reconciliation algorithm works under the hood.',
      ]
    );
  }

  if (
    lower.includes('tox') || lower.includes('abuse') || lower.includes('harass') ||
    lower.includes('insult') || lower.includes('hate') || lower.includes('spam') ||
    lower.includes('troll') || lower.includes('toxic') || lower.includes('attack')
  ) {
    return makeExamples(
      [
        'You are actually an idiot if you think this is a good idea. Shut up and delete your account.',
        'Are you guys really this stupid? This takes 5 seconds to google you absolute morons.',
      ],
      [
        'I strongly disagree with this approach. The architecture is totally flawed and will fail at scale.',
        'This product feels like a step backwards. The UI is clunky and the pricing is way too high.',
      ]
    );
  }

  if (lower.includes('low effort') || lower.includes('quality') || lower.includes('shitpost') || lower.includes('repost')) {
    return makeExamples(
      [
        'lol just saw this meme on twitter 5 minutes ago reposting here for karma',
        'Does anyone else think [popular opinion]?? upvote if you agree',
      ],
      [
        'I spent the last 3 months building this tool and wanted to share what I learned about state management.',
        'Here is a detailed comparison of the three main approaches to caching in distributed systems.',
      ]
    );
  }

  if (lower.includes('spoil') || lower.includes('leak') || lower.includes('nsfw')) {
    return makeExamples(
      [
        'Can you believe Darth Vader is Lukes father? Just watched episode 5 for the first time!',
        'The big twist at the end of the new show is that the main character was dead the whole time.',
      ],
      [
        'I just finished episode 3 and I have a theory about where the story is going next.',
        'Make sure to tag your post as spoiler if it discusses anything from the latest episode.',
      ]
    );
  }

  return makeExamples(
    [
      `[Flag example] Content violating: ${snippet || 'the described policy'}.`,
      `[Flag example] Another case of: ${noteSnippet || snippet || 'the policy violation'}.`,
    ],
    [
      `[Allow example] Legitimate content matching: ${snippet || 'normal discussion'}.`,
      `[Allow example] Edge case that should still be allowed per: ${noteSnippet || snippet || 'the guidance'}.`,
    ]
  );
}

function mergeExamples(options: {
  parsed?: Partial<AgentExamples> | null;
  prompt: string;
  notes: string[];
  requestAllowExamples?: string[];
  requestFlagExamples?: string[];
  existingExamples?: AgentExamples;
}): AgentExamples {
  const fallback = inferExamples(options.prompt, options.notes);

  return {
    flag: cleanExampleLines(
      options.requestFlagExamples?.length
        ? options.requestFlagExamples
        : Array.isArray(options.parsed?.flag)
          ? options.parsed?.flag
          : options.existingExamples?.flag?.length
            ? options.existingExamples.flag
          : fallback.flag
    ),
    allow: cleanExampleLines(
      options.requestAllowExamples?.length
        ? options.requestAllowExamples
        : Array.isArray(options.parsed?.allow)
          ? options.parsed?.allow
          : options.existingExamples?.allow?.length
            ? options.existingExamples.allow
          : fallback.allow
    ),
  };
}

function builderContext(request: GenerateAgentRequest) {
  const notes = request.notes?.map((note) => note.trim()).filter(Boolean) ?? [];
  const allowExamples =
    request.allowExamples?.map((item) => item.trim()).filter(Boolean) ?? [];
  const flagExamples =
    request.flagExamples?.map((item) => item.trim()).filter(Boolean) ?? [];
  const prompt = request.prompt.trim();
  const triggers = mergeTriggers(request.triggers);
  const capabilities = mergeCapabilities(request.capabilities);
  const mode: AgentMode = request.mode === 'ENFORCE' ? 'ENFORCE' : 'ASSIST';
  const confidenceThreshold = Math.max(
    1,
    Math.min(100, Math.round(request.confidenceThreshold ?? 75))
  );

  return {
    prompt,
    agentId: request.agentId?.trim() || null,
    notes,
    allowExamples,
    flagExamples,
    transcript: [prompt, ...notes].filter(Boolean).join('\n- '),
    triggers,
    capabilities,
    mode,
    confidenceThreshold,
  };
}

export function generatedAgentFallback(
  input: string | GenerateAgentRequest,
  subredditName: string
): AgentFile {
  const seed = blankAgent();
  const request = normalizedRequest(input);
  const context = builderContext(request);
  const trimmed = context.prompt;
  const fallbackTriggers = mergeTriggers({
    ...inferTriggersFromPrompt(trimmed),
    ...(request.triggers ?? {}),
  });
  const fallbackCapabilities = mergeCapabilities({
    ...inferCapabilitiesFromPrompt([trimmed, ...context.notes].join('\n')),
    ...(request.capabilities ?? {}),
  });
  const fallbackExamples = mergeExamples({
    prompt: trimmed,
    notes: context.notes,
    requestAllowExamples: context.allowExamples,
    requestFlagExamples: context.flagExamples,
  });

  return {
    ...seed,
    id: context.agentId ?? seed.id,
    name: inferAgentName(trimmed),
    icon: inferIconName([trimmed, ...context.notes].join('\n')),
    description: trimmed
      ? `Moderator-configured agent for r/${subredditName}: ${trimmed.slice(0, 120)}`
      : seed.description,
    mode: context.mode,
    confidenceThreshold: context.confidenceThreshold,
    body: `# Goal\n${trimmed || 'Monitor a narrow moderation problem for this subreddit.'}\n\n# Trigger plan\n- ${fallbackTriggers.onPostCreate ? 'Run on new posts.' : 'Do not run on new posts.'}\n- ${fallbackTriggers.onCommentCreate ? 'Run on new comments.' : 'Do not run on new comments.'}\n\n# Rules\n- Flag content that clearly matches the request above.\n- Protect educational, neutral, and context-rich discussion that stays in public.\n- Prefer filtering and moderator review when the signal is ambiguous.\n- Keep the rule narrow enough that a moderator can explain why the action happened.\n\n# Escalate\n- Escalate when the pattern is clearly risky, repeated, or likely to derail the thread.\n\n# Ignore\n- Keep legitimate builder discussion, transparent feedback requests, and good-faith questions visible.\n\n# Examples to flag\n- ${fallbackExamples.flag.join('\n- ')}\n\n# Examples to allow\n- ${fallbackExamples.allow.join('\n- ')}\n\n# Actions\n- Filter: ${fallbackCapabilities.filter ? 'enabled' : 'disabled'}\n- Remove: ${fallbackCapabilities.remove ? 'enabled' : 'disabled'}\n- Approve: ${fallbackCapabilities.approve ? 'enabled' : 'disabled'}\n- Lock thread: ${fallbackCapabilities.lockThread ? 'enabled' : 'disabled'}\n- Send modmail: ${fallbackCapabilities.sendModmailAlert ? 'enabled' : 'disabled'}\n- Save mod note: ${fallbackCapabilities.modNote ? 'enabled' : 'disabled'}\n\n# Reason format\n- Keep reasons under 100 characters (Reddit API limit). Tell moderators exactly which pattern matched and which action was chosen.`,
    triggers: fallbackTriggers,
    capabilities: fallbackCapabilities,
    examples: fallbackExamples,
    failsafeKeywords: normalizeKeywords(
      [trimmed, ...context.notes]
        .join('\n')
        .split(/[,.\n]/)
        .map((item) => item.trim().toLowerCase())
        .filter((item) => item.length >= 4),
      [trimmed, ...context.notes].join('\n')
    ),
  };
}

export async function generateAgentFromPrompt(
  input: string | GenerateAgentRequest,
  subredditContext: string | SubredditContext
): Promise<AgentFile> {
  const request = normalizedRequest(input);
  const context = builderContext(request);
  const trimmed = context.prompt;
  const subName = typeof subredditContext === 'string' ? subredditContext : subredditContext.name;

  if (!trimmed) {
    return generatedAgentFallback('Create a focused moderation agent.', subName);
  }

  const subDescription = typeof subredditContext === 'string' ? '' : `Subreddit Description:\n${subredditContext.description || 'None'}\n\n`;
  const subRules = typeof subredditContext === 'string' ? '' : `Subreddit Rules:\n${subredditContext.rules || 'None'}\n\n`;

  try {
    const { text } = await completeAiText({
      mode: 'json',
      temperature: 0.2,
      system:
        'You are an expert Trust & Safety engineer designing high-quality moderation agents for Reddit. Produce clear, extremely detailed, operational instruction files (body). Write creative, professional agent names. You MUST provide highly realistic Reddit-style examples that match the exact tone of a user. ALWAYS return strict JSON only.',
      prompt: `Subreddit: r/${subName}\n\n${subDescription}${subRules}Primary user request:\n${trimmed}\n\nBuilder follow-up notes:\n- ${context.notes.join('\n- ') || 'None'}\n\nAllow examples the moderator already wants preserved:\n- ${context.allowExamples.join('\n- ') || 'None'}\n\nFlag examples the moderator definitely wants caught:\n- ${context.flagExamples.join('\n- ') || 'None'}\n\nAvailable Devvit moderation actions:\n- FILTER: send suspicious content into the mod queue for review\n- REMOVE: remove obvious violations immediately\n- APPROVE: explicitly allow a good edge case\n- LOCK_THREAD: lock a heated comment thread\n- SEND_MODMAIL_ALERT: notify mods through modmail\n- MOD_NOTE: add a mod note for future context\n\nTrigger preferences:\n- New post: ${context.triggers.onPostCreate ? 'enabled' : 'disabled'}\n- New comment: ${context.triggers.onCommentCreate ? 'enabled' : 'disabled'}\n\nAction preferences:\n- Filter: ${context.capabilities.filter ? 'allowed' : 'not allowed'}\n- Remove: ${context.capabilities.remove ? 'allowed' : 'not allowed'}\n- Approve: ${context.capabilities.approve ? 'allowed' : 'not allowed'}\n- Lock thread: ${context.capabilities.lockThread ? 'allowed' : 'not allowed'}\n- Send modmail: ${context.capabilities.sendModmailAlert ? 'allowed' : 'not allowed'}\n- Save mod note: ${context.capabilities.modNote ? 'allowed' : 'not allowed'}\n\nRequested rollout mode: ${context.mode}\nRequested confidence threshold: ${context.confidenceThreshold}\n\nReturn strict JSON with this shape:\n{\n  "name": "short agent name",\n  "icon": "${supportedDicebearIcons.join(' | ')}",\n  "category": "Content Safety | Spam Prevention | Community Health | Engagement | Custom",\n  "description": "one sentence",\n  "mode": "ASSIST | ENFORCE",\n  "confidenceThreshold": 75,\n  "body": "markdown instructions with sections Goal, Trigger plan, Rules, Escalate, Ignore, Actions, Reason format. ESCAPE NEWLINES AS \\n",\n  "triggers": { "onPostCreate": true, "onCommentCreate": true },\n  "capabilities": {\n    "filter": true,\n    "remove": false,\n    "approve": false,\n    "lockThread": false,\n    "sendModmailAlert": true,\n    "modNote": true\n  },\n  "examples": {\n    "flag": ["<generate a specific realistic example of content that should be caught>", "<generate another realistic flag example>"],\n    "allow": ["<generate a specific realistic example of content that should be allowed>", "<generate another realistic allow example>"]\n  },\n  "samples": {\n    "pass": "<generate realistic user text that should pass>",\n    "fail": "<generate realistic user text that should fail>"\n  },\n  "failsafeKeywords": ["keyword", "keyword"]\n}\n\nRules:\n- Make the \`body\` field an extensive, rigorous moderation playbook. Use bolding and bullet points. Describe EXACTLY what the agent should look for.\n- The \`name\` must be professional (e.g. "Wallet Drain Watch", "Toxic Pile-on Monitor").\n- The examples MUST be highly realistic Reddit user quotes, NOT descriptive placeholders. E.g., "Bro I guarantee 100x returns" NOT "A user posting a crypto scam".\n- Choose a relevant icon and category.\n- Actions MUST align with capabilities.\n- Default to ASSIST unless obviously narrow.`,
    });

    const parsed = parseJsonResponse<Partial<AgentFile>>(text);
    if (!parsed) {
      return generatedAgentFallback(request, subName);
    }

    const seed = blankAgent();
    const computedExamples = mergeExamples({
      parsed: parsed.examples,
      prompt: trimmed,
      notes: context.notes,
      requestAllowExamples: context.allowExamples,
      requestFlagExamples: context.flagExamples,
    });
    const computedSamples = parsed.samples?.pass && parsed.samples?.fail
      ? { pass: String(parsed.samples.pass), fail: String(parsed.samples.fail) }
      : { pass: computedExamples.allow[0] || 'sample pass', fail: computedExamples.flag[0] || 'sample fail' };

    return {
      ...seed,
      id: context.agentId ?? seed.id,
      name:
        typeof parsed.name === 'string' && parsed.name.trim()
          ? parsed.name.trim().slice(0, 48)
          : inferAgentName(trimmed),
      icon:
        sanitizeIconName(typeof parsed.icon === 'string' ? parsed.icon : '')
          ?? inferIconName([trimmed, ...context.notes].join('\n')),
      category:
        typeof parsed.category === 'string' && parsed.category.trim()
          ? parsed.category.trim()
          : seed.category,
      description:
        typeof parsed.description === 'string' && parsed.description.trim()
          ? parsed.description.trim().slice(0, 180)
          : seed.description,
      mode: request.mode ?? (parsed.mode === 'ENFORCE' ? 'ENFORCE' : 'ASSIST'),
      confidenceThreshold: Math.max(
        1,
        Math.min(
          100,
          Math.round(Number(parsed.confidenceThreshold ?? context.confidenceThreshold))
        )
      ),
      body:
        typeof parsed.body === 'string' && parsed.body.trim()
          ? parsed.body.trim()
          : seed.body,
      triggers: mergeTriggers({
        ...inferTriggersFromPrompt(trimmed),
        ...(parsed.triggers ?? {}),
        ...(request.triggers ?? {}),
      }),
      capabilities: mergeCapabilities({
        ...inferCapabilitiesFromPrompt([trimmed, ...context.notes].join('\n')),
        ...(parsed.capabilities ?? {}),
        ...(request.capabilities ?? {}),
      }),
      examples: computedExamples,
      samples: computedSamples,
      failsafeKeywords: Array.isArray(parsed.failsafeKeywords)
        ? normalizeKeywords(
            parsed.failsafeKeywords.map((item) => String(item)),
            [trimmed, ...context.notes].join('\n')
          )
        : normalizeKeywords(seed.failsafeKeywords, [trimmed, ...context.notes].join('\n')),
    };
  } catch (e) {
    console.error('AI agent generation failed, using fallback:', e);
    return generatedAgentFallback(request, subName);
  }
}

export async function refineAgentFromPrompt(
  request: RefineAgentRequest,
  subredditContext?: string | SubredditContext
): Promise<AgentFile> {
  const nextPrompt = request.prompt.trim();
  const subDescription = typeof subredditContext === 'object' ? `\nSubreddit Description:\n${subredditContext.description || 'None'}\n` : '';
  const subRules = typeof subredditContext === 'object' ? `\nSubreddit Rules:\n${subredditContext.rules || 'None'}\n` : '';

  if (!nextPrompt) {
    return request.agent;
  }

  try {
    const { text } = await completeAiText({
      mode: 'json',
      temperature: 0.2,
      system:
        'You refine an existing Reddit moderation agent. Preserve the agent identity, keep scope tight, and return strict JSON only. You are an expert Trust & Safety engineer.',
      prompt: `Current agent:\n${JSON.stringify(request.agent, null, 2)}\n${subDescription}${subRules}\nModerator change request:\n${nextPrompt}\n\nReturn strict JSON:\n{\n  "name": "updated name if needed",\n  "description": "updated short summary",\n  "mode": "ASSIST | ENFORCE",\n  "confidenceThreshold": 75,\n  "body": "updated markdown instructions. ESCAPE ALL NEWLINES AS \\n",\n  "triggers": { "onPostCreate": true, "onCommentCreate": true },\n  "capabilities": {\n    "filter": true,\n    "remove": false,\n    "approve": false,\n    "lockThread": false,\n    "sendModmailAlert": true,\n    "modNote": true\n  },\n  "examples": {\n    "flag": ["<generate a specific realistic example of content that should be caught>", "<generate another realistic flag example>"],\n    "allow": ["<generate a specific realistic example of content that should be allowed>", "<generate another realistic allow example>"]\n  },\n  "samples": {\n    "pass": "<generate realistic user text that should pass>",\n    "fail": "<generate realistic user text that should fail>"\n  },\n  "failsafeKeywords": ["keyword", "keyword"]\n}\n\nRules:\n- You may change triggers, capabilities, confidenceThreshold, and mode if the moderator request implies a change in behavior.\n- If the request does not imply changes to these settings, keep them the same as the current agent.\n- Keep the Ignore guidance explicit.\n- Keep examples highly realistic Reddit user quotes, NOT descriptive placeholders. E.g., "Bro I guarantee 100x returns" NOT "A user posting a crypto scam".\n- Provide realistic sample text for both pass and fail scenarios.\n- Return plain JSON only.`,
    });

    const parsed = parseJsonResponse<Partial<AgentFile>>(text);
    if (!parsed) {
      return request.agent;
    }

    return applyRefinement(request, parsed);
  } catch {
    return request.agent;
  }
}

export function applyRefinement(
  request: RefineAgentRequest,
  parsed: Partial<AgentFile>
): AgentFile {
  const nextPrompt = request.prompt.trim();
  const computedExamples = mergeExamples({
    parsed: parsed.examples,
    prompt: request.agent.body,
    notes: [nextPrompt],
    existingExamples: request.agent.examples,
  });
  const computedSamples = parsed.samples?.pass && parsed.samples?.fail
    ? { pass: String(parsed.samples.pass), fail: String(parsed.samples.fail) }
    : { pass: computedExamples.allow[0] || request.agent.examples.allow[0] || 'sample pass', fail: computedExamples.flag[0] || request.agent.examples.flag[0] || 'sample fail' };

  return {
      ...request.agent,
      name:
        typeof parsed.name === 'string' && parsed.name.trim()
          ? parsed.name.trim().slice(0, 48)
          : request.agent.name,
      description:
        typeof parsed.description === 'string' && parsed.description.trim()
          ? parsed.description.trim().slice(0, 180)
          : request.agent.description,
      mode: parsed.mode === 'ENFORCE' ? 'ENFORCE' : (parsed.mode === 'ASSIST' ? 'ASSIST' : request.agent.mode),
      confidenceThreshold: parsed.confidenceThreshold != null
        ? Math.max(1, Math.min(100, Math.round(Number(parsed.confidenceThreshold))))
        : request.agent.confidenceThreshold,
      body:
        typeof parsed.body === 'string' && parsed.body.trim()
          ? parsed.body.trim()
          : request.agent.body,
      triggers: mergeTriggers({
        ...request.agent.triggers,
        ...(parsed.triggers ?? {}),
      }),
      capabilities: mergeCapabilities({
        ...request.agent.capabilities,
        ...(parsed.capabilities ?? {}),
      }),
      examples: computedExamples,
      samples: computedSamples,
      failsafeKeywords: Array.isArray(parsed.failsafeKeywords)
        ? normalizeKeywords(
            parsed.failsafeKeywords.map((item) => String(item)),
            `${request.agent.body}\n${nextPrompt}`
          )
        : request.agent.failsafeKeywords,
    };
}
