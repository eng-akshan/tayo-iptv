import React, { FormEvent, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import Hls from "hls.js";
import { Clock3, Film, LogOut, Play, Radio, Tv } from "lucide-react";
import "./style.css";
type Tab = "live" | "vod" | "catchup";
type Item = {
  id: string;
  name?: string;
  title?: string;
  number?: number;
  posterUrl?: string;
  logoUrl?: string;
  status?: string;
  channel?: { name: string; number: number };
  playbackUrl: string;
};
type Catalog = { channels: Item[]; vod: Item[]; recordings: Item[] };
async function post(path: string, body: any) {
  const response = await fetch(`/api/v1${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.message || `Request failed (${response.status})`);
  return data;
}
function Player({ src, close }: { src: string; close: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (Hls.isSupported()) {
      const hls = new Hls({ liveSyncDurationCount: 3 });
      hls.loadSource(src);
      hls.attachMedia(video);
      return () => hls.destroy();
    }
    video.src = src;
  }, [src]);
  return (
    <div className="overlay">
      <button className="close" onClick={close}>
        Close
      </button>
      <video ref={ref} controls autoPlay playsInline />
    </div>
  );
}
function Login({ ready }: { ready: (token: string) => void }) {
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [activationCode, setActivationCode] = useState(""),
    [mode, setMode] = useState<"account" | "code">("account"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      let data;
      if (mode === "code") {
        const activated = await post("/device/activate", {
          code: activationCode,
        });
        localStorage.setItem("tayo.device", activated.deviceToken);
        data = await post("/customer-auth/device", {
          deviceToken: activated.deviceToken,
        });
      } else {
        data = await post("/customer-auth/login", { username, password });
      }
      sessionStorage.setItem("tayo.playback", data.playbackToken);
      ready(data.playbackToken);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <form onSubmit={submit}>
        <div className="brand">
          <span>
            <Radio />
          </span>
          <div>
            <strong>TAYO</strong>
            <small>IPTV PLAYER</small>
          </div>
        </div>
        <h1>Watch your channels.</h1>
        <p>Sign in with your account or an 8-digit TV activation code.</p>
        <div className="login-tabs">
          <button type="button" className={mode === "account" ? "active" : ""} onClick={() => setMode("account")}>Username</button>
          <button type="button" className={mode === "code" ? "active" : ""} onClick={() => setMode("code")}>Activation code</button>
        </div>
        {mode === "account" ? (
          <>
            <label>Username</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
              required
            />
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </>
        ) : (
          <>
            <label>8-digit activation code</label>
            <input
              className="activation-input"
              value={activationCode}
              onChange={(event) =>
                setActivationCode(event.target.value.replace(/\D/g, "").slice(0, 8))
              }
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{8}"
              placeholder="00000000"
              autoFocus
              required
            />
          </>
        )}
        {error && <div className="error">{error}</div>}
        <button type="submit" disabled={busy}>{busy ? "Connecting…" : mode === "code" ? "Activate device" : "Sign in"}</button>
      </form>
    </main>
  );
}
function App() {
  const [token, setToken] = useState(
      sessionStorage.getItem("tayo.playback") || "",
    ),
    [catalog, setCatalog] = useState<Catalog | null>(null),
    [tab, setTab] = useState<Tab>("live"),
    [playing, setPlaying] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    if (token) return;
    const deviceToken = localStorage.getItem("tayo.device");
    if (!deviceToken) return;
    post("/customer-auth/device", { deviceToken })
      .then((data) => {
        sessionStorage.setItem("tayo.playback", data.playbackToken);
        setToken(data.playbackToken);
      })
      .catch(() => localStorage.removeItem("tayo.device"));
  }, [token]);
  useEffect(() => {
    if (!token) return;
    fetch(`/api/v1/player/catalog?token=${encodeURIComponent(token)}`)
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(data.message || "Unable to load subscription");
        return data;
      })
      .then(setCatalog)
      .catch((error) => setError(error.message));
  }, [token]);
  if (!token) return <Login ready={setToken} />;
  const items =
    tab === "live"
      ? catalog?.channels
      : tab === "vod"
        ? catalog?.vod
        : catalog?.recordings;
  return (
    <div className="app">
      <header>
        <div className="brand">
          <span>
            <Radio />
          </span>
          <div>
            <strong>TAYO</strong>
            <small>PLAYER</small>
          </div>
        </div>
        <button
          className="logout"
          onClick={() => {
            sessionStorage.clear();
            localStorage.removeItem("tayo.device");
            location.reload();
          }}
        >
          <LogOut />
          Sign out
        </button>
      </header>
      <nav>
        <button
          className={tab === "live" ? "active" : ""}
          onClick={() => setTab("live")}
        >
          <Tv />
          Live
        </button>
        <button
          className={tab === "vod" ? "active" : ""}
          onClick={() => setTab("vod")}
        >
          <Film />
          Movies & Series
        </button>
        <button
          className={tab === "catchup" ? "active" : ""}
          onClick={() => setTab("catchup")}
        >
          <Clock3 />
          Catch-up
        </button>
      </nav>
      <section>
        <div className="heading">
          <div>
            <small>YOUR SUBSCRIPTION</small>
            <h1>
              {tab === "live"
                ? "Live television"
                : tab === "vod"
                  ? "Movies and series"
                  : "Catch-up television"}
            </h1>
          </div>
          <span>{items?.length || 0} available</span>
        </div>
        {error && <div className="error">{error}</div>}
        <div className="grid">
          {items?.map((item) => (
            <button
              className="tile"
              key={item.id}
              onClick={() => setPlaying(item.playbackUrl)}
            >
              <div className="art">
                {item.posterUrl || item.logoUrl ? (
                  <img src={item.posterUrl || item.logoUrl} alt="" />
                ) : (
                  <>
                    <Radio />
                    <span>{item.number || item.channel?.number || "T"}</span>
                  </>
                )}
                <i>
                  <Play />
                </i>
              </div>
              <strong>{item.name || item.title}</strong>
              <small>{item.channel?.name || item.status || tab}</small>
            </button>
          ))}
        </div>
        {!catalog && !error && (
          <p className="loading">Loading your subscription…</p>
        )}
        {catalog && !items?.length && (
          <p className="loading">Nothing is available in this section yet.</p>
        )}
      </section>
      {playing && <Player src={playing} close={() => setPlaying("")} />}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
if ("serviceWorker" in navigator)
  window.addEventListener(
    "load",
    () => void navigator.serviceWorker.register("/player/sw.js"),
  );
