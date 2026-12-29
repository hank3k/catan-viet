import { describe, it, expect, vi } from "vitest";
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { createGame, mulberry32, PlayerConfig } from "./game";
import { aiStep } from "./ai";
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
    expect(code.startsWith("CATAN2.")).toBe(true);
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

  it("mã ngắn gọn và bàn cờ khôi phục giống hệt bản gốc, kể cả cuối ván", () => {
    // Chơi trọn ván bằng máy để có trạng thái cuối ván đầy đủ nhất.
    // Cả 4 ghế đều là máy để aiStep tự xử lý mọi lượt bỏ thẻ khi ra 7.
    const four: PlayerConfig[] = [
      ...configs.map((c) => ({ ...c, isAI: true })),
      { id: "ai-2", name: "Máy Chi", avatar: "meme-3", color: "#d97706", isAI: true },
    ];
    let game = createGame(four, 7);
    // Cố định hạt giống ngẫu nhiên để ván máy luôn kết thúc trong giới hạn bước.
    const randomSpy = vi.spyOn(Math, "random").mockImplementation(mulberry32(2));
    try {
      for (let i = 0; i < 5000 && !game.winnerId; i++) {
        const next = aiStep(game);
        if (next === game) break;
        game = next;
      }
    } finally {
      randomSpy.mockRestore();
    }
    expect(game.winnerId).toBeTruthy();
    const payload: SavePayload = {
      v: 1, mode: "ai", hostId: "human", myId: "human", savedAt: 789, game,
    };
    const code = encodeSave(payload, "khoa-thu-nghiem");
    // Trước đây mã cuối ván dài khoảng 30 nghìn ký tự; nay chỉ quanh 2 nghìn.
    expect(code.length).toBeLessThan(3000);
    const restored = decodeSave(code, "khoa-thu-nghiem");
    expect(restored.game.board).toEqual(game.board);
    expect(restored.game.players).toEqual(game.players);
    expect(restored.game.buildings).toEqual(game.buildings);
    expect(restored.game.roads).toEqual(game.roads);
    // Nhật ký chỉ giữ 30 dòng gần nhất để mã ngắn.
    expect(restored.game.log).toEqual(game.log.slice(-30));
  });

  it("vẫn khôi phục được mã cũ CATAN1.", () => {
    const payload = samplePayload();
    // Dựng mã theo đúng định dạng cũ: JSON nguyên trạng, mã hóa AES-256-GCM.
    const key = createHash("sha256").update("catan-viet-save:khoa-thu-nghiem").digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(payload), "utf8"),
      cipher.final(),
    ]);
    const legacy = "CATAN1." +
      Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
    const restored = decodeSave(legacy, "khoa-thu-nghiem");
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
