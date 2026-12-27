import { describe, it, expect } from "vitest";
import { createGame, PlayerConfig } from "./game";
import { encodeSave, decodeSave, SavePayload } from "./saveCode";

const configs: PlayerConfig[] = [
  { id: "human", name: "Huỳnh", avatar: "meme-0", color: "#e11d48", isAI: false },
  { id: "ai-0", name: "Máy An", avatar: "meme-1", color: "#2563eb", isAI: true },
  { id: "ai-1", name: "Máy Bình", avatar: "meme-2", color: "#16a34a", isAI: true },
];

function samplePayload(): SavePayload {
  const game = createGame(configs, 42);
  game.players[0].resources.wood = 3;
  return { v: 1, mode: "ai", hostId: "human", myId: "human", savedAt: 123, game };
}

describe("mã lưu ván", () => {
  it("mã hóa rồi giải mã giữ nguyên trạng thái ván", () => {
    const payload = samplePayload();
    const code = encodeSave(payload, "khoa-thu-nghiem");
    expect(code.startsWith("CATAN1.")).toBe(true);
    // Mã đã mã hóa thật: không đọc thấy tên/tài nguyên dạng rõ.
    expect(code).not.toContain("Huỳnh");
    const restored = decodeSave(code, "khoa-thu-nghiem");
    expect(restored.mode).toBe("ai");
    expect(restored.game.players[0].resources.wood).toBe(3);
    expect(restored.game.board.hexes).toHaveLength(19);
  });

  it("lưu và khôi phục được ván mở rộng 6 người", () => {
    const six: PlayerConfig[] = [
      ...configs,
      { id: "ai-2", name: "Máy Chi", avatar: "meme-3", color: "#d97706", isAI: true },
      { id: "ai-3", name: "Máy Dũng", avatar: "meme-4", color: "#9333ea", isAI: true },
      { id: "ai-4", name: "Máy Hà", avatar: "meme-5", color: "#0f766e", isAI: true },
    ];
    const game = createGame(six, 42, "expansion");
    const payload: SavePayload = {
      v: 1, mode: "ai", hostId: "human", myId: "human", savedAt: 456, game,
    };
    const restored = decodeSave(encodeSave(payload, "khoa-thu-nghiem"), "khoa-thu-nghiem");
    expect(restored.game.mapMode).toBe("expansion");
    expect(restored.game.players).toHaveLength(6);
    expect(restored.game.board.hexes).toHaveLength(71);
  });

  it("từ chối mã hỏng, mã sai khóa và mã không đúng định dạng", () => {
    const code = encodeSave(samplePayload(), "khoa-thu-nghiem");
    expect(() => decodeSave("xin-chao", "khoa-thu-nghiem")).toThrow();
    expect(() => decodeSave(code, "khoa-khac")).toThrow();
    const tampered = code.slice(0, -4) + "AAAA";
    expect(() => decodeSave(tampered, "khoa-thu-nghiem")).toThrow();
    expect(() => decodeSave("CATAN1.abc", "khoa-thu-nghiem")).toThrow();
  });
});
