import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  Antenna,
  ChevronRight,
  CircleUserRound,
  ClipboardCopy,
  Clock3,
  Database,
  Download,
  Eye,
  Film,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Network,
  Pencil,
  Plus,
  Play,
  Link2,
  Radio,
  RefreshCw,
  Search,
  Server,
  Settings,
  Square,
  Sun,
  Tags,
  TriangleAlert,
  Trash2,
  Users,
  X,
  Zap,
} from "lucide-react";
import { io } from "socket.io-client";
import {
  api,
  Advertisement,
  canAdmin,
  canOperate,
  Channel,
  ChannelCategory,
  ChannelPackage,
  Customer,
  getToken,
  PlaybackAccess,
  Profile,
  Source,
  Status,
  Subscription,
} from "./api";
import { VideoPlayer } from "./components/VideoPlayer";

const tone: Record<Status, string> = {
  ONLINE: "bg-brand/10 text-brand border-brand/20",
  WARNING: "bg-warning/10 text-warning border-warning/20",
  ERROR: "bg-danger/10 text-danger border-danger/20",
  OFFLINE: "bg-slate-500/10 text-slate-400 border-slate-500/20",
  STARTING: "bg-sky-500/10 text-sky-400 border-sky-500/20",
  STOPPING: "bg-violet-500/10 text-violet-400 border-violet-500/20",
};

type DashboardSection =
  | "overview"
  | "channels"
  | "sources"
  | "monitor"
  | "subscribers"
  | "media"
  | "settings";

const sectionLabels: Record<DashboardSection, string> = {
  overview: "Overview",
  channels: "Live channels",
  sources: "Input sources",
  monitor: "Signal monitor",
  subscribers: "Subscribers",
  media: "Media library",
  settings: "Settings",
};

