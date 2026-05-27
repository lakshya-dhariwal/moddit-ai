import type { AgentFile, AuditRecord } from '../../shared/api';

type WinnerRecord = Omit<AuditRecord, 'agentCategory' | 'entityId' | 'title' | 'contentPreview' | 'targetUrl' | 'actionApplied'>;

export function postUrl(postId: string, permalink?: string | null): string {
  return permalink ? `https://reddit.com${permalink}` : `https://reddit.com/comments/${postId}`;
}

export function commentUrl(
  postId: string,
  commentId: string,
  permalink?: string | null
): string {
  return permalink
    ? `https://reddit.com${permalink}`
    : `https://reddit.com/comments/${postId}/_/${commentId}`;
}

export function moderationReason(agent: AgentFile | undefined, reason: string): string {
  if (!agent) {
    return reason;
  }

  return `[${agent.name}] ${reason}`.slice(0, 100);
}

export function shouldApplyWinner(agent: AgentFile | undefined, fallbackMode: AuditRecord['mode']): boolean {
  return (agent?.mode ?? fallbackMode) === 'ENFORCE';
}

export function buildPostAuditRecord(options: {
  winner: WinnerRecord;
  winnerAgent?: AgentFile;
  post: {
    id: string;
    title: string;
    selftext?: string | null;
    url?: string | null;
    permalink?: string | null;
  };
}): AuditRecord {
  const { winner, winnerAgent, post } = options;
  const text = `${post.title}\n${post.selftext ?? ''}\n${post.url ?? ''}`;

  return {
    ...winner,
    agentCategory: winnerAgent?.category ?? 'Custom',
    entityId: post.id,
    title: post.title,
    contentPreview: text.slice(0, 280),
    targetUrl: postUrl(post.id, post.permalink),
    mode: winnerAgent?.mode ?? winner.mode,
    actionApplied: shouldApplyWinner(winnerAgent, winner.mode),
  };
}

export function buildCommentAuditRecord(options: {
  winner: WinnerRecord;
  winnerAgent?: AgentFile;
  comment: {
    id: string;
    body: string;
    postId: string;
    permalink?: string | null;
  };
}): AuditRecord {
  const { winner, winnerAgent, comment } = options;

  return {
    ...winner,
    agentCategory: winnerAgent?.category ?? 'Custom',
    entityId: comment.id,
    title: 'Comment',
    contentPreview: comment.body.slice(0, 280),
    targetUrl: commentUrl(comment.postId, comment.id, comment.permalink),
    mode: winnerAgent?.mode ?? winner.mode,
    actionApplied: shouldApplyWinner(winnerAgent, winner.mode),
  };
}
