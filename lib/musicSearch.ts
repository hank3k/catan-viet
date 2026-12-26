// Phân tích kết quả tìm kiếm YouTube (hàm thuần, kiểm thử được).
// Dùng khi máy chủ không có YOUTUBE_API_KEY: tải trang kết quả của
// YouTube và đọc dữ liệu ytInitialData nhúng trong trang.

export interface MusicSearchResult {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  thumbnail: string;
}

type Json = Record<string, unknown>;

function textOf(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const obj = value as Json;
  if (typeof obj.simpleText === "string") return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) => (r && typeof r === "object" ? String((r as Json).text ?? "") : ""))
      .join("");
  }
  return "";
}

function thumbnailOf(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const thumbs = (value as Json).thumbnails;
  if (!Array.isArray(thumbs) || thumbs.length === 0) return "";
  // Ảnh cuối thường rõ nhất nhưng quá lớn; ưu tiên ảnh vừa (khoảng 320px)
  const sorted = [...thumbs].sort(
    (a, b) => Number((a as Json).width ?? 0) - Number((b as Json).width ?? 0),
  );
  const pick =
    sorted.find((t) => Number((t as Json).width ?? 0) >= 240) ?? sorted[sorted.length - 1];
  return String((pick as Json).url ?? "");
}

/** Trích JSON ytInitialData từ HTML trang kết quả YouTube. */
export function extractInitialData(html: string): unknown | null {
  const markers = ["var ytInitialData = ", "ytInitialData = ", 'window["ytInitialData"] = '];
  for (const marker of markers) {
    const at = html.indexOf(marker);
    if (at < 0) continue;
    const start = html.indexOf("{", at + marker.length);
    if (start < 0) continue;
    // Quét cân bằng ngoặc, bỏ qua ngoặc trong chuỗi
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(html.slice(start, i + 1));
          } catch {
            return null;
          }
        }
      }
    }
  }
  return null;
}

/** Thu thập videoRenderer/compactVideoRenderer trong cây dữ liệu YouTube. */
export function collectVideoResults(data: unknown, limit = 12): MusicSearchResult[] {
  const results: MusicSearchResult[] = [];
  const seen = new Set<string>();

  const visit = (node: unknown) => {
    if (results.length >= limit || !node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    const obj = node as Json;
    const renderer = (obj.videoRenderer ?? obj.compactVideoRenderer) as Json | undefined;
    if (renderer && typeof renderer.videoId === "string") {
      const videoId = renderer.videoId;
      const title = textOf(renderer.title).trim();
      if (/^[A-Za-z0-9_-]{11}$/.test(videoId) && title && !seen.has(videoId)) {
        seen.add(videoId);
        results.push({
          videoId,
          title,
          channel:
            textOf(renderer.ownerText).trim() ||
            textOf(renderer.longBylineText).trim() ||
            textOf(renderer.shortBylineText).trim() ||
            "YouTube",
          duration: textOf(renderer.lengthText).trim(),
          thumbnail:
            thumbnailOf(renderer.thumbnail) ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        });
      }
    }
    for (const value of Object.values(obj)) visit(value);
  };

  visit(data);
  return results;
}

export function parseYouTubeSearchHtml(html: string, limit = 12): MusicSearchResult[] {
  const data = extractInitialData(html);
  if (!data) return [];
  return collectVideoResults(data, limit);
}

/** Chuyển thời lượng ISO 8601 của YouTube Data API (PT3M25S) thành 3:25. */
export function formatIsoDuration(iso: string): string {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return "";
  const h = Number(m[1] ?? 0);
  const min = Number(m[2] ?? 0);
  const sec = Number(m[3] ?? 0);
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${String(min).padStart(2, "0")}:${ss}` : `${min}:${ss}`;
}