function isDashboardSection(value: string): value is DashboardSection {
  return value in sectionLabels;
}
function StatusPill({ status }: { status: Status }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold ${tone[status]}`}
    >
      <i className="h-1.5 w-1.5 rounded-full bg-current" />
      {status.toLowerCase()}
    </span>
  );
}
function ChannelLogo({ channel }: { channel: Channel }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [channel.logoUrl]);
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 font-bold text-slate-500 shadow-sm dark:border-line dark:bg-white/5">
      {channel.logoUrl && !failed ? (
        <img
          src={channel.logoUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain p-1"
        />
      ) : (
        channel.number
      )}
    </span>
  );
}
function Login({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState("admin@example.invalid"),
    [password, setPassword] = useState(""),
    [mfaCode, setMfaCode] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api.login(email, password, mfaCode || undefined);
      onLogin();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_.9fr]">
      <section className="relative hidden overflow-hidden border-r border-line bg-panel p-12 lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_30%_20%,#25d8a5_0,transparent_25%),radial-gradient(circle_at_70%_80%,#2563eb_0,transparent_28%)]" />
        <Brand />
        <div className="relative max-w-xl">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[.22em] text-brand">
            Broadcast operations, reimagined
          </p>
          <h1 className="text-5xl font-bold leading-[1.08]">
            Your entire headend.
            <br />
            One clear signal.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-slate-400">
            Monitor, control, and protect authorized live television streams
            from a single operational console.
          </p>
        </div>
        <p className="relative text-sm text-slate-500">
          TAYO IPTV HEADEND · Secure self-hosted operations
        </p>
      </section>
      <section className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-md">
          <div className="mb-10 lg:hidden">
            <Brand />
          </div>
          <p className="text-sm font-semibold text-brand">
            CONTROL ROOM ACCESS
          </p>
          <h2 className="mt-2 text-3xl font-bold">Welcome back</h2>
          <p className="mt-2 text-slate-400">
            Sign in with your operations account.
          </p>
          <div className="mt-8">
            <label className="label">Email address</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
            />
          </div>
          <div className="mt-5">
            <label className="label">Password</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              autoFocus
            />
          </div>
          <div className="mt-5">
            <label className="label">Authenticator code (if enabled)</label>
            <input
              className="input"
              value={mfaCode}
              onChange={(e) =>
                setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6-digit code"
            />
          </div>
          {error && (
            <p className="mt-4 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
              {error}
            </p>
          )}
          <button className="btn-primary mt-6 w-full" disabled={loading}>
            {loading ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Zap className="h-4 w-4" />
            )}
            {loading ? "Signing in…" : "Sign in to headend"}
          </button>
        </form>
      </section>
    </main>
  );
}
function Brand() {
  return (
    <div className="relative flex items-center gap-3">
      <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-ink shadow-glow">
        <Radio className="h-6 w-6" />
      </div>
      <div>
        <strong className="block tracking-[.14em]">TAYO</strong>
        <span className="text-xs font-medium text-slate-500">IPTV HEADEND</span>
      </div>
    </div>
  );
}

function Dashboard() {
  const [channels, setChannels] = useState<Channel[]>([]),
    [categories, setCategories] = useState<ChannelCategory[]>([]),
    [summary, setSummary] = useState<any>(null),
    [search, setSearch] = useState(""),
    [selectedIds, setSelectedIds] = useState<Set<string>>(new Set()),
    [selected, setSelected] = useState<Channel | null>(null),
    [editingChannel, setEditingChannel] = useState<Channel | null>(null),
    [deletingChannel, setDeletingChannel] = useState<Channel | null>(null),
    [categoryModal, setCategoryModal] = useState(false),
    [dark, setDark] = useState(true),
    [modal, setModal] = useState<"channel" | "source" | null>(null),
    [subscriberModal, setSubscriberModal] = useState<
      "customer" | "package" | "subscription" | null
    >(null),
    [mediaModal, setMediaModal] = useState<"vod" | "recording" | null>(null),
    [sources, setSources] = useState<Source[]>([]),
    [profiles, setProfiles] = useState<Profile[]>([]),
    [customers, setCustomers] = useState<Customer[]>([]),
    [packages, setPackages] = useState<ChannelPackage[]>([]),
    [subscriptions, setSubscriptions] = useState<Subscription[]>([]),
    [vod, setVod] = useState<any[]>([]),
    [recordings, setRecordings] = useState<any[]>([]),
    [error, setError] = useState(""),
    [activeSection, setActiveSection] = useState<DashboardSection>("overview"),
    [mobileNavOpen, setMobileNavOpen] = useState(false);
  const load = useCallback(async () => {
    try {
      const [c, ca, s, so, p, cu, pk, su, vo, re] = await Promise.all([
        api.channels(),
        api.categories(),
        api.summary(),
        api.sources(),
        api.profiles(),
        api.customers(),
        api.packages(),
        api.subscriptions(),
        api.vod(),
        api.recordings(),
      ]);
      setChannels(c);
      setCategories(ca);
      setSummary(s);
      setSources(so);
      setProfiles(p);
      setCustomers(cu);
      setPackages(pk);
      setSubscriptions(su);
      setVod(vo);
      setRecordings(re);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    const socket = io({ auth: { token: getToken() } });
    socket.on("channel.status", (event: any) =>
      setChannels((old) =>
        old.map((c) =>
          c.id === event.channelId
            ? { ...c, status: event.status, statusMessage: event.message }
            : c,
        ),
      ),
    );
    socket.on("server.metric", (event: any) =>
      setSummary((old: any) => ({
        ...old,
        servers: old?.servers?.map((server: any) =>
          server.id === event.serverId ? { ...server, ...event } : server,
        ),
      })),
    );
    socket.on("alert", () => void load());
    return () => {
      clearInterval(timer);
      socket.close();
    };
  }, [load]);
  const visible = useMemo(
    () =>
      channels.filter((c) =>
        `${c.number} ${c.name}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [channels, search],
  );
  async function action(id: string, a: "start" | "stop" | "restart") {
    try {
      await api.action(id, a);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function bulkAction(a: "start" | "stop" | "restart") {
    if (!selectedIds.size) return;
    try {
      const result = await api.bulkAction([...selectedIds], a);
      setError(
        `${result.accepted} channel action(s) accepted${result.failed ? `; ${result.failed} failed` : ""}.`,
      );
      setSelectedIds(new Set());
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function runBackup() {
    try {
      await api.runBackup();
      setError("Backup job accepted and queued for verification.");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
  }
  const navigateTo = useCallback((section: DashboardSection) => {
    setActiveSection(section);
    setMobileNavOpen(false);
    window.history.replaceState(null, "", `#${section}`);
    document
      .getElementById(section)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  useEffect(() => {
    const section = window.location.hash.slice(1);
    if (!isDashboardSection(section)) return;
    setActiveSection(section);
    window.setTimeout(
      () =>
        document
          .getElementById(section)
          ?.scrollIntoView({ behavior: "auto", block: "start" }),
      0,
    );
  }, []);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 dark:bg-ink dark:text-slate-100">
      {mobileNavOpen && (
        <button
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 z-40 w-64 border-r border-slate-200 bg-white p-5 transition-transform dark:border-line dark:bg-panel lg:translate-x-0 ${mobileNavOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <Brand />
        <nav className="mt-10 space-y-1">
          <Nav icon={LayoutDashboard} label="Overview" section="overview" active={activeSection === "overview"} onNavigate={navigateTo} />
          <Nav icon={Antenna} label="Live channels" section="channels" active={activeSection === "channels"} onNavigate={navigateTo} />
          <Nav icon={Server} label="Input sources" section="sources" active={activeSection === "sources"} onNavigate={navigateTo} />
          <Nav icon={Activity} label="Signal monitor" section="monitor" active={activeSection === "monitor"} onNavigate={navigateTo} />
          <Nav icon={Users} label="Subscribers" section="subscribers" active={activeSection === "subscribers"} onNavigate={navigateTo} />
          <Nav icon={Film} label="Media library" section="media" active={activeSection === "media"} onNavigate={navigateTo} />
        </nav>
        <div className="absolute bottom-5 left-5 right-5">
          <Nav icon={Settings} label="Settings" section="settings" active={activeSection === "settings"} onNavigate={navigateTo} />
          <button
            onClick={() => {
              sessionStorage.clear();
              location.reload();
            }}
            className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/5 dark:hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>
      <main className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-5 backdrop-blur dark:border-line dark:bg-ink/90 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              className="btn h-9 w-9 p-0 lg:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm text-slate-500">Operations</span>
            <ChevronRight className="h-4 w-4 text-slate-600" />
            <strong className="text-sm">{sectionLabels[activeSection]}</strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="btn h-10 w-10 p-0"
              aria-label="Toggle theme"
            >
              {dark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              className="btn h-10 w-10 p-0"
              aria-label="Account settings"
              onClick={() => navigateTo("settings")}
            >
              <CircleUserRound className="h-5 w-5" />
            </button>
          </div>
        </header>
        <div className="p-5 lg:p-8">
          <div id="overview" className="scroll-mt-24 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-sm font-semibold text-brand">
                LIVE OPERATIONS · PHASE 2
              </p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight">
                Headend overview
              </h1>
              <p className="mt-2 text-slate-500">
                Failover, alerts, resources, and verified backups in real time.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canAdmin() && (
                <button className="btn" onClick={runBackup}>
                  <Database className="h-4 w-4" />
                  Backup now
                </button>
              )}
              {canOperate() && (
                <>
                  <button className="btn" onClick={() => setModal("source")}>
                    <Plus className="h-4 w-4" />
                    Source
                  </button>
                  <button
                    className="btn-primary"
                    onClick={() => setModal("channel")}
                  >
                    <Plus className="h-4 w-4" />
                    Add channel
                  </button>
                </>
              )}
            </div>
          </div>
          {error && (
            <p className="mt-5 rounded-xl border border-brand/30 bg-brand/10 p-3 text-sm text-brand">
              {error}
            </p>
          )}
          <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric
              label="Total channels"
              value={summary?.channels.total ?? "—"}
              icon={Radio}
            />
            <Metric
              label="Online"
              value={summary?.channels.online ?? "—"}
              icon={Activity}
              color="text-brand"
            />
            <Metric
              label="Warnings"
              value={summary?.channels.warning ?? "—"}
              icon={TriangleAlert}
              color="text-warning"
            />
            <Metric
              label="Offline"
              value={summary?.channels.offline ?? "—"}
              icon={Square}
              color="text-danger"
            />
          </section>
          <section id="channels" className="card mt-6 scroll-mt-24 overflow-hidden">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-5 dark:border-line sm:flex-row sm:items-center">
              <div>
                <h2 className="font-semibold">Live channels</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {channels.length} configured services
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canOperate() && (
                  <button className="btn" onClick={() => setCategoryModal(true)}>
                    <Tags className="h-4 w-4" />
                    Categories
                  </button>
                )}
                {canOperate() && selectedIds.size > 0 && (
                  <>
                    <button className="btn" onClick={() => bulkAction("start")}>
                      Start {selectedIds.size}
                    </button>
                    <button
                      className="btn"
                      onClick={() => bulkAction("restart")}
                    >
                      Restart
                    </button>
                    <button className="btn" onClick={() => bulkAction("stop")}>
                      Stop
                    </button>
                  </>
                )}
                <label className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    className="input w-full pl-9 sm:w-64"
                    placeholder="Search channels"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-100/80 text-xs uppercase tracking-wider text-slate-500 dark:bg-ink/50">
                  <tr>
                    <th className="px-5 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select visible channels"
                        checked={
                          visible.length > 0 &&
                          visible.every((channel) =>
                            selectedIds.has(channel.id),
                          )
                        }
                        onChange={(event) =>
                          setSelectedIds((current) => {
                            const next = new Set(current);
                            visible.forEach((channel) =>
                              event.target.checked
                                ? next.add(channel.id)
                                : next.delete(channel.id),
                            );
                            return next;
                          })
                        }
                      />
                    </th>
                    <th className="px-5 py-3">Channel</th>
                    <th className="px-5 py-3">Active input</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Signal</th>
                    <th className="px-5 py-3 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((c) => (
                    <tr
                      key={c.id}
                      className="border-t border-slate-200 hover:bg-slate-50 dark:border-line dark:hover:bg-white/[.02]"
                    >
                      <td className="px-5 py-4">
                        <input
                          type="checkbox"
                          aria-label={`Select ${c.name}`}
                          checked={selectedIds.has(c.id)}
                          onChange={(event) =>
                            setSelectedIds((current) => {
                              const next = new Set(current);
                              event.target.checked
                                ? next.add(c.id)
                                : next.delete(c.id);
                              return next;
                            })
                          }
                        />
                      </td>
                      <td className="px-5 py-4">
                        <button
                          onClick={() => setSelected(c)}
                          className="flex items-center gap-3 text-left"
                        >
                          <ChannelLogo channel={c} />
                          <span>
                            <strong className="block">{c.name}</strong>
                            <span className="text-xs text-slate-500">
                              {c.category?.name || "Uncategorized"} · {c.outputProtocol} · {c.profile.name}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="px-5 py-4">
                        <span className="block font-medium">
                          {c.sources.find(
                            (s) => s.sourceId === c.activeSourceId,
                          )?.source.name ||
                            c.sources[0]?.source.name ||
                            "No source"}
                        </span>
                        <span className="text-xs text-slate-500">
                          {c.sources.length > 1
                            ? `${c.sources.length - 1} backup source(s)`
                            : c.sources[0]?.source.protocol}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <StatusPill status={c.status} />
                      </td>
                      <td
                        className="max-w-[220px] truncate px-5 py-4 text-slate-500"
                        title={c.statusMessage}
                      >
                        {c.statusMessage || "No recent observation"}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            className="btn h-9 min-h-9 px-3"
                            aria-label={c.status === "ONLINE" ? `Restart ${c.name}` : `Start ${c.name}`}
                            title={c.status === "ONLINE" ? "Restart channel" : "Start channel"}
                            onClick={() =>
                              action(
                                c.id,
                                c.status === "ONLINE" ? "restart" : "start",
                              )
                            }
                          >
                            {c.status === "ONLINE" ? (
                              <RefreshCw className="h-4 w-4" />
                            ) : (
                              <Activity className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            className="btn h-9 min-h-9 px-3"
                            aria-label={`Stop ${c.name}`}
                            title="Stop channel"
                            onClick={() => action(c.id, "stop")}
                          >
                            <Square className="h-3.5 w-3.5" />
                          </button>
                          {canOperate() && (
                            <button
                              className="btn h-9 min-h-9 px-3"
                              aria-label={`Edit ${c.name}`}
                              title="Edit channel"
                              onClick={() => setEditingChannel(c)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canAdmin() && (
                            <button
                              className="btn h-9 min-h-9 px-3 text-danger hover:border-danger/40 hover:text-danger"
                              aria-label={`Delete ${c.name}`}
                              title="Delete channel"
                              onClick={() => setDeletingChannel(c)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!visible.length && (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-12 text-center text-slate-500"
                      >
                        No channels match this view.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
          <SourcePanel
            sources={sources}
            channels={channels}
            open={() => setModal("source")}
            changed={() => void load()}
          />
          <section id="monitor" className="mt-6 scroll-mt-24 grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
            <div className="card p-5">
              <h2 className="font-semibold">Streaming servers</h2>
              <p className="mt-1 text-sm text-slate-500">
                Live worker heartbeat and capacity
              </p>
              <div className="mt-5 space-y-4">
                {summary?.servers?.map((s: any) => (
                  <ServerHealth key={s.id} server={s} />
                ))}
                {!summary?.servers?.length && (
                  <p className="py-8 text-center text-sm text-slate-500">
                    No worker heartbeat received yet.
                  </p>
                )}
              </div>
            </div>
            <div className="card p-5">
              <h2 className="font-semibold">Active alerts</h2>
              <p className="mt-1 text-sm text-slate-500">
                Deduplicated operational incidents
              </p>
              <div className="mt-4 space-y-3">
                {summary?.recentAlerts?.map((a: any) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-line bg-ink/40 p-3"
                  >
                    <div className="flex items-center gap-2">
                      <TriangleAlert
                        className={`h-4 w-4 ${a.severity === "CRITICAL" ? "text-danger" : "text-warning"}`}
                      />
                      <strong className="text-sm">
                        {a.type.replaceAll("_", " ")}
                      </strong>
                    </div>
                    <p className="mt-2 text-sm text-slate-400">{a.message}</p>
                  </div>
                ))}
                {!summary?.recentAlerts?.length && (
                  <p className="py-8 text-center text-sm text-slate-500">
                    No active alerts.
                  </p>
                )}
              </div>
            </div>
          </section>
          <SubscriberPanel
            customers={customers}
            packages={packages}
            channels={channels}
            subscriptions={subscriptions}
            summary={summary?.subscribers}
            open={setSubscriberModal}
            changed={() => void load()}
          />
          <MediaPanel
            vod={vod}
            recordings={recordings}
            channels={channels}
            packages={packages}
            open={setMediaModal}
            changed={() => void load()}
          />
          <SettingsPanel
            dark={dark}
            toggleTheme={toggleTheme}
            runBackup={runBackup}
          />
        </div>
      </main>
      {selected && (
        <Preview
          channel={selected}
          close={() => setSelected(null)}
          action={action}
        />
      )}{" "}
      {modal && (
        <CreateModal
          kind={modal}
          sources={sources}
          profiles={profiles}
          categories={categories}
          close={() => setModal(null)}
          done={() => {
            setModal(null);
            load();
          }}
        />
      )}
      {subscriberModal && (
        <SubscriberModal
          kind={subscriberModal}
          customers={customers}
          packages={packages}
          channels={channels}
          close={() => setSubscriberModal(null)}
          done={() => {
            setSubscriberModal(null);
            void load();
          }}
        />
      )}
      {mediaModal && (
        <MediaModal
          kind={mediaModal}
          channels={channels}
          packages={packages}
          close={() => setMediaModal(null)}
          done={() => {
            setMediaModal(null);
            void load();
          }}
        />
      )}
      {editingChannel && (
        <EditChannelModal
          channel={editingChannel}
          sources={sources}
          profiles={profiles}
          categories={categories}
          close={() => setEditingChannel(null)}
          done={() => {
            setEditingChannel(null);
            void load();
          }}
        />
      )}
      {categoryModal && (
        <CategoryModal
          categories={categories}
          close={() => setCategoryModal(false)}
          changed={() => void load()}
        />
      )}
      {deletingChannel && (
        <DeleteChannelModal
          channel={deletingChannel}
          close={() => setDeletingChannel(null)}
          done={() => {
            setDeletingChannel(null);
            void load();
          }}
        />
      )}
    </div>
  );
}
function Nav({
  icon: Icon,
  label,
  section,
  active,
  onNavigate,
}: {
  icon: any;
  label: string;
  section: DashboardSection;
  active?: boolean;
  onNavigate: (section: DashboardSection) => void;
}) {
  return (
    <button
      onClick={() => onNavigate(section)}
      aria-current={active ? "page" : undefined}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${active ? "bg-brand/10 text-brand" : "text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/5 dark:hover:text-white"}`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}

function SourcePanel({
  sources,
  channels,
  open,
  changed,
}: {
  sources: Source[];
  channels: Channel[];
  open: () => void;
  changed: () => void;
}) {
  const [editing, setEditing] = useState<Source | null>(null);
  return (
    <section id="sources" className="card mt-6 scroll-mt-24 overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">Input sources</h2>
          <p className="mt-1 text-sm text-slate-500">
            Authorized contribution feeds connected to live channels
          </p>
        </div>
        {canOperate() && (
          <button className="btn-primary" onClick={open}>
            <Plus className="h-4 w-4" />
            Add source
          </button>
        )}
      </div>
      <div className="divide-y divide-line">
        {sources.map((source) => {
          const channelCount = channels.filter((channel) =>
            channel.sources.some((item) => item.sourceId === source.id),
          ).length;
          return (
            <div
              key={source.id}
              className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand/10 text-brand">
                  <Server className="h-4 w-4" />
                </span>
                <div>
                  <strong className="block text-sm">{source.name}</strong>
                  <span className="text-xs uppercase tracking-wider text-slate-500">
                    {source.protocol}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="block text-sm text-slate-500">
                    {channelCount} connected channel{channelCount === 1 ? "" : "s"}
                  </span>
                  <span className={`text-xs ${source.enabled ? "text-brand" : "text-slate-500"}`}>
                    {source.enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
                {canOperate() && (
                  <button
                    className="btn h-9 w-9 p-0"
                    aria-label={`Edit ${source.name}`}
                    title="Edit source"
                    onClick={() => setEditing(source)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {!sources.length && (
          <p className="p-10 text-center text-sm text-slate-500">
            No input sources configured yet.
          </p>
        )}
      </div>
      {editing && (
        <EditSourceModal
          source={editing}
          connectedChannels={channels.filter((channel) =>
            channel.sources.some((item) => item.sourceId === editing.id),
          ).length}
          close={() => setEditing(null)}
          done={() => {
            setEditing(null);
            changed();
          }}
        />
      )}
    </section>
  );
}

function EditSourceModal({
  source,
  connectedChannels,
  close,
  done,
}: {
  source: Source;
  connectedChannels: number;
  close: () => void;
  done: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [protocol, setProtocol] = useState(source.protocol),
    [enabled, setEnabled] = useState(source.enabled);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) close();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [busy, close]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      await api.updateSource(source.id, {
        name: data.get("name"),
        protocol,
        url: data.get("url"),
        networkInterface:
          String(data.get("networkInterface") || "").trim() || undefined,
        connectionTimeoutMs: Number(data.get("connectionTimeoutSeconds")) * 1000,
        retryIntervalMs: Number(data.get("retryIntervalSeconds")) * 1000,
        enabled,
      });
      done();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 p-0 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-source-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) close();
      }}
    >
      <form
        onSubmit={submit}
        className="flex h-full w-full max-w-2xl flex-col overflow-hidden border border-line bg-panel text-left shadow-2xl sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-7 sm:py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.18em] text-brand">Input management</p>
            <h2 id="edit-source-title" className="mt-1 text-xl font-bold">Edit {source.name}</h2>
            <p className="mt-1 text-sm text-slate-500">Update only the settings you need, then save.</p>
          </div>
          <button type="button" className="btn h-10 w-10 shrink-0 p-0" onClick={close} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
          {connectedChannels > 0 && (
            <p className="mb-5 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm leading-6 text-warning">
              This source is connected to {connectedChannels} channel{connectedChannels === 1 ? "" : "s"}. Restart running channels after saving URL or protocol changes.
            </p>
          )}

          <div className="rounded-xl border border-line bg-black/5 p-4 dark:bg-white/[.025] sm:p-5">
            <h3 className="mb-4 text-sm font-semibold">Source details</h3>
            <label className="label">Source name</label>
            <input name="name" className="input" defaultValue={source.name} minLength={2} required autoFocus />

            <label className="label mt-4">Protocol</label>
            <select className="input" value={protocol} onChange={(event) => setProtocol(event.target.value)}>
              <option>UDP</option>
              <option>RTP</option>
              <option>SRT</option>
              <option>RTSP</option>
              <option>RTMP</option>
              <option>HTTP</option>
              <option>HTTPS</option>
              <option>HLS</option>
              <option value="YOUTUBE">YouTube (live or video)</option>
            </select>

            <label className="label mt-4">Authorized source URL</label>
            <input
              name="url"
              className="input font-mono text-sm"
              defaultValue={source.url}
              placeholder={protocol === "YOUTUBE" ? "https://www.youtube.com/@channel/live" : "https://example.com/live/index.m3u8"}
              required
            />
            {protocol === "YOUTUBE" && (
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Supports public live streams and individual videos. Use only content you own or are authorized to retransmit.
              </p>
            )}
          </div>

          <details className="mt-4 rounded-xl border border-line bg-black/5 p-4 dark:bg-white/[.025] sm:p-5">
            <summary className="cursor-pointer select-none text-sm font-semibold">Advanced settings</summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Connection timeout (seconds)</label>
                <input
                  name="connectionTimeoutSeconds"
                  className="input"
                  type="number"
                  min="1"
                  max="120"
                  defaultValue={Math.round((source.connectionTimeoutMs || 10000) / 1000)}
                  required
                />
              </div>
              <div>
                <label className="label">Retry interval (seconds)</label>
                <input
                  name="retryIntervalSeconds"
                  className="input"
                  type="number"
                  min="1"
                  max="300"
                  defaultValue={Math.round((source.retryIntervalMs || 5000) / 1000)}
                  required
                />
              </div>
            </div>

            <label className="label mt-4">Network interface (optional)</label>
            <input
              name="networkInterface"
              className="input"
              defaultValue={source.networkInterface || ""}
              placeholder="eth0"
            />
          </details>

          <label className="mt-4 flex items-center justify-between rounded-xl border border-line bg-black/5 p-4 dark:bg-white/[.025] sm:p-5">
            <span>
              <strong className="block text-sm">Source enabled</strong>
              <span className="mt-1 block text-xs text-slate-500">Disabled sources cannot be selected by the worker.</span>
            </span>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              className="h-5 w-5 accent-emerald-400"
            />
          </label>

          {error && <p className="mt-4 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{error}</p>}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-3 border-t border-line bg-panel px-5 py-4 sm:px-7">
          <button type="button" className="btn" onClick={close} disabled={busy}>Cancel</button>
          <button className="btn-primary min-w-36 justify-center" disabled={busy}>
            {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}
            {busy ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

function SubscriberPanel({
  customers,
  packages,
  channels,
  subscriptions,
  summary,
  open,
  changed,
}: {
  customers: Customer[];
  packages: ChannelPackage[];
  channels: Channel[];
  subscriptions: Subscription[];
  summary: any;
  open: (kind: "customer" | "package" | "subscription") => void;
  changed: () => void;
}) {
  const [accessCustomer, setAccessCustomer] = useState<Customer | null>(null);
  const [editingPackage, setEditingPackage] = useState<ChannelPackage | null>(null);
  return (
    <>
      <section id="subscribers" className="card mt-6 scroll-mt-24 overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-line p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-brand">
            Phase 3
          </p>
          <h2 className="mt-1 font-semibold">Subscriber operations</h2>
          <p className="mt-1 text-sm text-slate-500">
            Customers, plans, subscriptions, and secure device activation
          </p>
        </div>
        {canOperate() && (
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={() => open("customer")}>
              <Plus className="h-4 w-4" />
              Customer
            </button>
            <button className="btn" onClick={() => open("package")}>
              <Plus className="h-4 w-4" />
              Package
            </button>
            <button
              className="btn-primary"
              onClick={() => open("subscription")}
            >
              <Plus className="h-4 w-4" />
              Subscription
            </button>
          </div>
        )}
      </div>
      <div className="grid gap-4 border-b border-line p-5 sm:grid-cols-3">
        <Metric
          label="Active customers"
          value={summary?.customers ?? customers.length}
          icon={Users}
        />
        <Metric
          label="Active subscriptions"
          value={
            summary?.activeSubscriptions ??
            subscriptions.filter((s) => s.status === "ACTIVE").length
          }
          icon={Zap}
          color="text-brand"
        />
        <Metric
          label="Activated devices"
          value={summary?.devices ?? 0}
          icon={Radio}
        />
      </div>
      <div className="border-b border-line p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Packages</h3>
            <p className="mt-1 text-xs text-slate-500">Edit a package to add newly created channels.</p>
          </div>
          <span className="text-xs text-slate-500">{packages.length} total</span>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {packages.map((plan) => (
            <div key={plan.id} className="rounded-xl border border-line bg-black/5 p-4 dark:bg-white/[.025]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <strong className="block truncate text-sm">{plan.name}</strong>
                  <span className="mt-1 block text-xs text-slate-500">
                    {plan.channels.length} channel{plan.channels.length === 1 ? "" : "s"} · {plan.durationDays} days
                  </span>
                </div>
                {canOperate() && (
                  <button className="btn h-9 w-9 shrink-0 p-0" title="Edit package" aria-label={`Edit ${plan.name}`} onClick={() => setEditingPackage(plan)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                <span>{plan.maxConnections} connection{plan.maxConnections === 1 ? "" : "s"}</span>
                <span>{plan.currency} {plan.price}</span>
              </div>
            </div>
          ))}
          {!packages.length && (
            <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-slate-500 md:col-span-2 xl:col-span-3">No packages created yet.</p>
          )}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="bg-ink/40 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3">Customer</th>
              <th className="px-5 py-3">Subscription</th>
              <th className="px-5 py-3">Devices</th>
              <th className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {customers.slice(0, 10).map((customer) => (
              <tr key={customer.id} className="border-t border-line">
                <td className="px-5 py-4">
                  <strong className="block">{customer.name}</strong>
                  <span className="text-xs text-slate-500">
                    {customer.username || customer.email}
                  </span>
                </td>
                <td className="px-5 py-4">
                  {customer.subscriptions[0]?.package?.name || "No active plan"}
                  <span className="block text-xs text-slate-500">
                    {customer.subscriptions[0]?.expiresAt
                      ? new Date(
                          customer.subscriptions[0].expiresAt,
                        ).toLocaleDateString()
                      : "—"}
                  </span>
                </td>
                <td className="px-5 py-4">
                  {customer._count.devices} /{" "}
                  {customer.subscriptions[0]?.package?.deviceLimit || 0}
                </td>
                <td className="px-5 py-4 text-right">
                  {canOperate() && (
                    <button
                      className="btn h-9 min-h-9"
                      onClick={() => setAccessCustomer(customer)}
                    >
                      <Eye className="h-4 w-4" />
                      Access
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!customers.length && (
              <tr>
                <td colSpan={4} className="p-10 text-center text-slate-500">
                  No customers yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      </section>
      {accessCustomer && (
        <SubscriberAccessModal
          customer={accessCustomer}
          close={() => setAccessCustomer(null)}
        />
      )}
      {editingPackage && (
        <EditPackageModal
          plan={editingPackage}
          channels={channels}
          close={() => setEditingPackage(null)}
          done={() => {
            setEditingPackage(null);
            changed();
          }}
        />
      )}
    </>
  );
}

function EditPackageModal({
  plan,
  channels,
  close,
  done,
}: {
  plan: ChannelPackage;
  channels: Channel[];
  close: () => void;
  done: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectedChannelIds = new Set(
    plan.channels.map((link: any) => link.channelId || link.channel?.id),
  );

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      await api.updatePackage(plan.id, {
        name: data.get("name"),
        description: data.get("description") || undefined,
        durationDays: Number(data.get("durationDays")),
        maxConnections: Number(data.get("maxConnections")),
        deviceLimit: Number(data.get("deviceLimit")),
        price: Number(data.get("price")),
        currency: String(data.get("currency") || "USD").toUpperCase(),
        channelIds: data.getAll("channelIds"),
      });
      done();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 p-0 backdrop-blur-md sm:p-6" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="flex h-full w-full max-w-2xl flex-col overflow-hidden border border-line bg-panel shadow-2xl sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:rounded-2xl">
        <div className="flex shrink-0 items-start justify-between border-b border-line px-5 py-4 sm:px-7 sm:py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.18em] text-brand">Package management</p>
            <h2 className="mt-1 text-xl font-bold">Edit {plan.name}</h2>
            <p className="mt-1 text-sm text-slate-500">Changes apply to existing subscribers automatically.</p>
          </div>
          <button type="button" className="btn h-10 w-10 shrink-0 p-0" onClick={close} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
          <label className="label">Package name</label>
          <input className="input" name="name" defaultValue={plan.name} required autoFocus />
          <label className="label mt-4">Description</label>
          <input className="input" name="description" defaultValue={plan.description || ""} />
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div><label className="label">Duration days</label><input className="input" name="durationDays" type="number" min="1" defaultValue={plan.durationDays} required /></div>
            <div><label className="label">Connections</label><input className="input" name="maxConnections" type="number" min="1" defaultValue={plan.maxConnections} required /></div>
            <div><label className="label">Device limit</label><input className="input" name="deviceLimit" type="number" min="1" defaultValue={plan.deviceLimit} required /></div>
            <div><label className="label">Price</label><input className="input" name="price" type="number" min="0" step="0.01" defaultValue={plan.price} required /></div>
          </div>
          <label className="label mt-4">Currency</label>
          <input className="input uppercase" name="currency" defaultValue={plan.currency} minLength={3} maxLength={3} required />
          <div className="mt-5 flex items-center justify-between">
            <label className="label m-0">Package channels</label>
            <span className="text-xs text-slate-500">Select every channel included</span>
          </div>
          <div className="mt-2 max-h-72 space-y-2 overflow-y-auto rounded-xl border border-line p-3">
            {channels.map((channel) => (
              <label key={channel.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-white/5">
                <input type="checkbox" name="channelIds" value={channel.id} defaultChecked={selectedChannelIds.has(channel.id)} className="h-4 w-4 accent-emerald-400" />
                <span className="grid h-7 w-7 place-items-center rounded-md bg-white/5 text-xs font-semibold">{channel.number}</span>
                <span>{channel.name}</span>
              </label>
            ))}
          </div>
          {error && <p className="mt-4 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{error}</p>}
        </div>
        <div className="flex shrink-0 justify-end gap-3 border-t border-line bg-panel px-5 py-4 sm:px-7">
          <button type="button" className="btn" onClick={close} disabled={busy}>Cancel</button>
          <button className="btn-primary min-w-36 justify-center" disabled={busy}>{busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}{busy ? "Saving..." : "Save package"}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

function SubscriberAccessModal({
  customer,
  close,
}: {
  customer: Customer;
  close: () => void;
}) {
  const [access, setAccess] = useState<PlaybackAccess | null>(null),
    [activation, setActivation] = useState(""),
    [temporaryPassword, setTemporaryPassword] = useState(""),
    [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);

  async function generate() {
    setBusy(true);
    setError("");
    try {
      setAccess(await api.createPlaybackAccess(customer.id));
      setNotice("Secure links generated.");
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(`${label} copied to clipboard.`);
    } catch {
      setError("Clipboard access was blocked by the browser.");
    }
  }
  async function activate() {
    setBusy(true);
    setError("");
    try {
      const result = await api.createActivation(customer.id, {
        name: "IPTV device",
        type: "STB",
      });
      setActivation(result.activationCode);
      setNotice("Activation code created; it expires in 15 minutes.");
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function resetPassword() {
    if (
      !window.confirm(
        `Reset the password for ${customer.name}? Existing secure links will be revoked.`,
      )
    )
      return;
    const alphabet =
      "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
    const random = crypto.getRandomValues(new Uint32Array(18));
    const password = Array.from(
      random,
      (value) => alphabet[value % alphabet.length],
    ).join("");
    setBusy(true);
    setError("");
    try {
      await api.resetCustomerPassword(customer.id, password);
      setTemporaryPassword(password);
      setAccess(null);
      setNotice("Password reset. Copy the new password now; it is shown only here.");
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function downloadPlaylist() {
    if (!access) return;
    const link = document.createElement("a");
    link.href = access.playlistUrl;
    link.download = `${customer.username || customer.id}.m3u`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  const subscription = customer.subscriptions[0];
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.18em] text-brand">
              Subscriber access
            </p>
            <h2 className="mt-1 text-xl font-bold">{customer.name}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {customer.username || customer.email} · {subscription?.package?.name || "No active plan"}
            </p>
          </div>
          <button className="btn h-9 w-9 p-0" onClick={close} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <button className="btn-primary" onClick={generate} disabled={busy}>
            {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
            Generate secure links
          </button>
          <button className="btn" onClick={activate} disabled={busy}>
            <Radio className="h-4 w-4" />
            Activation code
          </button>
          <button className="btn" onClick={() => void resetPassword()} disabled={busy}>
            <RefreshCw className="h-4 w-4" />
            Reset password
          </button>
        </div>

        {notice && <p className="mt-4 rounded-lg border border-brand/30 bg-brand/10 p-3 text-sm text-brand">{notice}</p>}
        {error && <p className="mt-4 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{error}</p>}
        {activation && (
          <div className="mt-4 rounded-xl border border-line p-4">
            <span className="text-xs uppercase tracking-wider text-slate-500">8-digit device activation code</span>
            <strong className="mt-2 block font-mono text-2xl tracking-[.2em]">{activation}</strong>
            <p className="mt-2 text-xs text-slate-500">Enter this code at /player within 15 minutes.</p>
          </div>
        )}

        {temporaryPassword && (
          <div className="mt-4 rounded-xl border border-warning/30 bg-warning/10 p-4">
            <span className="text-xs uppercase tracking-wider text-warning">New temporary password · shown once</span>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <strong className="break-all font-mono text-lg">{temporaryPassword}</strong>
              <button className="btn shrink-0" onClick={() => void copy(temporaryPassword, "Password")}>
                <ClipboardCopy className="h-4 w-4" />
                Copy password
              </button>
            </div>
          </div>
        )}

        {access && (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-line p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <strong className="text-sm">Full M3U playlist</strong>
                  <p className="mt-1 text-xs text-slate-500">
                    {access.channels} channel{access.channels === 1 ? "" : "s"} · expires in {Math.round(access.expiresIn / 3600)} hours
                  </p>
                </div>
                <div className="flex gap-2">
                  <button className="btn" onClick={() => void copy(access.playlistUrl, "M3U link")}>
                    <ClipboardCopy className="h-4 w-4" />
                    Copy M3U
                  </button>
                  <button className="btn" onClick={downloadPlaylist}>
                    <Download className="h-4 w-4" />
                    Download
                  </button>
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-line">
              <div className="border-b border-line p-4">
                <strong className="text-sm">Channel M3U8 links</strong>
              </div>
              <div className="divide-y divide-line">
                {access.channelUrls.map((channel) => (
                  <div key={channel.id} className="flex items-center justify-between gap-3 p-4">
                    <span className="min-w-0 truncate text-sm">
                      {channel.number} · {channel.name}
                    </span>
                    <button className="btn shrink-0" onClick={() => void copy(channel.url, `${channel.name} M3U8 link`)}>
                      <ClipboardCopy className="h-4 w-4" />
                      Copy M3U8
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
function SubscriberModal({
  kind,
  customers,
  packages,
  channels,
  close,
  done,
}: {
  kind: "customer" | "package" | "subscription";
  customers: Customer[];
  packages: ChannelPackage[];
  channels: Channel[];
  close: () => void;
  done: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      if (kind === "customer")
        await api.createCustomer({
          name: data.get("name"),
          email: data.get("email") || undefined,
          username: data.get("username"),
          password: data.get("password"),
        });
      if (kind === "package")
        await api.createPackage({
          name: data.get("name"),
          description: data.get("description") || undefined,
          durationDays: Number(data.get("durationDays")),
          maxConnections: Number(data.get("maxConnections")),
          deviceLimit: Number(data.get("deviceLimit")),
          price: Number(data.get("price")),
          currency: data.get("currency"),
          channelIds: data.getAll("channelIds"),
        });
      if (kind === "subscription")
        await api.createSubscription({
          customerId: data.get("customerId"),
          packageId: data.get("packageId"),
        });
      done();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <form
        onSubmit={submit}
        className="card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">New {kind}</h2>
          <button type="button" className="btn h-9 w-9 p-0" onClick={close}>
            <X className="h-4 w-4" />
          </button>
        </div>
        {kind === "customer" && (
          <>
            <label className="label mt-6">Customer name</label>
            <input className="input" name="name" required />
            <label className="label mt-4">Username</label>
            <input className="input" name="username" minLength={3} required />
            <label className="label mt-4">Email (optional)</label>
            <input className="input" name="email" type="email" />
            <label className="label mt-4">Initial password</label>
            <input
              className="input"
              name="password"
              type="password"
              minLength={14}
              required
            />
          </>
        )}
        {kind === "package" && (
          <>
            <label className="label mt-6">Package name</label>
            <input className="input" name="name" required />
            <label className="label mt-4">Description</label>
            <input className="input" name="description" />
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="label">Duration days</label>
                <input
                  className="input"
                  name="durationDays"
                  type="number"
                  min="1"
                  defaultValue="30"
                  required
                />
              </div>
              <div>
                <label className="label">Connections</label>
                <input
                  className="input"
                  name="maxConnections"
                  type="number"
                  min="1"
                  defaultValue="1"
                  required
                />
              </div>
              <div>
                <label className="label">Device limit</label>
                <input
                  className="input"
                  name="deviceLimit"
                  type="number"
                  min="1"
                  defaultValue="1"
                  required
                />
              </div>
              <div>
                <label className="label">Price</label>
                <input
                  className="input"
                  name="price"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue="0"
                  required
                />
              </div>
            </div>
            <label className="label mt-4">Currency</label>
            <input
              className="input"
              name="currency"
              defaultValue="USD"
              minLength={3}
              maxLength={3}
              required
            />
            <label className="label mt-4">Channels</label>
            <div className="max-h-52 space-y-2 overflow-y-auto rounded-lg border border-line p-3">
              {channels.map((channel) => (
                <label
                  key={channel.id}
                  className="flex items-center gap-3 text-sm"
                >
                  <input
                    type="checkbox"
                    name="channelIds"
                    value={channel.id}
                    className="accent-emerald-400"
                  />
                  {channel.number} · {channel.name}
                </label>
              ))}
            </div>
          </>
        )}
        {kind === "subscription" && (
          <>
            <label className="label mt-6">Customer</label>
            <select className="input" name="customerId" required>
              <option value="">Choose customer</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </select>
            <label className="label mt-4">Package</label>
            <select className="input" name="packageId" required>
              <option value="">Choose package</option>
              {packages.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} · {plan.durationDays} days
                </option>
              ))}
            </select>
          </>
        )}
        {error && <p className="mt-4 text-sm text-danger">{error}</p>}
        <button className="btn-primary mt-6 w-full" disabled={busy}>
          {busy ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Create {kind}
        </button>
      </form>
    </div>
  );
}
const emptyAdvertisement = {
  name: "",
  headline: "",
  description: "",
  imageUrl: "",
  targetUrl: "",
  buttonText: "Learn more",
  enabled: true,
  startsAt: "",
  endsAt: "",
};

function localDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function AdvertisementManager({ close }: { close: () => void }) {
  const [items, setItems] = useState<Advertisement[]>([]);
  const [draft, setDraft] = useState(emptyAdvertisement);
  const [editingId, setEditingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await api.advertisements());
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);

  function update<K extends keyof typeof emptyAdvertisement>(key: K, value: (typeof emptyAdvertisement)[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function edit(item: Advertisement) {
    setEditingId(item.id);
    setDraft({
      name: item.name,
      headline: item.headline,
      description: item.description || "",
      imageUrl: item.imageUrl,
      targetUrl: item.targetUrl || "",
      buttonText: item.buttonText || "Learn more",
      enabled: item.enabled,
      startsAt: localDateTime(item.startsAt),
      endsAt: localDateTime(item.endsAt),
    });
  }

  function reset() {
    setEditingId("");
    setDraft(emptyAdvertisement);
    setError("");
  }

  async function uploadImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploadingImage(true);
    setError("");
    try {
      const uploaded = await api.uploadAdvertisementImage(file);
      update("imageUrl", uploaded.url);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setUploadingImage(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const payload = {
      ...draft,
      description: draft.description.trim() || null,
      targetUrl: draft.targetUrl.trim() || null,
      startsAt: draft.startsAt ? new Date(draft.startsAt).toISOString() : null,
      endsAt: draft.endsAt ? new Date(draft.endsAt).toISOString() : null,
    };
    try {
      if (editingId) await api.updateAdvertisement(editingId, payload);
      else await api.createAdvertisement(payload);
      reset();
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(item: Advertisement) {
    setBusy(true);
    setError("");
    try {
      await api.updateAdvertisement(item.id, { enabled: !item.enabled });
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: Advertisement) {
    if (!window.confirm(`Delete advertisement “${item.name}”?`)) return;
    setBusy(true);
    setError("");
    try {
      await api.deleteAdvertisement(item.id);
      if (editingId === item.id) reset();
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md" role="dialog" aria-modal="true">
      <div className="max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-2xl border border-line bg-panel p-5 shadow-2xl md:p-7">
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-brand">Player content</p><h2 className="mt-1 text-2xl font-semibold">Advertisements</h2><p className="mt-1 text-sm text-slate-500">Create the promotional banner shown at the top of TAYO Player.</p></div>
          <button className="btn h-10 w-10 p-0" onClick={close} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.05fr_.95fr]">
          <form className="rounded-2xl border border-line bg-ink/30 p-5" onSubmit={submit}>
            <div className="mb-4 flex items-center justify-between"><h3 className="font-semibold">{editingId ? "Edit advertisement" : "New advertisement"}</h3>{editingId && <button type="button" className="text-xs font-semibold text-brand" onClick={reset}>Create new</button>}</div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm text-slate-300">Internal name<input className="input mt-2" value={draft.name} onChange={(e) => update("name", e.target.value)} placeholder="Ramadan campaign" required minLength={2} /></label>
              <label className="text-sm text-slate-300">Headline<input className="input mt-2" value={draft.headline} onChange={(e) => update("headline", e.target.value)} placeholder="Watch more with TAYO" required minLength={2} /></label>
              <label className="text-sm text-slate-300 sm:col-span-2">Description<textarea className="input mt-2 min-h-24 resize-y" value={draft.description} onChange={(e) => update("description", e.target.value)} placeholder="Short promotional message" maxLength={240} /></label>
              <div className="text-sm text-slate-300 sm:col-span-2">
                <span>Banner picture</span>
                <label className={`mt-2 flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-brand/40 bg-brand/5 px-5 py-6 text-center transition hover:bg-brand/10 ${uploadingImage ? "pointer-events-none opacity-60" : ""}`}>
                  {uploadingImage ? <RefreshCw className="h-6 w-6 animate-spin text-brand" /> : <Plus className="h-6 w-6 text-brand" />}
                  <strong className="text-sm text-slate-100">{uploadingImage ? "Uploading picture…" : "Choose picture from this device"}</strong>
                  <small className="text-xs text-slate-500">JPEG, PNG, WebP or GIF · maximum 10 MB</small>
                  <input className="hidden" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => void uploadImage(event)} disabled={uploadingImage} />
                </label>
                <div className="my-3 flex items-center gap-3 text-[10px] font-bold uppercase tracking-widest text-slate-600"><span className="h-px flex-1 bg-line" />or use an image URL<span className="h-px flex-1 bg-line" /></div>
                <input className="input" type="url" value={draft.imageUrl} onChange={(e) => update("imageUrl", e.target.value)} placeholder="https://example.com/banner.jpg" required />
              </div>
              <label className="text-sm text-slate-300">Button text<input className="input mt-2" value={draft.buttonText} onChange={(e) => update("buttonText", e.target.value)} placeholder="Learn more" required /></label>
              <label className="text-sm text-slate-300">Button link (optional)<input className="input mt-2" type="url" value={draft.targetUrl} onChange={(e) => update("targetUrl", e.target.value)} placeholder="https://example.com/offer" /></label>
              <label className="text-sm text-slate-300">Starts (optional)<input className="input mt-2" type="datetime-local" value={draft.startsAt} onChange={(e) => update("startsAt", e.target.value)} /></label>
              <label className="text-sm text-slate-300">Ends (optional)<input className="input mt-2" type="datetime-local" value={draft.endsAt} onChange={(e) => update("endsAt", e.target.value)} /></label>
            </div>
            <label className="mt-4 flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm"><input type="checkbox" checked={draft.enabled} onChange={(e) => update("enabled", e.target.checked)} /> Show this advertisement in the player</label>
            {draft.imageUrl && <div className="mt-4 overflow-hidden rounded-xl border border-line bg-ink"><img className="h-36 w-full object-cover" src={draft.imageUrl} alt="Advertisement preview" /></div>}
            {error && <p className="mt-4 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{error}</p>}
            <button className="btn-primary mt-5 w-full justify-center" disabled={busy || uploadingImage}>{busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : editingId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{editingId ? "Save advertisement" : "Create advertisement"}</button>
          </form>
          <div>
            <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">Saved advertisements</h3><span className="text-xs text-slate-500">{items.length} total</span></div>
            <div className="space-y-3">
              {loading && <div className="rounded-xl border border-line p-8 text-center text-slate-500"><RefreshCw className="mx-auto h-5 w-5 animate-spin" /></div>}
              {!loading && !items.length && <div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-slate-500">No advertisements yet.</div>}
              {items.map((item) => <article key={item.id} className="overflow-hidden rounded-xl border border-line bg-ink/40"><img className="h-28 w-full object-cover" src={item.imageUrl} alt="" /><div className="p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><strong className="block truncate">{item.name}</strong><p className="mt-1 truncate text-sm text-slate-400">{item.headline}</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${item.enabled ? "bg-brand/10 text-brand" : "bg-slate-700/50 text-slate-400"}`}>{item.enabled ? "Active" : "Hidden"}</span></div><div className="mt-4 flex flex-wrap gap-2"><button className="btn h-9" onClick={() => edit(item)}><Pencil className="h-3.5 w-3.5" />Edit</button><button className="btn h-9" disabled={busy} onClick={() => void toggle(item)}>{item.enabled ? "Disable" : "Enable"}</button>{canAdmin() && <button className="btn h-9 text-danger" disabled={busy} onClick={() => void remove(item)}><Trash2 className="h-3.5 w-3.5" />Delete</button>}</div></div></article>)}
            </div>
          </div>
        </div>
      </div>
    </div>, document.body,
  );
}

function MediaPanel({
  vod,
  recordings,
  channels,
  packages,
  open,
  changed,
}: {
  vod: any[];
  recordings: any[];
  channels: Channel[];
  packages: ChannelPackage[];
  open: (kind: "vod" | "recording") => void;
  changed: () => void;
}) {
  const [editing, setEditing] = useState<{ kind: "vod" | "recording"; item: any } | null>(null);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [advertisementsOpen, setAdvertisementsOpen] = useState(false);

  async function remove(kind: "vod" | "recording", item: any) {
    const label = kind === "vod" ? "VOD item" : "recording";
    if (!window.confirm(`Delete ${item.title || label}? This removes it from subscribers.`)) return;
    setBusyId(item.id);
    setError("");
    try {
      if (kind === "vod") await api.deleteVod(item.id);
      else await api.deleteRecording(item.id);
      changed();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusyId("");
    }
  }

  function MediaRow({ kind, item }: { kind: "vod" | "recording"; item: any }) {
    const canDeleteItem = canAdmin() && !["PROCESSING", "RECORDING"].includes(item.status);
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ink/40 p-3">
        <div className="min-w-0">
          <strong className="block truncate text-sm">{item.title || item.channel?.name || "Untitled"}</strong>
          <span className="block truncate text-xs text-slate-500">
            {kind === "vod" ? `${item.kind} · ${String(item.sourceType || "UPLOAD").replace("_", " ")}` : item.channel?.name} · {item.status}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className={`mr-1 h-2 w-2 rounded-full ${item.status === "READY" ? "bg-brand" : item.status === "FAILED" ? "bg-danger" : "bg-warning"}`} />
          {canOperate() && (
            <button className="btn h-9 w-9 p-0" title={`Edit ${item.title || "media"}`} onClick={() => setEditing({ kind, item })}>
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {canAdmin() && (
            <button
              className="btn h-9 w-9 p-0 text-danger hover:border-danger/40 hover:text-danger"
              title={canDeleteItem ? `Delete ${item.title || "media"}` : "Active media cannot be deleted"}
              disabled={!canDeleteItem || busyId === item.id}
              onClick={() => void remove(kind, item)}
            >
              {busyId === item.id ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <section id="media" className="card mt-6 scroll-mt-24 p-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-brand">
            Phase 4
          </p>
          <h2 className="mt-1 font-semibold">Media and distribution</h2>
          <p className="mt-1 text-sm text-slate-500">
            VOD processing, catch-up recording, edge-ready delivery, and
            subscriber PWA
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className="btn" href="/player/" target="_blank" rel="noreferrer">
            <Play className="h-4 w-4" />
            Open player
          </a>
          {canOperate() && (
            <>
              <button className="btn" onClick={() => setAdvertisementsOpen(true)}>
                <Megaphone className="h-4 w-4" />
                Advertisements
              </button>
              <button className="btn" onClick={() => open("vod")}>
                <Plus className="h-4 w-4" />
                Register VOD
              </button>
              <button className="btn-primary" onClick={() => open("recording")}>
                <Plus className="h-4 w-4" />
                Schedule recording
              </button>
            </>
          )}
        </div>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <Metric
          label="VOD ready"
          value={vod.filter((item) => item.status === "READY").length}
          icon={Film}
          color="text-brand"
        />
        <Metric
          label="VOD processing"
          value={
            vod.filter((item) =>
              ["REGISTERED", "PROCESSING"].includes(item.status),
            ).length
          }
          icon={RefreshCw}
          color="text-warning"
        />
        <Metric
          label="Catch-up ready"
          value={recordings.filter((item) => item.status === "READY").length}
          icon={Clock3}
        />
      </div>
      {error && <p className="mt-4 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{error}</p>}
      <div className="mt-5 grid gap-3 lg:grid-cols-2">
        {vod.map((item) => <MediaRow key={`vod-${item.id}`} kind="vod" item={item} />)}
        {recordings.map((item) => <MediaRow key={`recording-${item.id}`} kind="recording" item={item} />)}
        {!vod.length && !recordings.length && <p className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-slate-500 lg:col-span-2">No VOD or recordings yet.</p>}
      </div>
      {editing && (
        <EditMediaModal
          kind={editing.kind}
          item={editing.item}
          channels={channels}
          packages={packages}
          close={() => setEditing(null)}
          done={() => {
            setEditing(null);
            changed();
          }}
        />
      )}
      {advertisementsOpen && <AdvertisementManager close={() => setAdvertisementsOpen(false)} />}
    </section>
  );
}

function EditMediaModal({
  kind,
  item,
  channels,
  packages,
  close,
  done,
}: {
  kind: "vod" | "recording";
  item: any;
  channels: Channel[];
  packages: ChannelPackage[];
  close: () => void;
  done: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sourceType, setSourceType] = useState<"UPLOAD" | "DIRECT_URL" | "YOUTUBE">(
    item.sourceType || "UPLOAD",
  );
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const selectedPackageIds = new Set(
    (item.packageLinks || []).map((link: any) => link.packageId || link.package?.id),
  );
  const retentionDays = item.retentionExpiresAt && item.endsAt
    ? Math.max(1, Math.round((new Date(item.retentionExpiresAt).getTime() - new Date(item.endsAt).getTime()) / 86400000))
    : 7;
  const channelName = item.channel?.name || channels.find((channel) => channel.id === item.channelId)?.name;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      if (kind === "vod") {
        let path = sourceType === "UPLOAD"
          ? item.path
          : String(data.get("source") || "").trim();
        if (sourceType === "UPLOAD" && mediaFile) {
          const uploaded = await api.uploadVodFile(mediaFile);
          path = uploaded.path;
        }
        if (sourceType === "UPLOAD" && item.sourceType !== "UPLOAD" && !mediaFile)
          throw new Error("Choose a movie file when switching to Upload file");
        await api.updateVod(item.id, {
          title: data.get("title"),
          kind: data.get("kind"),
          sourceType,
          path,
          description: String(data.get("description") || "").trim() || null,
          posterUrl: String(data.get("posterUrl") || "").trim() || null,
          packageIds: data.getAll("packageIds"),
          reprocess: data.get("reprocess") === "on",
        });
      } else {
        await api.updateRecording(item.id, {
          title: data.get("title"),
          retentionDays: Number(data.get("retentionDays")),
        });
      }
      done();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md" role="dialog" aria-modal="true">
      <form onSubmit={submit} className="card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.18em] text-brand">Media management</p>
            <h2 className="mt-1 text-xl font-bold">Edit {item.title || "media"}</h2>
          </div>
          <button type="button" className="btn h-9 w-9 shrink-0 p-0" onClick={close} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>

        <label className="label mt-6">Title</label>
        <input name="title" className="input" defaultValue={item.title || ""} minLength={2} required autoFocus />

        {kind === "vod" ? (
          <>
            <label className="label mt-4">Media type</label>
            <select name="kind" className="input" defaultValue={item.kind}>
              <option value="MOVIE">Movie</option>
              <option value="SERIES">Series</option>
              <option value="SEASON">Season</option>
              <option value="EPISODE">Episode</option>
            </select>
            <label className="label mt-4">Movie source</label>
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-line p-1.5">
              {([
                ["UPLOAD", "Upload file"],
                ["DIRECT_URL", "Direct URL"],
                ["YOUTUBE", "YouTube"],
              ] as const).map(([value, label]) => (
                <button key={value} type="button" onClick={() => setSourceType(value)} className={`rounded-lg px-2 py-2.5 text-xs font-semibold ${sourceType === value ? "bg-brand/15 text-brand" : "text-slate-500 hover:bg-white/5"}`}>{label}</button>
              ))}
            </div>
            {sourceType === "UPLOAD" ? (
              <>
                <label className="label mt-4">Replace movie file (optional)</label>
                <input type="file" accept=".mp4,.mkv,.mov,.m4v,.ts,.webm,video/*" className="input file:mr-3 file:rounded-md file:border-0 file:bg-brand/10 file:px-3 file:py-1 file:text-brand" onChange={(event) => setMediaFile(event.target.files?.[0] || null)} />
                <p className="mt-2 text-xs text-slate-500">Current stored file: <span className="font-mono">{item.sourceType === "UPLOAD" ? item.path : "none"}</span></p>
              </>
            ) : (
              <>
                <label className="label mt-4">{sourceType === "YOUTUBE" ? "Authorized YouTube URL" : "Direct HTTPS video URL"}</label>
                <input name="source" type="url" className="input font-mono text-sm" defaultValue={item.sourceType === sourceType ? item.path : ""} placeholder={sourceType === "YOUTUBE" ? "https://www.youtube.com/watch?v=..." : "https://cdn.example.com/movie.mp4"} required />
              </>
            )}
            <p className="mt-2 text-xs text-slate-500">Changing the source automatically processes the media again.</p>
            <label className="label mt-4">Description</label>
            <textarea name="description" className="input min-h-24 resize-y" defaultValue={item.description || ""} />
            <label className="label mt-4">Poster URL</label>
            <input name="posterUrl" type="url" className="input" defaultValue={item.posterUrl || ""} />
            <label className="label mt-4">Subscriber packages</label>
            <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-line p-3">
              {packages.map((plan) => (
                <label key={plan.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-white/5">
                  <input type="checkbox" name="packageIds" value={plan.id} defaultChecked={selectedPackageIds.has(plan.id)} className="h-4 w-4 accent-emerald-400" />
                  {plan.name}
                </label>
              ))}
              {!packages.length && <p className="py-3 text-center text-xs text-slate-500">No packages available.</p>}
            </div>
            <label className="mt-4 flex items-start gap-3 rounded-xl border border-line bg-black/10 p-4 text-sm dark:bg-white/[.025]">
              <input name="reprocess" type="checkbox" defaultChecked={item.status === "FAILED"} className="mt-0.5 h-4 w-4 accent-emerald-400" />
              <span><strong className="block">Process media again</strong><small className="mt-1 block text-slate-500">Enable this after correcting a failed file or import path.</small></span>
            </label>
          </>
        ) : (
          <>
            <label className="label mt-4">Channel</label>
            <input className="input" value={channelName || "Unknown channel"} disabled />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div><label className="label">Starts</label><input className="input" value={new Date(item.startsAt).toLocaleString()} disabled /></div>
              <div><label className="label">Ends</label><input className="input" value={item.endsAt ? new Date(item.endsAt).toLocaleString() : "—"} disabled /></div>
            </div>
            <label className="label mt-4">Retention days</label>
            <input name="retentionDays" type="number" min="1" max="365" className="input" defaultValue={retentionDays} required />
          </>
        )}

        {error && <p className="mt-4 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" className="btn" onClick={close} disabled={busy}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}{busy ? "Saving…" : "Save changes"}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

function SettingsPanel({
  dark,
  toggleTheme,
  runBackup,
}: {
  dark: boolean;
  toggleTheme: () => void;
  runBackup: () => void;
}) {
  const [youtubeConfigured, setYoutubeConfigured] = useState(false);
  const [youtubeUpdatedAt, setYoutubeUpdatedAt] = useState<string | null>(null);
  const [youtubeBusy, setYoutubeBusy] = useState(false);
  const [youtubeMessage, setYoutubeMessage] = useState("");

  useEffect(() => {
    if (!canAdmin()) return;
    void api.youtubeCookiesStatus().then((status) => {
      setYoutubeConfigured(status.configured);
      setYoutubeUpdatedAt(status.updatedAt);
    });
  }, []);

  async function uploadYouTubeCookies(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setYoutubeBusy(true);
    setYoutubeMessage("");
    try {
      const result = await api.configureYouTubeCookies(await file.text());
      setYoutubeConfigured(true);
      setYoutubeUpdatedAt(result.updatedAt);
      setYoutubeMessage(`${result.cookieCount} YouTube cookies saved. Restart the channel.`);
    } catch (error) {
      setYoutubeMessage((error as Error).message);
    } finally {
      setYoutubeBusy(false);
    }
  }

  async function removeYouTubeCookies() {
    setYoutubeBusy(true);
    setYoutubeMessage("");
    try {
      await api.removeYouTubeCookies();
      setYoutubeConfigured(false);
      setYoutubeUpdatedAt(null);
      setYoutubeMessage("YouTube authentication removed.");
    } catch (error) {
      setYoutubeMessage((error as Error).message);
    } finally {
      setYoutubeBusy(false);
    }
  }

  return (
    <section id="settings" className="card mt-6 scroll-mt-24 p-5">
      <div>
        <h2 className="font-semibold">Settings</h2>
        <p className="mt-1 text-sm text-slate-500">
          Console preferences and administrative shortcuts
        </p>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-line p-4">
          <Sun className="h-5 w-5 text-brand" />
          <strong className="mt-3 block text-sm">Appearance</strong>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Current theme: {dark ? "Dark" : "Light"}
          </p>
          <button className="btn mt-4" onClick={toggleTheme}>
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            Use {dark ? "light" : "dark"} mode
          </button>
        </div>
        <div className="rounded-xl border border-line p-4">
          <Database className="h-5 w-5 text-brand" />
          <strong className="mt-3 block text-sm">Data protection</strong>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Queue an immediate verified PostgreSQL backup.
          </p>
          {canAdmin() && (
            <button className="btn mt-4" onClick={runBackup}>
              <Database className="h-4 w-4" />
              Backup now
            </button>
          )}
        </div>
        <div className="rounded-xl border border-line p-4">
          <CircleUserRound className="h-5 w-5 text-brand" />
          <strong className="mt-3 block text-sm">Account security</strong>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Change the temporary password and enable TOTP MFA from the account security workflow.
          </p>
        </div>
        {canAdmin() && (
          <div className="rounded-xl border border-line p-4">
            <Radio className="h-5 w-5 text-brand" />
            <div className="mt-3 flex items-center justify-between gap-3">
              <strong className="text-sm">YouTube access</strong>
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                  youtubeConfigured
                    ? "border-brand/20 bg-brand/10 text-brand"
                    : "border-warning/20 bg-warning/10 text-warning"
                }`}
              >
                {youtubeConfigured ? "Configured" : "Required"}
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Upload a Firefox Netscape cookies.txt file once. TAYO keeps only YouTube and Google cookies.
            </p>
            {youtubeUpdatedAt && (
              <p className="mt-2 text-[11px] text-slate-500">
                Updated {new Date(youtubeUpdatedAt).toLocaleString()}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <label className={`btn cursor-pointer ${youtubeBusy ? "pointer-events-none opacity-60" : ""}`}>
                {youtubeBusy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {youtubeConfigured ? "Replace file" : "Upload cookies.txt"}
                <input
                  type="file"
                  accept=".txt,text/plain"
                  className="hidden"
                  disabled={youtubeBusy}
                  onChange={uploadYouTubeCookies}
                />
              </label>
              {youtubeConfigured && (
                <button className="btn text-danger" disabled={youtubeBusy} onClick={() => void removeYouTubeCookies()}>
                  <Trash2 className="h-4 w-4" />
                  Remove
                </button>
              )}
            </div>
            {youtubeMessage && (
              <p className="mt-3 text-xs leading-5 text-slate-400">{youtubeMessage}</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function MediaModal({
  kind,
  channels,
  packages,
  close,
  done,
}: {
  kind: "vod" | "recording";
  channels: Channel[];
  packages: ChannelPackage[];
  close: () => void;
  done: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [sourceType, setSourceType] = useState<"UPLOAD" | "DIRECT_URL" | "YOUTUBE">("UPLOAD"),
    [mediaFile, setMediaFile] = useState<File | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      if (kind === "vod") {
        let path = String(data.get("source") || "").trim();
        if (sourceType === "UPLOAD") {
          if (!mediaFile) throw new Error("Choose a movie file to upload");
          const uploaded = await api.uploadVodFile(mediaFile);
          path = uploaded.path;
        }
        await api.createVod({
          title: data.get("title"),
          kind: data.get("kind"),
          sourceType,
          path,
          description: data.get("description") || undefined,
          posterUrl: data.get("posterUrl") || undefined,
          packageIds: data.getAll("packageIds"),
        });
      } else
        await api.scheduleRecording({
          channelId: data.get("channelId"),
          title: data.get("title"),
          startsAt: new Date(String(data.get("startsAt"))).toISOString(),
          endsAt: new Date(String(data.get("endsAt"))).toISOString(),
          retentionDays: Number(data.get("retentionDays")),
        });
      done();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <form
        onSubmit={submit}
        className="card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">
            {kind === "vod" ? "Register VOD" : "Schedule catch-up"}
          </h2>
          <button type="button" className="btn h-9 w-9 p-0" onClick={close}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <label className="label mt-6">Title</label>
        <input name="title" className="input" required />
        {kind === "vod" ? (
          <>
            <label className="label mt-4">Media type</label>
            <select name="kind" className="input">
              <option>MOVIE</option>
              <option>EPISODE</option>
              <option>SERIES</option>
              <option>SEASON</option>
            </select>
            <label className="label mt-4">Movie source</label>
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-line p-1.5">
              {([
                ["UPLOAD", "Upload file"],
                ["DIRECT_URL", "Direct URL"],
                ["YOUTUBE", "YouTube"],
              ] as const).map(([value, label]) => (
                <button key={value} type="button" onClick={() => setSourceType(value)} className={`rounded-lg px-2 py-2.5 text-xs font-semibold ${sourceType === value ? "bg-brand/15 text-brand" : "text-slate-500 hover:bg-white/5"}`}>{label}</button>
              ))}
            </div>
            {sourceType === "UPLOAD" ? (
              <>
                <label className="label mt-4">Movie file</label>
                <input type="file" accept=".mp4,.mkv,.mov,.m4v,.ts,.webm,video/*" className="input file:mr-3 file:rounded-md file:border-0 file:bg-brand/10 file:px-3 file:py-1 file:text-brand" onChange={(event) => setMediaFile(event.target.files?.[0] || null)} required />
                <p className="mt-2 text-xs text-slate-500">MP4 with H.264 video and AAC audio is recommended. Maximum upload: 4 GB.</p>
              </>
            ) : (
              <>
                <label className="label mt-4">{sourceType === "YOUTUBE" ? "Authorized YouTube URL" : "Direct HTTPS video URL"}</label>
                <input name="source" type="url" className="input font-mono text-sm" placeholder={sourceType === "YOUTUBE" ? "https://www.youtube.com/watch?v=..." : "https://cdn.example.com/movie.mp4"} required />
                <p className="mt-2 text-xs text-slate-500">{sourceType === "YOUTUBE" ? "Uses the YouTube cookies configured in Settings. Only use content you may redistribute." : "The URL must be public HTTPS and point directly to MP4, MKV, TS, or HLS media."}</p>
              </>
            )}
            <label className="label mt-4">Description</label>
            <input name="description" className="input" />
            <label className="label mt-4">Poster URL</label>
            <input name="posterUrl" className="input" />
            <label className="label mt-4">Packages</label>
            <div className="space-y-2 rounded-lg border border-line p-3">
              {packages.map((plan) => (
                <label key={plan.id} className="flex gap-3 text-sm">
                  <input type="checkbox" name="packageIds" value={plan.id} />
                  {plan.name}
                </label>
              ))}
            </div>
          </>
        ) : (
          <>
            <label className="label mt-4">Channel</label>
            <select name="channelId" className="input" required>
              {channels.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.number} · {channel.name}
                </option>
              ))}
            </select>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="label">Starts</label>
                <input
                  name="startsAt"
                  type="datetime-local"
                  className="input"
                  required
                />
              </div>
              <div>
                <label className="label">Ends</label>
                <input
                  name="endsAt"
                  type="datetime-local"
                  className="input"
                  required
                />
              </div>
            </div>
            <label className="label mt-4">Retention days</label>
            <input
              name="retentionDays"
              type="number"
              min="1"
              max="365"
              defaultValue="7"
              className="input"
              required
            />
          </>
        )}
        {error && <p className="mt-4 text-sm text-danger">{error}</p>}
        <button className="btn-primary mt-6 w-full" disabled={busy}>
          {busy ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          {kind === "vod" ? "Queue processing" : "Schedule recording"}
        </button>
      </form>
    </div>
  );
}
function ServerHealth({ server }: { server: any }) {
  const free = server.storageFreeBytes
    ? `${(Number(server.storageFreeBytes) / 1073741824).toFixed(1)} GiB`
    : "—";
  return (
    <div className="rounded-xl border border-line bg-ink/40 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand/10 text-brand">
            <Server className="h-4 w-4" />
          </span>
          <div>
            <strong className="block text-sm">{server.name}</strong>
            <span className="text-xs text-slate-500">{server.hostname}</span>
          </div>
        </div>
        <StatusPill
          status={server.status === "ONLINE" ? "ONLINE" : "OFFLINE"}
        />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
        <Resource
          icon={Activity}
          label="CPU"
          value={`${(server.cpuPercent || 0).toFixed(1)}%`}
          percent={server.cpuPercent || 0}
        />
        <Resource
          icon={HardDrive}
          label="RAM"
          value={`${(server.memoryPercent || 0).toFixed(1)}%`}
          percent={server.memoryPercent || 0}
        />
        <Resource icon={Database} label="Free" value={free} />
        <Resource
          icon={Network}
          label="Network"
          value={`${((server.networkRxMbps || 0) + (server.networkTxMbps || 0)).toFixed(1)} Mb/s`}
        />
      </div>
    </div>
  );
}
function Resource({
  icon: Icon,
  label,
  value,
  percent,
}: {
  icon: any;
  label: string;
  value: string;
  percent?: number;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <strong className="mt-1 block text-sm">{value}</strong>
      {percent != null && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
          <div
            className={`h-full rounded-full ${percent > 90 ? "bg-danger" : percent > 75 ? "bg-warning" : "bg-brand"}`}
            style={{ width: `${Math.min(100, percent)}%` }}
          />
        </div>
      )}
    </div>
  );
}
function Metric({
  label,
  value,
  icon: Icon,
  color = "text-slate-300",
}: {
  label: string;
  value: any;
  icon: any;
  color?: string;
}) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-500">{label}</span>
        <Icon className={`h-5 w-5 ${color}`} />
      </div>
      <strong className="mt-4 block text-3xl">{value}</strong>
    </div>
  );
}
function Preview({
  channel,
  close,
  action,
}: {
  channel: Channel;
  close: () => void;
  action: (id: string, a: any) => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={close}
    >
      <div
        className="card w-full max-w-4xl overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold">
                {channel.number} · {channel.name}
              </h2>
              <StatusPill status={channel.status} />
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {channel.statusMessage}
            </p>
          </div>
          <button onClick={close} className="btn h-10 w-10 p-0">
            <X className="h-4 w-4" />
          </button>
        </div>
        <VideoPlayer channelId={channel.id} />
        <div className="flex justify-end gap-2 p-4">
          <button className="btn" onClick={() => action(channel.id, "stop")}>
            <Square className="h-3.5 w-3.5" />
            Stop
          </button>
          <button
            className="btn-primary"
            onClick={() => action(channel.id, "restart")}
          >
            <RefreshCw className="h-4 w-4" />
            Restart
          </button>
        </div>
      </div>
    </div>
  );
}
function CategoryModal({
  categories,
  close,
  changed,
}: {
  categories: ChannelCategory[];
  close: () => void;
  changed: () => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.createCategory(name);
      setName("");
      changed();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(category: ChannelCategory) {
    if (!window.confirm(`Delete ${category.name}? Its channels will become uncategorized.`)) return;
    setBusy(true);
    setError("");
    try {
      await api.deleteCategory(category.id);
      changed();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md" role="dialog" aria-modal="true">
      <div className="card w-full max-w-lg overflow-hidden">
        <div className="flex items-start justify-between border-b border-line p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.18em] text-brand">Live TV organization</p>
            <h2 className="mt-1 text-xl font-bold">Channel categories</h2>
            <p className="mt-1 text-sm text-slate-500">Create groups such as Sports, News, Drama, Kids, and Religion.</p>
          </div>
          <button className="btn h-9 w-9 shrink-0 p-0" onClick={close} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <form onSubmit={create} className="flex gap-2 border-b border-line p-5">
          <input className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="New category name" minLength={2} maxLength={40} required autoFocus />
          <button className="btn-primary shrink-0" disabled={busy || name.trim().length < 2}><Plus className="h-4 w-4" />Add</button>
        </form>
        <div className="max-h-80 divide-y divide-line overflow-y-auto">
          {categories.map((category) => (
            <div key={category.id} className="flex items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand/10 text-brand"><Tags className="h-4 w-4" /></span>
                <div><strong className="block text-sm">{category.name}</strong><small className="text-slate-500">{category._count?.channels || 0} channel{category._count?.channels === 1 ? "" : "s"}</small></div>
              </div>
              {canAdmin() && <button className="btn h-9 w-9 p-0 text-danger" disabled={busy} onClick={() => void remove(category)} aria-label={`Delete ${category.name}`}><Trash2 className="h-4 w-4" /></button>}
            </div>
          ))}
          {!categories.length && <p className="p-8 text-center text-sm text-slate-500">No categories yet. Add your first category above.</p>}
        </div>
        {error && <p className="m-5 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{error}</p>}
      </div>
    </div>,
    document.body,
  );
}

function EditChannelModal({
  channel,
  sources,
  profiles,
  categories,
  close,
  done,
}: {
  channel: Channel;
  sources: Source[];
  profiles: Profile[];
  categories: ChannelCategory[];
  close: () => void;
  done: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [logoUrl, setLogoUrl] = useState(channel.logoUrl || ""),
    [logoFailed, setLogoFailed] = useState(false),
    [outputProtocol, setOutputProtocol] = useState(channel.outputProtocol);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const sourceIds = Array.from(
      new Set(
        [data.get("sourceId"), data.get("backupSourceId")].filter(
          (value): value is string =>
            typeof value === "string" && value.length > 0,
        ),
      ),
    );
    try {
      const destination = String(data.get("outputUrl") || "").trim();
      await api.updateChannel(channel.id, {
        name: data.get("name"),
        number: Number(data.get("number")),
        logoUrl: logoUrl.trim() || null,
        categoryId: data.get("categoryId") || null,
        profileId: data.get("profileId"),
        sourceIds,
        outputProtocol,
        ...(destination ? { outputUrl: destination } : {}),
      });
      done();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <form onSubmit={submit} className="card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.18em] text-brand">Channel management</p>
            <h2 className="mt-1 text-xl font-bold">Edit {channel.name}</h2>
          </div>
          <button type="button" className="btn h-9 w-9 p-0" onClick={close} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {channel.status !== "OFFLINE" && (
          <p className="mt-4 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
            Saved stream changes take effect after the channel is restarted.
          </p>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_140px]">
          <div>
            <label className="label">Channel name</label>
            <input name="name" className="input" defaultValue={channel.name} minLength={2} required />
          </div>
          <div>
            <label className="label">Number</label>
            <input name="number" className="input" type="number" min="1" defaultValue={channel.number} required />
          </div>
        </div>

        <label className="label mt-4">Channel category</label>
        <select name="categoryId" className="input" defaultValue={channel.categoryId || ""}>
          <option value="">Uncategorized</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>
        <p className="mt-2 text-xs text-slate-500">This controls where the channel appears in TAYO Player.</p>

        <label className="label mt-4">Logo URL</label>
        <div className="flex items-center gap-3">
          <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-white/5 text-sm font-bold text-slate-500">
            {logoUrl && !logoFailed ? (
              <img
                src={logoUrl}
                alt="Logo preview"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="h-full w-full object-contain p-1"
              />
            ) : (
              channel.number
            )}
          </div>
          <input
            name="logoUrl"
            className="input"
            type="url"
            value={logoUrl}
            placeholder="https://example.com/channel-logo.png"
            onChange={(event) => {
              setLogoUrl(event.target.value);
              setLogoFailed(false);
            }}
          />
        </div>
        <p className="mt-2 text-xs text-slate-500">Use a square PNG, WebP, or SVG URL. Clear the field to remove the logo.</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Primary source</label>
            <select name="sourceId" className="input" defaultValue={channel.sources[0]?.sourceId || ""} required>
              <option value="">Choose a source</option>
              {sources.map((source) => <option key={source.id} value={source.id}>{source.name} · {source.protocol}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Backup source</label>
            <select name="backupSourceId" className="input" defaultValue={channel.sources[1]?.sourceId || ""}>
              <option value="">No backup</option>
              {sources.map((source) => <option key={source.id} value={source.id}>{source.name} · {source.protocol}</option>)}
            </select>
          </div>
        </div>

        <label className="label mt-4">Stream profile</label>
        <select name="profileId" className="input" defaultValue={channel.profile.id} required>
          {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
        </select>

        <label className="label mt-4">Distribution output</label>
        <select
          name="outputProtocol"
          className="input"
          value={outputProtocol}
          onChange={(event) => setOutputProtocol(event.target.value as Channel["outputProtocol"])}
        >
          <option value="HLS">HLS only</option>
          <option value="UDP">HLS + UDP MPEG-TS</option>
          <option value="SRT">HLS + SRT MPEG-TS</option>
        </select>
        {outputProtocol !== "HLS" && (
          <>
            <label className="label mt-4">New UDP/SRT destination URL</label>
            <input
              name="outputUrl"
              className="input"
              placeholder={channel.outputUrl ? "Leave blank to keep the configured destination" : "udp://239.20.20.20:5000 or srt://host:9000"}
            />
          </>
        )}

        {error && <p className="mt-4 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" className="btn" onClick={close}>Cancel</button>
          <button className="btn-primary" disabled={busy}>
            {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}
            Save changes
          </button>
        </div>
      </form>
    </div>
  );
}

function DeleteChannelModal({
  channel,
  close,
  done,
}: {
  channel: Channel;
  close: () => void;
  done: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const canDelete = channel.status === "OFFLINE";

  async function stop() {
    setBusy(true);
    setError("");
    try {
      await api.action(channel.id, "stop");
      done();
    } catch (error) {
      setError((error as Error).message);
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    setError("");
    try {
      await api.deleteChannel(channel.id);
      done();
    } catch (error) {
      setError((error as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="card w-full max-w-md p-6">
        <div className="flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-danger/10 text-danger">
            <Trash2 className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-xl font-bold">Delete {channel.name}?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              This removes the channel configuration and blocks future playback access. Input sources are kept.
            </p>
          </div>
        </div>
        {!canDelete && (
          <p className="mt-4 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
            The channel must be stopped and show offline before it can be deleted.
          </p>
        )}
        {error && <p className="mt-4 text-sm text-danger">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button className="btn" onClick={close} disabled={busy}>Cancel</button>
          {canDelete ? (
            <button className="btn border-danger/40 text-danger hover:bg-danger/10" onClick={remove} disabled={busy}>
              {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Delete channel
            </button>
          ) : (
            <button className="btn-primary" onClick={stop} disabled={busy}>
              <Square className="h-3.5 w-3.5" />
              Stop channel first
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function CreateModal({
  kind,
  sources,
  profiles,
  categories,
  close,
  done,
}: {
  kind: "channel" | "source";
  sources: Source[];
  profiles: Profile[];
  categories: ChannelCategory[];
  close: () => void;
  done: () => void;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [sourceProtocol, setSourceProtocol] = useState("UDP");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const d = new FormData(e.currentTarget);
    try {
      if (kind === "source")
        await api.createSource({
          name: d.get("name"),
          url: d.get("url"),
          protocol: d.get("protocol"),
        });
      else {
        const sourceIds = Array.from(
          new Set(
            [d.get("sourceId"), d.get("backupSourceId")].filter(
              (value): value is string =>
                typeof value === "string" && value.length > 0,
            ),
          ),
        );
        await api.createChannel({
          name: d.get("name"),
          number: Number(d.get("number")),
          logoUrl: String(d.get("logoUrl") || "").trim() || undefined,
          categoryId: d.get("categoryId") || undefined,
          profileId: d.get("profileId"),
          sourceIds,
          outputProtocol: d.get("outputProtocol"),
          outputUrl: String(d.get("outputUrl") || "").trim() || undefined,
          failoverEnabled: true,
          failoverAfterSec: 20,
          failoverCooldownSec: 120,
          autoReturnPrimary: d.get("autoReturnPrimary") === "on",
          primaryRecoverySec: 60,
          freezeDetection: d.get("freezeDetection") === "on",
          silenceDetection: d.get("silenceDetection") === "on",
        });
      }
      done();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <form
        onSubmit={submit}
        className="card max-h-[90vh] w-full max-w-lg overflow-y-auto p-6"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Add {kind}</h2>
          <button type="button" onClick={close} className="btn h-9 w-9 p-0">
            <X className="h-4 w-4" />
          </button>
        </div>
        <label className="label mt-6">Name</label>
        <input name="name" className="input" required minLength={2} />
        {kind === "source" ? (
          <>
            <label className="label mt-4">Protocol</label>
            <select
              name="protocol"
              className="input"
              value={sourceProtocol}
              onChange={(event) => setSourceProtocol(event.target.value)}
            >
              <option>UDP</option>
              <option>RTP</option>
              <option>SRT</option>
              <option>RTSP</option>
              <option>RTMP</option>
              <option>HTTP</option>
              <option>HTTPS</option>
              <option>HLS</option>
              <option value="YOUTUBE">YouTube (live or video)</option>
            </select>
            <label className="label mt-4">Authorized source URL</label>
            <input
              name="url"
              className="input"
              placeholder={
                sourceProtocol === "YOUTUBE"
                  ? "https://www.youtube.com/watch?v=..."
                  : "udp://239.10.10.10:5000"
              }
              required
            />
            {sourceProtocol === "YOUTUBE" && (
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Public live streams and individual videos are supported. Use content you own or have permission to retransmit; playlists are not accepted.
              </p>
            )}
          </>
        ) : (
          <>
            <label className="label mt-4">Channel number</label>
            <input
              name="number"
              type="number"
              min="1"
              className="input"
              required
            />
            <label className="label mt-4">Logo URL (optional)</label>
            <input
              name="logoUrl"
              type="url"
              className="input"
              placeholder="https://example.com/channel-logo.png"
            />
            <label className="label mt-4">Channel category</label>
            <select name="categoryId" className="input">
              <option value="">Uncategorized</option>
              {categories.map((category) => (
                <option value={category.id} key={category.id}>{category.name}</option>
              ))}
            </select>
            <label className="label mt-4">Primary source</label>
            <select name="sourceId" className="input" required>
              <option value="">Choose a source</option>
              {sources.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <label className="label mt-4">Backup source</label>
            <select name="backupSourceId" className="input">
              <option value="">No backup</option>
              {sources.map((s) => (
                <option value={s.id} key={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <label className="mt-4 flex items-center gap-3 text-sm text-slate-300">
              <input
                name="autoReturnPrimary"
                type="checkbox"
                className="h-4 w-4 accent-emerald-400"
              />
              Return to primary after 60 seconds of stable recovery
            </label>
            <label className="label mt-4">Stream profile</label>
            <select name="profileId" className="input" required>
              <option value="">Choose a profile</option>
              {profiles.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <label className="label mt-4">Distribution output</label>
            <select name="outputProtocol" className="input" defaultValue="HLS">
              <option value="HLS">HLS only</option>
              <option value="UDP">HLS + UDP MPEG-TS</option>
              <option value="SRT">HLS + SRT MPEG-TS</option>
            </select>
            <label className="label mt-4">UDP/SRT destination URL</label>
            <input
              name="outputUrl"
              className="input"
              placeholder="udp://239.20.20.20:5000 or srt://host:9000"
            />
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-3 text-sm text-slate-300">
                <input name="freezeDetection" type="checkbox" />
                Detect frozen video
              </label>
              <label className="flex items-center gap-3 text-sm text-slate-300">
                <input name="silenceDetection" type="checkbox" />
                Detect audio silence
              </label>
            </div>
          </>
        )}
        {error && <p className="mt-4 text-sm text-danger">{error}</p>}
        <button
          className="btn-primary mt-6 w-full"
          disabled={
            busy ||
            (kind === "channel" && (!sources.length || !profiles.length))
          }
        >
          {busy ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Create {kind}
        </button>
      </form>
    </div>
  );
}
export function App() {
  const [authenticated, setAuthenticated] = useState(!!getToken());
  useEffect(() => {
    const off = () => setAuthenticated(false);
    addEventListener("tayo:logout", off);
    return () => removeEventListener("tayo:logout", off);
  }, []);
  return authenticated ? (
    <Dashboard />
  ) : (
    <Login onLogin={() => setAuthenticated(true)} />
  );
}
