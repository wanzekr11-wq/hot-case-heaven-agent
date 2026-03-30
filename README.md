# Hot Case Heaven — Reddit Growth Agent
## Setup Guide

### What you need
- Node.js installed (https://nodejs.org)
- Reddit API credentials (free)
- Anthropic API key (https://console.anthropic.com)

---

### Step 1 — Get your Reddit API credentials

1. Go to https://www.reddit.com/prefs/apps
2. Click **"create another app"** at the bottom
3. Fill in:
   - Name: `Hot Case Heaven Agent`
   - Type: **script**
   - Redirect URI: `http://localhost:8010/callback`
4. Click **"create app"**
5. Note down:
   - **Client ID** — short string under your app name
   - **Client Secret** — labeled "secret"

---

### Step 2 — Add your credentials to server.js

Open `server.js` and fill in the top section:

```js
const REDDIT_CLIENT_ID     = "paste_client_id_here";
const REDDIT_CLIENT_SECRET = "paste_client_secret_here";
const REDDIT_USERNAME      = "your_reddit_username";
const REDDIT_PASSWORD      = "your_reddit_password";
const ANTHROPIC_API_KEY    = "sk-ant-...";
```

---

### Step 3 — Run the proxy server

```bash
node server.js
```

You should see:
```
🔥 Hot Case Heaven proxy running at http://localhost:8010
```

Leave this terminal window open while using the agent.

---

### Step 4 — Run the React frontend

In a new terminal:

```bash
npx create-react-app hot-case-heaven
cd hot-case-heaven
cp /path/to/hot-case-heaven-agent.jsx src/App.jsx
npm start
```

Or with Vite (faster):
```bash
npm create vite@latest hot-case-heaven -- --template react
cd hot-case-heaven
npm install
cp /path/to/hot-case-heaven-agent.jsx src/App.jsx
npm run dev
```

---

### How it works

- **Scan button** → calls `localhost:8010/scan` → proxy logs into Reddit, searches 10 subreddits for your keywords, returns matching posts ranked by urgency
- **AI reply generation** → calls `localhost:8010/ai` → proxy forwards to Anthropic API with your key, returns a contextual reply draft
- Both API keys stay on the server — never exposed in the browser

---

### Troubleshooting

| Problem | Fix |
|---------|-----|
| "Can't reach proxy server" | Make sure `node server.js` is running |
| Reddit auth fails | Double-check client ID, secret, username, password in server.js |
| No posts found | Normal if subreddits are quiet — try again later |
| AI replies not generating | Check your Anthropic API key has credits |
