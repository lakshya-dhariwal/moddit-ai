import { context, reddit, redis } from '@devvit/web/server';
import { T3 } from '@devvit/shared-types/tid.js';

function studioPostKey(subredditName: string): string {
  return `modit:studio-post:${subredditName}`;
}

export async function getStudioPostUrl(subredditName = context.subredditName || 'AIHackathons') {
  const postId = await redis.get(studioPostKey(subredditName));
  return postId ? `https://reddit.com/r/${subredditName}/comments/${postId}` : null;
}

export const createPost = async () => {
  const subredditName = context.subredditName || 'AIHackathons';
  const key = studioPostKey(subredditName);
  const existing = await redis.get(key);

  if (existing) {
    try {
      const post = await reddit.getPostById(T3(existing));
      return post;
    } catch {
      await redis.del(key);
    }
  }

  const post = await reddit.submitCustomPost({
    title: `Moddit AI Agent Studio · r/${subredditName}`,
  });

  await redis.set(key, post.id);
  return post;
};
