import { NextRequest, NextResponse } from "next/server";
import {
  formatIsoDuration,
  parseYouTubeSearchHtml,
  type MusicSearchResult,
} from "@/lib/musicSearch";

// Tìm nhạc trên YouTube phía máy chủ để không lộ khóa API ra trình duyệt.
// - Có YOUTUBE_API_KEY: dùng YouTube Data API chính thức.
// - Không có khóa: tải trang kết quả tìm kiếm YouTube và phân tích dữ liệu nhúng.

const MAX_RESULTS = 12;
const cache = new Map<string, { at: number; results: MusicSearchResult[] }>();
const CACHE_MS = 5 * 60 * 1000;

async function searchWithApiKey(query: string, key: string): Promise<MusicSearchResult[]> {
  const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  searchUrl.searchParams.set("part", "snippet");
  searchUrl.searchParams.set("type", "video");
  searchUrl.searchParams.set("maxResults", String(MAX_RESULTS));
  searchUrl.searchParams.set("q", query);
  searchUrl.searchParams.set("key", key);
  const res = await fetch(searchUrl, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`YouTube Data API trả ${res.status}`);
  const data = await res.json();
  const items: MusicSearchResult[] = (data.items ?? [])
    .filter((it: { id?: { videoId?: string } }) => it.id?.videoId)
    .map((it: {
      id: { videoId: string };
      snippet: {
        title: string;
        channelTitle: string;
        thumbnails?: Record<string, { url: string }>;
      };
    }) => ({
      videoId: it.id.videoId,
      title: it.snippet.title,
      channel: it.snippet.channelTitle,
      duration: "",
      thumbnail:
        it.snippet.thumbnails?.medium?.url ??
        it.snippet.thumbnails?.default?.url ??
        `https://i.ytimg.com/vi/${it.id.videoId}/hqdefault.jpg`,
    }));

  // Lấy thêm thời lượng cho từng video
  if (items.length) {
    try {
      const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
      videosUrl.searchParams.set("part", "contentDetails");
      videosUrl.searchParams.set("id", items.map((i) => i.videoId).join(","));
      videosUrl.searchParams.set("key", key);
      const vRes = await fetch(videosUrl, { signal: AbortSignal.timeout(10000) });
      if (vRes.ok) {
        const vData = await vRes.json();
        const durations = new Map<string, string>(
          (vData.items ?? []).map((v: { id: string; contentDetails?: { duration?: string } }) => [
            v.id,
            formatIsoDuration(v.contentDetails?.duration ?? ""),
          ]),
        );
        for (const item of items) item.duration = durations.get(item.videoId) ?? "";
      }
    } catch {
      /* thiếu thời lượng vẫn dùng được */
    }
  }
  return items;
}

async function searchByScraping(query: string): Promise<MusicSearchResult[]> {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`YouTube trả ${res.status}`);
  const html = await res.text();
  return parseYouTubeSearchHtml(html, MAX_RESULTS);
}

export async function GET(req: NextRequest) {
  const query = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (query.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const cacheKey = query.toLowerCase();
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return NextResponse.json(
      { results: hit.results },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
    );
  }

  try {
    const key = process.env.YOUTUBE_API_KEY;
    const results = key ? await searchWithApiKey(query, key) : await searchByScraping(query);
    if (!results.length) {
      return NextResponse.json(
        {
          results: [],
          error:
            "Không tìm thấy bài nào cho từ khóa này. Hãy thử từ khóa khác, hoặc dán link YouTube ở mục bên dưới.",
        },
        { status: 200 },
      );
    }
    cache.set(cacheKey, { at: Date.now(), results });
    return NextResponse.json(
      { results },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
    );
  } catch {
    return NextResponse.json(
      {
        results: [],
        error:
          "Tìm kiếm nhạc đang tạm thời không dùng được. Bạn vẫn có thể dán link YouTube ở mục bên dưới để nghe ngay.",
      },
      { status: 502 },
    );
  }
}
