export type Status =
  "OFFLINE" | "STARTING" | "ONLINE" | "WARNING" | "STOPPING" | "ERROR";
export interface Source {
  id: string;
  name: string;
  url: string;
  protocol: string;
  networkInterface?: string;
  connectionTimeoutMs: number;
  retryIntervalMs: number;
  enabled: boolean;
}
export interface Profile {
  id: string;
  name: string;
  segmentSeconds: number;
  playlistSize: number;
}
export interface ChannelCategory {
  id: string;
  name: string;
  _count?: { channels: number };
}
export interface Channel {
  id: string;
  name: string;
  number: number;
  logoUrl?: string;
  categoryId?: string;
  category?: ChannelCategory | null;
  status: Status;
  statusMessage?: string;
  lastPacketAt?: string;
  activeSourceId?: string;
  failoverEnabled: boolean;
  autoReturnPrimary?: boolean;
  freezeDetection?: boolean;
  silenceDetection?: boolean;
  outputProtocol: "HLS" | "UDP" | "SRT";
  outputUrl?: string;
  profile: Profile;
  sources: {
    sourceId: string;
    priority: number;
    source: Pick<Source, "id" | "name" | "protocol">;
  }[];
}
export interface Customer {
  id: string;
  name: string;
  email?: string;
  username?: string;
  enabled: boolean;
  status: string;
  _count: { devices: number; subscriptions: number };
  subscriptions: any[];
}
export interface ChannelPackage {
  id: string;
  name: string;
  description?: string;
  durationDays: number;
  maxConnections: number;
  deviceLimit: number;
  price: string;
  currency: string;
  channels: any[];
}
export interface Subscription {
  id: string;
  customerId: string;
  packageId: string;
  startsAt: string;
  expiresAt: string;
  status: string;
  customer: { name: string; username?: string };
  package: ChannelPackage;
}
export interface PlaybackAccess {
  playbackToken: string;
  expiresIn: number;
  playlistUrl: string;
  epgUrl: string;
  channels: number;
  channelUrls: { id: string; number: number; name: string; url: string }[];
  vodItems: number;
}
export interface Advertisement {
  id: string;
  name: string;
  headline: string;
  description?: string | null;
  imageUrl: string;
  targetUrl?: string | null;
  buttonText: string;
  enabled: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  createdAt: string;
  updatedAt: string;
}
let token = sessionStorage.getItem("tayo.access") || "";
export const getToken = () => token;
let roles: string[] = JSON.parse(sessionStorage.getItem("tayo.roles") || "[]");
export const canOperate = () =>
  roles.includes("ADMIN") || roles.includes("OPERATOR");
