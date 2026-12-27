import type { PlayerBehaviorStats, ScoreBreakdown } from "./game";
import { emptyBehaviorStats } from "./game";

export interface WinnerHonorInput {
  score: ScoreBreakdown;
  behavior?: Partial<PlayerBehaviorStats> | null;
  /** Tổng số đoạn đường đang có trên bàn (khác độ dài tuyến dài nhất). */
  totalRoads?: number;
  /** Tổng số thuyền đang có trên bàn (bản mở rộng). */
  totalShips?: number;
  /** Điểm thắng của ván (10 tiêu chuẩn, 12 mở rộng). */
  targetPoints?: number;
}

export interface WinnerHonor {
  title: string;
  description: string;
}

interface Candidate extends WinnerHonor {
  weight: number;
  priority: number;
}

/**
 * Chọn danh hiệu phong tặng dựa trên cách chơi nổi bật nhất của người thắng.
 * Hàm thuần: cùng dữ liệu đầu vào luôn cho cùng danh hiệu.
 */
export function chooseWinnerHonor(input: WinnerHonorInput): WinnerHonor {
  const { score } = input;
  const behavior: PlayerBehaviorStats = {
    ...emptyBehaviorStats(),
    ...(input.behavior ?? {}),
  };
  const candidates: Candidate[] = [];
  const add = (weight: number, priority: number, title: string, description: string) => {
    if (weight > 0) candidates.push({ weight, priority, title, description });
  };

  if (score.hasLongestRoad || score.longestRoadLength >= 8 || (input.totalRoads ?? 0) >= 13) {
    add(
      (score.hasLongestRoad ? 100 : 68) + score.longestRoadLength + Math.max(0, (input.totalRoads ?? 0) - 10),
      1,
      "🛤️ Bá chủ đường dài",
      `Giăng tuyến đường/thuyền liên tục dài ${score.longestRoadLength} đoạn` +
        `${score.hasLongestRoad ? " và giữ danh hiệu Đường dài nhất" : ""}, ` +
        "mở đường tới những vị trí đắc địa trước mọi đối thủ.",
    );
  }
  if ((input.totalShips ?? 0) >= 4 || behavior.shipsBuilt >= 5) {
    add(
      66 + (input.totalShips ?? 0) * 4 + behavior.shipsBuilt * 2,
      2,
      "⛵ Chúa tể đại dương",
      `Đóng ${behavior.shipsBuilt} chiếc thuyền, vượt biển chiếm đảo nhỏ và ô vàng ` +
        "trước khi đối thủ kịp đặt chân tới.",
    );
  }
  if (score.hasLargestArmy || score.knights >= 4) {
    add(
      (score.hasLargestArmy ? 100 : 68) + score.knights,
      2,
      "⚔️ Chiến thần hiệp sĩ",
      `Tung ra ${score.knights} hiệp sĩ` +
        `${score.hasLargestArmy ? " và giữ danh hiệu Đội quân lớn nhất" : ""}, ` +
        "liên tục đuổi kẻ cướp và gây sức ép lên đối thủ.",
    );
  }
  if (score.cities >= 2) {
    add(
      62 + score.cities * 14,
      3,
      "🏰 Đại gia thành phố",
      `Nâng cấp tới ${score.cities} thành phố, biến mỗi lần xúc xắc thuận lợi ` +
        "thành nguồn tài nguyên dồi dào để bứt tốc về đích.",
    );
  }
  if (behavior.steals >= 2) {
    add(
      58 + behavior.steals * 9,
      4,
      "🦹 Kẻ cướp khét tiếng",
      `Cướp thành công ${behavior.steals} thẻ tài nguyên từ đối thủ, ` +
        "vừa làm giàu cho mình vừa làm chậm bước tiến của họ.",
    );
  }
  if (behavior.devCardsBought >= 4 || score.victoryCards >= 2) {
    add(
      56 + behavior.devCardsBought * 6 + score.victoryCards * 10,
      5,
      "🃏 Pháp sư thẻ bài",
      `Mua ${behavior.devCardsBought} thẻ phát triển` +
        `${score.victoryCards > 0 ? `, trong đó có ${score.victoryCards} thẻ Điểm chiến thắng bí mật` : ""}, ` +
        "để dành những quân bài tẩy quyết định cho thời khắc quan trọng.",
    );
  }
  if (behavior.trades >= 5) {
    add(
      54 + behavior.trades * 5,
      6,
      "🤝 Thương nhân đại tài",
      `Hoàn tất ${behavior.trades} lần giao dịch, luôn biết đổi thứ mình thừa ` +
        "lấy đúng thứ mình thiếu vào đúng thời điểm.",
    );
  }
  if (behavior.harvested >= 35) {
    add(
      50 + Math.min(40, behavior.harvested / 2),
      7,
      "🌾 Chúa tể mùa màng",
      `Thu hoạch tổng cộng ${behavior.harvested} thẻ tài nguyên nhờ chọn vị trí ` +
        "đặt nhà và thành phố quanh những ô số đẹp.",
    );
  }
  if (behavior.settlementsBuilt >= 5 && score.cities === 0) {
    add(
      52 + behavior.settlementsBuilt * 4,
      8,
      "🏠 Người khai phá",
      `Dựng ${behavior.settlementsBuilt} ngôi nhà rải khắp đảo, ` +
        "chiếm lĩnh đất đai bằng tốc độ mở rộng không ngừng.",
    );
  }

  candidates.sort((a, b) => b.weight - a.weight || a.priority - b.priority);
  const best = candidates[0];
  if (best) return { title: best.title, description: best.description };
  return {
    title: "👑 Chúa tể Catan",
    description:
      "Chơi cân bằng ở mọi mặt — xây dựng, giao dịch và canh thời điểm bứt tốc — " +
      `để trở thành người đầu tiên chạm mốc ${input.targetPoints ?? 10} điểm.`,
  };
}

/** Một câu tóm tắt nguồn điểm chính của người thắng. */
export function winnerScoreStory(score: ScoreBreakdown): string {
  const sources: { points: number; label: string }[] = [
    { points: score.settlements, label: `${score.settlements} nhà (${score.settlements} điểm)` },
    { points: score.cities * 2, label: `${score.cities} thành phố (${score.cities * 2} điểm)` },
  ];
  if (score.hasLongestRoad) {
    sources.push({ points: 2, label: "Đường dài nhất (2 điểm)" });
  }
  if (score.hasLargestArmy) {
    sources.push({ points: 2, label: "Đội quân lớn nhất (2 điểm)" });
  }
  if (score.victoryCards > 0) {
    sources.push({
      points: score.victoryCards,
      label: `${score.victoryCards} thẻ Điểm chiến thắng (${score.victoryCards} điểm)`,
    });
  }
  const parts = sources
    .filter((s) => s.points > 0)
    .sort((a, b) => b.points - a.points)
    .map((s) => s.label);
  return `Nguồn điểm chính: ${parts.join(", ")} — tổng ${score.total} điểm.`;
}
