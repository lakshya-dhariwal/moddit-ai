#!/usr/bin/env bash
set -e

echo "================================================"
echo "🚀 Welcome to the Moddit AI Installer!"
echo "================================================"
echo ""

# Check for Node.js
if ! command -v node &> /dev/null
then
    echo "❌ Node.js is not installed. Please install Node v22+ and try again."
    exit 1
fi

NODE_VERSION=$(node -v | cut -d 'v' -f 2 | cut -d '.' -f 1)
if [ "$NODE_VERSION" -lt 22 ]; then
    echo "⚠️ Warning: Node.js version 22 or higher is recommended. You are running v$NODE_VERSION."
fi

# Check for Devvit CLI
if ! command -v devvit &> /dev/null
then
    echo "📦 Devvit CLI not found. Installing globally..."
    npm install -g @devvit/cli
else
    echo "✅ Devvit CLI is already installed."
fi

echo "📦 Installing project dependencies..."
npm install

echo "🔑 Authenticating with Devvit..."
echo "You will be prompted to log in to your Reddit developer account."
devvit login

echo "🏗️ Building the web client..."
npm run build

echo "✅ Setup complete!"
echo ""
echo "Next steps to run Moddit AI on your subreddit:"
echo "1. Run 'devvit playtest <subreddit>' to start a live development session."
echo "2. Run 'npm run deploy' to upload the app."
echo "3. Run 'devvit install <subreddit>' to install the uploaded version to your community."
echo "================================================"
