import { useState, useEffect, useRef } from "react";

// ── Points to your local proxy server ────────────────────────────────────────
const PROXY = "http://localhost:8010";

const MOCK_POSTS = [
  {
    id: "mock1",
    subreddit: "r/RoadFood",
    title: "Found the best hot dogs at a random truck stop in Tennessee",
    body: "Stopped at this random Flying J off I-40 and their hot case had the most incredible sausage dogs. Crispy, juicy, and only $2. Road trips hit different when you find gems like this.",
    author: "u/roadtrip_eats",
    score: 847,
    comments: 134,
    url: "https://reddit.com/r/RoadFood/",
    matchedKeyword: "truck stop food",
    timeAgo: "3 hours ago",
    urgency: "hot"
  },
  {
    id: "mock2",
    subreddit: "r/GasStationFood",
    title: "Why does gas station sushi go hard??",
    body: "I know it sounds insane but the Pilot Flying J near me has insane sushi. Fresh, tight rolls. Someone explain this to me.",
    author: "u/sushifreak99",
    score: 2341,
    comments: 412,
    url: "https://reddit.com/r/GasStationFood/",
    matchedKeyword: "gas station sushi",
    timeAgo: "1 hour ago",
    urgency: "hot"
  },
  {
    id: "mock3",
    subreddit: "r/HiddenGems",
    title: "This bodega in my neighborhood has better lunch than any restaurant",
    body: "The chopped cheese alone is worth the trip. Any apps that help find spots like this?",
    author: "u/bodeganation",
    score: 1102,
    comments: 201,
    url: "https://reddit.com/r/HiddenGems/",
    matchedKeyword: "bodega food",
    timeAgo: "2 hours ago",
    urgency: "hot"
  }
];

const REPLY_TONES = ["Enthusiastic", "Casual & Cool", "Informative", "Community Builder"];

const FALLBACK_REPLIES = {
  "Enthusiastic": () => `Omg YES this is EXACTLY what Hot Case Heaven is about! 🔥 We built an app specifically for rating and discovering amazing food in gas stations, truck stops, delis, and convenience stores. Would love to see this spot on the app — it's called **Hot Case Heaven**, free on the App Store!`,
  "Casual & Cool": () => `Ha, you'd love Hot Case Heaven then. It's basically an app built for exactly this — rating and finding great food at gas stations, truck stops, markets, delis. Worth a look.`,
  "Informative": () => `There's an app called **Hot Case Heaven** designed for discovering and rating food at non-traditional spots — gas stations, truck stops, convenience stores, delis. Might be worth checking out. Free on the App Store.`,
  "Community Builder": () => `This is exactly why we built Hot Case Heaven — an app where people map and rate amazing food in unexpected places. Your find sounds incredible, drop it on the app?`
};

const urgencyConfig = {
  hot:  { bg: "#ff4500", glow: "rgba(255,69,0,0.4)",   label: "🔥 HOT"  },
  warm: { bg: "#ff8c00", glow: "rgba(255,140,0,0.3)",  label: "⚡ WARM" },
  cool: { bg: "#4a9eff", glow: "rgba(74,158,255,0.3)", label: "💬 COOL" }
};

