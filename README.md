<div align="center">
  <img src="./public/moddit_logo.png" alt="Moddit AI" width="120" />
  <h1>Moddit AI</h1>
  <p>An open-source, natural language moderation studio for Reddit.</p>
</div>

---

**Moddit AI** is a Reddit moderation app built on the Devvit platform that lets you create, deploy, and manage AI moderation agents using natural language. Instead of writing complex regex or Python bots, you simply describe what you want caught—like "crypto token funnels" or "toxic dogpiling"—and Moddit handles the rest.

## ✨ Product Overview

Moddit AI turns community guidelines into active, autonomous agents.

- **Agent Studio**: A beautiful web interface (built with React) to build and test agents inside your subreddit.
- **Natural Language Prompts**: Tell the agent what to flag in plain English. No coding required. The studio automatically generates a robust system prompt playbook and failsafe keywords.
- **Safe by Default (Test Runs)**: Paste recent posts or comments into the Studio to simulate how an agent would react before enabling it live.
- **Bring Your Own AI**: Connect your own OpenAI API key, Google Gemini, or local Open-Source models. You retain full control of your tokens and prompts.
- **Granular Actions**: Tell agents to Filter (send to Mod Queue), Remove, lock threads, or leave internal Mod Notes.

## 🏗️ Architecture

Moddit AI is fundamentally split into three layers on the Devvit platform:

1. **Client (React Webview):** Located in `src/client/`. This powers the **Moddit Studio** — a full UI for creating, testing, and managing agents.
2. **Server Runtime (Devvit Handlers):** Located in `src/server/`. The pipeline (`factory.ts` → `triggerPipeline.ts`) intercepts Devvit events (`onPostCreate`, `onCommentCreate`), evaluates content against all active agents via LLM, and executes the chosen action.
3. **Storage (Devvit Redis):** All agents, configurations, API keys, and logs are stored securely in Devvit's managed Redis instance, completely isolated per-subreddit.

## 🔑 LLM Setup & Configuration

You can use any OpenAI-compatible endpoint or Google Gemini.

1. Install the app on your subreddit.
2. Open the **Moddit Studio** from your subreddit's right sidebar or Mod Tools.
3. Click on the **Settings** gear in the bottom left.
4. Enter your preferred configuration:
   - **OpenAI**: Enter your `OPENAI_API_KEY` and select your model (e.g., `gpt-4o-mini`).
   - **Google Gemini**: Set the Base URL to `https://generativelanguage.googleapis.com/v1beta`, enter your Gemini API Key, and set the model to `gemini-1.5-flash` or similar.
   - **Local / Custom**: Enter any OpenAI-compatible base URL (like vLLM, Ollama, or Together AI) and your model name.

## 💡 Examples

Here are some examples of what you can build in 30 seconds:

- **"Catch users asking people to DM them for crypto alpha groups."**
  *Agent generates a playbook to flag Telegram funnels, wallet drops, and presale hype, while protecting educational blockchain discussion.*
- **"Remove blatant self-promotion for startups unless it's a transparent feedback request."**
  *Agent learns to distinguish between a founder genuinely asking for design feedback vs. someone dropping a link to farm traffic.*
- **"Lock comment threads if people start throwing insults and dogpiling."**
  *Agent monitors for escalation and toxicity, locking the thread before moderators have to step in.*

## 🚀 Installation & Local Development

Because Moddit AI is open source, you can install it into your own subreddit using the Devvit CLI, or run it locally for development.

### Prerequisites

1. Node.js (v22+)
2. [Devvit CLI](https://developers.reddit.com/docs/quickstart) installed (`npm install -g devvit`)
3. A Reddit account with moderation privileges on a test subreddit.

### Running it Yourself

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/moddit-ai.git
   cd moddit-ai/moddit-app
   ```

2. **Log into Devvit:**
   ```bash
   devvit login
   ```

3. **Install dependencies:**
   ```bash
   npm install
   ```

4. **Upload the app to your Devvit developer account:**
   ```bash
   devvit upload
   ```

5. **Install it to your Subreddit:**
   ```bash
   devvit install <your-subreddit-name>
   ```
   *Note: Replace `<your-subreddit-name>` with the name of the subreddit you moderate.*

6. **Playtest locally (Live UI Updates):**
   ```bash
   devvit playtest <your-subreddit-name>
   ```
   This will spin up a local development server and push your changes to the subreddit in real time as you edit the React code.

## 📄 License

Moddit AI is open-source software licensed under the BSD-3-Clause License.
