import React, { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Hls from "hls.js";
import { AlertTriangle, CheckCircle2, Clock3, ExternalLink, Film, Heart, Home, KeyRound, LogOut, Play, Radio, Search, Sparkles, Tv, UserRound, X } from "lucide-react";
import "./style.css";

type Tab = "home" | "live" | "vod" | "catchup" | "favorites";
type Item = { id: string; name?: string; title?: string; number?: number; description?: string; posterUrl?: string; logoUrl?: string; status?: string; kind?: string; durationSeconds?: number; startsAt?: string; endsAt?: string; category?: { name: string } | null; channel?: { name: string; number: number }; playbackUrl: string };
type Advertisement = { id: string; headline: string; description?: string; imageUrl: string; targetUrl?: string; buttonText?: string };
type Catalog = { channels: Item[]; vod: Item[]; recordings: Item[]; advertisements?: Advertisement[] };
const itemName = (item: Item) => item.name || item.title || "Untitled";
const itemMeta = (item: Item) => item.category?.name || item.channel?.name || item.kind || item.status || "TAYO";

async function post(path: string, body: unknown) {
  const response = await fetch(`/api/v1${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
  return data;
}

function Brand() {
  return <div className="brand"><span><Radio /></span><div><strong>TAYO</strong><small>IPTV PLAYER</small></div></div>;
}

function Player({ item, close }: { item: Item; close: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState("Preparing your stream…");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    setFailed(false); setMessage("Preparing your stream…");
    if (Hls.isSupported()) {
      const hls = new Hls({ liveSyncDurationCount: 3, enableWorker: true });
      hls.loadSource(item.playbackUrl); hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => { setMessage(""); void video.play().catch(() => undefined); });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) { setMessage("Stream interrupted. Reconnecting…"); hls.startLoad(); return; }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) { setMessage("Recovering playback…"); hls.recoverMediaError(); return; }
        setFailed(true); setMessage("This stream is not available right now."); hls.destroy();
      });
      return () => hls.destroy();
    }
    video.src = item.playbackUrl;
    const ready = () => setMessage("");
    const error = () => { setFailed(true); setMessage("This stream is not available right now."); };
    video.addEventListener("canplay", ready); video.addEventListener("error", error);
    return () => { video.removeEventListener("canplay", ready); video.removeEventListener("error", error); };
  }, [item, attempt]);
  return <div className="player-overlay" role="dialog" aria-modal="true">
    <div className="player-topbar"><div><span className="live-pill"><i />NOW PLAYING</span><strong>{itemName(item)}</strong><small>{itemMeta(item)}</small></div><button onClick={close} aria-label="Close player"><X /></button></div>
    <div className="video-shell"><video ref={ref} controls autoPlay playsInline />{message && <div className={`player-message ${failed ? "failed" : ""}`}>{failed ? <AlertTriangle /> : <span className="spinner" />}<strong>{message}</strong>{failed && <button onClick={() => setAttempt((value) => value + 1)}>Try again</button>}</div>}</div>
  </div>;
}

function Login({ ready }: { ready: (token: string) => void }) {
  const [username, setUsername] = useState(""); const [password, setPassword] = useState(""); const [activationCode, setActivationCode] = useState("");
  const [mode, setMode] = useState<"account" | "code">("code"); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      let data;
      if (mode === "code") { const activated = await post("/device/activate", { code: activationCode }); localStorage.setItem("tayo.device", activated.deviceToken); data = await post("/customer-auth/device", { deviceToken: activated.deviceToken }); }
      else {
        const android = navigator.userAgent.includes("TayoAndroid");
        data = await post("/customer-auth/login", {
          username,
          password,
          deviceName: android ? "TAYO Android App" : "TAYO Web Player",
          deviceType: android ? "ANDROID" : "WEB",
        });
        if (data.deviceToken) localStorage.setItem("tayo.device", data.deviceToken);
      }
      sessionStorage.setItem("tayo.playback", data.playbackToken); ready(data.playbackToken);
    } catch (cause) { setError((cause as Error).message); } finally { setBusy(false); }
  }
  return <main className="login">
    <section className="login-showcase"><Brand /><div className="showcase-copy"><span><Sparkles />ENTERTAINMENT, SIMPLIFIED</span><h1>Your television.<br />Every screen.</h1><p>Live channels, movies and catch-up in one fast, beautiful player.</p><div className="showcase-stats"><div><Tv /><strong>Live TV</strong><small>Instant access</small></div><div><Film /><strong>On demand</strong><small>Your package</small></div><div><CheckCircle2 /><strong>Secure</strong><small>Device activation</small></div></div></div><small className="login-foot">TAYO IPTV · Stream responsibly</small></section>
    <section className="login-panel"><form onSubmit={submit}><div className="mobile-brand"><Brand /></div><span className="eyebrow">WELCOME TO TAYO</span><h2>{mode === "code" ? "Activate this device" : "Sign in to watch"}</h2><p>{mode === "code" ? "Enter the 8-digit code created by your provider." : "Use the account details from your provider."}</p>
      <div className="login-tabs"><button type="button" className={mode === "code" ? "active" : ""} onClick={() => setMode("code")}><KeyRound />Activation code</button><button type="button" className={mode === "account" ? "active" : ""} onClick={() => setMode("account")}><UserRound />Account</button></div>
      {mode === "account" ? <><label>Username</label><input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" autoFocus required /><label>Password</label><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /><small className="field-help">This device will stay signed in until you sign out or your provider revokes it.</small></> : <><label>8-digit activation code</label><input className="activation-input" value={activationCode} onChange={(event) => setActivationCode(event.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" autoComplete="one-time-code" pattern="\d{8}" placeholder="00000000" autoFocus required /><small className="field-help">The code expires after 15 minutes.</small></>}
      {error && <div className="error"><AlertTriangle />{error}</div>}<button className="primary-action" type="submit" disabled={busy}>{busy ? "Connecting…" : mode === "code" ? "Activate & watch" : "Sign in"}<Play /></button>
    </form></section>
  </main>;
}

function ContentCard({ item, favorite, toggleFavorite, play }: { item: Item; favorite: boolean; toggleFavorite: () => void; play: () => void }) {
  const offline = item.status && item.status.toLowerCase() !== "online";
  return <article className="content-card"><button className="card-art" onClick={play} aria-label={`Play ${itemName(item)}`}>{item.posterUrl || item.logoUrl ? <img src={item.posterUrl || item.logoUrl} alt="" /> : <div className="art-fallback"><Radio /><b>{item.number || item.channel?.number || "T"}</b></div>}<span className="card-play"><Play /></span>{item.number && <small className="channel-number">CH {item.number}</small>}</button><div className="card-copy"><div><strong>{itemName(item)}</strong><small>{itemMeta(item)}</small></div><button className={favorite ? "favorite active" : "favorite"} onClick={toggleFavorite} aria-label={favorite ? "Remove from favorites" : "Add to favorites"}><Heart /></button></div>{item.status && <span className={`status ${offline ? "offline" : "online"}`}><i />{item.status}</span>}</article>;
}

function App() {
  const [token, setToken] = useState(sessionStorage.getItem("tayo.playback") || ""); const [catalog, setCatalog] = useState<Catalog | null>(null); const [tab, setTab] = useState<Tab>("home");
  const [playing, setPlaying] = useState<Item | null>(null); const [query, setQuery] = useState(""); const [category, setCategory] = useState("All"); const [error, setError] = useState("");
  const [favorites, setFavorites] = useState<string[]>(() => JSON.parse(localStorage.getItem("tayo.favorites") || "[]")); const [clock, setClock] = useState(() => new Date());
  const [advertisementIndex, setAdvertisementIndex] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => setClock(new Date()), 30000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { if (token) return; const deviceToken = localStorage.getItem("tayo.device"); if (!deviceToken) return; post("/customer-auth/device", { deviceToken }).then((data) => { sessionStorage.setItem("tayo.playback", data.playbackToken); setToken(data.playbackToken); }).catch(() => localStorage.removeItem("tayo.device")); }, [token]);
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    async function loadCatalog() {
      setError("");
      try {
        const response = await fetch(`/api/v1/player/catalog?token=${encodeURIComponent(token)}`);
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
          const deviceToken = localStorage.getItem("tayo.device");
          if (deviceToken) {
            try {
              const renewed = await post("/customer-auth/device", { deviceToken });
              sessionStorage.setItem("tayo.playback", renewed.playbackToken);
              if (!cancelled) setToken(renewed.playbackToken);
              return;
            } catch {
              localStorage.removeItem("tayo.device");
            }
          }
          sessionStorage.removeItem("tayo.playback");
          if (!cancelled) { setCatalog(null); setToken(""); }
          return;
        }
        if (!response.ok) throw new Error(data.message || "Unable to load subscription");
        if (!cancelled) setCatalog(data);
      } catch (cause) {
        if (!cancelled) setError((cause as Error).message);
      }
    }
    void loadCatalog();
    return () => { cancelled = true; };
  }, [token]);
  useEffect(() => { const count = catalog?.advertisements?.length || 0; if (count < 2) return; const timer = window.setInterval(() => setAdvertisementIndex((current) => (current + 1) % count), 8000); return () => window.clearInterval(timer); }, [catalog?.advertisements?.length]);
  const allItems = useMemo(() => [...(catalog?.channels || []), ...(catalog?.vod || []), ...(catalog?.recordings || [])], [catalog]);
  const sourceItems = tab === "live" ? catalog?.channels || [] : tab === "vod" ? catalog?.vod || [] : tab === "catchup" ? catalog?.recordings || [] : tab === "favorites" ? allItems.filter((item) => favorites.includes(item.id)) : catalog?.channels || [];
  const categories = useMemo(() => ["All", ...Array.from(new Set(sourceItems.map((item) => item.category?.name).filter(Boolean) as string[]))], [sourceItems]);
  const items = sourceItems.filter((item) => (category === "All" || item.category?.name === category) && itemName(item).toLowerCase().includes(query.toLowerCase()));
  const featured = (catalog?.channels || []).find((item) => item.status?.toLowerCase() === "online") || catalog?.channels?.[0];
  const advertisements = catalog?.advertisements || [];
  const advertisement = advertisements.length ? advertisements[advertisementIndex % advertisements.length] : undefined;
  function toggleFavorite(id: string) { setFavorites((current) => { const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]; localStorage.setItem("tayo.favorites", JSON.stringify(next)); return next; }); }
  function selectTab(next: Tab) { setTab(next); setCategory("All"); setQuery(""); }
  function logout() {
    const deviceToken = localStorage.getItem("tayo.device");
    if (deviceToken)
      void fetch("/api/v1/customer-auth/device/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deviceToken }),
        keepalive: true,
      });
    sessionStorage.removeItem("tayo.playback");
    localStorage.removeItem("tayo.device");
    location.reload();
  }
  if (!token) return <Login ready={setToken} />;
  const title = tab === "live" ? "Live television" : tab === "vod" ? "Movies & series" : tab === "catchup" ? "Catch-up television" : tab === "favorites" ? "My favorites" : "Popular now";
  return <div className="app-shell"><aside><Brand /><nav aria-label="Main navigation"><button className={tab === "home" ? "active" : ""} onClick={() => selectTab("home")}><Home />Home</button><button className={tab === "live" ? "active" : ""} onClick={() => selectTab("live")}><Tv />Live TV</button><button className={tab === "vod" ? "active" : ""} onClick={() => selectTab("vod")}><Film />Movies & Series</button><button className={tab === "catchup" ? "active" : ""} onClick={() => selectTab("catchup")}><Clock3 />Catch-up</button><button className={tab === "favorites" ? "active" : ""} onClick={() => selectTab("favorites")}><Heart />Favorites <b>{favorites.length}</b></button></nav><div className="aside-account"><span><UserRound /></span><div><strong>My subscription</strong><small>Connected securely</small></div></div><button className="signout" onClick={logout}><LogOut />Sign out</button></aside>
    <main className="content"><header className="topbar"><div className="search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search channels and shows" /></div><div className="clock"><strong>{clock.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</strong><small>{clock.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</small></div><button className="avatar"><UserRound /></button></header><div className="mobile-nav"><button className={tab === "home" ? "active" : ""} onClick={() => selectTab("home")}><Home />Home</button><button className={tab === "live" ? "active" : ""} onClick={() => selectTab("live")}><Tv />Live</button><button className={tab === "vod" ? "active" : ""} onClick={() => selectTab("vod")}><Film />Movies</button><button className={tab === "favorites" ? "active" : ""} onClick={() => selectTab("favorites")}><Heart />Saved</button></div>
      <div className="page">{tab === "home" && (advertisement ? <section className="hero hero-ad" style={{ backgroundImage: `url(${JSON.stringify(advertisement.imageUrl)})` }}><div className="hero-shade" /><div className="hero-copy"><span><i />ADVERTISEMENT</span><small>Sponsored</small><h1>{advertisement.headline}</h1><p>{advertisement.description || "Discover more from TAYO."}</p>{advertisement.targetUrl && <button onClick={() => window.open(advertisement.targetUrl, "_blank", "noopener,noreferrer")}><ExternalLink />{advertisement.buttonText || "Learn more"}</button>}</div>{advertisements.length > 1 && <div className="ad-dots" aria-label="Advertisement slides">{advertisements.map((item, index) => <button key={item.id} className={index === advertisementIndex % advertisements.length ? "active" : ""} onClick={() => setAdvertisementIndex(index)} aria-label={`Show advertisement ${index + 1}`} />)}</div>}</section> : featured && <section className="hero">{featured.logoUrl && <img src={featured.logoUrl} alt="" />}<div className="hero-shade" /><div className="hero-copy"><span><i />LIVE NOW</span><small>{featured.category?.name || "Featured channel"}</small><h1>{itemName(featured)}</h1><p>Watch live television instantly on TAYO Player.</p><button onClick={() => setPlaying(featured)}><Play />Watch now</button></div><div className="hero-number">{featured.number || "T"}</div></section>)}
        <section className="catalog"><div className="catalog-heading"><div><span>YOUR SUBSCRIPTION</span><h2>{title}</h2></div><small>{items.length} available</small></div>{categories.length > 1 && <div className="category-row">{categories.map((name) => <button key={name} className={category === name ? "active" : ""} onClick={() => setCategory(name)}>{name}</button>)}</div>}{error && <div className="error"><AlertTriangle />{error}</div>}{!catalog && !error && <div className="empty"><span className="spinner" /><strong>Loading your subscription…</strong></div>}{catalog && items.length === 0 && <div className="empty"><Search /><strong>No content found</strong><small>Try another section or search term.</small></div>}<div className="content-grid">{items.map((item) => <ContentCard key={item.id} item={item} favorite={favorites.includes(item.id)} toggleFavorite={() => toggleFavorite(item.id)} play={() => setPlaying(item)} />)}</div></section>
      </div></main>{playing && <Player item={playing} close={() => setPlaying(null)} />}</div>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
if ("serviceWorker" in navigator) window.addEventListener("load", () => void navigator.serviceWorker.register("/player/sw.js"));
