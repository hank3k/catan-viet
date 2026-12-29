"use client";

import { useEffect, useRef, useState } from "react";

interface SearchResult {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  thumbnail: string;
}

type Track = {
  id: string; // mã duy nhất trong danh sách
  title: string;
  kind: "video" | "playlist";
  youtubeId: string;
};

const PRESETS: Track[] = [
  { id: "preset-tavern", title: "🏰 Quán rượu trung cổ", kind: "video", youtubeId: "nU8yDqDHy_g" },
  { id: "preset-lofi", title: "☕ Lofi thư giãn", kind: "video", youtubeId: "na29NurcKIY" },
  { id: "preset-nature", title: "🌿 Suối rừng & chim hót", kind: "video", youtubeId: "nIMU2hCBZHA" },
  { id: "preset-fireplace", title: "🔥 Lò sưởi ấm áp", kind: "video", youtubeId: "H7ekYNah3Fg" },
];

const STORAGE_KEY = "catan-viet-nhac-nen";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}

/** Phân tích link YouTube (video hoặc danh sách phát) người dùng dán vào. */
export function parseYouTubeLink(input: string): { kind: "video" | "playlist"; youtubeId: string } | null {
  const text = input.trim();
  if (!text) return null;
  // Mã video thuần (11 ký tự)
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return { kind: "video", youtubeId: text };
  let url: URL;
  try {
    url = new URL(text.startsWith("http") ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\.|^music\./, "");
  if (host === "youtu.be") {
    const id = url.pathname.slice(1);
    if (/^[A-Za-z0-9_-]{11}$/.test(id)) return { kind: "video", youtubeId: id };
    return null;
  }
  if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
  const list = url.searchParams.get("list");
  const video = url.searchParams.get("v");
  // Link danh sách phát thuần (không kèm video cụ thể) -> phát cả danh sách
  if (list && !video) return { kind: "playlist", youtubeId: list };
  if (video && /^[A-Za-z0-9_-]{11}$/.test(video)) {
    // Có cả list: ưu tiên phát danh sách để nghe liên tục nhiều bài
    if (list) return { kind: "playlist", youtubeId: list };
    return { kind: "video", youtubeId: video };
  }
  const embed = url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
  if (embed) return { kind: "video", youtubeId: embed[1] };
  if (list) return { kind: "playlist", youtubeId: list };
  return null;
}

function embedUrl(track: Track): string {
  const params = new URLSearchParams({
    autoplay: "1",
    enablejsapi: "1",
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
  });
  if (typeof window !== "undefined") params.set("origin", window.location.origin);
  if (track.kind === "playlist") {
    params.set("list", track.youtubeId);
    return `https://www.youtube-nocookie.com/embed/videoseries?${params.toString()}`;
  }
  // Không lặp sẵn ở trình phát: khi hết bài, ứng dụng tự chuyển bài kế tiếp
  // (hoặc phát lại nếu người dùng chọn chế độ lặp một bài).
  return `https://www.youtube-nocookie.com/embed/${track.youtubeId}?${params.toString()}`;
}

export default function MusicPlayer() {
  const [open, setOpen] = useState(false);
  const [customTracks, setCustomTracks] = useState<Track[]>([]);
  const [current, setCurrent] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(40);
  const [linkInput, setLinkInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [error, setError] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");
  const [repeatOne, setRepeatOne] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const stateRef = useRef({ current, queue, repeatOne, customTracks });
  stateRef.current = { current, queue, repeatOne, customTracks };

  // Tìm nhạc trực tiếp (debounce 450ms, hủy yêu cầu cũ)
  useEffect(() => {
    const q = searchInput.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchError("");
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/music/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        setSearchResults(Array.isArray(data.results) ? data.results : []);
        setSearchError(typeof data.error === "string" ? data.error : "");
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setSearchResults([]);
          setSearchError("Tìm kiếm nhạc đang tạm thời không dùng được. Bạn vẫn có thể dán link YouTube ở mục bên dưới.");
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchInput]);

  // Khôi phục danh sách tự chọn + âm lượng đã lưu
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { tracks?: Track[]; volume?: number; repeatOne?: boolean };
        if (Array.isArray(saved.tracks)) setCustomTracks(saved.tracks);
        if (typeof saved.volume === "number") setVolume(saved.volume);
        if (typeof saved.repeatOne === "boolean") setRepeatOne(saved.repeatOne);
      }
    } catch {
      /* bỏ qua dữ liệu hỏng */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ tracks: customTracks, volume, repeatOne }));
    } catch {
      /* bỏ qua */
    }
  }, [customTracks, volume, repeatOne]);

  function command(func: string, args: unknown[] = []) {
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func, args, id: "catan-music", channel: "widget" }),
      "https://www.youtube-nocookie.com",
    );
  }

  // Áp âm lượng khi đổi hoặc khi trình phát vừa tải
  useEffect(() => {
    if (current) command("setVolume", [volume]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volume, current]);

  function playTrack(track: Track, nextQueue?: Track[]) {
    if (nextQueue) setQueue(nextQueue);
    setProgress(0);
    setDuration(0);
    setSeekPreview(null);
    setCurrent(track);
    setPlaying(true);
    setError("");
  }

  function stepTrack(direction: 1 | -1) {
    const { current: cur, queue: q, customTracks: custom } = stateRef.current;
    if (!cur) return;
    const list = q.length > 1 && q.some((track) => track.id === cur.id)
      ? q
      : [...PRESETS, ...custom];
    const idx = list.findIndex((track) => track.id === cur.id);
    const next = list[(idx + direction + list.length) % list.length];
    if (next) playTrack(next, list);
  }

  // Nghe sự kiện hết bài từ trình phát YouTube để tự chuyển bài kế tiếp.
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== "https://www.youtube-nocookie.com") return;
      let data: {
        event?: string;
        info?: number | { currentTime?: number; duration?: number; playerState?: number };
      } | null = null;
      try {
        data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      if (data?.event === "infoDelivery" && data.info && typeof data.info === "object") {
        if (typeof data.info.currentTime === "number") setProgress(data.info.currentTime);
        if (typeof data.info.duration === "number" && data.info.duration > 0) {
          setDuration(data.info.duration);
        }
        return;
      }
      if (data?.event !== "onStateChange" || data.info !== 0) return; // 0 = đã phát hết
      if (stateRef.current.repeatOne) {
        command("seekTo", [0, true]);
        command("playVideo");
      } else {
        stepTrack(1);
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!current) return;
    const timer = window.setInterval(() => {
      command("getCurrentTime");
      command("getDuration");
    }, 500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  function seekTo(seconds: number) {
    command("seekTo", [seconds, true]);
    setProgress(seconds);
    setSeekPreview(null);
    if (!playing) {
      command("playVideo");
      setPlaying(true);
    }
  }

  function togglePlay() {
    if (!current) {
      playTrack(PRESETS[0]);
      return;
    }
    if (playing) {
      command("pauseVideo");
      setPlaying(false);
    } else {
      command("playVideo");
      setPlaying(true);
    }
  }

  function addCustom() {
    const parsed = parseYouTubeLink(linkInput);
    if (!parsed) {
      setError("Link chưa đúng. Hãy dán link video hoặc danh sách phát YouTube, ví dụ: youtube.com/watch?v=... hoặc youtube.com/playlist?list=...");
      return;
    }
    const track: Track = {
      id: `custom-${Date.now()}`,
      title: nameInput.trim() || (parsed.kind === "playlist" ? "🎵 Danh sách phát của tôi" : "🎵 Bài nhạc của tôi"),
      kind: parsed.kind,
      youtubeId: parsed.youtubeId,
    };
    setCustomTracks((prev) => [...prev, track]);
    setLinkInput("");
    setNameInput("");
    playTrack(track);
  }

  function playSearchResult(result: SearchResult) {
    const searchQueue: Track[] = searchResults.map((r) => ({
      id: `search-${r.videoId}`,
      title: r.title,
      kind: "video" as const,
      youtubeId: r.videoId,
    }));
    playTrack(
      searchQueue.find((track) => track.youtubeId === result.videoId) ?? {
        id: `search-${result.videoId}`,
        title: result.title,
        kind: "video",
        youtubeId: result.videoId,
      },
      searchQueue,
    );
  }

  function saveSearchResult(result: SearchResult) {
    if (customTracks.some((t) => t.kind === "video" && t.youtubeId === result.videoId)) {
      setSavedNotice("Bài này đã có trong danh sách của bạn.");
      return;
    }
    setCustomTracks((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        title: result.title,
        kind: "video" as const,
        youtubeId: result.videoId,
      },
    ]);
    setSavedNotice("Đã thêm vào danh sách của bạn ✓");
  }

  function removeCustom(id: string) {
    setCustomTracks((prev) => prev.filter((t) => t.id !== id));
    if (current?.id === id) {
      setCurrent(null);
      setPlaying(false);
    }
  }

  const allTracks = [...PRESETS, ...customTracks];

  return (
    <div className="music-player-root fixed bottom-4 left-4 z-50 font-sans">
      {/* Trình phát YouTube ẩn: chỉ nghe tiếng, không chiếm chỗ trên bàn cờ */}
      {current && (
        <iframe
          key={current.id + current.youtubeId}
          ref={iframeRef}
          src={embedUrl(current)}
          title="Nhạc nền YouTube"
          allow="autoplay; encrypted-media"
          className="pointer-events-none absolute h-px w-px opacity-0"
          onLoad={() => {
            iframeRef.current?.contentWindow?.postMessage(
              JSON.stringify({ event: "listening", id: "catan-music", channel: "widget" }),
              "https://www.youtube-nocookie.com",
            );
            command("setVolume", [volume]);
            if (playing) command("playVideo");
          }}
        />
      )}

      {open && (
        <div className="mb-3 max-h-[85vh] w-96 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl bg-slate-900/95 p-4 text-white shadow-2xl ring-1 ring-white/20 backdrop-blur">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-base font-extrabold">🎵 Nhạc nền</h2>
            <button
              className="rounded-lg bg-white/10 px-2 py-1 text-sm font-bold hover:bg-white/20"
              onClick={() => setOpen(false)}
              aria-label="Đóng bảng nhạc"
            >
              ✕
            </button>
          </div>

          <p className="mb-3 truncate text-sm text-slate-300">
            {current ? `${playing ? "Đang phát" : "Đã tạm dừng"}: ${current.title}` : "Chưa chọn nhạc. Bấm một mục bên dưới để nghe."}
          </p>

          <div className="mb-3 flex items-center gap-2">
            <button
              className="rounded-xl bg-amber-500 px-4 py-2 font-extrabold text-slate-900 hover:bg-amber-400"
              onClick={togglePlay}
            >
              {playing ? "⏸ Tạm dừng" : "▶ Phát"}
            </button>
            <button
              className="rounded-xl bg-white/20 px-4 py-2 text-lg font-bold text-white ring-1 ring-white/25 hover:bg-amber-500 hover:text-slate-900 disabled:opacity-40"
              disabled={!current}
              onClick={() => current?.kind === "playlist" ? command("previousVideo") : stepTrack(-1)}
              title="Bài trước"
            >
              ⏮
            </button>
            <button
              className="rounded-xl bg-white/20 px-4 py-2 text-lg font-bold text-white ring-1 ring-white/25 hover:bg-amber-500 hover:text-slate-900 disabled:opacity-40"
              disabled={!current}
              onClick={() => current?.kind === "playlist" ? command("nextVideo") : stepTrack(1)}
              title="Bài tiếp theo"
            >
              ⏭
            </button>
          </div>

          <div className="mb-3">
            <input
              type="range"
              min={0}
              max={duration > 0 ? Math.floor(duration) : 0}
              step={1}
              value={Math.min(seekPreview ?? progress, duration > 0 ? duration : 0)}
              disabled={!current || duration <= 0}
              onChange={(e) => setSeekPreview(Number(e.target.value))}
              onPointerUp={(e) => seekTo(Number((e.target as HTMLInputElement).value))}
              onKeyUp={(e) => seekTo(Number((e.target as HTMLInputElement).value))}
              className="w-full accent-amber-500 disabled:opacity-40"
              aria-label="Thanh chạy nhạc, kéo để tua đến đoạn muốn nghe"
            />
            <div className="flex justify-between text-xs font-bold text-slate-300">
              <span>{formatTime(seekPreview ?? progress)}</span>
              <span>{duration > 0 ? formatTime(duration) : "--:--"}</span>
            </div>
          </div>

          <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1" role="group" aria-label="Chế độ phát nhạc">
            <button
              className={`rounded-lg px-2 py-1.5 text-sm font-extrabold ${!repeatOne ? "bg-amber-500 text-slate-900" : "text-slate-300 hover:bg-white/10"}`}
              onClick={() => setRepeatOne(false)}
              aria-pressed={!repeatOne}
            >
              ⏭ Tự chuyển bài
            </button>
            <button
              className={`rounded-lg px-2 py-1.5 text-sm font-extrabold ${repeatOne ? "bg-amber-500 text-slate-900" : "text-slate-300 hover:bg-white/10"}`}
              onClick={() => setRepeatOne(true)}
              aria-pressed={repeatOne}
            >
              🔂 Lặp một bài
            </button>
          </div>

          <label className="mb-1 block text-sm font-bold" htmlFor="music-volume">
            Âm lượng: {volume}%
          </label>
          <input
            id="music-volume"
            type="range"
            min={0}
            max={100}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="mb-3 w-full accent-amber-500"
          />

          <h3 className="mb-1 text-sm font-extrabold text-slate-200">🔎 Tìm bài hát</h3>
          <div className="relative mb-2">
            <input
              className="w-full rounded-full bg-white/10 py-2.5 pl-4 pr-10 text-sm placeholder:text-slate-400 ring-1 ring-white/20 outline-none focus:ring-2 focus:ring-amber-400"
              placeholder="Tìm bài hát, ca sĩ, thể loại…"
              value={searchInput}
              onChange={(e) => { setSearchInput(e.target.value); setSavedNotice(""); }}
              aria-label="Tìm bài hát trên YouTube"
            />
            {searchInput && (
              <button
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/10 px-2 py-0.5 text-sm hover:bg-white/25"
                onClick={() => setSearchInput("")}
                aria-label="Xóa từ khóa tìm kiếm"
              >✕</button>
            )}
          </div>
          {searching && <p className="mb-2 text-sm font-semibold text-slate-300">Đang tìm nhạc…</p>}
          {searchError && !searching && (
            <p className="mb-2 text-sm font-semibold text-amber-200">{searchError}</p>
          )}
          {savedNotice && <p className="mb-2 text-sm font-semibold text-emerald-300">{savedNotice}</p>}
          {searchResults.length > 0 && (
            <ul className="mb-3 max-h-64 space-y-1 overflow-y-auto pr-1">
              {searchResults.map((result) => (
                <li key={result.videoId} className="flex items-center gap-2 rounded-xl bg-white/5 p-1.5 hover:bg-white/10">
                  <button
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    onClick={() => playSearchResult(result)}
                    title={`Phát: ${result.title}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={result.thumbnail}
                      alt=""
                      loading="lazy"
                      className="h-11 w-[4.5rem] shrink-0 rounded-lg object-cover ring-1 ring-white/20"
                    />
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-bold leading-snug">{result.title}</span>
                      <span className="block truncate text-xs text-slate-400">
                        {result.channel}{result.duration ? ` · ${result.duration}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-lg text-amber-300">▶</span>
                  </button>
                  <button
                    className="shrink-0 rounded-full bg-white/10 px-2.5 py-1.5 text-sm font-extrabold hover:bg-emerald-600"
                    onClick={() => saveSearchResult(result)}
                    title="Thêm vào danh sách của tôi"
                    aria-label={`Thêm ${result.title} vào danh sách của tôi`}
                  >＋</button>
                </li>
              ))}
            </ul>
          )}

          <h3 className="mb-1 text-sm font-extrabold text-slate-200">Danh sách nhạc</h3>
          <ul className="mb-3 max-h-44 space-y-1 overflow-y-auto pr-1">
            {allTracks.map((track) => (
              <li key={track.id} className="flex items-center gap-1">
                <button
                  className={`flex-1 truncate rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-white/15 ${
                    current?.id === track.id ? "bg-amber-500/25 text-amber-200" : "bg-white/5"
                  }`}
                  onClick={() => playTrack(track)}
                >
                  {track.title}
                  {track.kind === "playlist" && <span className="text-slate-400"> · danh sách phát</span>}
                </button>
                {track.id.startsWith("custom-") && (
                  <button
                    className="rounded-lg bg-white/5 px-2 py-2 text-sm hover:bg-red-500/40"
                    onClick={() => removeCustom(track.id)}
                    aria-label={`Xóa ${track.title}`}
                  >
                    🗑
                  </button>
                )}
              </li>
            ))}
          </ul>

          <h3 className="mb-1 text-sm font-extrabold text-slate-200">Thêm nhạc từ YouTube của bạn</h3>
          <input
            className="mb-2 w-full rounded-lg bg-white/10 px-3 py-2 text-sm placeholder:text-slate-400"
            placeholder="Dán link video hoặc danh sách phát YouTube…"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addCustom()}
          />
          <div className="flex gap-2">
            <input
              className="min-w-0 flex-1 rounded-lg bg-white/10 px-3 py-2 text-sm placeholder:text-slate-400"
              placeholder="Đặt tên (không bắt buộc)"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addCustom()}
            />
            <button
              className="shrink-0 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-extrabold hover:bg-emerald-500"
              onClick={addCustom}
            >
              ＋ Thêm & phát
            </button>
          </div>
          {error && <p className="mt-2 text-sm font-semibold text-red-300">{error}</p>}
          <p className="mt-2 text-xs text-slate-400">
            Nhạc phát qua YouTube ngay trong trang, danh sách của bạn được lưu trên trình duyệt này. Mỗi người chơi nghe nhạc riêng trên máy của mình.
          </p>
        </div>
      )}

      <button
        className="flex items-center gap-2 rounded-full bg-slate-900/90 px-4 py-3 font-extrabold text-white shadow-xl ring-1 ring-white/25 backdrop-blur hover:bg-slate-800"
        onClick={() => setOpen((v) => !v)}
        aria-label="Mở bảng nhạc nền"
      >
        <span className={playing ? "animate-pulse" : ""}>🎵</span>
        Nhạc nền
        {playing && <span className="text-amber-300">▶</span>}
      </button>
    </div>
  );
}
