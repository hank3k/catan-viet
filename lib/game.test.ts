import { describe, it, expect } from "vitest";
import {
  createGame, createBoard, createExpansionBoard, mulberry32, NUMBER_TOKENS,
  EXPANSION_NUMBER_TOKENS, RESOURCES,
  validSettlementSpots, validRoadSpots, validShipSpots, canBuildRoadAt, canBuildShipAt,
  placeSetupSettlement, placeSetupRoad, validSetupRoadSpots,
  rollDice, rollForOrder, buildRoad, buildShip, buildSettlement, buildCity, buyDevCard, playDevCard,
  bankTrade, bankRatio, bankStock, scoreOf, longestRoadLength, autoDiscard, moveRobber,
  stealFrom, createTradeOffer, respondTrade, endTurn, GameState, PlayerConfig,
  countBuildings, countShips, totalCards, setPaused, behaviorStatsOf,
  chooseGoldResource, mapModeOf, targetPointsOf, vertexTouchesMainIsland,
  edgeTouchesSea, edgeTouchesLand,
} from "./game";
import { aiStep } from "./ai";

const configs = (n = 4): PlayerConfig[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i}`, name: `Người ${i + 1}`, avatar: "🦊",
    color: ["#e11d48", "#2563eb", "#16a34a", "#d97706", "#9333ea", "#0f766e"][i], isAI: i > 0,
  }));

/** Tung quyết định lượt với người thắng định trước (mặc định p0 cao nhất). */
function resolveRollOff(s: GameState, winnerId = "p0"): GameState {
  // Điểm phân biệt rõ để không hòa: người thắng 12, còn lại 10, 8, 6, 4, 3.
  const others: [number, number][] = [[5, 5], [4, 4], [3, 3], [2, 2], [1, 2]];
  let next = 0;
  const diceById = new Map(s.players.map((pl) => [
    pl.id, pl.id === winnerId ? [6, 6] as [number, number] : others[next++],
  ]));
  while (s.phase === "rolloff") {
    const roller = s.players[s.currentPlayer];
    s = rollForOrder(s, diceById.get(roller.id));
  }
  return s;
}

function setupDone(seed = 42): GameState {
  let s = resolveRollOff(createGame(configs(), seed));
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
    let s = resolveRollOff(createGame(configs(), 3));
    const first = validSettlementSpots(s, "p0", true)[10];
    s = placeSetupSettlement(s, first);
    s = placeSetupRoad(s, validSetupRoadSpots(s)[0]);
    const neighbor = s.board.edges.find((e) => e.v1 === first)!.v2;
    expect(() => placeSetupSettlement(s, neighbor)).toThrow();
    expect(() => placeSetupSettlement(s, first)).toThrow();
  });
});

describe("tung xúc xắc quyết định lượt", () => {
  it("thứ tự đặt nhà theo điểm tung giảm dần, vòng hai ngược lại", () => {
    let s = createGame(configs(), 9);
    expect(s.phase).toBe("rolloff");
    // p2 tung cao nhất (11), còn lại thấp hơn.
    const diceById: Record<string, [number, number]> = {
      p0: [2, 3], p1: [4, 4], p2: [5, 6], p3: [1, 2],
    };
    while (s.phase === "rolloff") {
      s = rollForOrder(s, diceById[s.players[s.currentPlayer].id]);
    }
    expect(s.phase).toBe("setup");
    expect(s.rollOff?.winnerId).toBe("p2");
    expect(s.players[s.currentPlayer].id).toBe("p2");
    // Điểm: p2=11, p1=8, p0=5, p3=3 → vòng 1 xếp giảm dần, vòng 2 ngược lại.
    expect(s.setupOrder.map((i) => s.players[i].id))
      .toEqual(["p2", "p1", "p0", "p3", "p3", "p0", "p1", "p2"]);
    // Đặt nhà xong, người thắng tung (p2) tung đầu ván chính, không phải ghế đầu.
    while (s.phase === "setup") {
      const p = s.players[s.currentPlayer];
      s = s.setupPhase === "settlement"
        ? placeSetupSettlement(s, validSettlementSpots(s, p.id, true)[0])
        : placeSetupRoad(s, validSetupRoadSpots(s)[0]);
    }
    expect(s.phase).toBe("roll");
    expect(s.players[s.currentPlayer].id).toBe("p2");
  });

  it("hòa cao nhất thì chỉ những người hòa tung lại, người điểm thấp vẫn xếp sau", () => {
    let s = createGame(configs(), 9);
    const round1: Record<string, [number, number]> = {
      p0: [5, 5], p1: [2, 2], p2: [6, 4], p3: [3, 3],
    };
    while (s.phase === "rolloff" && s.rollOff?.round === 1) {
      s = rollForOrder(s, round1[s.players[s.currentPlayer].id]);
    }
    expect(s.phase).toBe("rolloff");
    expect(s.rollOff?.round).toBe(2);
    expect(s.rollOff?.contenders).toEqual(["p0", "p2"]);
    // Vòng 2: p0 thắng 9 so với 7 của p2.
    s = rollForOrder(s, [4, 5]);
    s = rollForOrder(s, [3, 4]);
    expect(s.phase).toBe("setup");
    expect(s.rollOff?.winnerId).toBe("p0");
    expect(s.players[s.currentPlayer].id).toBe("p0");
    expect(s.rollOff?.history).toHaveLength(2);
  });

  it("tung 8 đặt trước 7, 7 đặt trước 3, không theo vòng ghế", () => {
    let s = createGame(configs().slice(0, 3), 9);
    // Ghế p0=3, p1=8, p2=7: thứ tự phải là p1 → p2 → p0.
    const diceById: Record<string, [number, number]> = {
      p0: [1, 2], p1: [5, 3], p2: [5, 2],
    };
    while (s.phase === "rolloff") {
      s = rollForOrder(s, diceById[s.players[s.currentPlayer].id]);
    }
    expect(s.setupOrder.map((i) => s.players[i].id))
      .toEqual(["p1", "p2", "p0", "p0", "p2", "p1"]);
  });

  it("hòa điểm ở giữa thì chỉ nhóm hòa tung lại phân thứ tự", () => {
    let s = createGame(configs(), 9);
    // p0=9, p1=7, p2=7, p3=4: p1/p2 hòa nhau ở vị trí 2-3.
    const round1: Record<string, [number, number]> = {
      p0: [5, 4], p1: [4, 3], p2: [6, 1], p3: [2, 2],
    };
    while (s.phase === "rolloff" && s.rollOff?.round === 1) {
      s = rollForOrder(s, round1[s.players[s.currentPlayer].id]);
    }
    expect(s.phase).toBe("rolloff");
    expect(s.rollOff?.contenders).toEqual(["p1", "p2"]);
    // Tung lại p1=5, p2=11: vẫn chỉ phân thứ tự 2-3, không vượt p0.
    s = rollForOrder(s, [3, 2]);
    s = rollForOrder(s, [6, 5]);
    expect(s.phase).toBe("setup");
    expect(s.setupOrder.map((i) => s.players[i].id))
      .toEqual(["p0", "p2", "p1", "p3", "p3", "p1", "p2", "p0"]);
  });

  it("không tung quyết định lượt được ngoài giai đoạn đầu ván", () => {
    const s = setupDone(9);
    expect(() => rollForOrder(s)).toThrow();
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

  it("ghi lại thu hoạch lần tung gần nhất để hiện thẻ tài nguyên sau xúc xắc", () => {
    let s = setupDone(11);
    const hex = s.board.hexes.find(
      (h) => h.number !== null && h.id !== s.robberHexId &&
        s.board.vertices.some((v) => v.hexIds.includes(h.id) && s.buildings[v.id]),
    )!;
    const before = s.players.map((p) => ({ ...p.resources }));
    const dice: [number, number] = hex.number! <= 6
      ? [1, hex.number! - 1] : [6, hex.number! - 6];
    s = rollDice(s, dice);
    expect(s.lastProduction?.sum).toBe(hex.number);
    expect(s.lastProduction?.id).toBe(s.diceRollId);
    // gains khớp đúng chênh lệch tài nguyên thật của từng người
    s.players.forEach((p, i) => {
      for (const r of RESOURCES) {
        expect(s.lastProduction?.gains[p.id]?.[r] ?? 0)
          .toBe(p.resources[r] - before[i][r]);
      }
    });
    expect(s.lastProduction?.sources.length).toBeGreaterThan(0);
    expect(s.lastProduction?.sources.every((src) => src.number === hex.number)).toBe(true);

    // Ra 7 thì không ai nhận gì và bản ghi thu hoạch trống.
    let s7 = setupDone(11);
    s7 = rollDice(s7, [3, 4]);
    expect(s7.lastProduction?.sum).toBe(7);
    expect(s7.lastProduction?.gains).toEqual({});
    expect(s7.lastProduction?.sources).toEqual([]);
  });

  it("kẻ cướp bắt buộc dời sang ô khác theo luật gốc, sa mạc là ô hợp lệ", () => {
    let s = setupDone(5);
    s = rollDice(s, [3, 4]);
    if (s.phase === "discard") {
      for (const pid of Object.keys(s.pendingDiscards)) s = autoDiscard(s, pid);
    }
    expect(s.phase).toBe("robber");
    // Giữ nguyên chỗ cũ bị chặn.
    expect(() => moveRobber(s, s.robberHexId)).toThrow("sang ô khác");
    // Dời về sa mạc (né chặn/cướp ai) thì hợp lệ.
    const desert = s.board.hexes.find((h) => h.terrain === "desert")!;
    const elsewhere = s.board.hexes.find(
      (h) => h.terrain !== "desert" && h.terrain !== "sea",
    )!;
    const moved = moveRobber({ ...s, robberHexId: elsewhere.id }, desert.id);
    expect(moved.robberHexId).toBe(desert.id);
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
      (h) => h.terrain !== "desert" && h.terrain !== "sea" && h.terrain !== "gold" &&
        h.number !== null && h.id !== s.robberHexId &&
        s.board.vertices.some((v) => v.hexIds.includes(h.id) && s.buildings[v.id]?.playerId === "p0"),
    );
    expect(hex).toBeTruthy();
    const resource = hex!.terrain as (typeof RESOURCES)[number];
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

describe("bản mở rộng: bản đồ lớn + biển/đảo/thuyền", () => {
  function expansionSetupDone(seed = 42, players = 6): GameState {
    let s = resolveRollOff(createGame(configs(players), seed, "expansion"));
    while (s.phase === "setup") {
      const p = s.players[s.currentPlayer];
      if (s.setupPhase === "settlement") {
        const spots = validSettlementSpots(s, p.id, true);
        // Đặt nhà ban đầu chỉ trên đảo chính.
        expect(spots.every((vid) => vertexTouchesMainIsland(s, vid))).toBe(true);
        s = placeSetupSettlement(s, spots[0]);
      } else {
        s = placeSetupRoad(s, validSetupRoadSpots(s)[0]);
      }
    }
    return s;
  }

  it("sinh bản đồ mở rộng: đảo chính 30 ô, 2 đảo nhỏ có ô vàng, vòng biển, 11 cảng", () => {
    for (const seed of [1, 7, 42, 99]) {
      const board = createExpansionBoard(mulberry32(seed));
      const byRegion = (region: string) => board.hexes.filter((h) => h.region === region);
      expect(byRegion("main")).toHaveLength(30);
      expect(byRegion("island")).toHaveLength(6);
      expect(byRegion("sea")).toHaveLength(35);
      expect(board.hexes).toHaveLength(71);

      const mainCount = (terrain: string) =>
        byRegion("main").filter((h) => h.terrain === terrain).length;
      expect(mainCount("wood")).toBe(6);
      expect(mainCount("brick")).toBe(5);
      expect(mainCount("sheep")).toBe(6);
      expect(mainCount("wheat")).toBe(6);
      expect(mainCount("ore")).toBe(5);
      expect(mainCount("desert")).toBe(2);
      const mainNumbers = byRegion("main")
        .map((h) => h.number).filter((n) => n !== null);
      expect([...mainNumbers].sort((a, b) => a! - b!)).toEqual(
        [...EXPANSION_NUMBER_TOKENS].sort((a, b) => a - b),
      );

      const gold = board.hexes.filter((h) => h.terrain === "gold");
      expect(gold).toHaveLength(2);
      expect(gold.map((h) => h.number).sort()).toEqual([6, 8]);
      expect(gold.every((h) => h.region === "island")).toBe(true);
      const islandLand = byRegion("island").filter((h) => h.terrain !== "gold");
      expect(islandLand).toHaveLength(4);
      expect(islandLand.map((h) => h.number).sort((a, b) => a! - b!)).toEqual([4, 5, 9, 10]);
      expect(byRegion("sea").every((h) => h.number === null)).toBe(true);

      // Không có hai số 6/8 kề nhau trên toàn bản đồ (kể cả ô vàng).
      for (const a of board.hexes) {
        if (a.number !== 6 && a.number !== 8) continue;
        for (const b of board.hexes) {
          if (b.id <= a.id || (b.number !== 6 && b.number !== 8)) continue;
          const dq = a.q - b.q, dr = a.r - b.r;
          const adjacent = Math.abs(dq) <= 1 && Math.abs(dr) <= 1 && Math.abs(dq + dr) <= 1;
          expect(adjacent).toBe(false);
        }
      }

      const ports = board.vertices.filter((v) => v.port);
      expect(new Set(ports.map((v) => v.port!.id)).size).toBe(11);
      expect(ports).toHaveLength(22);
      expect(ports.filter((v) => v.port!.type === "any")).toHaveLength(10);
      expect(ports.filter((v) => v.port!.type === "sheep")).toHaveLength(4);
    }
  });

  it("người chơi chủ động chọn chế độ: tiêu chuẩn 3–4 người/10 điểm, mở rộng 3–6 người/12 điểm", () => {
    expect(() => createGame(configs(5), 1)).toThrow();
    expect(() => createGame(configs(6), 1, "standard")).toThrow();
    const standard = createGame(configs(4), 1);
    expect(mapModeOf(standard)).toBe("standard");
    expect(targetPointsOf(standard)).toBe(10);
    expect(standard.devDeck).toHaveLength(25);
    expect(bankStock(standard, "wood")).toBe(19);

    const expansion = createGame(configs(6), 1, "expansion");
    expect(mapModeOf(expansion)).toBe("expansion");
    expect(targetPointsOf(expansion)).toBe(12);
    expect(expansion.devDeck).toHaveLength(35);
    expect(expansion.devDeck.filter((c) => c === "knight")).toHaveLength(20);
    expect(expansion.devDeck.filter((c) => c === "victoryPoint")).toHaveLength(6);
    expect(bankStock(expansion, "wood")).toBe(24);
    expect(createGame(configs(3), 1, "expansion").players).toHaveLength(3);
  });

  it("thuyền: vị trí ven biển/biển, chi phí, không nối trực tiếp với đường tại giao điểm trống", () => {
    let s = expansionSetupDone(17, 4);
    s = { ...s, phase: "main", buildings: {}, roads: {}, ships: {} };
    // Tìm nhà ven biển có cạnh thuyền dẫn tới giao điểm trống,
    // từ đó có cạnh đất để kiểm tra luật không nối trực tiếp đường-thuyền.
    let found: { home: number; shipEdge: number; farVertex: number; roadEdge: number } | null = null;
    for (const v of s.board.vertices) {
      if (!vertexTouchesMainIsland(s, v.id)) continue;
      const trial: GameState = {
        ...s, buildings: { [v.id]: { playerId: "p0", type: "settlement" } },
      };
      for (const shipEdge of validShipSpots(trial, "p0")) {
        const e = s.board.edges[shipEdge];
        const farVertex = e.v1 === v.id ? e.v2 : e.v1;
        if (farVertex === v.id) continue;
        const roadEdge = s.board.edges.find((candidate) =>
          candidate.id !== shipEdge &&
          (candidate.v1 === farVertex || candidate.v2 === farVertex) &&
          edgeTouchesLand(s, candidate.id),
        );
        if (roadEdge) {
          found = { home: v.id, shipEdge, farVertex, roadEdge: roadEdge.id };
          break;
        }
      }
      if (found) break;
    }
    expect(found).not.toBeNull();
    s.buildings[found!.home] = { playerId: "p0", type: "settlement" };
    s.players[0].resources = { wood: 2, brick: 1, sheep: 2, wheat: 0, ore: 0 };

    // Cạnh ven biển đặt được cả thuyền lẫn đường; cạnh biển thuần không đặt đường.
    expect(canBuildShipAt(s, "p0", found!.shipEdge)).toBe(true);
    const pureSeaEdge = s.board.edges.find(
      (e) => edgeTouchesSea(s, e.id) && !edgeTouchesLand(s, e.id),
    )!;
    expect(canBuildRoadAt(s, "p0", pureSeaEdge.id)).toBe(false);

    s = buildShip(s, found!.shipEdge);
    expect(countShips(s, "p0")).toBe(1);
    expect(s.players[0].resources).toMatchObject({ wood: 1, sheep: 1 });
    expect(behaviorStatsOf(s, "p0").shipsBuilt).toBe(1);
    // Đầu thuyền ở giao điểm trống không nối trực tiếp sang đường.
    expect(canBuildRoadAt(s, "p0", found!.roadEdge)).toBe(false);
    expect(() => buildRoad(s, found!.roadEdge)).toThrow();
  });

  it("nhà mới nối qua thuyền và tuyến dài nhất tính cả thuyền, chuyển tiếp qua nhà của mình", () => {
    let s = expansionSetupDone(23, 4);
    s = { ...s, phase: "main", buildings: {}, roads: {}, ships: {} };
    // Tìm chuỗi thuyền 2 cạnh từ một nhà ven biển tới đỉnh đặt nhà hợp lệ.
    let plan: { home: number; ships: [number, number]; target: number } | null = null;
    for (const v of s.board.vertices) {
      if (!vertexTouchesMainIsland(s, v.id)) continue;
      const trial: GameState = {
        ...s, buildings: { [v.id]: { playerId: "p0", type: "settlement" } },
      };
      for (const first of validShipSpots(trial, "p0")) {
        const e1 = s.board.edges[first];
        const mid = e1.v1 === v.id ? e1.v2 : e1.v1;
        const withShip: GameState = { ...trial, ships: { [first]: "p0" } };
        for (const second of validShipSpots(withShip, "p0")) {
          const e2 = s.board.edges[second];
          const target = e2.v1 === mid ? e2.v2 : e2.v1;
          const withShips: GameState = { ...withShip, ships: { [first]: "p0", [second]: "p0" } };
          if (validSettlementSpots(withShips, "p0").includes(target)) {
            plan = { home: v.id, ships: [first, second], target };
            break;
          }
        }
        if (plan) break;
      }
      if (plan) break;
    }
    expect(plan).not.toBeNull();
    s.buildings[plan!.home] = { playerId: "p0", type: "settlement" };
    s.players[0].resources = { wood: 3, brick: 1, sheep: 3, wheat: 1, ore: 0 };
    s = buildShip(s, plan!.ships[0]);
    s = buildShip(s, plan!.ships[1]);
    expect(validSettlementSpots(s, "p0")).toContain(plan!.target);
    s = buildSettlement(s, plan!.target);
    expect(s.buildings[plan!.target]?.playerId).toBe("p0");

    // Tuyến dài nhất: 2 đường + 2 thuyền chỉ nối thành 4 khi có nhà của mình ở giữa.
    const route = { ...s, buildings: {}, roads: {}, ships: {} } as GameState;
    let junction: { vertex: number; roads: [number, number]; ships: [number, number] } | null = null;
    for (const v of route.board.vertices) {
      const landEdges = route.board.edges.filter(
        (e) => (e.v1 === v.id || e.v2 === v.id) && edgeTouchesLand(route, e.id),
      );
      const seaEdges = route.board.edges.filter(
        (e) => (e.v1 === v.id || e.v2 === v.id) && edgeTouchesSea(route, e.id),
      );
      if (landEdges.length >= 2 && seaEdges.length >= 2) {
        junction = {
          vertex: v.id,
          roads: [landEdges[0].id, landEdges[1].id],
          ships: [seaEdges[0].id, seaEdges[1].id],
        };
        break;
      }
    }
    expect(junction).not.toBeNull();
    // Dùng các cạnh phân biệt cho hai loại tuyến (cạnh ven biển không dùng hai lần).
    const used = new Set<number>();
    const pick = (ids: number[]) => ids.filter((id) => !used.has(id) && used.add(id));
    const roadIds = pick(junction!.roads);
    const shipIds = pick(junction!.ships);
    if (roadIds.length === 2 && shipIds.length === 2) {
      for (const id of roadIds) route.roads[id] = "p0";
      route.ships = Object.fromEntries(shipIds.map((id) => [id, "p0"]));
      expect(longestRoadLength(route, "p0")).toBe(2);
      route.buildings[junction!.vertex] = { playerId: "p0", type: "settlement" };
      expect(longestRoadLength(route, "p0")).toBe(4);
    }
  });

  it("ô vàng: nhà chọn 1 tài nguyên, thành phố chọn 2, kiểm tra tồn kho ngân hàng", () => {
    let s = expansionSetupDone(29, 4);
    const gold6 = s.board.hexes.find((h) => h.terrain === "gold" && h.number === 6)!;
    const gold8 = s.board.hexes.find((h) => h.terrain === "gold" && h.number === 8)!;
    const vertexAt = (hexId: number) =>
      s.board.vertices.find((v) => v.hexIds.includes(hexId))!.id;

    s = {
      ...s, phase: "roll", currentPlayer: 0, buildings: {}, roads: {}, ships: {},
      pendingGold: {},
    };
    s.buildings[vertexAt(gold6.id)] = { playerId: "p0", type: "settlement" };
    s = rollDice(s, [3, 3]);
    expect(s.phase).toBe("gold");
    expect(s.pendingGold?.["p0"]).toBe(1);
    const oreBefore = s.players[0].resources.ore;
    s = chooseGoldResource(s, "p0", "ore");
    expect(s.players[0].resources.ore).toBe(oreBefore + 1);
    expect(s.phase).toBe("main");

    // Thành phố kề ô vàng số 8 được chọn 2 lần.
    s = { ...s, phase: "roll", buildings: {}, pendingGold: {} };
    s.buildings[vertexAt(gold8.id)] = { playerId: "p1", type: "city" };
    s = rollDice(s, [4, 4]);
    expect(s.phase).toBe("gold");
    expect(s.pendingGold?.["p1"]).toBe(2);
    // Ngân hàng hết Quặng (24 thẻ đã có người cầm) thì không chọn được Quặng.
    s.players[2].resources.ore = 24;
    expect(bankStock(s, "ore")).toBe(0);
    expect(() => chooseGoldResource(s, "p1", "ore")).toThrow();
    s = chooseGoldResource(s, "p1", "wood");
    expect(s.phase).toBe("gold");
    s = chooseGoldResource(s, "p1", "wheat");
    expect(s.phase).toBe("main");
    expect(s.pendingGold).toEqual({});

    // Kẻ cướp không xuống biển.
    const sea = s.board.hexes.find((h) => h.terrain === "sea")!;
    const robberState: GameState = { ...s, phase: "robber" };
    expect(() => moveRobber(robberState, sea.id)).toThrow();
  });

  it("ván cũ không có trường mới vẫn chơi được như bản tiêu chuẩn", () => {
    const s = setupDone(31);
    const old: GameState = { ...s };
    delete old.mapMode;
    delete old.targetPoints;
    delete old.ships;
    delete old.pendingGold;
    expect(mapModeOf(old)).toBe("standard");
    expect(targetPointsOf(old)).toBe(10);
    expect(validShipSpots(old, "p0")).toEqual([]);
    expect(countShips(old, "p0")).toBe(0);
    expect(bankStock(old, "wood")).toBeLessThanOrEqual(19);
    const mainOld: GameState = { ...old, phase: "main" };
    expect(() => buildShip(mainOld, 0)).toThrow();
    expect(longestRoadLength(old, "p0")).toBeGreaterThan(0);
  });

  it("AI biết đóng thuyền ra đảo khi hết chỗ đặt nhà trên đảo chính", () => {
    let s = expansionSetupDone(37, 4);
    s = { ...s, phase: "main", currentPlayer: 0, buildings: {}, roads: {}, ships: {} };
    s.players[0].isAI = true;
    // Nhà ven biển phía đông, gần đảo nhỏ có ô vàng số 6.
    const gold = s.board.hexes.find((h) => h.terrain === "gold" && h.number === 6)!;
    const coastal = s.board.vertices
      .filter((v) => vertexTouchesMainIsland(s, v.id))
      .sort((a, b) =>
        Math.hypot(a.x - gold.x, a.y - gold.y) - Math.hypot(b.x - gold.x, b.y - gold.y))[0];
    s.buildings[coastal.id] = { playerId: "p0", type: "settlement" };
    s.players[0].resources = { wood: 1, brick: 0, sheep: 1, wheat: 0, ore: 0 };
    s.players[0].devCards = [];
    const next = aiStep(s);
    expect(countShips(next, "p0")).toBe(1);
  });

  it("6 AI chơi trọn ván mở rộng tới khi có người thắng 12 điểm, không kẹt", () => {
    const aiConfigs = configs(6).map((c) => ({ ...c, isAI: true, difficulty: "hard" as const }));
    let s = createGame(aiConfigs, 2026, "expansion");
    let steps = 0;
    while (s.phase !== "gameover" && steps < 15000) {
      s = aiStep(s);
      steps++;
    }
    expect(s.phase).toBe("gameover");
    expect(s.winnerId).not.toBeNull();
    expect(scoreOf(s, s.winnerId!).total).toBeGreaterThanOrEqual(12);

    // Thêm một ván 4 máy độ khó trung bình để chắc chắn giai đoạn ô vàng không kẹt.
    let s2 = createGame(
      configs(4).map((c) => ({ ...c, isAI: true, difficulty: "medium" as const })),
      777,
      "expansion",
    );
    steps = 0;
    while (s2.phase !== "gameover" && steps < 15000) {
      s2 = aiStep(s2);
      steps++;
    }
    expect(s2.phase).toBe("gameover");
    expect(scoreOf(s2, s2.winnerId!).total).toBeGreaterThanOrEqual(12);
  }, 120000);
});
