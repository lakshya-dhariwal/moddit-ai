import { handleCommentCreateTrigger, handlePostCreateTrigger, type TriggerRuntimeAdapter } from '../src/server/core/triggerPipeline.ts';
import { templateLibrary } from '../src/server/core/templates.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  const auditRecords: Array<{ subreddit: string; record: unknown }> = [];
  const calls = {
    postFilter: [] as string[],
    postLock: 0,
    commentFilter: [] as string[],
    modmail: [] as string[],
    modNotes: [] as string[],
  };

  const postStore = new Map<string, { authorName?: string }>([['post_live', { authorName: 'post_author' }], ['post_parent', { authorName: 'parent_author' }]]);
  const commentStore = new Map<string, { authorName?: string; postId: string }>([['comment_live', { authorName: 'comment_author', postId: 'post_parent' }]]);

  const adapter: TriggerRuntimeAdapter = {
    async getPostById(postId) {
      return {
        authorName: postStore.get(postId)?.authorName,
        async remove() {},
        async filter(reason) {
          calls.postFilter.push(reason);
        },
        async approve() {},
        async lock() {
          calls.postLock += 1;
        },
      };
    },
    async getCommentById(commentId) {
      const comment = commentStore.get(commentId);
      if (!comment) {
        throw new Error(`Missing comment ${commentId}`);
      }
      return {
        authorName: comment.authorName,
        postId: comment.postId,
        async remove() {},
        async filter(reason) {
          calls.commentFilter.push(reason);
        },
        async approve() {},
      };
    },
    async createModNotification(options) {
      calls.modmail.push(options.subject);
    },
    async addModNote(options) {
      calls.modNotes.push(`${options.entityType}:${options.user}:${options.redditId}:${options.note}`);
    },
  };

  const appendAudit = async (subreddit: string, record: unknown) => {
    auditRecords.push({ subreddit, record });
  };

  const gatekeeper = templateLibrary.find((template) => template.id === 'tpl_gatekeeper');
  const toxicity = templateLibrary.find((template) => template.id === 'tpl_toxicity');

  assert(gatekeeper, 'Missing gatekeeper template.');
  assert(toxicity, 'Missing toxicity template.');

  const liveGatekeeper = { ...gatekeeper, status: 'ACTIVE' as const, mode: 'ENFORCE' as const };
  const liveToxicity = { ...toxicity, status: 'ACTIVE' as const, mode: 'ENFORCE' as const };
  const reviewHeated = {
    ...liveToxicity,
    id: 'verify_review_heated',
    name: 'Heated Thread Escalator',
    description: 'Escalates heated comment pile-ons to moderator review.',
    body: `${liveToxicity.body}\n- Escalate heated pile-ons.\n- Lock only after review.`,
    mode: 'ASSIST' as const,
    capabilities: {
      ...liveToxicity.capabilities,
      lockThread: true,
      filter: true,
    },
    failsafeKeywords: ['heated', 'pile-on', 'personal attacks'],
  };

  const postResult = await handlePostCreateTrigger({
    subredditName: 'AIHackathons',
    post: {
      id: 'post_live',
      title: 'Need help right now',
      selftext: 'DM me for the real checklist and private Discord access.',
      permalink: '/r/AIHackathons/comments/post_live/need_help_right_now/',
    },
    agents: [liveGatekeeper],
    appendAudit,
    adapter,
  });

  assert(postResult.winner?.action === 'FILTER', 'Gatekeeper should filter suspicious post.');
  assert(postResult.applied === true, 'Live gatekeeper winner should apply.');
  assert(calls.postFilter.length === 1, 'Post filter action should run exactly once.');
  assert(
    calls.postFilter[0]?.includes('[Moddit AI · Reddit Gatekeeper]'),
    'Applied post filter should include prefixed moderation reason.'
  );
  assert(calls.modNotes.some((entry) => entry.includes('post:post_author:post_live')), 'Post mod note should be recorded for the post author.');
  assert(auditRecords.length >= 1, 'Post trigger should append an audit record.');

  const commentReviewResult = await handleCommentCreateTrigger({
    subredditName: 'AIHackathons',
    comment: {
      id: 'comment_live',
      body: 'This heated pile-on is getting personal and should cool down now.',
      postId: 'post_parent',
      permalink: '/r/AIHackathons/comments/post_parent/test/comment_live/',
      author: 'comment_author',
    },
    agents: [reviewHeated],
    appendAudit,
    adapter,
  });

  assert(commentReviewResult.winner?.action === 'FILTER' || commentReviewResult.winner?.action === 'LOCK_THREAD', 'Heated thread agent should react to pile-on comment.');
  assert(commentReviewResult.applied === false, 'Review-only winner should not apply live action.');
  assert(calls.postLock === 0, 'Review-only comment winner must not lock the post.');

  const commentLiveResult = await handleCommentCreateTrigger({
    subredditName: 'AIHackathons',
    comment: {
      id: 'comment_live',
      body: 'Shut up idiot, your team is a joke and nobody wants your garbage here.',
      postId: 'post_parent',
      permalink: '/r/AIHackathons/comments/post_parent/test/comment_live/',
      author: 'comment_author',
    },
    agents: [liveToxicity],
    appendAudit,
    adapter,
  });

  assert(commentLiveResult.winner, 'Toxicity live run should produce a winner.');
  if (commentLiveResult.winner.action === 'FILTER') {
    assert(calls.commentFilter.length === 1, 'Live toxicity filter should run on the comment.');
  }
  if (commentLiveResult.winner.action === 'LOCK_THREAD') {
    assert(calls.postLock >= 1, 'Live lock-thread winner should lock the parent post.');
  }
  assert(
    auditRecords.length >= 3,
    'Trigger verification should append audit records for post, review-only comment, and live comment.'
  );

  console.log('TRIGGER_VERIFY_OK');
  console.log(
    JSON.stringify(
      {
        postWinner: postResult.winner?.action ?? null,
        reviewCommentWinner: commentReviewResult.winner?.action ?? null,
        liveCommentWinner: commentLiveResult.winner?.action ?? null,
        auditCount: auditRecords.length,
        postFilterCalls: calls.postFilter.length,
        commentFilterCalls: calls.commentFilter.length,
        postLockCalls: calls.postLock,
        modmailCalls: calls.modmail.length,
        modNoteCalls: calls.modNotes.length,
      },
      null,
      2
    )
  );
}

void main();