export const canAdmin = () => roles.includes("ADMIN");
async function request<T>(path: string, options: RequestInit = {}) {
  const res = await fetch(`/api/v1${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (res.status === 401) {
    token = "";
    sessionStorage.removeItem("tayo.access");
    window.dispatchEvent(new Event("tayo:logout"));
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      Array.isArray(body.message)
        ? body.message.join(", ")
        : body.message || `Request failed (${res.status})`,
    );
  }
  return res.json() as Promise<T>;
}
export const api = {
  async login(email: string, password: string, mfaCode?: string) {
    const result = await request<{
      accessToken: string;
      user: { email: string; roles: string[] };
    }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email,
        password,
        ...(mfaCode ? { mfaCode } : {}),
      }),
    });
    token = result.accessToken;
    roles = result.user.roles;
    sessionStorage.setItem("tayo.access", token);
    sessionStorage.setItem("tayo.roles", JSON.stringify(roles));
    return result;
  },
  summary: () => request<any>("/dashboard/summary"),
  channels: () => request<Channel[]>("/channels"),
  categories: () => request<ChannelCategory[]>("/channels/categories"),
  createCategory: (name: string) =>
    request<ChannelCategory>("/channels/categories", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  deleteCategory: (id: string) =>
    request<ChannelCategory>(`/channels/categories/${id}`, {
      method: "DELETE",
    }),
  sources: () => request<Source[]>("/sources"),
  profiles: () => request<Profile[]>("/profiles"),
  customers: () => request<Customer[]>("/customers"),
  packages: () => request<ChannelPackage[]>("/packages"),
  subscriptions: () => request<Subscription[]>("/subscriptions"),
  vod: () => request<any[]>("/vod"),
  recordings: () => request<any[]>("/recordings"),
  advertisements: () => request<Advertisement[]>("/advertisements"),
  mediaJobs: () => request<any[]>("/media/jobs"),
  servers: () => request<any[]>("/servers"),
  alerts: () => request<any[]>("/alerts"),
  backups: () => request<any[]>("/backups"),
  runBackup: () =>
    request<{ accepted: boolean; jobId: string }>("/backups", {
      method: "POST",
    }),
  youtubeCookiesStatus: () =>
    request<{ configured: boolean; updatedAt: string | null }>(
      "/system/youtube-cookies",
    ),
  configureYouTubeCookies: (contents: string) =>
    request<{ configured: boolean; cookieCount: number; updatedAt: string }>(
      "/system/youtube-cookies",
      { method: "POST", body: JSON.stringify({ contents }) },
    ),
  removeYouTubeCookies: () =>
    request<{ configured: boolean }>("/system/youtube-cookies", {
      method: "DELETE",
    }),
  action: (id: string, action: "start" | "stop" | "restart") =>
    request(`/channels/${id}/${action}`, { method: "POST" }),
  bulkAction: (channelIds: string[], action: "start" | "stop" | "restart") =>
    request<{ accepted: number; failed: number }>(`/channels/bulk/${action}`, {
      method: "POST",
      body: JSON.stringify({ channelIds }),
    }),
  createSource: (data: any) =>
    request<Source>("/sources", { method: "POST", body: JSON.stringify(data) }),
  updateSource: (id: string, data: any) =>
    request<Source>(`/sources/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  createChannel: (data: any) =>
    request<Channel>("/channels", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateChannel: (id: string, data: any) =>
    request<Channel>(`/channels/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteChannel: (id: string) =>
    request<Channel>(`/channels/${id}`, { method: "DELETE" }),
  createCustomer: (data: any) =>
    request<Customer>("/customers", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  createPackage: (data: any) =>
    request<ChannelPackage>("/packages", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updatePackage: (id: string, data: any) =>
    request<ChannelPackage>(`/packages/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  createSubscription: (data: any) =>
    request<Subscription>("/subscriptions", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  createActivation: (customerId: string, data: any) =>
    request<{ deviceId: string; activationCode: string; expiresIn: number }>(
      `/customers/${customerId}/devices/activation`,
      { method: "POST", body: JSON.stringify(data) },
    ),
  resetCustomerPassword: (customerId: string, password: string) =>
    request<{ ok: boolean }>(`/customers/${customerId}/password`, {
      method: "PATCH",
      body: JSON.stringify({ password }),
    }),
  createPlaybackAccess: (customerId: string) =>
    request<PlaybackAccess>(`/customers/${customerId}/playback-access`, {
      method: "POST",
    }),
  createVod: (data: any) =>
    request<any>("/vod", { method: "POST", body: JSON.stringify(data) }),
  async uploadVodFile(file: File) {
    const form = new FormData();
    form.append("file", file);
    const response = await fetch("/api/v1/vod/upload", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(
        Array.isArray(body.message)
          ? body.message.join(", ")
          : body.message || `Upload failed (${response.status})`,
      );
    return body as { path: string; originalName: string; sizeBytes: string };
  },
  updateVod: (id: string, data: any) =>
    request<any>(`/vod/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteVod: (id: string) =>
    request<{ deleted: boolean }>(`/vod/${id}`, { method: "DELETE" }),
  scheduleRecording: (data: any) =>
    request<any>("/recordings", { method: "POST", body: JSON.stringify(data) }),
  updateRecording: (id: string, data: any) =>
    request<any>(`/recordings/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteRecording: (id: string) =>
    request<{ deleted: boolean }>(`/recordings/${id}`, { method: "DELETE" }),
  createAdvertisement: (data: any) =>
    request<Advertisement>("/advertisements", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateAdvertisement: (id: string, data: any) =>
    request<Advertisement>(`/advertisements/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteAdvertisement: (id: string) =>
    request<Advertisement>(`/advertisements/${id}`, { method: "DELETE" }),
  async uploadAdvertisementImage(file: File) {
    const form = new FormData();
    form.append("file", file);
    const response = await fetch("/api/v1/advertisements/upload", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(
        Array.isArray(body.message)
          ? body.message.join(", ")
          : body.message || `Upload failed (${response.status})`,
      );
    return body as { url: string; originalName: string; sizeBytes: string };
  },
};
