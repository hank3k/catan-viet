import { describe, expect, it } from "vitest";
import {
  emptyPlayerStats,
  parsePlayerStats,
  recordFinishedGame,
  type FinishedGameSummary,
} from "./playerStats";

const summary = (patch: Partial<FinishedGameSummary> = {}): FinishedGameSummary => ({
  fingerprint: "van-1",
  won: true,
  score: 10,
  hasLongestRoad: true,
  hasLargestArmy: false,
  knightsPlayed: 2,
  turns: 48,
  ...patch,
});

describe("thống kê người chơi", () => {
  it("ghi ván thắng và không ghi trùng cùng một ván", () => {
    const once = recordFinishedGame(emptyPlayerStats(), summary());
    expect(once).toMatchObject({
      games: 1,
      wins: 1,
      totalScore: 10,
      longestRoadTitles: 1,
      knightsPlayed: 2,
      fastestWinTurns: 48,
    });
    const twice = recordFinishedGame(once, summary());
    expect(twice).toBe(once);
  });

  it("ván thua không cập nhật ván thắng nhanh nhất", () => {
    const stats = recordFinishedGame(
      recordFinishedGame(emptyPlayerStats(), summary()),
      summary({ fingerprint: "van-2", won: false, score: 7, turns: 30 }),
    );
    expect(stats.games).toBe(2);
    expect(stats.wins).toBe(1);
    expect(stats.totalScore).toBe(17);
    expect(stats.fastestWinTurns).toBe(48);
  });

  it("đọc dữ liệu hỏng thì quay về thống kê trống", () => {
    expect(parsePlayerStats("khong-phai-json")).toEqual(emptyPlayerStats());
    expect(parsePlayerStats(JSON.stringify({ games: 3, wins: "x" })).games).toBe(3);
  });
});
