import type { AgentFile, AuditRecord } from '../../shared/api';
import { completeAiText, parseJsonResponse } from './ai';

function allowedActions(agent: AgentFile): string[] {
  return [
    agent.capabilities.remove ? 'REMOVE' : '',
    agent.capabilities.filter ? 'FILTER' : '',
    agent.capabilities.approve ? 'APPROVE' : '',
    agent.capabilities.lockThread ? 'LOCK_THREAD' : '',
    agent.capabilities.sendModmailAlert ? 'SEND_MODMAIL_ALERT' : '',
  ].filter(Boolean);
}

function keywordMatch(agent: AgentFile, text: string): string | null {
  const lower = text.toLowerCase();
  for (const keyword of agent.failsafeKeywords) {
    if (lower.includes(keyword.toLowerCase())) {
      return keyword;
    }
  }
  return null;
}

async function aiDecision(agent: AgentFile, kind: 'post' | 'comment', text: string, subredditName?: string, subredditDescription?: string) {
  const allowed = allowedActions(agent);
  if (!allowed.length) {
    return null;
  }

  try {
    const { text: responseText } = await completeAiText({
      mode: 'json',
      temperature: 0.1,
      system: `You are a Reddit moderation agent named ${agent.name} running on the subreddit r/${subredditName || 'unknown'}.
${subredditDescription ? `Subreddit Description: ${subredditDescription}\n` : ''}Agent summary: ${agent.description || 'No summary provided.'}
Agent mode: ${agent.mode}
Failsafe keywords: ${agent.failsafeKeywords.join(', ') || 'none'}

Follow this agent policy exactly:
${agent.body}

You may only recommend these actions: ${allowed.join(', ')}.
Return strict JSON only: {"action":"ALLOW","reason":"short reason","confidence":0}`,
      prompt: `Entity type: ${kind}

Text:
${text}

Return strict JSON with keys action, reason, confidence.
- action must be one of ${allowed.join(', ')}, or ALLOW if the content is fine.
- When the content clearly violates the agent's policy, pick the most appropriate action from the allowed list.
- When content is ambiguous or does not clearly violate policy, use ALLOW.
- confidence must be 0 to 100. Use low confidence (0-50) when not sure. Use medium (51-74) when leaning but not certain. Use high (75-100) when clearly violating the rules.
- Be conservative about ambiguous content. Use the Ignore guidance.
- reason must be specific and under 100 characters (Reddit API limit).`,
    });

    const parsed = parseJsonResponse<{
      action?: string;
      reason?: string;
      confidence?: number;
    }>(responseText);
    if (!parsed) {
      console.error('AI DECISION FAILED TO PARSE JSON:', responseText);
      return null;
    }
    console.log('AI DECISION PARSED:', JSON.stringify(parsed));

    const action =
      typeof parsed.action === 'string' && allowed.includes(parsed.action)
        ? parsed.action
        : 'ALLOW';
    const confidence = Number(parsed.confidence ?? 0);

    return {
      action,
      confidence: Number.isFinite(confidence)
        ? Math.max(0, Math.min(100, Math.round(confidence)))
        : 0,
      reason:
        typeof parsed.reason === 'string' && parsed.reason.trim()
          ? parsed.reason.trim().slice(0, 100)
          : 'No reason provided.',
    };
  } catch (error: unknown) {
    console.error('AI DECISION THREW ERROR:', error instanceof Error ? error.message : String(error));
    return null;
  }
}

export async function runAgentFactory(options: {
  agents: AgentFile[];
  kind: 'post' | 'comment';
  text: string;
  subredditName?: string;
  subredditDescription?: string;
  includePaused?: boolean;
}): Promise<{
  decisions: Array<{
    agentId: string;
    agentName: string;
    action: string;
    confidence: number;
    threshold: number;
    mode: AgentFile['mode'];
    source: 'keyword' | 'ai' | 'none';
    reason: string;
  }>;
  winner: AuditRecord | null;
}> {
  const { agents, kind, text, subredditName, subredditDescription, includePaused = false } = options;
  const decisions: Array<{
    agentId: string;
    agentName: string;
    action: string;
    confidence: number;
    threshold: number;
    mode: AgentFile['mode'];
    source: 'keyword' | 'ai' | 'none';
    reason: string;
  }> = [];

  for (const agent of agents) {
    const triggerEnabled =
      kind === 'comment' ? agent.triggers.onCommentCreate : agent.triggers.onPostCreate;
    if ((!includePaused && agent.status !== 'ACTIVE') || !triggerEnabled) {
      continue;
    }

    const keyword = keywordMatch(agent, text);
    if (keyword) {
      const ai = await aiDecision(agent, kind, text, subredditName, subredditDescription);
      if (ai) {
        decisions.push({
          agentId: agent.id,
          agentName: agent.name,
          action: ai.action,
          confidence: ai.confidence,
          threshold: agent.confidenceThreshold,
          mode: agent.mode,
          source: 'keyword',
          reason: ai.reason,
        });
      } else {
        decisions.push({
          agentId: agent.id,
          agentName: agent.name,
          action: 'ALLOW',
          confidence: 0,
          threshold: agent.confidenceThreshold,
          mode: agent.mode,
          source: 'keyword',
          reason: `Matched failsafe keyword "${keyword}".`,
        });
      }
      continue;
    }

    const ai = await aiDecision(agent, kind, text, subredditName, subredditDescription);
    if (ai) {
      decisions.push({
        agentId: agent.id,
        agentName: agent.name,
        action: ai.action,
        confidence: ai.confidence,
        threshold: agent.confidenceThreshold,
        mode: agent.mode,
        source: 'ai',
        reason: ai.reason,
      });
      continue;
    }

    decisions.push({
      agentId: agent.id,
      agentName: agent.name,
      action: 'ALLOW',
      confidence: 0,
      threshold: agent.confidenceThreshold,
      mode: agent.mode,
      source: 'none',
      reason: 'No keyword or AI match (Evaluation failed).',
    });
  }

  const ranked = decisions
    .filter((item) => item.action !== 'ALLOW' && item.confidence >= item.threshold)
    .sort((a, b) => b.confidence - a.confidence);

  const winning = ranked[0];
  if (!winning) {
    return { decisions, winner: null };
  }

  const lane: AuditRecord['lane'] =
    winning.action === 'LOCK_THREAD' || winning.action === 'REMOVE'
      ? 'ACT_NOW'
      : 'REVIEW_NEXT';

  return {
    decisions,
    winner: {
      id: `audit_${Date.now()}`,
      agentId: winning.agentId,
      agentName: winning.agentName,
      entityType: kind,
      lane,
      action: winning.action,
      reason: winning.reason,
      confidence: winning.confidence,
      mode: winning.mode,
      actionApplied: false,
      createdAt: Date.now(),
    },
  };
}
