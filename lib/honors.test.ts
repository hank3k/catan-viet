import { describe, expect, it } from "vitest";
import { chooseWinnerHonor, winnerScoreStory } from "./honors";
import type { ScoreBreakdown } from "./game";

const score = (patch: Partial<ScoreBreakdown> = {}): ScoreBreakdown => ({
  total: 10,
  settlements: 3,
  cities: 2,
  victoryCards: 0,
  longestRoadLength: 4,
  hasLongestRoad: false,
  knights: 0,
  hasLargestArmy: false,
  ...patch,
});

describe("danh hiệu người thắng", () => {
  it("Đường dài nhất được phong Bá chủ đường dài", () => {
    const honor = chooseWinnerHonor({
      score: score({ hasLongestRoad: true, longestRoadLength: 9 }),
      behavior: { harvested: 80 },
    });
    expect(honor.title).toContain("Bá chủ đường dài");
    expect(honor.description).toContain("9 đoạn");
  });

  it("Đội quân lớn nhất được phong Chiến thần hiệp sĩ", () => {
    const honor = chooseWinnerHonor({
      score: score({ hasLargestArmy: true, knights: 5 }),
    });
    expect(honor.title).toContain("Chiến thần hiệp sĩ");
  });

  it("nhiều thành phố được phong Đại gia thành phố", () => {
    const honor = chooseWinnerHonor({ score: score({ cities: 4, settlements: 1 }) });
    expect(honor.title).toContain("Đại gia thành phố");
  });

  it("cướp, giao dịch, thẻ bài và thu hoạch đều có danh hiệu riêng", () => {
    expect(chooseWinnerHonor({ score: score({ cities: 1, settlements: 4 }), behavior: { steals: 5 } }).title)
      .toContain("Kẻ cướp khét tiếng");
    expect(chooseWinnerHonor({ score: score({ cities: 1, settlements: 4 }), behavior: { trades: 9 } }).title)
      .toContain("Thương nhân đại tài");
    expect(chooseWinnerHonor({
      score: score({ cities: 1, settlements: 4, victoryCards: 2 }),
      behavior: { devCardsBought: 6 },
    }).title).toContain("Pháp sư thẻ bài");
    expect(chooseWinnerHonor({ score: score({ cities: 1, settlements: 4 }), behavior: { harvested: 60 } }).title)
      .toContain("Chúa tể mùa màng");
  });

  it("ván cũ không có bộ đếm hành vi vẫn có danh hiệu mặc định", () => {
    const honor = chooseWinnerHonor({
      score: score({ settlements: 4, cities: 2 }),
      behavior: null,
    });
    expect(honor.title).toContain("Đại gia thành phố");
    expect(chooseWinnerHonor({
      score: score({ settlements: 5, cities: 1, total: 10 }),
    }).title).toContain("Chúa tể Catan");
  });

  it("tóm tắt nguồn điểm chính", () => {
    const story = winnerScoreStory(score({
      settlements: 2,
      cities: 3,
      hasLongestRoad: true,
      victoryCards: 1,
      total: 11,
    }));
    expect(story).toContain("3 thành phố (6 điểm)");
    expect(story).toContain("Đường dài nhất (2 điểm)");
    expect(story).toContain("tổng 11 điểm");
  });
});
