import { describe, it, expect } from "vitest";
import { BOT_NAME_POOL, randomBotNames } from "./botNames";
import { mulberry32 } from "./game";

describe("tên người chơi máy ngẫu nhiên", () => {
  it("bể tên đủ lớn để mỗi ván gặp một nhóm máy khác nhau", () => {
    expect(BOT_NAME_POOL.length).toBeGreaterThanOrEqual(40);
    expect(new Set(BOT_NAME_POOL).size).toBe(BOT_NAME_POOL.length);
  });

  it("bốc đủ số tên, không trùng nhau và không trùng tên đã dùng", () => {
    const names = randomBotNames(5, ["Huỳnh", "Minh"], mulberry32(42));
    expect(names).toHaveLength(5);
    expect(new Set(names).size).toBe(5);
    expect(names).not.toContain("Minh");
  });

  it("các ván khác nhau cho ra nhóm tên khác nhau, không cố định An/Bình", () => {
    const groups = new Set(
      Array.from({ length: 20 }, (_, seed) =>
        randomBotNames(3, [], mulberry32(seed + 1)).join("|")),
    );
    expect(groups.size).toBeGreaterThan(10);
  });
});
