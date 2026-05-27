import './index.css';

import { navigateTo } from '@devvit/web/client';
import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

export const Splash = () => {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[radial-gradient(circle_at_top_left,rgba(116,116,116,0.12),rgba(27,27,27,0.96)_30%,rgba(16,16,16,1)_100%)] px-6 text-center text-stone-100">
      <div className="w-full max-w-[520px] rounded-[28px] border border-[rgba(255,255,255,0.08)] bg-[rgba(22,22,22,0.92)] px-8 py-9 shadow-[0_24px_80px_rgba(0,0,0,0.34)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-stone-500">
          Moddit AI
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-stone-100">
          Agent Studio
        </h1>
        <p className="mt-3 text-sm leading-6 text-stone-400">
          Prompt working moderation agents, inspect the generated policy file, and
          deploy them into your Devvit subreddit runtime.
        </p>
      </div>
      <div className="flex items-center justify-center">
        <button
          className="rounded-full bg-[#cf8f3e] px-5 py-3 text-sm font-medium text-[#141414] transition hover:bg-[#e0a050]"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
        >
          Open Agent Studio
        </button>
      </div>
      <footer className="flex gap-3 text-[0.8em] text-stone-500">
        <button
          className="cursor-pointer transition-colors hover:text-stone-100"
          onClick={() => navigateTo('https://developers.reddit.com/docs')}
        >
          Docs
        </button>
        <span className="text-stone-700">|</span>
        <button
          className="cursor-pointer transition-colors hover:text-stone-100"
          onClick={() => navigateTo('https://www.reddit.com/r/Devvit')}
        >
          r/Devvit
        </button>
        <span className="text-stone-700">|</span>
        <button
          className="cursor-pointer transition-colors hover:text-stone-100"
          onClick={() => navigateTo('https://discord.com/invite/R7yu2wh9Qz')}
        >
          Discord
        </button>
      </footer>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
