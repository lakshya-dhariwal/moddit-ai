import type { AuditRecord, TriggerTelemetryEvent } from '../../shared/api';
import type { AgentFile } from '../../shared/api';
import { runAgentFactory } from './factory';
import {
  buildCommentAuditRecord,
  buildPostAuditRecord,
  moderationReason,
  shouldApplyWinner,
} from './runtimeHelpers';

export type TelemetryRecorder = (event: TriggerTelemetryEvent) => Promise<void>;

export type TriggerPost = {
  id: string;
  title: string;
  selftext?: string | null;
  url?: string | null;
  permalink?: string | null;
};

export type TriggerComment = {
  id: string;
  body: string;
  postId: string;
  permalink?: string | null;
  author?: string;
};

type ActionOptions = {
  action: string;
  entityType: 'post' | 'comment';
  entityId: string;
  reason: string;
  authorName?: string;
  agent?: AgentFile;
};

export type TriggerRuntimeAdapter = {
  getPostById: (postId: string) => Promise<{
    authorName?: string;
    postId?: string;
    remove: (isSpam: boolean) => Promise<void>;
    addRemovalNote: (options: { reasonId: string, modNote?: string }) => Promise<void>;
    approve: () => Promise<void>;
    lock: () => Promise<void>;
  }>;
  getCommentById: (commentId: string) => Promise<{
    authorName?: string;
    postId: string;
    remove: (isSpam: boolean) => Promise<void>;
    addRemovalNote: (options: { reasonId: string, modNote?: string }) => Promise<void>;
    approve: () => Promise<void>;
  }>;
  createModNotification: (options: {
    subject: string;
    bodyMarkdown: string;
  }) => Promise<void>;
  addModNote: (options: {
    subreddit: string;
    user: string;
    redditId: string;
    entityType: 'post' | 'comment';
    note: string;
  }) => Promise<void>;
};

export async function executeAgentAction(options: {
  adapter: TriggerRuntimeAdapter;
  subredditName: string;
  action: ActionOptions['action'];
  entityType: ActionOptions['entityType'];
  entityId: ActionOptions['entityId'];
  reason: ActionOptions['reason'];
  authorName?: ActionOptions['authorName'];
  agent?: ActionOptions['agent'];
}) {
  const { adapter, subredditName, action, entityType, entityId, reason, agent } = options;
  let authorName: string | undefined;
  const actionReason = moderationReason(agent, reason);

  try {
    if (entityType === 'post') {
      const post = await adapter.getPostById(entityId);
      authorName = post.authorName;
      if (action === 'REMOVE' || action === 'FILTER') {
        await post.remove(false);
        await post.addRemovalNote({ reasonId: '', modNote: actionReason.slice(0, 100) });
      } else if (action === 'APPROVE') {
        await post.approve();
      } else if (action === 'LOCK_THREAD') {
        await post.lock();
      }
    }
  } catch (e) {
    console.error('Failed to execute post action', action, 'on', entityId, ':', e);
  }

  try {
    if (entityType === 'comment') {
      const comment = await adapter.getCommentById(entityId);
      authorName = comment.authorName;
      if (action === 'REMOVE' || action === 'FILTER') {
        await comment.remove(false);
        await comment.addRemovalNote({ reasonId: '', modNote: actionReason.slice(0, 100) });
      } else if (action === 'APPROVE') {
        await comment.approve();
      } else if (action === 'LOCK_THREAD') {
        const post = await adapter.getPostById(comment.postId);
        await post.lock();
      }
    }
  } catch (e) {
    console.error('Failed to execute comment action', action, 'on', entityId, ':', e);
  }

  try {
    if (action === 'SEND_MODMAIL_ALERT') {
      await adapter.createModNotification({
        subject: agent ? `Moddit AI alert · ${agent.name}` : 'Moddit AI alert',
        bodyMarkdown: actionReason,
      });
    }
  } catch (e) {
    console.error('Failed to send modmail alert:', e);
  }

  try {
    if (agent?.capabilities.modNote && authorName) {
      await adapter.addModNote({
        subreddit: subredditName,
        user: authorName,
        redditId: entityId,
        entityType,
        note: actionReason,
      });
    }
  } catch (e) {
    console.error('Failed to add mod note for', authorName, ':', e);
  }
}

