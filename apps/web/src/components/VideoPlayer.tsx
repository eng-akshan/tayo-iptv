import { useEffect, useRef } from "react";
import Hls from "hls.js";
import { getToken } from "../api";
export function VideoPlayer({ channelId }: { channelId: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const src = `/hls/${channelId}/index.m3u8`;
    if (Hls.isSupported()) {
      const hls = new Hls({
        liveSyncDurationCount: 3,
        enableWorker: true,
        xhrSetup(xhr) {
          xhr.setRequestHeader("Authorization", `Bearer ${getToken()}`);
        },
      });
      hls.loadSource(src);
      hls.attachMedia(video);
      return () => hls.destroy();
    }
  }, [channelId]);
  return (
    <video
      ref={ref}
      controls
      autoPlay
      muted
      playsInline
      className="aspect-video w-full bg-black object-contain"
    />
  );
}
