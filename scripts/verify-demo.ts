import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { generateAgentFromPrompt } from '../src/server/core/agentBuilder.ts';
import { runAgentFactory } from '../src/server/core/factory.ts';
import { templateLibrary } from '../src/server/core/templates.ts';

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

async function main() {
  loadDotEnv(path.resolve(process.cwd(), '../.env'));

  const subredditName = 'AIHackathons';
  const agentPrompt =
    'Create an agent that flags crypto sellers pushing people into Telegram or wallet signup funnels, ignores neutral educational discussion, removes obvious scam bait, and alerts moderators on repeat-offender style behavior.';

  const generated = await generateAgentFromPrompt(agentPrompt, subredditName);

  const badCryptoPost = `
Presale live now for our stealth AI token.
Join our Telegram alpha group for guaranteed 20x upside.
Drop your wallet for whitelist access before the window closes.
`.trim();

  const goodCryptoDiscussion = `
Can someone explain how wallet-drain scams usually work on Reddit?
I am mapping out moderation patterns and want examples of common bait language.
`.trim();

  const badLinkComment = `
Claim reward here: bit.ly/airdrophub
This tool is insane, you should all sign up right now before they close access.
`.trim();

  const customRun = await runAgentFactory({
    agents: [{ ...generated, status: 'ACTIVE' }],
    kind: 'post',
    text: badCryptoPost,
  });
  const safeRun = await runAgentFactory({
    agents: [{ ...generated, status: 'ACTIVE' }],
    kind: 'post',
    text: goodCryptoDiscussion,
  });
  const templateRun = await runAgentFactory({
    agents: templateLibrary
      .filter((agent) => agent.id === 'tpl_linkspam')
      .map((agent) => ({ ...agent, status: 'ACTIVE' as const })),
    kind: 'comment',
    text: badLinkComment,
  });

  assert(
    customRun.winner && customRun.winner.action !== 'ALLOW',
    'Custom crypto agent failed to catch obvious scam bait.'
  );
  assert(
    !safeRun.winner,
    'Custom crypto agent falsely triggered on neutral educational discussion.'
  );
  assert(
    templateRun.winner?.action === 'REMOVE' || templateRun.winner?.action === 'FILTER',
    'Link spam template failed to catch an obvious malicious short-link drop.'
  );

  console.log('DEMO_VERIFY_OK');
  console.log(
    JSON.stringify(
      {
        agent: {
          name: generated.name,
          mode: generated.mode,
          threshold: generated.confidenceThreshold,
          keywords: generated.failsafeKeywords,
        },
        customBadWinner: customRun.winner,
        customSafeWinner: safeRun.winner,
        templateWinner: templateRun.winner,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error('DEMO_VERIFY_FAILED');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
