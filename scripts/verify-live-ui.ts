import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { chromium } from 'playwright';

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

async function textContent(page: Awaited<ReturnType<typeof chromium.launch>> extends never ? never : any, selector: string) {
  return await page.locator(selector).textContent().catch(() => null);
}

async function waitForRedditPageReady(page: any, timeoutMs = 120000): Promise<void> {
  const start = Date.now();

  while (Date.now() - start < timeoutMs) {
    const url = page.url();
    const hasUsername = await page.locator('input[name="username"]').count().catch(() => 0);
    const hasPassword = await page.locator('input[name="password"]').count().catch(() => 0);

    if (hasUsername > 0 && hasPassword > 0) {
      return;
    }

    if (url.includes('js_challenge=1')) {
      await page.waitForTimeout(2000);
      continue;
    }

    await page.waitForTimeout(1000);
  }

  throw new Error('Reddit login page did not become ready before timeout.');
}

async function waitForAnyText(page: any, texts: string[], timeoutMs = 45000): Promise<string | null> {
  const start = Date.now();

  while (Date.now() - start < timeoutMs) {
    const bodyText = await page.locator('body').innerText().catch(() => '');
    const match = texts.find((text) => bodyText.includes(text));
    if (match) {
      return match;
    }
    await page.waitForTimeout(1000);
  }

  return null;
}

async function main() {
  loadDotEnv(path.resolve(process.cwd(), '../.env'));

  const username = process.env.REDDIT_USERNAME;
  const password = process.env.REDDIT_PASSWORD;
  const subreddit = process.env.REDDIT_SUBREDDIT ?? 'AIHackathons';
  const playtestUrl = process.env.MODDIT_PLAYTEST_URL ?? `https://www.reddit.com/r/${subreddit}/?playtest=modditai`;

  assert(username, 'REDDIT_USERNAME is required for live UI verification.');
  assert(password, 'REDDIT_PASSWORD is required for live UI verification.');

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });

  try {
    await page.goto('https://www.reddit.com/', {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
    await page.waitForTimeout(3000);

    await page.goto('https://www.reddit.com/login/', {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
    await waitForRedditPageReady(page);

    await page.fill('input[name="username"]', username);
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');

    await page.waitForURL((url) => !url.toString().includes('/login'), {
      timeout: 120000,
    });

    await page.goto(playtestUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });

    const matched = await waitForAnyText(page, [
      'Agent Studio',
      'Template Library',
      'My Agents',
      'Agent Actions',
      'Settings',
      'Moddit AI',
    ]);

    assert(matched, 'Playtest page did not render expected Moddit AI surface text.');

    const bodyText = await page.locator('body').innerText();
    const requiredTexts = [
      'Moddit AI',
      'Agent Studio',
      'Template Library',
      'My Agents',
      'Agent Actions',
      'Settings',
      'New agent draft',
    ];

    for (const text of requiredTexts) {
      assert(bodyText.includes(text), `Live UI missing expected text: ${text}`);
    }

    const screenshotPath = path.resolve(process.cwd(), '.scratch/live-ui-smoke.png');
    await page.screenshot({ path: screenshotPath, fullPage: true });

    console.log('LIVE_UI_VERIFY_OK');
    console.log(
      JSON.stringify(
        {
          playtestUrl,
          matchedText: matched,
          title: await page.title(),
          screenshotPath,
          communityText: (await textContent(page, 'body'))?.includes(`r/${subreddit}`)
            ? `r/${subreddit}`
            : null,
        },
        null,
        2
      )
    );
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error('LIVE_UI_VERIFY_FAILED');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
