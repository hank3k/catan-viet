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

  it("từ chối mã hỏng, mã sai khóa và mã không đúng định dạng", () => {
    const code = encodeSave(samplePayload(), "khoa-thu-nghiem");
    expect(() => decodeSave("xin-chao", "khoa-thu-nghiem")).toThrow();
    expect(() => decodeSave(code, "khoa-khac")).toThrow();
    const tampered = code.slice(0, -4) + "AAAA";
    expect(() => decodeSave(tampered, "khoa-thu-nghiem")).toThrow();
    expect(() => decodeSave("CATAN1.abc", "khoa-thu-nghiem")).toThrow();
  });
});
