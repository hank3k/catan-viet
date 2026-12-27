import { describe, it, expect } from "vitest";
import {
  createGame, createBoard, mulberry32, NUMBER_TOKENS, RESOURCES,
  validSettlementSpots, validRoadSpots, placeSetupSettlement, placeSetupRoad, validSetupRoadSpots,
  rollDice, buildRoad, buildSettlement, buildCity, buyDevCard, playDevCard,
  bankTrade, bankRatio, scoreOf, longestRoadLength, autoDiscard, moveRobber,
  stealFrom, createTradeOffer, respondTrade, endTurn, GameState, PlayerConfig,
  countBuildings, totalCards, setPaused, behaviorStatsOf,
} from "./game";
import { aiStep } from "./ai";

const configs = (n = 4): PlayerConfig[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i}`, name: `Người ${i + 1}`, avatar: "🦊",
    color: ["#e11d48", "#2563eb", "#16a34a", "#d97706"][i], isAI: i > 0,
  }));

function setupDone(seed = 42): GameState {
  let s = createGame(configs(), seed);
  while (s.phase === "setup") {
    const p = s.players[s.currentPlayer];
    if (s.setupPhase === "settlement") {
      s = placeSetupSettlement(s, validSettlementSpots(s, p.id, true)[0]);
    } else {
      s = placeSetupRoad(s, validSetupRoadSpots(s)[0]);
    }
  }
  return s;
}

describe("bàn cờ", () => {
  it("có 19 ô đúng cơ cấu địa hình, số và cảng", () => {
    for (const seed of [1, 7, 42, 99, 12345]) {
      const board = createBoard(mulberry32(seed));
      expect(board.hexes).toHaveLength(19);
      const count = (t: string) => board.hexes.filter((h) => h.terrain === t).length;
      expect(count("wood")).toBe(4);
      expect(count("brick")).toBe(3);
      expect(count("sheep")).toBe(4);
      expect(count("wheat")).toBe(4);
      expect(count("ore")).toBe(3);
      expect(count("desert")).toBe(1);
      const numbers = board.hexes.map((h) => h.number).filter((n) => n !== null);
      expect([...numbers].sort((a, b) => a! - b!)).toEqual(
        [...NUMBER_TOKENS].sort((a, b) => a - b),
      );
      expect(board.hexes.find((h) => h.terrain === "desert")!.number).toBeNull();
      const ports = board.vertices.filter((v) => v.port);
      // 9 cảng, mỗi cảng gồm hai giao điểm ven biển cùng hưởng tỷ lệ
      expect(ports).toHaveLength(18);
      expect(new Set(ports.map((v) => v.port!.id)).size).toBe(9);
      expect(ports.filter((v) => v.port!.type === "any")).toHaveLength(8);
      for (const r of RESOURCES) {
        expect(ports.filter((v) => v.port!.type === r)).toHaveLength(2);
      }
      expect(board.vertices).toHaveLength(54);
      expect(board.edges).toHaveLength(72);
    }
  });

  it("không có hai số 6/8 kề nhau", () => {
    for (let seed = 0; seed < 30; seed++) {
      const board = createBoard(mulberry32(seed));
      for (const a of board.hexes) {
        if (a.number !== 6 && a.number !== 8) continue;
        for (const b of board.hexes) {
          if (b.id <= a.id || (b.number !== 6 && b.number !== 8)) continue;
          const dq = a.q - b.q, dr = a.r - b.r;
          const adjacent = Math.abs(dq) <= 1 && Math.abs(dr) <= 1 && Math.abs(dq + dr) <= 1;
          expect(adjacent).toBe(false);
        }
      }
    }
  });
});

describe("đặt nhà ban đầu và luật khoảng cách", () => {
  it("đặt đủ 2 nhà + 2 đường mỗi người, nhà thứ hai nhận tài nguyên", () => {
    const s = setupDone();
    expect(s.phase).toBe("roll");
    for (const p of s.players) {
      expect(countBuildings(s, p.id, "settlement")).toBe(2);
      expect(totalCards(p)).toBeGreaterThan(0);
    }
    // Không hai nhà nào kề nhau
    const occupied = Object.keys(s.buildings).map(Number);
    for (const vid of occupied) {
      for (const e of s.board.edges) {
        const other = e.v1 === vid ? e.v2 : e.v2 === vid ? e.v1 : null;
        if (other !== null) expect(occupied).not.toContain(other);
      }
    }
  });

  it("từ chối đặt nhà vi phạm luật khoảng cách", () => {
    let s = createGame(configs(), 3);
    const first = validSettlementSpots(s, "p0", true)[10];
    s = placeSetupSettlement(s, first);
    s = placeSetupRoad(s, validSetupRoadSpots(s)[0]);
    const neighbor = s.board.edges.find((e) => e.v1 === first)!.v2;
    expect(() => placeSetupSettlement(s, neighbor)).toThrow();
    expect(() => placeSetupSettlement(s, first)).toThrow();
  });
});

describe("sản xuất và kẻ cướp", () => {
  it("nhà nhận 1, thành phố nhận 2, ô có cướp không sản xuất", () => {
    let s = setupDone(11);
    // Tìm một ô có số và có nhà kề
    const hex = s.board.hexes.find(
      (h) => h.number !== null && h.id !== s.robberHexId &&
        s.board.vertices.some((v) => v.hexIds.includes(h.id) && s.buildings[v.id]),
    )!;
    const before = s.players.map((p) => ({ ...p.resources }));
    const dice: [number, number] = hex.number! <= 6
      ? [1, hex.number! - 1] : [6, hex.number! - 6];
    s = rollDice(s, dice);
    const terrain = hex.terrain as keyof typeof before[0];
    let gained = 0;
    s.players.forEach((p, i) => { gained += p.resources[terrain] - before[i][terrain]; });
    expect(gained).toBeGreaterThan(0);

    // Đặt cướp lên ô đó rồi tung lại: không ai nhận từ ô này
    let s2 = setupDone(11);
    s2 = { ...s2, robberHexId: hex.id };
    const before2 = s2.players.map((p) => totalCards(p));
    // Chỉ kiểm tra khi không có ô nào khác cùng số cho tài nguyên
    const others = s2.board.hexes.filter((h) => h.number === hex.number && h.id !== hex.id);
    s2 = rollDice(s2, dice);
    if (!others.length) {
      expect(s2.players.map((p) => totalCards(p))).toEqual(before2);
    }
  });

  it("ra 7: người trên 7 thẻ bỏ một nửa làm tròn xuống, rồi di chuyển cướp và lấy thẻ", () => {
    let s = setupDone(5);
    s.players[1].resources = { wood: 5, brick: 4, sheep: 0, wheat: 0, ore: 0 }; // 9 thẻ -> bỏ 4
    s.players[2].resources = { wood: 8, brick: 0, sheep: 0, wheat: 0, ore: 0 }; // 8 thẻ -> bỏ 4
    s = rollDice(s, [3, 4]);
    expect(s.phase).toBe("discard");
    expect(s.pendingDiscards["p1"]).toBe(4);
    expect(s.pendingDiscards["p2"]).toBe(4);
    s = autoDiscard(s, "p1");
    expect(totalCards(s.players[1])).toBe(5);
    s = autoDiscard(s, "p2");
    expect(s.phase).toBe("robber");
    const targetHex = s.board.hexes.find(
      (h) => h.id !== s.robberHexId &&
        s.board.vertices.some(
          (v) => v.hexIds.includes(h.id) && s.buildings[v.id]?.playerId === "p1",
        ),
    )!;
    const p0Before = totalCards(s.players[0]);
    const p1Before = totalCards(s.players[1]);
    s = moveRobber(s, targetHex.id);
    expect(s.phase).toBe("steal");
    s = stealFrom(s, "p1", () => 0);
    expect(totalCards(s.players[0])).toBe(p0Before + 1);
    expect(totalCards(s.players[1])).toBe(p1Before - 1);
    expect(s.phase).toBe("main");
    expect(s.lastSteal?.byId).toBe("p0");
    expect(s.lastSteal?.fromId).toBe("p1");
    expect(RESOURCES).toContain(s.lastSteal?.resource);
  });
});

describe("xây dựng và chi phí", () => {
  it("trừ đúng chi phí đường/nhà/thành phố và chặn khi thiếu tài nguyên", () => {
    let s = setupDone(21);
    s = rollDice(s, [1, 1]);
    if (s.phase !== "main") s = { ...s, phase: "main" };
    const p0 = s.players[0];
    p0.resources = { wood: 2, brick: 2, sheep: 1, wheat: 3, ore: 3 };
    // Xây đường nối với mạng lưới hiện có
    const roadSpot = s.board.edges.find(
      (e) => !s.roads[e.id] &&
        [e.v1, e.v2].some((vid) => s.buildings[vid]?.playerId === "p0"),
    )!;
    s = buildRoad(s, roadSpot.id);
    expect(s.players[0].resources.wood).toBe(1);
    expect(s.players[0].resources.brick).toBe(1);
    // Nâng cấp thành phố
    const homeVid = Number(
      Object.entries(s.buildings).find(([, b]) => b.playerId === "p0")![0],
    );
    s = buildCity(s, homeVid);
    expect(s.players[0].resources.wheat).toBe(1);
    expect(s.players[0].resources.ore).toBe(0);
    expect(scoreOf(s, "p0").cities).toBe(1);
    // Thiếu tài nguyên xây nhà -> lỗi
    s.players[0].resources = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    const spot = validSettlementSpots(s, "p0")[0];
    if (spot !== undefined) expect(() => buildSettlement(s, spot)).toThrow();
    expect(() => buildRoad(s, roadSpot.id)).toThrow(); // đã có đường
  });

  it("mua thẻ phát triển trừ đúng chi phí, bộ thẻ đủ 25 lá", () => {
    let s = setupDone(8);
    expect(s.devDeck).toHaveLength(25);
    const count = (t: string) => s.devDeck.filter((c) => c === t).length;
    expect(count("knight")).toBe(14);
    expect(count("victoryPoint")).toBe(5);
    expect(count("roadBuilding")).toBe(2);
    expect(count("yearOfPlenty")).toBe(2);
    expect(count("monopoly")).toBe(2);
    s = rollDice(s, [2, 2]);
    s.players[0].resources = { wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 };
    s = buyDevCard(s);
    expect(s.players[0].devCards).toHaveLength(1);
    expect(totalCards(s.players[0])).toBe(0);
    // Thẻ vừa mua không chơi được trong cùng lượt (trừ điểm chiến thắng)
    const type = s.players[0].devCards[0].type;
    if (type !== "victoryPoint") {
      expect(() => playDevCard(s, type, { resource: "wood", resource2: "brick" })).toThrow();
    }
    // Chơi thẻ (thẻ cũ) ghi lại để popup thông báo cho mọi người
    s.players[0].devCards = [{ type: "monopoly", boughtTurn: 0 }];
    s.players[1].resources.wood = 3;
    const played = playDevCard(s, "monopoly", { resource: "wood" });
    expect(played.lastDevCardPlay).toMatchObject({
      byId: "p0", type: "monopoly", resources: ["wood"],
    });
    expect(played.lastDevCardPlay?.taken).toBeGreaterThanOrEqual(3);
  });
});

describe("giao dịch", () => {
  it("ngân hàng 4:1, cảng 3:1 và 2:1", () => {
    let s = setupDone(13);
    s = rollDice(s, [1, 2]);
    s.players[0].resources = { wood: 8, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    expect(bankRatio(s, "p0", "wood")).toBe(4);
    s = bankTrade(s, "wood", "ore");
    expect(s.players[0].resources.wood).toBe(4);
    expect(s.players[0].resources.ore).toBe(1);
    // Đặt nhà lên cảng 3:1 và cảng gỗ 2:1 (giả lập trực tiếp)
    const anyPort = s.board.vertices.find((v) => v.port?.type === "any")!;
    const woodPort = s.board.vertices.find((v) => v.port?.type === "wood")!;
    s.buildings[anyPort.id] = { playerId: "p0", type: "settlement" };
    expect(bankRatio(s, "p0", "brick")).toBe(3);
    s.buildings[woodPort.id] = { playerId: "p0", type: "settlement" };
    expect(bankRatio(s, "p0", "wood")).toBe(2);
    s = bankTrade(s, "wood", "wheat");
    expect(s.players[0].resources.wood).toBe(2);
    expect(s.players[0].resources.wheat).toBe(1);
  });

  it("giao dịch giữa người chơi: đề xuất, chấp nhận, từ chối", () => {
    let s = setupDone(17);
    s = rollDice(s, [2, 3]);
    s.players[0].resources = { wood: 2, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    s.players[1].resources = { wood: 0, brick: 1, sheep: 0, wheat: 0, ore: 0 };
    s = createTradeOffer(s, "p1", { wood: 1 }, { brick: 1 });
    expect(() => respondTrade(s, "p2", true)).toThrow();
    s = respondTrade(s, "p1", false);
    expect(s.tradeOffer).toBeNull();
    expect(s.lastTradeResult).toMatchObject({ accepted: false, fromId: "p0", toId: "p1" });
    s = createTradeOffer(s, "p1", { wood: 1 }, { brick: 1 });
    s = respondTrade(s, "p1", true);
    expect(s.players[0].resources).toMatchObject({ wood: 1, brick: 1 });
    expect(s.players[1].resources).toMatchObject({ wood: 1, brick: 0 });
    expect(s.lastTradeResult).toMatchObject({ accepted: true, give: { wood: 1 }, get: { brick: 1 } });
  });
});

describe("tính điểm", () => {
  it("đường dài nhất, đội quân lớn nhất và thẻ điểm", () => {
    let s = setupDone(31);
    // Cho p0 một tuyến đường dài 6 cạnh liên tục (dựng trực tiếp)
    // Tìm một đường đi đơn giản dài 6 cạnh bằng DFS
    const findPath = (at: number, usedV: Set<number>, acc: number[]): number[] | null => {
      if (acc.length === 6) return acc;
      for (const e of s.board.edges) {
        if (acc.includes(e.id)) continue;
        const other = e.v1 === at ? e.v2 : e.v2 === at ? e.v1 : null;
        if (other === null || usedV.has(other)) continue;
        const found = findPath(other, new Set([...usedV, other]), [...acc, e.id]);
        if (found) return found;
      }
      return null;
    };
    const path = findPath(s.board.vertices[0].id, new Set([s.board.vertices[0].id]), [])!;
    expect(path).toHaveLength(6);
    s.roads = {};
    s.buildings = {};
    for (const eid of path) s.roads[eid] = "p0";
    expect(longestRoadLength(s, "p0")).toBe(6);
    let score = scoreOf(s, "p0");
    expect(score.hasLongestRoad).toBe(true);
    expect(score.total).toBe(2);
    // Nhà đối thủ chặn giữa tuyến làm ngắn lại
    const midEdge = s.board.edges[path[2]];
    s.buildings[midEdge.v2] = { playerId: "p1", type: "settlement" };
    expect(longestRoadLength(s, "p0")).toBeLessThan(6);
    delete s.buildings[midEdge.v2];
    // Đội quân lớn nhất + thẻ điểm
    s.players[0].knightsPlayed = 3;
    s.players[0].devCards = [{ type: "victoryPoint", boughtTurn: 1 }];
    score = scoreOf(s, "p0");
    expect(score.hasLargestArmy).toBe(true);
    expect(score.total).toBe(2 + 2 + 1);
  });

  it("thắng khi đạt 10 điểm trong lượt của mình", () => {
    let s = setupDone(37);
    s = rollDice(s, [1, 1]);
    // Dựng điểm: 4 thành phố (8) + 1 nhà (1) = 9, nâng cấp nhà cuối -> 10... 
    // đơn giản hơn: 3 thành phố + 2 nhà + thẻ điểm = 9, mua thêm thẻ điểm khó đoán,
    // nên kiểm tra qua nâng cấp thành phố.
    const spots = s.board.vertices.filter((v) => v.hexIds.length === 3).slice(0, 12);
    s.buildings = {};
    let i = 0;
    for (const v of spots) {
      if (i >= 5) break;
      // giữ khoảng cách tối thiểu bằng cách bỏ qua đỉnh kề đã chọn
      const chosen = Object.keys(s.buildings).map(Number);
      const clash = chosen.some((c) =>
        s.board.edges.some(
          (e) => (e.v1 === c && e.v2 === v.id) || (e.v2 === c && e.v1 === v.id),
        ));
      if (clash) continue;
      s.buildings[v.id] = { playerId: "p0", type: i < 3 ? "city" : "settlement" };
      i++;
    }
    s.players[0].devCards = [{ type: "victoryPoint", boughtTurn: 1 }];
    expect(scoreOf(s, "p0").total).toBe(9);
    const homeVid = Number(
      Object.entries(s.buildings).find(([, b]) => b.type === "settlement")![0],
    );
    s.players[0].resources = { wood: 0, brick: 0, sheep: 0, wheat: 2, ore: 3 };
    s = buildCity(s, homeVid);
    expect(s.phase).toBe("gameover");
    expect(s.winnerId).toBe("p0");
  });
});

describe("AI", () => {
  it("4 AI chơi trọn ván tới khi có người thắng, không kẹt", () => {
    const aiConfigs = configs().map((c) => ({ ...c, isAI: true, difficulty: "hard" as const }));
    let s = createGame(aiConfigs, 2024);
    let steps = 0;
    while (s.phase !== "gameover" && steps < 4000) {
      s = aiStep(s);
      steps++;
    }
    expect(s.phase).toBe("gameover");
    expect(s.winnerId).not.toBeNull();
    expect(scoreOf(s, s.winnerId!).total).toBeGreaterThanOrEqual(10);
  }, 30000);

  it("AI ở mọi độ khó đều chơi trọn ván không kẹt (nhiều hạt giống)", () => {
    for (const [seed, difficulty] of [
      [1, "easy"], [2, "medium"], [3, "hard"], [4, "easy"], [5, "medium"],
    ] as const) {
      const aiConfigs = configs(3).map((c) => ({ ...c, isAI: true, difficulty }));
      let s = createGame(aiConfigs, seed);
      let steps = 0;
      while (s.phase !== "gameover" && steps < 6000) {
        s = aiStep(s);
        steps++;
      }
      expect(s.phase, `seed ${seed} ${difficulty}`).toBe("gameover");
    }
  }, 60000);

  it("kết thúc lượt chuyển người chơi và đặt lại trạng thái", () => {
    let s = setupDone(41);
    s = rollDice(s, [2, 2]);
    s = endTurn(s);
    expect(s.currentPlayer).toBe(1);
    expect(s.phase).toBe("roll");
    expect(s.dice).toBeNull();
  });
});

describe("rà soát luật chuẩn", () => {
  it("thẻ Xây dựng đường chơi được trước khi tung xúc xắc và đặt đường miễn phí ngay", () => {
    let s = setupDone(7);
    expect(s.phase).toBe("roll");
    s.players[0].devCards.push({ type: "roadBuilding", boughtTurn: 0 });
    s = playDevCard(s, "roadBuilding");
    expect(s.freeRoads).toBe(2);
    const spots = validRoadSpots(s, "p0");
    s = buildRoad(s, spots[0]);
    expect(s.freeRoads).toBe(1);
    expect(s.phase).toBe("roll");
  });

  it("không đổi một loại tài nguyên lấy chính loại đó", () => {
    let s = setupDone(11);
    s = rollDice(s, [2, 3]);
    s.players[0].resources.wood = 2;
    expect(() => createTradeOffer(s, "p1", { wood: 1 }, { wood: 1 })).toThrow();
  });

  it("ngân hàng hết thẻ thì thu hoạch loại đó không được trả", () => {
    let s = setupDone(13);
    for (const p of s.players) p.resources = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    const hex = s.board.hexes.find(
      (h) => h.terrain !== "desert" && h.number !== null && h.id !== s.robberHexId &&
        s.board.vertices.some((v) => v.hexIds.includes(h.id) && s.buildings[v.id]?.playerId === "p0"),
    );
    expect(hex).toBeTruthy();
    const resource = hex!.terrain as Exclude<typeof hex.terrain, "desert">;
    s.players[2].resources[resource] = 19; // ngân hàng hết loại này
    const sum = hex!.number!;
    const d1 = Math.min(6, sum - 1);
    s = rollDice(s, [d1, sum - d1]);
    expect(s.players[0].resources[resource]).toBe(0);
  });
});

describe("tạm dừng ván", () => {
  it("setPaused bật/tắt trạng thái và ghi nhật ký, không sửa ván gốc", () => {
    const s = setupDone(5);
    const paused = setPaused(s, true, "Người 1");
    expect(paused.paused).toBe(true);
    expect(paused.pausedByName).toBe("Người 1");
    expect(s.paused).toBeUndefined();
    const resumed = setPaused(paused, false, "Người 1");
    expect(resumed.paused).toBe(false);
    expect(resumed.pausedByName).toBeUndefined();
    expect(resumed.phase).toBe(s.phase);
    expect(resumed.currentPlayer).toBe(s.currentPlayer);
  });
});

describe("bộ đếm hành vi cuối ván", () => {
  it("đếm xây dựng, thu hoạch, giao dịch, mua thẻ và cướp thẻ", () => {
    let s = setupDone(23);
    expect(behaviorStatsOf(s, "p0")).toMatchObject({
      settlementsBuilt: 2,
      roadsBuilt: 2,
    });
    expect(behaviorStatsOf(s, "p0").harvested).toBeGreaterThan(0);

    s = rollDice(s, [2, 3]);
    s.players[0].resources = { wood: 8, brick: 0, sheep: 1, wheat: 1, ore: 1 };
    s = bankTrade(s, "wood", "brick");
    s = buyDevCard(s);
    expect(behaviorStatsOf(s, "p0").trades).toBe(1);
    expect(behaviorStatsOf(s, "p0").devCardsBought).toBe(1);

    // Ván cũ thiếu bộ đếm vẫn đọc được và tự khởi tạo khi có hành động mới.
    const old = { ...s, behaviorStats: undefined };
    expect(behaviorStatsOf(old, "p0").trades).toBe(0);
    const revived = bankTrade(
      { ...old, players: old.players.map((p, i) => i === 0
        ? { ...p, resources: { wood: 4, brick: 0, sheep: 0, wheat: 0, ore: 0 } }
        : p) },
      "wood",
      "ore",
    );
    expect(behaviorStatsOf(revived, "p0").trades).toBe(1);
  });
});