export async function handlePostCreateTrigger(options: {
  subredditName: string;
  subredditDescription?: string;
  post: TriggerPost;
  agents: AgentFile[];
  appendAudit: (subredditName: string, record: AuditRecord) => Promise<unknown>;
  adapter: TriggerRuntimeAdapter;
  recordTelemetry?: TelemetryRecorder;
}) {
  const { subredditName, subredditDescription, post, agents, appendAudit, adapter, recordTelemetry } = options;
  const text = `${post.title}\n${post.selftext ?? ''}\n${post.url ?? ''}`;
  const eligibleAgents = agents.filter(
    (agent) => agent.status === 'ACTIVE' && agent.triggers.onPostCreate
  );
  const run = await runAgentFactory({
    agents: eligibleAgents,
    kind: 'post',
    text,
    subredditName,
    subredditDescription,
  });

  if (!run.winner) {
    if (recordTelemetry) {
      await recordTelemetry({
        id: `tel_${Date.now()}_p`,
        kind: 'post',
        at: Date.now(),
        evaluatedAgentCount: eligibleAgents.length,
        applied: false,
        reason: eligibleAgents.length
          ? 'No agent matched.'
          : 'No active post-trigger agents.',
      });
    }
    return { winner: null };
  }

  const winnerAgent = agents.find((agent) => agent.id === run.winner?.agentId);
  const shouldApply = shouldApplyWinner(winnerAgent, run.winner.mode);
  await appendAudit(
    subredditName,
    buildPostAuditRecord({
      winner: run.winner,
      winnerAgent,
      post,
    })
  );

  const action = !shouldApply && run.winner.action === 'REMOVE' ? 'FILTER' : run.winner.action;
  await executeAgentAction({
    adapter,
    subredditName,
    action,
    entityType: 'post',
    entityId: post.id,
    reason: run.winner.reason,
    agent: winnerAgent,
  });

  if (recordTelemetry) {
    await recordTelemetry({
      id: `tel_${Date.now()}_p`,
      kind: 'post',
      at: Date.now(),
      evaluatedAgentCount: eligibleAgents.length,
      winnerAgentId: run.winner.agentId,
      winnerAgentName: run.winner.agentName,
      winnerAction: action,
      applied: shouldApply,
      reason: run.winner.reason,
    });
  }

  return { winner: run.winner, winnerAgent, applied: shouldApply };
}

export async function handleCommentCreateTrigger(options: {
  subredditName: string;
  subredditDescription?: string;
  comment: TriggerComment;
  agents: AgentFile[];
  appendAudit: (subredditName: string, record: AuditRecord) => Promise<unknown>;
  adapter: TriggerRuntimeAdapter;
  recordTelemetry?: TelemetryRecorder;
}) {
  const { subredditName, subredditDescription, comment, agents, appendAudit, adapter, recordTelemetry } = options;
  const eligibleAgents = agents.filter(
    (agent) => agent.status === 'ACTIVE' && agent.triggers.onCommentCreate
  );
  const run = await runAgentFactory({
    agents: eligibleAgents,
    kind: 'comment',
    text: comment.body,
    subredditName,
    subredditDescription,
  });

  if (!run.winner) {
    if (recordTelemetry) {
      await recordTelemetry({
        id: `tel_${Date.now()}_c`,
        kind: 'comment',
        at: Date.now(),
        evaluatedAgentCount: eligibleAgents.length,
        applied: false,
        reason: eligibleAgents.length
          ? 'No agent matched.'
          : 'No active comment-trigger agents.',
      });
    }
    return { winner: null };
  }

  const winnerAgent = agents.find((agent) => agent.id === run.winner?.agentId);
  const shouldApply = shouldApplyWinner(winnerAgent, run.winner.mode);
  await appendAudit(
    subredditName,
    buildCommentAuditRecord({
      winner: run.winner,
      winnerAgent,
      comment,
    })
  );

  const action = !shouldApply && run.winner.action === 'REMOVE' ? 'FILTER' : run.winner.action;
  await executeAgentAction({
    adapter,
    subredditName,
    action,
    entityType: 'comment',
    entityId: comment.id,
    reason: run.winner.reason,
    authorName: comment.author,
    agent: winnerAgent,
  });

  if (recordTelemetry) {
    await recordTelemetry({
      id: `tel_${Date.now()}_c`,
      kind: 'comment',
      at: Date.now(),
      evaluatedAgentCount: eligibleAgents.length,
      winnerAgentId: run.winner.agentId,
      winnerAgentName: run.winner.agentName,
      winnerAction: action,
      applied: shouldApply,
      reason: run.winner.reason,
    });
  }

  return { winner: run.winner, winnerAgent, applied: shouldApply };
}
