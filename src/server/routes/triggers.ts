import { Hono } from 'hono';
import type {
  OnAppInstallRequest,
  OnCommentCreateRequest,
  OnPostCreateRequest,
  TriggerResponse,
} from '@devvit/web/shared';
import { context, reddit } from '@devvit/web/server';
import { T1, T3, T5 } from '@devvit/shared-types/tid.js';
import { createPost } from '../core/post';
import { appendAudit, loadAgents, recordTriggerEvent } from '../core/store';
import {
  handleCommentCreateTrigger,
  handlePostCreateTrigger,
  type TriggerRuntimeAdapter,
} from '../core/triggerPipeline';

export const triggers = new Hono();

function currentSubreddit(): string {
  return context.subredditName || 'AIHackathons';
}

const redditAdapter: TriggerRuntimeAdapter = {
  async getPostById(postId) {
    return reddit.getPostById(T3(postId));
  },
  async getCommentById(commentId) {
    return reddit.getCommentById(T1(commentId));
  },
  async createModNotification(options) {
    await reddit.modMail.createModNotification({
      subredditId: T5(context.subredditId),
      subject: options.subject,
      bodyMarkdown: options.bodyMarkdown,
    });
  },
  async addModNote(options) {
    await reddit.addModNote({
      subreddit: options.subreddit,
      user: options.user,
      redditId: options.entityType === 'post' ? T3(options.redditId) : T1(options.redditId),
      note: options.note,
    });
  },
};

triggers.post('/on-app-install', async (c) => {
  await c.req.json<OnAppInstallRequest>();
  await loadAgents(currentSubreddit());
  await createPost();
  return c.json<TriggerResponse>(
    { status: 'success', message: 'Moddit seeded starter agents and created the studio post.' },
    200
  );
});

triggers.post('/on-post-create', async (c) => {
  const input = await c.req.json<OnPostCreateRequest>();
  if (!input.post) {
    return c.json<TriggerResponse>({}, 200);
  }

  const sub = currentSubreddit();
  const agents = await loadAgents(sub);
  let subredditDescription: string | undefined;
  try {
    const sr = await reddit.getSubredditByName(sub);
    subredditDescription = sr.description;
  } catch (e) {
    //
  }

  await handlePostCreateTrigger({
    subredditName: sub,
    subredditDescription,
    post: {
      id: input.post.id,
      title: input.post.title,
      selftext: input.post.selftext,
      url: input.post.url,
      permalink: input.post.permalink,
    },
    agents,
    appendAudit,
    adapter: redditAdapter,
    recordTelemetry: (event) => recordTriggerEvent(sub, event),
  });

  return c.json<TriggerResponse>({}, 200);
});

triggers.post('/on-comment-create', async (c) => {
  const input = await c.req.json<OnCommentCreateRequest>();
  if (!input.comment) {
    return c.json<TriggerResponse>({}, 200);
  }

  const sub = currentSubreddit();
  const agents = await loadAgents(sub);
  let subredditDescription: string | undefined;
  try {
    const sr = await reddit.getSubredditByName(sub);
    subredditDescription = sr.description;
  } catch (e) {
    //
  }

  await handleCommentCreateTrigger({
    subredditName: sub,
    subredditDescription,
    comment: {
      id: input.comment.id,
      body: input.comment.body,
      postId: input.comment.postId,
      permalink: input.comment.permalink,
      author: input.comment.author,
    },
    agents,
    appendAudit,
    adapter: redditAdapter,
    recordTelemetry: (event) => recordTriggerEvent(sub, event),
  });

  return c.json<TriggerResponse>({}, 200);
});
