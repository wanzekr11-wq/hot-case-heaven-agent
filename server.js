// Hot Case Heaven — Proxy Server
// Handles Reddit OAuth + search, and Anthropic API calls
// Run with: node server.js

const http = require("http");
const https = require("https");

// ─── CONFIG — paste your keys here ───────────────────────────────────────────
const REDDIT_CLIENT_ID     = "YOUR_REDDIT_CLIENT_ID";
const REDDIT_CLIENT_SECRET = "YOUR_REDDIT_CLIENT_SECRET";
const REDDIT_USERNAME      = "YOUR_REDDIT_USERNAME";
const REDDIT_PASSWORD      = "YOUR_REDDIT_PASSWORD";
const ANTHROPIC_API_KEY    = "YOUR_ANTHROPIC_API_KEY";
const PORT                 = 8010;
// ─────────────────────────────────────────────────────────────────────────────

const KEYWORDS = [
  "gas station food", "truck stop food", "convenience store food",
  "hidden gem food", "gas station sushi", "wawa", "buc-ee's",
  "deli food", "bodega food", "market food", "surprisingly good food",
  "food find", "underrated food", "unexpected food"
];

const SUBREDDITS = [
  "food", "RoadFood", "GasStationFood", "TruckStop",
  "HiddenGems", "EatCheapAndHealthy", "Frugal",
  "Roadtrip", "travel", "local"
];

let redditToken = null;
let tokenExpiry = 0;

// ── Reddit OAuth token (script auth) ─────────────────────────────────────────
function getRedditToken() {
  return new Promise((resolve, reject) => {
    if (redditToken && Date.now() < tokenExpiry) return resolve(redditToken);

    const creds = Buffer.from(`${REDDIT_CLIENT_ID}:${REDDIT_CLIENT_SECRET}`).toString("base64");
    const body  = `grant_type=password&username=${encodeURIComponent(REDDIT_USERNAME)}&password=${encodeURIComponent(REDDIT_PASSWORD)}`;

    const req = https.request({
      hostname: "www.reddit.com",
      path: "/api/v1/access_token",
      method: "POST",
      headers: {
        "Authorization": `Basic ${creds}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "HotCaseHeaven/1.0 (by /u/" + REDDIT_USERNAME + ")"
      }
    }, (res) => {
      let data = "";
      res.on("data", c => data += c);
      res.on("end", () => {
        try {
          const json = JSON.parse(data);
          if (json.access_token) {
            redditToken = json.access_token;
            tokenExpiry = Date.now() + (json.expires_in - 60) * 1000;
            resolve(redditToken);
          } else {
            reject(new Error("No token: " + data));
          }
        } catch (e) { reject(e); }
      });
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

// ── Fetch posts from one subreddit's new/hot feed ────────────────────────────
function fetchSubredditPosts(token, subreddit) {
  return new Promise((resolve) => {
    const req = https.request({
      hostname: "oauth.reddit.com",
      path: `/r/${subreddit}/hot?limit=50`,
      method: "GET",
      headers: {
        "Authorization": `Bearer ${token}`,
        "User-Agent": "HotCaseHeaven/1.0 (by /u/" + REDDIT_USERNAME + ")"
      }
    }, (res) => {
      let data = "";
      res.on("data", c => data += c);
      res.on("end", () => {
        try {
          const json = JSON.parse(data);
          resolve(json?.data?.children || []);
        } catch { resolve([]); }
      });
    });
    req.on("error", () => resolve([]));
    req.end();
  });
}

// ── Score urgency based on age + upvotes ─────────────────────────────────────
function getUrgency(score, createdUtc) {
  const ageHours = (Date.now() / 1000 - createdUtc) / 3600;
  if (score > 500 && ageHours < 6)  return "hot";
  if (score > 100 && ageHours < 24) return "warm";
  return "cool";
}

function timeAgo(createdUtc) {
  const mins = Math.floor((Date.now() / 1000 - createdUtc) / 60);
  if (mins < 60)  return `${mins} minutes ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)} hours ago`;
  return `${Math.floor(mins / 1440)} days ago`;
}

// ── Scan all subreddits for keyword matches ───────────────────────────────────
async function scanReddit() {
  const token = await getRedditToken();
  const results = [];
  const seen = new Set();

  for (const sub of SUBREDDITS) {
    const posts = await fetchSubredditPosts(token, sub);
    for (const { data: p } of posts) {
      if (seen.has(p.id)) continue;
      const text = `${p.title} ${p.selftext}`.toLowerCase();
      const matched = KEYWORDS.find(kw => text.includes(kw));
      if (!matched) continue;
      seen.add(p.id);
      results.push({
        id: p.id,
        subreddit: `r/${sub}`,
        title: p.title,
        body: p.selftext || "(link post)",
        author: `u/${p.author}`,
        score: p.score,
        comments: p.num_comments,
        url: `https://reddit.com${p.permalink}`,
        matchedKeyword: matched,
        timeAgo: timeAgo(p.created_utc),
        urgency: getUrgency(p.score, p.created_utc)
      });
    }
    // Small delay to be polite to Reddit's API
    await new Promise(r => setTimeout(r, 300));
  }

  // Sort: hot first, then by score
  const order = { hot: 0, warm: 1, cool: 2 };
  results.sort((a, b) => order[a.urgency] - order[b.urgency] || b.score - a.score);
  return results.slice(0, 20); // return top 20
}

// ── Proxy Anthropic API call ──────────────────────────────────────────────────
function proxyAnthropic(body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = https.request({
      hostname: "api.anthropic.com",
      path: "/v1/messages",
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(payload)
      }
    }, (res) => {
      let data = "";
      res.on("data", c => data += c);
      res.on("end", () => resolve(data));
    });
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

// ── HTTP Server ───────────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  // CORS headers so the frontend can talk to this server
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }

  // GET /scan — fetch real Reddit posts
  if (req.method === "GET" && req.url === "/scan") {
    try {
      console.log("🔍 Scanning Reddit...");
      const posts = await scanReddit();
      console.log(`✅ Found ${posts.length} matching posts`);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(posts));
    } catch (e) {
      console.error("Reddit scan error:", e.message);
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  // POST /ai — proxy to Anthropic
  if (req.method === "POST" && req.url === "/ai") {
    let body = "";
    req.on("data", c => body += c);
    req.on("end", async () => {
      try {
        const result = await proxyAnthropic(JSON.parse(body));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(result);
      } catch (e) {
        console.error("Anthropic proxy error:", e.message);
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, () => {
  console.log(`\n🔥 Hot Case Heaven proxy running at http://localhost:${PORT}`);
  console.log(`   GET  http://localhost:${PORT}/scan  → fetch real Reddit posts`);
  console.log(`   POST http://localhost:${PORT}/ai    → proxy Anthropic calls\n`);
});
