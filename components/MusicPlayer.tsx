"use client";

import { useEffect, useRef, useState } from "react";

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
  params.set("loop", "1");
  params.set("playlist", track.youtubeId); // cần cho tính năng lặp một video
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
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Khôi phục danh sách tự chọn + âm lượng đã lưu
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { tracks?: Track[]; volume?: number };
        if (Array.isArray(saved.tracks)) setCustomTracks(saved.tracks);
        if (typeof saved.volume === "number") setVolume(saved.volume);
      }
    } catch {
      /* bỏ qua dữ liệu hỏng */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ tracks: customTracks, volume }));
    } catch {
      /* bỏ qua */
    }
  }, [customTracks, volume]);

  function command(func: string, args: unknown[] = []) {
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func, args }),
      "https://www.youtube-nocookie.com",
    );
  }

  // Áp âm lượng khi đổi hoặc khi trình phát vừa tải
  useEffect(() => {
    if (current) command("setVolume", [volume]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volume, current]);

  function playTrack(track: Track) {
    setCurrent(track);
    setPlaying(true);
    setError("");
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

  function removeCustom(id: string) {
    setCustomTracks((prev) => prev.filter((t) => t.id !== id));
    if (current?.id === id) {
      setCurrent(null);
      setPlaying(false);
    }
  }

  const allTracks = [...PRESETS, ...customTracks];

  return (
    <div className="fixed bottom-4 left-4 z-50 font-sans">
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
            command("setVolume", [volume]);
            if (playing) command("playVideo");
          }}
        />
      )}

      {open && (
        <div className="mb-3 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-slate-900/95 p-4 text-white shadow-2xl ring-1 ring-white/20 backdrop-blur">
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
              className="rounded-xl bg-white/10 px-3 py-2 font-bold hover:bg-white/20 disabled:opacity-40"
              disabled={!current || current.kind !== "playlist"}
              onClick={() => command("previousVideo")}
              title="Bài trước (chỉ với danh sách phát)"
            >
              ⏮
            </button>
            <button
              className="rounded-xl bg-white/10 px-3 py-2 font-bold hover:bg-white/20 disabled:opacity-40"
              disabled={!current || current.kind !== "playlist"}
              onClick={() => command("nextVideo")}
              title="Bài tiếp theo (chỉ với danh sách phát)"
            >
              ⏭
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
