import type { GameState } from "./game";
import { scoreOf } from "./game";

export interface PlayerStats {
  games: number;
  wins: number;
  totalScore: number;
  longestRoadTitles: number;
  largestArmyTitles: number;
  knightsPlayed: number;
  fastestWinTurns: number | null;
  /** Dấu vân tay các ván đã ghi, để không ghi trùng khi tải lại trang. */
  recordedGames: string[];
}

export const emptyPlayerStats = (): PlayerStats => ({
  games: 0,
  wins: 0,
  totalScore: 0,
  longestRoadTitles: 0,
  largestArmyTitles: 0,
  knightsPlayed: 0,
  fastestWinTurns: null,
  recordedGames: [],
});

export interface FinishedGameSummary {
  fingerprint: string;
  won: boolean;
  score: number;
  hasLongestRoad: boolean;
  hasLargestArmy: boolean;
  knightsPlayed: number;
  turns: number;
}

function hashText(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

/** Dấu vân tay ổn định của một ván đã kết thúc, dùng chống ghi thống kê trùng. */
export function finishedGameFingerprint(game: GameState): string {
  const board = game.board.hexes.map((h) => `${h.terrain}:${h.number ?? 0}`).join(",");
  const buildings = Object.entries(game.buildings)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([vid, b]) => `${vid}:${b.playerId}:${b.type}`)
    .join(",");
  const roads = Object.entries(game.roads)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([eid, pid]) => `${eid}:${pid}`)
    .join(",");
  const players = game.players
    .map((p) => `${p.id}:${p.knightsPlayed}:${p.devCards.length}`)
    .join(",");
  return hashText([
    game.players.map((p) => p.id).join(","),
    game.winnerId ?? "",
    String(game.turnNumber),
    String(game.log.length),
    board,
    buildings,
    roads,
    players,
  ].join("|"));
}

export function summarizeFinishedGame(
  game: GameState,
  myId: string,
): FinishedGameSummary | null {
  if (game.phase !== "gameover" || !game.winnerId) return null;
  const me = game.players.find((p) => p.id === myId);
  if (!me) return null;
  const score = scoreOf(game, myId);
  return {
    fingerprint: finishedGameFingerprint(game),
    won: game.winnerId === myId,
    score: score.total,
    hasLongestRoad: score.hasLongestRoad,
    hasLargestArmy: score.hasLargestArmy,
    knightsPlayed: me.knightsPlayed,
    turns: game.turnNumber,
  };
}

/** Ghi một ván vào thống kê; ván đã ghi rồi thì trả nguyên thống kê cũ. */
export function recordFinishedGame(
  stats: PlayerStats,
  summary: FinishedGameSummary,
): PlayerStats {
  if (stats.recordedGames.includes(summary.fingerprint)) return stats;
  return {
    games: stats.games + 1,
    wins: stats.wins + (summary.won ? 1 : 0),
    totalScore: stats.totalScore + summary.score,
    longestRoadTitles: stats.longestRoadTitles + (summary.hasLongestRoad ? 1 : 0),
    largestArmyTitles: stats.largestArmyTitles + (summary.hasLargestArmy ? 1 : 0),
    knightsPlayed: stats.knightsPlayed + summary.knightsPlayed,
    fastestWinTurns: summary.won
      ? Math.min(stats.fastestWinTurns ?? Number.POSITIVE_INFINITY, summary.turns)
      : stats.fastestWinTurns,
    recordedGames: [...stats.recordedGames, summary.fingerprint].slice(-50),
  };
}

/** Đọc thống kê đã lưu, chịu được dữ liệu cũ/hỏng. */
export function parsePlayerStats(raw: string | null): PlayerStats {
  if (!raw) return emptyPlayerStats();
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerStats>;
    const num = (value: unknown) =>
      typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
    return {
      games: num(parsed.games),
      wins: num(parsed.wins),
      totalScore: num(parsed.totalScore),
      longestRoadTitles: num(parsed.longestRoadTitles),
      largestArmyTitles: num(parsed.largestArmyTitles),
      knightsPlayed: num(parsed.knightsPlayed),
      fastestWinTurns:
        typeof parsed.fastestWinTurns === "number" && parsed.fastestWinTurns > 0
          ? parsed.fastestWinTurns
          : null,
      recordedGames: Array.isArray(parsed.recordedGames)
        ? parsed.recordedGames.filter((x): x is string => typeof x === "string").slice(-50)
        : [],
    };
  } catch {
    return emptyPlayerStats();
  }
}
