import { describe, expect, it } from "vitest";
import { parseYouTubeLink } from "./MusicPlayer";

describe("parseYouTubeLink", () => {
  it("nhận link video thường", () => {
    expect(parseYouTubeLink("https://www.youtube.com/watch?v=nU8yDqDHy_g")).toEqual({
      kind: "video",
      youtubeId: "nU8yDqDHy_g",
    });
  });

  it("nhận link rút gọn youtu.be và mã thuần", () => {
    expect(parseYouTubeLink("https://youtu.be/na29NurcKIY?si=abc")).toEqual({
      kind: "video",
      youtubeId: "na29NurcKIY",
    });
    expect(parseYouTubeLink("na29NurcKIY")).toEqual({ kind: "video", youtubeId: "na29NurcKIY" });
  });

  it("nhận danh sách phát và ưu tiên danh sách khi link có cả hai", () => {
    expect(parseYouTubeLink("https://www.youtube.com/playlist?list=PL1234567890abcdef")).toEqual({
      kind: "playlist",
      youtubeId: "PL1234567890abcdef",
    });
    expect(
      parseYouTubeLink("https://www.youtube.com/watch?v=nU8yDqDHy_g&list=PL1234567890abcdef"),
    ).toEqual({ kind: "playlist", youtubeId: "PL1234567890abcdef" });
  });

  it("từ chối link không phải YouTube", () => {
    expect(parseYouTubeLink("https://example.com/watch?v=nU8yDqDHy_g")).toBeNull();
    expect(parseYouTubeLink("không phải link")).toBeNull();
    expect(parseYouTubeLink("")).toBeNull();
  });
});
