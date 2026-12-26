import { describe, expect, it } from "vitest";
import { formatIsoDuration, parseYouTubeSearchHtml } from "./musicSearch";

const sampleData = {
  contents: {
    sectionListRenderer: {
      contents: [
        {
          itemSectionRenderer: {
            contents: [
              {
                videoRenderer: {
                  videoId: "nU8yDqDHy_g",
                  title: { runs: [{ text: "Nhạc quán rượu " }, { text: "trung cổ" }] },
                  ownerText: { runs: [{ text: "Lanternwick Hall" }] },
                  lengthText: { simpleText: "2:34:10" },
                  thumbnail: {
                    thumbnails: [
                      { url: "https://i.ytimg.com/vi/nU8yDqDHy_g/default.jpg", width: 120 },
                      { url: "https://i.ytimg.com/vi/nU8yDqDHy_g/hqdefault.jpg", width: 480 },
                    ],
                  },
                },
              },
              // Trùng videoId phải bị loại
              {
                videoRenderer: {
                  videoId: "nU8yDqDHy_g",
                  title: { simpleText: "Bản trùng" },
                },
              },
              {
                compactVideoRenderer: {
                  videoId: "na29NurcKIY",
                  title: { simpleText: "Lofi thư giãn" },
                  shortBylineText: { runs: [{ text: "Aesthetic Lofi" }] },
                  lengthText: { simpleText: "1:02:03" },
                },
              },
              // videoId không hợp lệ phải bị loại
              { videoRenderer: { videoId: "ngan", title: { simpleText: "Hỏng" } } },
            ],
          },
        },
      ],
    },
  },
};

describe("parseYouTubeSearchHtml", () => {
  it("đọc ytInitialData, lấy tiêu đề/kênh/thời lượng/ảnh bìa và loại trùng", () => {
    const html = `<html><script>var ytInitialData = ${JSON.stringify(sampleData)};</script></html>`;
    const results = parseYouTubeSearchHtml(html);
    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      videoId: "nU8yDqDHy_g",
      title: "Nhạc quán rượu trung cổ",
      channel: "Lanternwick Hall",
      duration: "2:34:10",
      thumbnail: "https://i.ytimg.com/vi/nU8yDqDHy_g/hqdefault.jpg",
    });
    expect(results[1].channel).toBe("Aesthetic Lofi");
    expect(results[1].thumbnail).toContain("na29NurcKIY");
  });

  it("trả mảng rỗng khi trang không có dữ liệu", () => {
    expect(parseYouTubeSearchHtml("<html>không có gì</html>")).toEqual([]);
  });
});

describe("formatIsoDuration", () => {
  it("đổi ISO 8601 thành phút:giây", () => {
    expect(formatIsoDuration("PT3M25S")).toBe("3:25");
    expect(formatIsoDuration("PT1H2M3S")).toBe("1:02:03");
    expect(formatIsoDuration("PT45S")).toBe("0:45");
    expect(formatIsoDuration("không rõ")).toBe("");
  });
});