export default function HotCaseHeavenAgent() {
  const [posts, setPosts] = useState(MOCK_POSTS);
  const [selectedPost, setSelectedPost] = useState(null);
  const [tone, setTone] = useState("Casual & Cool");
  const [draftReply, setDraftReply] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanStatus, setScanStatus] = useState("demo"); // "demo" | "live" | "error"
  const [scanError, setScanError] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const [dismissedIds, setDismissedIds] = useState([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [repliedIds, setRepliedIds] = useState([]);
  const intervalRef = useRef(null);
  const progressRef = useRef(null);

  const visiblePosts = posts.filter(p => !dismissedIds.includes(p.id));

  // ── Scan Reddit via proxy ──────────────────────────────────────────────────
  const handleScan = async () => {
    if (isScanning) return;
    setIsScanning(true);
    setScanProgress(0);
    setScanError("");

    // Animate progress bar while waiting
    let p = 0;
    progressRef.current = setInterval(() => {
      p += Math.random() * 4 + 1;
      if (p > 90) p = 90; // hold at 90 until real response
      setScanProgress(Math.min(p, 90));
    }, 200);

    try {
      const res = await fetch(`${PROXY}/scan`);
      if (!res.ok) throw new Error(`Server responded ${res.status}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      clearInterval(progressRef.current);
      setScanProgress(100);
      setDismissedIds([]);
      setSelectedPost(null);

      if (data.length === 0) {
        setScanStatus("live");
        setScanError("No matching posts found right now — try again later.");
        setPosts(MOCK_POSTS);
      } else {
        setScanStatus("live");
        setPosts(data);
      }
    } catch (e) {
      clearInterval(progressRef.current);
      setScanProgress(0);
      setScanStatus("error");
      setScanError(e.message.includes("fetch") || e.message.includes("network")
        ? "Can't reach proxy server. Is server.js running? (node server.js)"
        : e.message
      );
    } finally {
      setTimeout(() => setIsScanning(false), 400);
    }
  };

  // ── Generate AI reply via proxy ────────────────────────────────────────────
  const generateReply = async (post, isRegen = false) => {
    setIsGenerating(true);
    setDraftReply("");

    const prompt = isRegen
      ? `You are a community manager for "Hot Case Heaven" — a mobile app for discovering great food at gas stations, truck stops, delis, convenience stores, and markets. Write a ${tone.toLowerCase()} Reddit reply. Feel authentic and human, not like an ad. Mention Hot Case Heaven naturally if it fits. 2-4 sentences max. Be creative with the opening, make it different from a typical response.\n\nPost title: "${post.title}"\nPost body: "${post.body}"\nSubreddit: ${post.subreddit}`
      : `You are a community manager for "Hot Case Heaven" — a new mobile app that helps users discover and rate amazing food found in unexpected places like gas stations, truck stops, convenience stores, delis, and markets. Write a ${tone.toLowerCase()} Reddit reply to this post. The reply should feel authentic, not spammy. Naturally mention Hot Case Heaven as relevant context. Be brief (2-4 sentences max). Don't be overly promotional.\n\nPost title: "${post.title}"\nPost body: "${post.body}"\nSubreddit: ${post.subreddit}`;

    try {
      const res = await fetch(`${PROXY}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages: [{ role: "user", content: prompt }]
        })
      });
      const data = await res.json();
      const text = data.content?.map(b => b.text || "").join("") || FALLBACK_REPLIES[tone]();
      setDraftReply(text);
    } catch {
      setDraftReply(FALLBACK_REPLIES[tone]());
    }
    setIsGenerating(false);
  };

  const handleSelectPost = (post) => {
    setSelectedPost(post);
    generateReply(post);
  };

  const handleRegenerate = () => {
    if (!selectedPost || isGenerating) return;
    generateReply(selectedPost, true);
  };

  const handleCopy = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setRepliedIds(prev => [...prev, id]);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDismiss = (id) => {
    setDismissedIds(prev => [...prev, id]);
    if (selectedPost?.id === id) setSelectedPost(null);
  };

  useEffect(() => () => {
    clearInterval(intervalRef.current);
    clearInterval(progressRef.current);
  }, []);

  const styles = `
    @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=Bebas+Neue&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    ::-webkit-scrollbar { width: 4px; }
    ::-webkit-scrollbar-track { background: #0a0a0a; }
    ::-webkit-scrollbar-thumb { background: #ff4500; border-radius: 2px; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes pulse { 0%,100%{opacity:1}50%{opacity:0.4} }
    @keyframes fadeIn { from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)} }
    @keyframes flicker { 0%,100%{opacity:1}92%{opacity:1}93%{opacity:0.7}94%{opacity:1} }
    .post-card:hover { background: #160a00 !important; }
    .tone-btn:hover { border-color: #ff4500 !important; color: #ff6520 !important; }
    .action-btn:hover { opacity: 0.82; }
    .animate-in { animation: fadeIn 0.3s ease forwards; }
    .flicker { animation: flicker 4s infinite; }
    textarea:focus { border-color: #ff4500 !important; }
  `;

  return (
    <>
      <style>{styles}</style>
      <div style={{
        minHeight: "100vh", background: "#080808",
        fontFamily: "'Space Mono', monospace", color: "#e8e0d0",
        display: "flex", flexDirection: "column", overflow: "hidden",
        position: "relative"
      }}>
        {/* Scanlines */}
        <div style={{
          position: "fixed", inset: 0,
          background: "repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(0,0,0,0.07) 2px,rgba(0,0,0,0.07) 4px)",
          pointerEvents: "none", zIndex: 999
        }} />

        {/* HEADER */}
        <header style={{
          background: "linear-gradient(180deg,#1a0800 0%,#0f0500 100%)",
          borderBottom: "2px solid #ff4500", padding: "0 24px", height: "64px",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          position: "sticky", top: 0, zIndex: 100,
          boxShadow: "0 4px 30px rgba(255,69,0,0.2)"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div style={{ fontSize: "32px", lineHeight: 1, filter: "drop-shadow(0 0 12px rgba(255,120,0,0.8))" }}>🔥</div>
            <div>
              <div className="flicker" style={{
                fontFamily: "'Bebas Neue', sans-serif", fontSize: "22px",
                letterSpacing: "4px", color: "#ff6520", lineHeight: 1,
                textShadow: "0 0 20px rgba(255,101,32,0.6)"
              }}>HOT CASE HEAVEN</div>
              <div style={{ fontSize: "8px", color: "#664422", letterSpacing: "4px", marginTop: "2px" }}>
                REDDIT GROWTH AGENT v1.0 — {scanStatus === "live" ? "🟢 LIVE DATA" : scanStatus === "error" ? "🔴 PROXY OFFLINE" : "🟡 DEMO MODE"}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: "28px", alignItems: "center" }}>
            {[
              { label: "SUBREDDITS", value: 10,                    color: "#888" },
              { label: "OPPORTUNITIES", value: visiblePosts.length, color: "#ff6520" },
              { label: "REPLIED",     value: repliedIds.length,    color: "#4ade80" },
            ].map(s => (
              <div key={s.label} style={{ textAlign: "center" }}>
                <div style={{ fontSize: "22px", fontWeight: "700", color: s.color, lineHeight: 1 }}>{s.value}</div>
                <div style={{ fontSize: "8px", color: "#444", letterSpacing: "2px", marginTop: "2px" }}>{s.label}</div>
              </div>
            ))}
          </div>
        </header>

        <div style={{ display: "flex", flex: 1, overflow: "hidden", height: "calc(100vh - 64px)" }}>

          {/* LEFT PANEL */}
          <div style={{
            width: "360px", minWidth: "360px",
            borderRight: "1px solid #1f1f1f",
            display: "flex", flexDirection: "column", background: "#0a0a0a"
          }}>
            {/* Scan button */}
            <div style={{ padding: "12px", borderBottom: "1px solid #161616" }}>
              <button onClick={handleScan} disabled={isScanning} className="action-btn" style={{
                width: "100%", padding: "11px",
                background: isScanning ? "#111" : "linear-gradient(135deg,#c23800 0%,#ff6520 100%)",
                color: isScanning ? "#444" : "#fff",
                border: isScanning ? "1px solid #222" : "none",
                borderRadius: "4px", cursor: isScanning ? "not-allowed" : "pointer",
                fontFamily: "'Space Mono',monospace", fontSize: "11px", fontWeight: "700",
                letterSpacing: "3px", textTransform: "uppercase", transition: "all 0.2s",
                boxShadow: isScanning ? "none" : "0 2px 20px rgba(255,101,32,0.35)"
              }}>
                {isScanning ? `SCANNING REDDIT... ${Math.round(scanProgress)}%` : "⟳  SCAN REDDIT LIVE"}
              </button>
              {isScanning && (
                <div style={{ marginTop: "8px", background: "#161616", borderRadius: "2px", height: "3px", overflow: "hidden" }}>
                  <div style={{
                    height: "3px", background: "linear-gradient(90deg,#ff4500,#ffaa00)",
                    width: `${scanProgress}%`, transition: "width 0.2s",
                    boxShadow: "0 0 8px #ff4500"
                  }} />
                </div>
              )}
              {scanError && (
                <div style={{
                  marginTop: "8px", padding: "8px 10px",
                  background: "#140000", border: "1px solid #3a0000",
                  borderRadius: "4px", fontSize: "9px", color: "#ff6666",
                  lineHeight: "1.5", letterSpacing: "0.5px"
                }}>⚠ {scanError}</div>
              )}
              {scanStatus === "demo" && !scanError && (
                <div style={{ marginTop: "8px", fontSize: "9px", color: "#443322", textAlign: "center", letterSpacing: "1px" }}>
                  Showing demo posts — click scan for live Reddit data
                </div>
              )}
            </div>

            {/* Posts */}
            <div style={{ flex: 1, overflowY: "auto" }}>
              {visiblePosts.length === 0 ? (
                <div style={{ padding: "48px 20px", textAlign: "center", color: "#2a2a2a" }}>
                  <div style={{ fontSize: "36px", marginBottom: "12px" }}>✓</div>
                  <div style={{ fontSize: "11px", letterSpacing: "2px" }}>ALL CAUGHT UP</div>
                  <div style={{ fontSize: "10px", color: "#1f1f1f", marginTop: "6px" }}>Run a new scan</div>
                </div>
              ) : (
                visiblePosts.map(post => {
                  const urg = urgencyConfig[post.urgency];
                  const isSelected = selectedPost?.id === post.id;
                  return (
                    <div key={post.id} className="post-card" onClick={() => handleSelectPost(post)} style={{
                      padding: "14px 12px", borderBottom: "1px solid #111",
                      cursor: "pointer", background: isSelected ? "#140800" : "transparent",
                      borderLeft: isSelected ? "3px solid #ff4500" : "3px solid transparent",
                      transition: "all 0.15s"
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "7px" }}>
                        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                          <span style={{
                            fontSize: "8px", fontWeight: "700", background: urg.bg,
                            color: "#fff", padding: "2px 7px", borderRadius: "2px",
                            letterSpacing: "1px", boxShadow: `0 0 8px ${urg.glow}`
                          }}>{urg.label}</span>
                          <span style={{ fontSize: "9px", color: "#ff6520" }}>{post.subreddit}</span>
                        </div>
                        <button onClick={(e) => { e.stopPropagation(); handleDismiss(post.id); }}
                          style={{ background: "none", border: "none", color: "#333", cursor: "pointer", fontSize: "16px", lineHeight: 1 }}>×</button>
                      </div>
                      <div style={{ fontSize: "11px", fontWeight: "700", color: "#e0d8c8", marginBottom: "5px", lineHeight: "1.5" }}>
                        {post.title}
                      </div>
                      <div style={{ fontSize: "10px", color: "#555", marginBottom: "8px", lineHeight: "1.5" }}>
                        {post.body.substring(0, 90)}...
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div style={{ display: "flex", gap: "10px" }}>
                          <span style={{ fontSize: "9px", color: "#666" }}>▲ {post.score.toLocaleString()}</span>
                          <span style={{ fontSize: "9px", color: "#666" }}>💬 {post.comments}</span>
                        </div>
                        <span style={{ fontSize: "8px", color: "#333" }}>{post.timeAgo}</span>
                      </div>
                      <div style={{ marginTop: "7px" }}>
                        <span style={{
                          fontSize: "8px", color: "#664422", background: "#0f0500",
                          padding: "2px 7px", borderRadius: "2px", border: "1px solid #1f0f00"
                        }}>🎯 "{post.matchedKeyword}"</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT PANEL */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", background: "#080808" }}>
            {!selectedPost ? (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <div style={{ fontSize: "64px", marginBottom: "20px", filter: "grayscale(1) opacity(0.15)" }}>🍗</div>
                <div style={{ fontSize: "13px", letterSpacing: "4px", textTransform: "uppercase", color: "#222" }}>
                  Select a post to draft a reply
                </div>
                <div style={{ fontSize: "10px", color: "#181818", marginTop: "8px", letterSpacing: "2px" }}>
                  {visiblePosts.length} opportunities waiting
                </div>
              </div>
            ) : (
              <div className="animate-in" style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
                {/* Post detail */}
                <div style={{ padding: "18px 24px", borderBottom: "1px solid #161616", background: "#0c0600", flexShrink: 0 }}>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "10px" }}>
                    <span style={{
                      fontSize: "9px", fontWeight: "700",
                      background: urgencyConfig[selectedPost.urgency].bg, color: "#fff",
                      padding: "3px 8px", borderRadius: "2px", letterSpacing: "1px",
                      boxShadow: `0 0 10px ${urgencyConfig[selectedPost.urgency].glow}`
                    }}>{urgencyConfig[selectedPost.urgency].label}</span>
                    <span style={{ fontSize: "11px", color: "#ff6520" }}>{selectedPost.subreddit}</span>
                    <span style={{ fontSize: "10px", color: "#444" }}>by {selectedPost.author}</span>
                    <span style={{ fontSize: "10px", color: "#333" }}>• {selectedPost.timeAgo}</span>
                  </div>
                  <div style={{ fontSize: "15px", fontWeight: "700", color: "#e8e0d0", marginBottom: "8px", lineHeight: "1.5" }}>
                    {selectedPost.title}
                  </div>
                  <div style={{ fontSize: "11px", color: "#666", lineHeight: "1.7", marginBottom: "10px" }}>
                    {selectedPost.body.length > 300 ? selectedPost.body.substring(0, 300) + "..." : selectedPost.body}
                  </div>
                  <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
                    <span style={{ fontSize: "10px", color: "#444" }}>▲ {selectedPost.score.toLocaleString()}</span>
                    <span style={{ fontSize: "10px", color: "#444" }}>💬 {selectedPost.comments}</span>
                    <a href={selectedPost.url} target="_blank" rel="noopener noreferrer"
                      style={{ fontSize: "10px", color: "#ff4500", textDecoration: "none", letterSpacing: "1px" }}>
                      OPEN ON REDDIT ↗
                    </a>
                  </div>
                </div>

                {/* Tone selector */}
                <div style={{ padding: "12px 24px", borderBottom: "1px solid #111", display: "flex", alignItems: "center", gap: "12px", flexShrink: 0 }}>
                  <span style={{ fontSize: "8px", color: "#333", letterSpacing: "3px", whiteSpace: "nowrap" }}>TONE:</span>
                  <div style={{ display: "flex", gap: "6px" }}>
                    {REPLY_TONES.map(t => (
                      <button key={t} className="tone-btn" onClick={() => setTone(t)} style={{
                        padding: "5px 12px", borderRadius: "3px",
                        border: tone === t ? "1px solid #ff4500" : "1px solid #1f1f1f",
                        background: tone === t ? "#1a0800" : "#0f0f0f",
                        color: tone === t ? "#ff6520" : "#444",
                        cursor: "pointer", fontSize: "9px",
                        fontFamily: "'Space Mono',monospace", letterSpacing: "1px",
                        transition: "all 0.15s",
                        boxShadow: tone === t ? "0 0 10px rgba(255,69,0,0.15)" : "none"
                      }}>{t}</button>
                    ))}
                  </div>
                </div>

                {/* Draft */}
                <div style={{ flex: 1, padding: "20px 24px", overflowY: "auto" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                    <div style={{ fontSize: "9px", color: "#333", letterSpacing: "3px" }}>✦ AI-DRAFTED REPLY</div>
                    <button onClick={handleRegenerate} disabled={isGenerating} style={{
                      padding: "5px 12px", background: "none",
                      border: "1px solid #1f1f1f", color: isGenerating ? "#2a2a2a" : "#555",
                      cursor: isGenerating ? "not-allowed" : "pointer", borderRadius: "3px",
                      fontSize: "9px", fontFamily: "'Space Mono',monospace", letterSpacing: "2px"
                    }}>⟳ REGENERATE</button>
                  </div>

                  {isGenerating ? (
                    <div style={{
                      background: "#0d0d0d", border: "1px solid #1a1a1a", borderRadius: "6px",
                      padding: "28px", display: "flex", alignItems: "center", gap: "14px"
                    }}>
                      <div style={{
                        width: "18px", height: "18px", borderRadius: "50%",
                        border: "2px solid #ff4500", borderTopColor: "transparent",
                        animation: "spin 0.7s linear infinite", flexShrink: 0
                      }} />
                      <div>
                        <div style={{ fontSize: "11px", color: "#555", letterSpacing: "1px" }}>Generating {tone.toLowerCase()} reply...</div>
                        <div style={{ fontSize: "9px", color: "#2a2a2a", marginTop: "4px", animation: "pulse 1.5s infinite" }}>Analyzing post context</div>
                      </div>
                    </div>
                  ) : (
                    <div style={{
                      background: "#0d0d0d", border: "1px solid #1f1f1f", borderRadius: "6px",
                      padding: "18px", fontSize: "12px", lineHeight: "1.8", color: "#c8c0b0",
                      minHeight: "100px", whiteSpace: "pre-wrap", borderLeft: "3px solid #ff4500"
                    }}>{draftReply}</div>
                  )}

                  {!isGenerating && draftReply && (
                    <>
                      <div style={{ fontSize: "8px", color: "#2a2a2a", margin: "14px 0 6px", letterSpacing: "2px" }}>EDIT BEFORE POSTING</div>
                      <textarea
                        value={draftReply}
                        onChange={e => setDraftReply(e.target.value)}
                        style={{
                          width: "100%", minHeight: "100px", background: "#0a0a0a",
                          border: "1px solid #222", borderRadius: "6px", color: "#e0d8c8",
                          padding: "14px", fontSize: "12px", lineHeight: "1.8",
                          fontFamily: "'Space Mono',monospace", resize: "vertical", outline: "none", transition: "border-color 0.2s"
                        }}
                      />

                      <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
                        <button onClick={() => handleCopy(draftReply, selectedPost.id)} className="action-btn" style={{
                          flex: 1, padding: "12px",
                          background: copiedId === selectedPost.id
                            ? "linear-gradient(135deg,#1a4a1a,#2d6b2d)"
                            : "linear-gradient(135deg,#c23800,#ff6520)",
                          color: "#fff", border: "none", borderRadius: "4px",
                          cursor: "pointer", fontFamily: "'Space Mono',monospace",
                          fontSize: "10px", fontWeight: "700", letterSpacing: "2px",
                          textTransform: "uppercase", transition: "all 0.2s",
                          boxShadow: copiedId === selectedPost.id ? "0 2px 15px rgba(45,107,45,0.3)" : "0 2px 20px rgba(255,101,32,0.3)"
                        }}>
                          {copiedId === selectedPost.id ? "✓ COPIED!" : "📋 COPY REPLY"}
                        </button>
                        <a href={selectedPost.url} target="_blank" rel="noopener noreferrer" className="action-btn" style={{
                          padding: "12px 16px", background: "#0f0f0f", color: "#ff6520",
                          border: "1px solid #2a2a2a", borderRadius: "4px",
                          fontFamily: "'Space Mono',monospace", fontSize: "10px",
                          fontWeight: "700", letterSpacing: "2px", textDecoration: "none",
                          display: "flex", alignItems: "center", transition: "all 0.2s"
                        }}>REDDIT ↗</a>
                        <button onClick={() => handleDismiss(selectedPost.id)} className="action-btn" style={{
                          padding: "12px 14px", background: "#0a0a0a", color: "#333",
                          border: "1px solid #161616", borderRadius: "4px",
                          cursor: "pointer", fontFamily: "'Space Mono',monospace", fontSize: "10px", transition: "all 0.2s"
                        }}>SKIP</button>
                      </div>

                      <div style={{
                        marginTop: "14px", padding: "12px 14px", background: "#0a0600",
                        borderRadius: "4px", border: "1px solid #150b00",
                        fontSize: "9px", color: "#443322", lineHeight: "1.7"
                      }}>
                        💡 <span style={{ color: "#554433" }}>PRO TIP:</span> Don't post identical replies. Vary your wording
                        and only engage where it feels genuinely natural. Reddit rewards authentic participation.
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
