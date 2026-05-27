import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { applyRefinement, generateAgentFromPrompt } from '../src/server/core/agentBuilder.ts';
import { runAgentFactory } from '../src/server/core/factory.ts';
import {
  buildCommentAuditRecord,
  buildPostAuditRecord,
  moderationReason,
  shouldApplyWinner,
} from '../src/server/core/runtimeHelpers.ts';
import { blankAgent, templateLibrary } from '../src/server/core/templates.ts';
import { clearAuditRecords, pauseAgents, queueFromAudit } from '../src/server/core/store.ts';

function loadDotEnv(dotEnvPath: string): void {
  if (!fs.existsSync(dotEnvPath)) {
    return;
  }

  const raw = fs.readFileSync(dotEnvPath, 'utf8');
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function includesAllSections(body: string): boolean {
  return [
    '# Goal',
    '# Trigger plan',
    '# Rules',
    '# Escalate',
    '# Ignore',
    '# Actions',
    '# Reason format',
  ].every((section) => body.includes(section));
}

function hasPlaceholderExamples(examples: string[]): boolean {
  return examples.some(
    (example) =>
      example.includes('Example content this agent should') ||
      example.includes('Describe a post or comment this agent should catch.') ||
      example.includes('Describe a close edge case that should stay visible.')
  );
}

async function main() {
  loadDotEnv(path.resolve(process.cwd(), '../.env'));

  assert(templateLibrary.length >= 11, 'Template library should include at least 11 templates.');

  const moderationCategories = new Set(['Content Safety', 'Spam Prevention', 'Community Health']);
  const engagementCategories = new Set(['Engagement']);

  let moderationCount = 0;
  let engagementCount = 0;

  for (const template of templateLibrary) {
    if (moderationCategories.has(template.category)) moderationCount += 1;
    if (engagementCategories.has(template.category)) engagementCount += 1;

    assert(template.name.trim().length > 0, `Template ${template.id} is missing a name.`);
    assert(
      template.description.trim().length >= 24,
      `Template ${template.id} description is too short.`
    );
    assert(
      includesAllSections(template.body),
      `Template ${template.id} body is missing one or more required sections.`
    );
    assert(
      template.examples.flag.length >= 2,
      `Template ${template.id} should include at least 2 flag examples.`
    );
    assert(
      template.examples.allow.length >= 2,
      `Template ${template.id} should include at least 2 allow examples.`
    );
    assert(
      !hasPlaceholderExamples(template.examples.flag),
      `Template ${template.id} still contains placeholder flag examples.`
    );
    assert(
      !hasPlaceholderExamples(template.examples.allow),
      `Template ${template.id} still contains placeholder allow examples.`
    );
    assert(
      template.failsafeKeywords.length >= 3,
      `Template ${template.id} should include at least 3 failsafe keywords.`
    );
    assert(
      template.triggers.onPostCreate || template.triggers.onCommentCreate,
      `Template ${template.id} must run on at least one trigger.`
    );
    assert(
      Object.values(template.capabilities).some(Boolean),
      `Template ${template.id} must enable at least one capability.`
    );
  }

  assert(moderationCount >= 6, 'Template library should include a strong moderation set.');
  assert(engagementCount >= 5, 'Template library should include a strong engagement set.');

  const blank = blankAgent();
  assert(
    blank.examples.flag.length >= 2 && blank.examples.allow.length >= 2,
    'Blank agent should start with at least 2 flag and 2 allow examples.'
  );
  assert(
    !blank.examples.flag.some((example) => example.includes('Describe a post or comment')),
    'Blank agent flag examples should not use placeholder copy.'
  );
  assert(
    !blank.examples.allow.some((example) => example.includes('Describe a close edge case')),
    'Blank agent allow examples should not use placeholder copy.'
  );
  assert(
    !hasPlaceholderExamples(blank.examples.flag) && !hasPlaceholderExamples(blank.examples.allow),
    'Blank agent should not contain placeholder examples.'
  );
  assert(includesAllSections(blank.body), 'Blank agent body is missing required sections.');

  const subredditName = 'AIHackathons';
  const generated = await generateAgentFromPrompt(
    {
      prompt:
        'Catch low-effort founder self-promo dressed up as discussion, but allow honest feedback requests with enough project context.',
      triggers: { onPostCreate: true, onCommentCreate: true },
      capabilities: {
        filter: true,
        remove: false,
        approve: false,
        lockThread: false,
        sendModmailAlert: true,
        modNote: true,
      },
      mode: 'ASSIST',
      confidenceThreshold: 78,
    },
    subredditName
  );

  assert(generated.name.trim().length > 0, 'Generated agent is missing a name.');
  assert(
    generated.examples.flag.length >= 2 && generated.examples.allow.length >= 2,
    'Generated agent should include at least 2 flag and 2 allow examples.'
  );
  assert(
    !hasPlaceholderExamples(generated.examples.flag) &&
      !hasPlaceholderExamples(generated.examples.allow),
    'Generated agent should not contain placeholder examples.'
  );
  assert(
    generated.failsafeKeywords.length >= 1,
    'Generated agent should include at least one failsafe keyword.'
  );
  assert(
    includesAllSections(generated.body),
    'Generated agent body is missing required sections.'
  );

  const refined = applyRefinement(
    {
      agent: generated,
      prompt: 'Keep the same behavior but tighten the policy wording.',
    },
    {
      description: 'Refined summary for the same agent.',
      body: `${generated.body}\n- Prefer concise moderator reasons.`,
    }
  );

  assert(refined.id === generated.id, 'Refinement should preserve the agent id.');
  assert(
    JSON.stringify(refined.examples) === JSON.stringify(generated.examples),
    'Refinement should preserve existing examples when the model does not return replacements.'
  );
  assert(
    refined.description === 'Refined summary for the same agent.',
    'Refinement should apply returned descriptive changes.'
  );

  const selfPromoBadRun = await runAgentFactory({
    agents: [{ ...generated, status: 'ACTIVE' }],
    kind: 'post',
    text: 'Just launched the best AI hackathon copilot. Join our waitlist now and share it with your team for early access.',
  });
  const selfPromoGoodRun = await runAgentFactory({
    agents: [{ ...generated, status: 'ACTIVE' }],
    kind: 'post',
    text: 'We built an open-source starter for hackathon teams. No signup, free repo, and we want candid feedback on the architecture tradeoffs.',
  });
  const toxicityRun = await runAgentFactory({
    agents: templateLibrary
      .filter((agent) => agent.id === 'tpl_toxicity')
      .map((agent) => ({ ...agent, status: 'ACTIVE' as const })),
    kind: 'comment',
    text: 'Shut up idiot, your team is a joke and nobody wants your garbage here.',
  });

  assert(
    selfPromoBadRun.winner?.action === 'FILTER' || selfPromoBadRun.winner?.action === 'SEND_MODMAIL_ALERT',
    'Generated self-promo agent failed to catch obvious launch bait.'
  );
  assert(
    !selfPromoGoodRun.winner,
    'Generated self-promo agent falsely triggered on a good-faith open-source feedback request.'
  );
  assert(
    toxicityRun.winner?.action === 'FILTER' ||
      toxicityRun.winner?.action === 'LOCK_THREAD' ||
      toxicityRun.winner?.action === 'SEND_MODMAIL_ALERT',
    'Toxicity template failed to react to explicit abusive language.'
  );

  assert(selfPromoBadRun.winner, 'Bad self-promo run should produce a winner.');
  const selfPromoAgent = { ...generated, status: 'ACTIVE' as const };
  const postAuditRecord = buildPostAuditRecord({
    winner: selfPromoBadRun.winner!,
    winnerAgent: selfPromoAgent,
    post: {
      id: 'post_verify_1',
      title: 'Just launched our AI copilot',
      selftext: 'Join our waitlist now for early access.',
      url: 'https://example.com/waitlist',
      permalink: '/r/AIHackathons/comments/post_verify_1/just_launched/',
    },
  });
  assert(
    postAuditRecord.agentCategory === selfPromoAgent.category,
    'Post audit record should include the responsible agent category.'
  );
  assert(
    postAuditRecord.targetUrl?.includes('/r/AIHackathons/comments/post_verify_1/'),
    'Post audit record should include a Reddit-openable URL.'
  );
  assert(
    postAuditRecord.contentPreview?.includes('Join our waitlist now'),
    'Post audit record should preserve content preview.'
  );
  assert(postAuditRecord.actionApplied === false, 'ASSIST-mode audit should remain review-only.');

  assert(toxicityRun.winner, 'Toxicity run should produce a winner.');
  const toxicityAgent = {
    ...templateLibrary.find((agent) => agent.id === 'tpl_toxicity')!,
    status: 'ACTIVE' as const,
  };
  const commentAuditRecord = buildCommentAuditRecord({
    winner: toxicityRun.winner!,
    winnerAgent: toxicityAgent,
    comment: {
      id: 'comment_verify_1',
      body: 'Shut up idiot, your team is a joke and nobody wants your garbage here.',
      postId: 'post_verify_2',
      permalink: '/r/AIHackathons/comments/post_verify_2/demo/comment_verify_1/',
    },
  });
  assert(
    commentAuditRecord.title?.length,
    'Comment audit record should include a compact title.'
  );
  assert(
    commentAuditRecord.targetUrl?.includes('comment_verify_1'),
    'Comment audit record should include a Reddit-openable comment URL.'
  );
  assert(
    commentAuditRecord.actionApplied === true,
    'ENFORCE-mode audit should be marked as applied live.'
  );

  const queue = queueFromAudit([postAuditRecord, commentAuditRecord]);
  assert(queue.reviewNext.length >= 1, 'Queue should expose review-lane audit items.');
  assert(
    queue.actNow.length + queue.reviewNext.length + queue.clearOrWatch.length >= 2,
    'Queue should surface audit records across its visible lanes.'
  );

  const formattedReason = moderationReason(selfPromoAgent, 'Matched failsafe keyword "waitlist".');
  assert(
    formattedReason.startsWith('[Moddit AI · Self-Promo Watch]'),
    'Moderation reason should include the product and agent prefix.'
  );
  assert(
    shouldApplyWinner(selfPromoAgent, selfPromoBadRun.winner!.mode) === false,
    'ASSIST-mode winners should not apply live actions.'
  );
  assert(
    shouldApplyWinner(toxicityAgent, toxicityRun.winner!.mode) === true,
    'ENFORCE-mode winners should apply live actions.'
  );

  const opsAgents = [
    { ...templateLibrary[0]!, status: 'ACTIVE' as const, updatedAt: Date.now() },
    { ...templateLibrary[1]!, status: 'PAUSED' as const, updatedAt: Date.now() },
  ];
  const pausedAgents = pauseAgents(opsAgents);
  assert(
    pausedAgents.every((agent) => agent.status === 'PAUSED'),
    'Pause-all should pause every saved agent.'
  );
  const clearedAudit = clearAuditRecords();
  assert(clearedAudit.length === 0, 'Clear-audit should empty the stored trail.');

  console.log('PRODUCT_VERIFY_OK');
  console.log(
    JSON.stringify(
      {
        templates: {
          total: templateLibrary.length,
          moderationCount,
          engagementCount,
        },
        blankAgent: {
          flagExamples: blank.examples.flag.length,
          allowExamples: blank.examples.allow.length,
        },
        generatedAgent: {
          name: generated.name,
          mode: generated.mode,
          threshold: generated.confidenceThreshold,
          keywords: generated.failsafeKeywords,
        },
        refinedAgent: {
          idPreserved: refined.id === generated.id,
          examplesPreserved: JSON.stringify(refined.examples) === JSON.stringify(generated.examples),
        },
        selfPromoBadWinner: selfPromoBadRun.winner,
        selfPromoGoodWinner: selfPromoGoodRun.winner,
        toxicityWinner: toxicityRun.winner,
        auditVisibility: {
          postApplied: postAuditRecord.actionApplied,
          commentApplied: commentAuditRecord.actionApplied,
          queueReviewNext: queue.reviewNext.length,
        },
        ops: {
          pausedCount: pausedAgents.length,
          clearedAuditCount: clearedAudit.length,
        },
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error('PRODUCT_VERIFY_FAILED');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
