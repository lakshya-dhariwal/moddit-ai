import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import type {
  AgentFile,
  AuditRecord,
  BootstrapResponse,
  LlmSettingsResponse,
  RunTestDecision,
  RunTestResponse,
  SaveLlmSettingsRequest,
} from '../src/shared/api.ts';
import { blankAgent, cloneTemplate, templateLibrary } from '../src/server/core/templates.ts';
import { generateAgentFromPrompt, refineAgentFromPrompt } from '../src/server/core/agentBuilder.ts';
import { runAgentFactory } from '../src/server/core/factory.ts';
import { buildCommentAuditRecord, buildPostAuditRecord } from '../src/server/core/runtimeHelpers.ts';
import { pauseAgents, queueFromAudit } from '../src/server/core/store.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function waitForServer(url: string, timeoutMs = 30000): Promise<void> {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await delay(500);
  }

  throw new Error(`Preview server did not become ready at ${url}`);
}

function nowMinus(minutes: number): number {
  return Date.now() - minutes * 60_000;
}

function json(data: unknown): { contentType: string; body: string } {
  return {
    contentType: 'application/json',
    body: JSON.stringify(data),
  };
}

async function main() {
  const port = 4173;
  const baseUrl = `http://127.0.0.1:${port}`;
  const clientDir = path.resolve(process.cwd(), 'dist/client');

  const gatekeeper = cloneTemplate('tpl_gatekeeper')!;
  gatekeeper.status = 'ACTIVE';
  gatekeeper.mode = 'ENFORCE';
  gatekeeper.updatedAt = nowMinus(22);

  const toxicity = cloneTemplate('tpl_toxicity')!;
  toxicity.status = 'ACTIVE';
  toxicity.mode = 'ASSIST';
  toxicity.updatedAt = nowMinus(14);

  const custom = blankAgent();
  custom.name = 'Founder Feedback Guard';
  custom.description =
    'Allows good-faith product feedback requests, filters launch bait and shallow founder promo.';
  custom.examples = {
    flag: [
      'Hey guys, I just launched HackathonHelper. Sign up now and share with your team before the waitlist closes.',
      'Founder drops a landing page and asks for feedback without showing any real product context.',
    ],
    allow: [
      'We shipped an open-source starter for AI hackathons, free repo, no signup. What integrations are missing?',
      'Builder asks for feedback on a specific onboarding flow and includes screenshots plus tradeoffs.',
    ],
  };
  custom.failsafeKeywords = ['sign up now', 'waitlist', 'just launched', 'founder'];
  custom.updatedAt = nowMinus(7);

  let agents: AgentFile[] = [custom, toxicity, gatekeeper];
  let llm: LlmSettingsResponse = {
    provider: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    modelName: 'gpt-4.1-mini',
    apiKeyConfigured: false,
  };
  let audit: AuditRecord[] = [
    buildCommentAuditRecord({
      winner: {
        id: 'audit_comment_1',
        agentId: gatekeeper.id,
        agentName: gatekeeper.name,
        entityType: 'comment',
        lane: 'REVIEW_NEXT',
        action: 'FILTER',
        reason: 'Private-channel bait from a first-contact commenter.',
        confidence: 86,
        mode: gatekeeper.mode,
        createdAt: nowMinus(18),
      },
      winnerAgent: gatekeeper,
      comment: {
        id: 'comment_live_1',
        postId: 'post_live_1',
        body: 'DM me for the private Discord. We only share the real hackathon strategy there.',
        permalink: '/r/AIHackathons/comments/post_live_1/test/comment_live_1/',
      },
    }),
    buildPostAuditRecord({
      winner: {
        id: 'audit_post_1',
        agentId: custom.id,
        agentName: custom.name,
        entityType: 'post',
        lane: 'ACT_NOW',
        action: 'FILTER',
        reason: 'Launch-bait CTA with no meaningful discussion prompt.',
        confidence: 94,
        mode: custom.mode,
        createdAt: nowMinus(9),
      },
      winnerAgent: custom,
      post: {
        id: 'post_live_2',
        title: 'Just launched the easiest way to win AI hackathons',
        selftext: 'Join the waitlist now and invite your team before slots close.',
        permalink: '/r/AIHackathons/comments/post_live_2/launch_bait/',
      },
    }),
  ];

  function bootstrap(): BootstrapResponse {
    return {
      subredditName: 'AIHackathons',
      username: 'anyworddotjs',
      agents,
      templates: templateLibrary,
      audit,
      queue: queueFromAudit(audit),
      aiConfigured: llm.apiKeyConfigured,
      modelName: llm.modelName,
      aiProvider: llm.provider,
      studioPostUrl:
        'https://www.reddit.com/r/AIHackathons/comments/1tng58k/modit_ai_agent_studio_raihackathons/',
    };
  }

  async function runTest(agentId: string, kind: 'post' | 'comment', text: string): Promise<RunTestResponse> {
    const run = await runAgentFactory({
      agents: agentId === '__all__' ? agents : agents.filter((agent) => agent.id === agentId),
      kind,
      text,
      includePaused: agentId !== '__all__',
    });

    const winnerDecision: RunTestResponse['winner'] = run.winner
      ? {
          agentId: run.winner.agentId,
          agentName: run.winner.agentName,
          matched: true,
          aboveThreshold: true,
          action: run.winner.action,
          confidence: run.winner.confidence,
          threshold:
            run.decisions.find((decision) => decision.agentId === run.winner?.agentId)?.threshold ??
            0,
          mode: run.winner.mode,
          source:
            run.decisions.find((decision) => decision.agentId === run.winner?.agentId)?.source ??
            'none',
          reason: run.winner.reason,
        }
      : null;

    return {
      winner: winnerDecision,
      decisions: run.decisions as RunTestDecision[],
      audit,
      queue: queueFromAudit(audit),
    };
  }

  assert(fs.existsSync(clientDir), 'dist/client is missing. Run the build before browser verification.');

  const server = createServer((req, res) => {
    const requestPath = new URL(req.url || '/', baseUrl).pathname;
    const relativePath =
      requestPath === '/' ? 'game.html' : requestPath.replace(/^\/+/, '');
    const candidatePath = path.resolve(clientDir, relativePath);
    const safePath = candidatePath.startsWith(clientDir)
      ? candidatePath
      : path.resolve(clientDir, 'game.html');
    const filePath =
      fs.existsSync(safePath) && fs.statSync(safePath).isFile()
        ? safePath
        : path.resolve(clientDir, 'game.html');

    const ext = path.extname(filePath);
    const contentType =
      ext === '.html'
        ? 'text/html; charset=utf-8'
        : ext === '.js'
          ? 'application/javascript; charset=utf-8'
          : ext === '.css'
            ? 'text/css; charset=utf-8'
            : ext === '.json'
              ? 'application/json; charset=utf-8'
              : ext === '.svg'
                ? 'image/svg+xml'
                : ext === '.png'
                  ? 'image/png'
                  : 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType });
    res.end(fs.readFileSync(filePath));
  });

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', () => resolve());
    });
    await waitForServer(baseUrl);

    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });

    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      const method = route.request().method();

      if (url.pathname === '/api/bootstrap' && method === 'GET') {
        await route.fulfill(json(bootstrap()));
        return;
      }

      if (url.pathname === '/api/settings/llm' && method === 'GET') {
        await route.fulfill(json(llm));
        return;
      }

      if (url.pathname === '/api/settings/runtime-health' && method === 'GET') {
        await route.fulfill(
          json({
            configured: llm.apiKeyConfigured,
            provider: llm.provider,
            modelName: llm.modelName,
            baseUrl: llm.baseUrl,
            ok: llm.apiKeyConfigured,
            detail: llm.apiKeyConfigured
              ? 'Inference provider responded successfully.'
              : 'No API key configured for the active provider.',
            checkedAt: Date.now(),
          })
        );
        return;
      }

      if (url.pathname === '/api/settings/llm' && method === 'POST') {
        const body = JSON.parse(route.request().postData() || '{}') as SaveLlmSettingsRequest;
        llm = {
          provider: body.provider,
          baseUrl: body.baseUrl,
          modelName: body.modelName,
          apiKeyConfigured: Boolean(body.apiKey?.trim()) || llm.apiKeyConfigured,
        };
        await route.fulfill(json(llm));
        return;
      }

      if (url.pathname === '/api/agents/create-blank' && method === 'POST') {
        const next = blankAgent();
        agents = [next, ...agents];
        await route.fulfill(json({ agents }));
        return;
      }

      if (url.pathname.startsWith('/api/agents/from-template/') && method === 'POST') {
        const templateId = url.pathname.split('/').pop() || '';
        const next = cloneTemplate(templateId) ?? blankAgent();
        agents = [next, ...agents];
        await route.fulfill(json({ agents }));
        return;
      }

      if (url.pathname === '/api/agents/generate' && method === 'POST') {
        const body = JSON.parse(route.request().postData() || '{}');
        const next = await generateAgentFromPrompt(body, 'AIHackathons');
        const index = agents.findIndex((agent) => agent.id === next.id);
        if (index === -1) {
          agents = [next, ...agents];
        } else {
          agents[index] = next;
        }
        await route.fulfill(json({ agents, createdAgentId: next.id }));
        return;
      }

      if (url.pathname === '/api/agents/refine' && method === 'POST') {
        const body = JSON.parse(route.request().postData() || '{}');
        const next = await refineAgentFromPrompt(body);
        const index = agents.findIndex((agent) => agent.id === next.id);
        if (index === -1) {
          agents = [next, ...agents];
        } else {
          agents[index] = next;
        }
        await route.fulfill(json({ agents, agentId: next.id, audit, queue: queueFromAudit(audit) }));
        return;
      }

      if (url.pathname === '/api/agents' && method === 'POST') {
        const body = JSON.parse(route.request().postData() || '{}') as { agent: AgentFile };
        const index = agents.findIndex((agent) => agent.id === body.agent.id);
        if (index === -1) {
          agents = [body.agent, ...agents];
        } else {
          agents[index] = { ...body.agent, updatedAt: Date.now() };
        }
        await route.fulfill(json({ agents, audit, queue: queueFromAudit(audit) }));
        return;
      }

      if (url.pathname.startsWith('/api/agents/') && method === 'DELETE') {
        const id = url.pathname.split('/').pop();
        agents = agents.filter((agent) => agent.id !== id);
        await route.fulfill(json({ agents }));
        return;
      }

      if (url.pathname === '/api/agents/pause-all' && method === 'POST') {
        agents = pauseAgents(agents);
        await route.fulfill(json({ agents, audit, queue: queueFromAudit(audit) }));
        return;
      }

      if (url.pathname === '/api/agents/clear-all' && method === 'POST') {
        agents = [];
        audit = [];
        await route.fulfill(json({ agents, audit, queue: queueFromAudit(audit) }));
        return;
      }

      if (url.pathname === '/api/audit/clear' && method === 'POST') {
        audit = [];
        await route.fulfill(json({ agents, audit, queue: queueFromAudit(audit) }));
        return;
      }

      if (url.pathname === '/api/run-test' && method === 'POST') {
        const body = JSON.parse(route.request().postData() || '{}') as {
          agentId: string;
          kind: 'post' | 'comment';
          text: string;
        };
        await route.fulfill(json(await runTest(body.agentId, body.kind, body.text)));
        return;
      }

      if (url.pathname === '/api/assist' && method === 'POST') {
        await route.fulfill(json({ text: 'dm me\njoin discord\ntelegram\nwaitlist\nsign up now' }));
        return;
      }

      await route.abort();
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    await page.getByRole('heading', { name: 'Moddit AI' }).waitFor();
    await page.getByRole('button', { name: 'Agent Studio' }).waitFor();

    const prompt = 'Catch crypto shills, wallet bait, and Telegram funnels, but ignore neutral educational discussion.';
    await page.getByPlaceholder(/Prompt the agent/).fill(prompt);
    await page.getByRole('button', { name: 'Send' }).click();
    await page.getByRole('heading', { name: 'Crypto Funnel Watch' }).waitFor();

    await page.getByRole('button', { name: /Show file/ }).first().click();
    await page.getByRole('button', { name: 'Markdown' }).click();
    await page.getByText('# Goal').waitFor();
    await page.getByRole('button', { name: 'Preview' }).click();
    await page.getByText('Trigger plan').waitFor();
    await page.getByRole('button', { name: 'Close' }).click();

    await page.getByRole('button', { name: 'Examples' }).click();
    await page.getByText('Catch or fail examples').waitFor();
    const textareaValues = await page
      .locator('textarea')
      .evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLTextAreaElement).value)
      );
    const flagExamplesValue = textareaValues.join('\n');
    assert(
      /token sale|telegram/i.test(flagExamplesValue),
      'Generated examples tab did not show crypto-specific flag examples.'
    );
    await page.getByText('Failsafe phrases').waitFor();

    await page.getByRole('button', { name: 'Sample run' }).click();
    await page.getByText('Simulator').waitFor();
    await page.getByRole('button', { name: /Post promotes a token sale/i }).click();
    await page.getByRole('button', { name: 'Run sample' }).click();
    await page.getByText(/Winning result/).waitFor();
    await page.getByText(/Crypto Funnel Watch/).nth(0).waitFor();
    await page.getByText(/FILTER|ALLOW/).first().waitFor();

    await page.getByRole('button', { name: 'Template Library' }).click();
    await page.getByRole('button', { name: /Reddit Gatekeeper/ }).click();
    await page.getByRole('button', { name: 'Use template' }).click();
    await page.getByRole('heading', { name: 'Reddit Gatekeeper' }).waitFor();

    await page.getByRole('button', { name: 'My Agents' }).click();
    await page.locator('header').getByRole('button', { name: 'On', exact: true }).click();
    await page.getByRole('button', { name: /Reddit Gatekeeper/ }).click();
    await page.getByRole('button', { name: 'Configure' }).waitFor();
    await page.getByText('Instruction file').waitFor();

    await page.getByRole('button', { name: 'Agent Actions' }).click();
    await page.getByText('Founder Feedback Guard').waitFor();
    await page.getByRole('button', { name: 'Show reason' }).first().click();
    await page.getByText('Agent reason', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Open' }).first().waitFor();

    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByText('Inference API and model').waitFor();
    await page.getByPlaceholder('Paste API key').fill('sk-test-moddit');
    await page.getByRole('button', { name: 'Save LLM config' }).click();
    await page.getByText('API key configured').waitFor();
    await page.getByRole('button', { name: 'Check runtime' }).click();
    await page.getByText('Runtime healthy').waitFor();
    await page.getByRole('button', { name: 'Pause all active agents' }).click();
    await page.getByRole('button', { name: 'Agent Studio' }).click();
    await page.getByText('Paused').first().waitFor();

    const screenshotPath = `${process.cwd()}/.scratch/browser-smoke.png`;
    await page.screenshot({ path: screenshotPath, fullPage: true });
    await browser.close();

    console.log('BROWSER_VERIFY_OK');
    console.log(
      JSON.stringify(
        {
          baseUrl,
          screenshotPath,
          generatedAgentCount: agents.length,
          finalLlmConfigured: llm.apiKeyConfigured,
          finalActiveAgentCount: agents.filter((agent) => agent.status === 'ACTIVE').length,
        },
        null,
        2
      )
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

main().catch((error) => {
  console.error('BROWSER_VERIFY_FAILED');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
