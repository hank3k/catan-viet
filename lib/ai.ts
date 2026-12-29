// ============================================================
// AI đối thủ: mỗi lần gọi aiStep thực hiện đúng MỘT hành động,
// để giao diện hiển thị từng bước với độ trễ dễ theo dõi.
// ============================================================
import {
  GameState, Player, Resource, RESOURCES, COSTS, LIMITS, TradeOffer,
  current, playerById, totalCards, canAfford, pips, bankRatio, bankStock,
  validSettlementSpots, validRoadSpots, validShipSpots, validCitySpots, validSetupRoadSpots,
  respectsDistance, scoreOf, playableDevCards, countRoads, countShips, countBuildings,
  placeSetupSettlement, placeSetupRoad, rollDice, rollForOrder, moveRobber, stealFrom,
  buildRoad, buildShip, buildSettlement, buildCity, buyDevCard, playDevCard,
  bankTrade, createTradeOffer, respondTrade, endTurn, autoDiscard,
  mapModeOf, targetPointsOf, chooseGoldResource, isResourceTerrain,
} from "./game";

const RESOURCE_WEIGHT: Record<Resource, number> = {
  wood: 1, brick: 1, sheep: 0.95, wheat: 1.15, ore: 1.2,
};

/** Điểm hấp dẫn của một đỉnh để đặt nhà: xác suất + đa dạng + cảng + ô vàng/đảo. */
export function vertexScore(s: GameState, vid: number): number {
  const v = s.board.vertices[vid];
  let score = 0;
  const seen = new Set<Resource>();
  for (const hid of v.hexIds) {
    const hex = s.board.hexes[hid];
    if (hex.number === null || hex.terrain === "desert" || hex.terrain === "sea") continue;
    if (hex.terrain === "gold") {
      // Ô vàng cho chọn bất kỳ tài nguyên nào nên rất đáng giá.
      score += pips(hex.number) * 1.45 + 2.4;
      continue;
    }
    if (!isResourceTerrain(hex.terrain)) continue;
    score += pips(hex.number) * RESOURCE_WEIGHT[hex.terrain];
    if (!seen.has(hex.terrain)) { seen.add(hex.terrain); score += 1.6; }
    if (hex.region === "island") score += 1.2; // đặt chân lên đảo nhỏ
  }
  if (v.port) score += v.port.type === "any" ? 2.2 : 2.8;
  return score;
}

function pickBest<T>(items: T[], score: (item: T) => number, noise: number): T | null {
  if (!items.length) return null;
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const item of items) {
    const sc = score(item) + (noise ? Math.random() * noise : 0);
    if (sc > bestScore) { bestScore = sc; best = item; }
  }
  return best;
}
const noiseFor = (p: Player): number =>
  p.difficulty === "easy" ? 9 : p.difficulty === "medium" ? 3.5 : 0.6;

function bestRoadEdge(s: GameState, pid: string): number | null {
  const p = playerById(s, pid);
  return pickBest(validRoadSpots(s, pid), (edgeId) => {
    const e = s.board.edges[edgeId];
    // Ưu tiên đường dẫn tới đỉnh đặt nhà tốt trong tương lai
    let sc = 0;
    for (const vid of [e.v1, e.v2]) {
      if (respectsDistance(s, vid)) sc = Math.max(sc, vertexScore(s, vid));
      // đỉnh cách 1 cạnh nữa
      for (const e2 of s.board.edges) {
        const other = e2.v1 === vid ? e2.v2 : e2.v2 === vid ? e2.v1 : null;
        if (other !== null && respectsDistance(s, other)) {
          sc = Math.max(sc, vertexScore(s, other) * 0.75);
        }
      }
    }
    return sc;
  }, noiseFor(p));
}

/** Tiềm năng đặt nhà trong vòng 2 cạnh từ một cạnh thuyền, cộng điểm gần đảo/ô vàng. */
function shipEdgePotential(s: GameState, edgeId: number): number {
  const e = s.board.edges[edgeId];
  let sc = 0;
  for (const hid of e.hexIds) {
    const hex = s.board.hexes[hid];
    if (hex.terrain === "gold") sc += 7;
    else if (hex.region === "island") sc += 4.5;
    else if (hex.terrain === "sea") sc += 0.4;
  }
  // Nhìn trước 2 cạnh: đầu thuyền đầu tiên thường kề nhà hiện có nên
  // chưa đặt nhà được, nhưng cạnh thuyền thứ hai có thể chạm đảo nhỏ.
  const seen = new Map<number, number>([[e.v1, 0], [e.v2, 0]]);
  let frontier = [e.v1, e.v2];
  for (let dist = 1; dist <= 2; dist++) {
    const next: number[] = [];
    for (const vid of frontier) {
      for (const edge of s.board.edges) {
        const other = edge.v1 === vid ? edge.v2 : edge.v2 === vid ? edge.v1 : null;
        if (other === null || seen.has(other)) continue;
        seen.set(other, dist);
        next.push(other);
      }
    }
    frontier = next;
  }
  for (const [vid, dist] of seen) {
    if (respectsDistance(s, vid)) {
      sc = Math.max(sc, vertexScore(s, vid) * Math.pow(0.85, dist));
    }
  }
  // Thưởng hướng đi về phía đảo nhỏ/ô vàng để chiếc thuyền đầu tiên ra khơi đúng hướng.
  const islandHexes = s.board.hexes.filter((h) => h.region === "island");
  if (islandHexes.length) {
    for (const vid of [e.v1, e.v2]) {
      const v = s.board.vertices[vid];
      const nearest = Math.min(
        ...islandHexes.map((h) => Math.hypot(v.x - h.x, v.y - h.y) - (h.terrain === "gold" ? 0.7 : 0)),
      );
      sc += Math.max(0, 5.5 - nearest);
    }
  }
  return sc;
}

/** Cạnh thuyền tốt nhất: vươn về phía đảo nhỏ/ô vàng và đỉnh đặt nhà tốt. */
function bestShipEdge(s: GameState, pid: string): number | null {
  const p = playerById(s, pid);
  return pickBest(validShipSpots(s, pid), (edgeId) => shipEdgePotential(s, edgeId), noiseFor(p));
}

/** Tiềm năng ra đảo của tuyến thuyền tốt nhất hiện có (0 nếu không có). */
function shipPotential(s: GameState, pid: string): number {
  const edgeId = bestShipEdge(s, pid);
  return edgeId === null ? 0 : shipEdgePotential(s, edgeId);
}

function missingFor(p: Player, cost: Partial<Record<Resource, number>>): Resource[] {
  const missing: Resource[] = [];
  for (const r of RESOURCES) {
    for (let i = p.resources[r]; i < (cost[r] ?? 0); i++) missing.push(r);
  }
  return missing;
}

interface Goal { name: string; cost: Partial<Record<Resource, number>> }
function chooseGoal(s: GameState, p: Player): Goal {
  const citySpots = validCitySpots(s, p.id);
  const settleSpots = validSettlementSpots(s, p.id);
  if (citySpots.length && missingFor(p, COSTS.city).length <= 2) {
    return { name: "city", cost: COSTS.city };
  }
  if (settleSpots.length && missingFor(p, COSTS.settlement).length <= 2) {
    return { name: "settlement", cost: COSTS.settlement };
  }
  if (!settleSpots.length && countBuildings(s, p.id, "settlement") < LIMITS.settlement) {
    if (
      mapModeOf(s) === "expansion" &&
      countShips(s, p.id) < LIMITS.ship &&
      shipPotential(s, p.id) >= 6 &&
      missingFor(p, COSTS.ship).length <= missingFor(p, COSTS.road).length + 1
    ) {
      return { name: "ship", cost: COSTS.ship };
    }
    return { name: "road", cost: COSTS.road };
  }
  if (citySpots.length) return { name: "city", cost: COSTS.city };
  return { name: "devCard", cost: COSTS.devCard };
}

/** AI đánh giá đề xuất giao dịch gửi tới mình. */
export function aiAcceptsTrade(s: GameState, offer: TradeOffer): boolean {
  const me = playerById(s, offer.toId);
  const value = (hand: Partial<Record<Resource, number>>, holder: Player) =>
    RESOURCES.reduce((sum, r) => {
      const n = hand[r] ?? 0;
      if (!n) return sum;
      const scarcity = holder.resources[r] === 0 ? 0.7 : holder.resources[r] === 1 ? 0.3 : 0;
      const surplus = holder.resources[r] >= 4 ? -0.35 : 0;
      return sum + n * RESOURCE_WEIGHT[r] * (1 + scarcity + surplus);
    }, 0);
  const received = value(offer.give, me); // tài nguyên mình nhận
  const paid = value(offer.get, me); // tài nguyên mình đưa
  const threshold = me.difficulty === "easy" ? 0.75 : me.difficulty === "medium" ? 1.0 : 1.18;
  // Không giúp người sắp thắng ở độ khó cao
  if (me.difficulty === "hard" && scoreOf(s, offer.fromId).total >= targetPointsOf(s) - 2) return false;
  return received >= paid * threshold;
}

/** Người chơi AI đầu tiên đang phải bỏ thẻ (nếu có). */
export function aiPendingDiscard(s: GameState): string | null {
  for (const pid of Object.keys(s.pendingDiscards)) {
    if (playerById(s, pid).isAI) return pid;
  }
  return null;
}

/** Người chơi AI đầu tiên đang chờ chọn tài nguyên từ ô vàng (nếu có). */
export function aiPendingGold(s: GameState): string | null {
  for (const pid of Object.keys(s.pendingGold ?? {})) {
    if ((s.pendingGold?.[pid] ?? 0) > 0 && playerById(s, pid).isAI) return pid;
  }
  return null;
}

/** AI chọn tài nguyên ô vàng: ưu tiên loại còn thiếu cho mục tiêu, rồi loại ít nhất. */
export function aiChooseGoldResource(s: GameState, pid: string): Resource {
  const p = playerById(s, pid);
  const available = RESOURCES.filter((r) => bankStock(s, r) > 0);
  const pool = available.length ? available : RESOURCES;
  const goal = chooseGoal(s, p);
  const missing = missingFor(p, goal.cost).filter((r) => pool.includes(r));
  if (missing.length) return missing[0];
  return pool.reduce((best, r) =>
    p.resources[r] / RESOURCE_WEIGHT[r] < p.resources[best] / RESOURCE_WEIGHT[best] ? r : best,
  pool[0]);
}

function chooseRobberHex(s: GameState, p: Player): number {
  const candidates = s.board.hexes.filter((h) => h.id !== s.robberHexId && h.terrain !== "sea");
  const best = pickBest(candidates, (hex) => {
    if (hex.number === null) return -5;
    let sc = 0;
    for (const v of s.board.vertices) {
      if (!v.hexIds.includes(hex.id)) continue;
      const b = s.buildings[v.id];
      if (!b) continue;
      const weight = pips(hex.number) * (b.type === "city" ? 2 : 1) *
        (hex.terrain === "gold" ? 1.5 : 1);
      if (b.playerId === p.id) sc -= weight * 2.2;
      else sc += weight * (1 + scoreOf(s, b.playerId).total * 0.12);
    }
    return sc;
  }, noiseFor(p));
  return best!.id;
}

function robberBlocksMe(s: GameState, p: Player): boolean {
  const hex = s.board.hexes[s.robberHexId];
  if (hex.number === null || pips(hex.number) < 3) return false;
  return s.board.vertices.some(
    (v) => v.hexIds.includes(hex.id) && s.buildings[v.id]?.playerId === p.id,
  );
}

function tryPlayDevCard(s: GameState, p: Player): GameState | null {
  const playable = playableDevCards(s, p.id);
  if (!playable.length) return null;
  const goal = chooseGoal(s, p);
  const missing = missingFor(p, goal.cost);

  if (playable.includes("monopoly")) {
    let bestRes: Resource = "wheat";
    let bestCount = 0;
    for (const r of RESOURCES) {
      const total = s.players
        .filter((x) => x.id !== p.id)
        .reduce((sum, x) => sum + x.resources[r], 0);
      if (total > bestCount) { bestCount = total; bestRes = r; }
    }
    const needed = p.difficulty === "hard" ? 3 : p.difficulty === "medium" ? 4 : 6;
    if (bestCount >= needed) return playDevCard(s, "monopoly", { resource: bestRes });
  }
  if (playable.includes("yearOfPlenty") && missing.length >= 1 && missing.length <= 2) {
    return playDevCard(s, "yearOfPlenty", {
      resource: missing[0], resource2: missing[1] ?? missing[0],
    });
  }
  if (playable.includes("knight")) {
    const armyRace = p.knightsPlayed === 2 ||
      (s.largestArmyHolder !== p.id && p.knightsPlayed >= 2);
    if (robberBlocksMe(s, p) || armyRace) return playDevCard(s, "knight");
  }
  if (playable.includes("roadBuilding") && s.phase === "main") {
    const wantsRoad = !validSettlementSpots(s, p.id).length || !canAfford(p, COSTS.road);
    if (wantsRoad && validRoadSpots(s, p.id).length) return playDevCard(s, "roadBuilding");
  }
  return null;
}

function tryBankTrade(s: GameState, p: Player): GameState | null {
  const goal = chooseGoal(s, p);
  const missing = missingFor(p, goal.cost);
  if (!missing.length) return null;
  const want = missing[0];
  for (const give of RESOURCES) {
    if (give === want) continue;
    const ratio = bankRatio(s, p.id, give);
    const keep = goal.cost[give] ?? 0;
    if (p.resources[give] - keep >= ratio) return bankTrade(s, give, want);
  }
  return null;
}

function tryPlayerTrade(s: GameState, p: Player): GameState | null {
  // Chỉ đề xuất cho AI khác và giải quyết ngay để không kẹt lượt
  const goal = chooseGoal(s, p);
  const missing = missingFor(p, goal.cost);
  if (missing.length !== 1) return null;
  const want = missing[0];
  const surplus = RESOURCES.find(
    (r) => r !== want && p.resources[r] - (goal.cost[r] ?? 0) >= 2,
  );
  if (!surplus) return null;
  const target = s.players.find(
    (x) => x.id !== p.id && x.isAI && x.resources[want] >= 1 && x.resources[surplus] <= 1,
  );
  if (!target) return null;
  const offered = createTradeOffer(s, target.id, { [surplus]: 1 }, { [want]: 1 });
  const accepted = aiAcceptsTrade(offered, offered.tradeOffer!);
  const resolved = respondTrade(offered, target.id, accepted);
  // Bị từ chối thì kết thúc lượt để tránh lặp đề xuất vô hạn
  return accepted ? resolved : endTurn(resolved);
}

/** Thực hiện một hành động của AI đang đến lượt. Trả về trạng thái mới. */
export function aiStep(state: GameState): GameState {
  const s = state;
  const p = current(s);
  try {
    if (s.phase === "rolloff") {
      return rollForOrder(s);
    }
    if (s.phase === "setup") {
      if (s.setupPhase === "settlement") {
        const spots = validSettlementSpots(s, p.id, true);
        const vid = pickBest(spots, (v) => vertexScore(s, v), noiseFor(p));
        if (vid === null) return s;
        return placeSetupSettlement(s, vid);
      }
      const spots = validSetupRoadSpots(s);
      const edgeId = pickBest(spots, (eid) => {
        const e = s.board.edges[eid];
        const other = e.v1 === s.lastSetupVertex ? e.v2 : e.v1;
        return respectsDistance(s, other) ? vertexScore(s, other) : vertexScore(s, other) * 0.4;
      }, noiseFor(p));
      if (edgeId === null) return s;
      return placeSetupRoad(s, edgeId);
    }

    if (s.phase === "discard") {
      const pid = aiPendingDiscard(s);
      return pid ? autoDiscard(s, pid) : s;
    }
    if (s.phase === "gold") {
      const pid = aiPendingGold(s);
      return pid ? chooseGoldResource(s, pid, aiChooseGoldResource(s, pid)) : s;
    }
    if (s.phase === "robber") return moveRobber(s, chooseRobberHex(s, p));
    if (s.phase === "steal") {
      const target = pickBest(
        s.stealCandidates,
        (id) => totalCards(playerById(s, id)) + scoreOf(s, id).total * 1.5,
        noiseFor(p),
      );
      return target ? stealFrom(s, target) : s;
    }
    if (s.phase === "roll") {
      // Chơi hiệp sĩ trước khi tung nếu kẻ cướp đang chặn mình
      if (playableDevCards(s, p.id).includes("knight") && robberBlocksMe(s, p)) {
        return playDevCard(s, "knight");
      }
      return rollDice(s);
    }
    if (s.phase !== "main") return s;

    // --- Lượt hành động chính ---
    if (s.freeRoads > 0) {
      const edgeId = bestRoadEdge(s, p.id);
      if (edgeId !== null && countRoads(s, p.id) < LIMITS.road) return buildRoad(s, edgeId);
    }
    const devAction = tryPlayDevCard(s, p);
    if (devAction) return devAction;

    // Thành phố trước, rồi nhà
    if (canAfford(p, COSTS.city)) {
      const spots = validCitySpots(s, p.id);
      const vid = pickBest(spots, (v) => vertexScore(s, v), noiseFor(p));
      if (vid !== null && countBuildings(s, p.id, "city") < LIMITS.city) {
        return buildCity(s, vid);
      }
    }
    if (canAfford(p, COSTS.settlement)) {
      const spots = validSettlementSpots(s, p.id);
      const vid = pickBest(spots, (v) => vertexScore(s, v), noiseFor(p));
      if (vid !== null && countBuildings(s, p.id, "settlement") < LIMITS.settlement) {
        return buildSettlement(s, vid);
      }
    }
    // Mua thẻ phát triển khi thừa Cừu/Lúa/Quặng hoặc không còn chỗ đặt nhà
    if (canAfford(p, COSTS.devCard) && s.devDeck.length) {
      const noSpot = !validSettlementSpots(s, p.id).length;
      const surplus = p.resources.sheep + p.resources.wheat + p.resources.ore >= 6;
      const chance = p.difficulty === "easy" ? 0.35 : p.difficulty === "medium" ? 0.65 : 0.9;
      if ((noSpot || surplus) && Math.random() < chance) return buyDevCard(s);
    }
    // Đóng thuyền vươn ra đảo nhỏ/ô vàng khi hết chỗ đặt nhà trên đảo chính,
    // hoặc khi tuyến thuyền đã chạm tới vị trí đặt nhà rất tốt.
    if (
      mapModeOf(s) === "expansion" &&
      canAfford(p, COSTS.ship) &&
      countShips(s, p.id) < LIMITS.ship
    ) {
      const settleSpotsNow = validSettlementSpots(s, p.id);
      const savingForSettlement =
        settleSpotsNow.length > 0 && missingFor(p, COSTS.settlement).length <= 1;
      const potential = shipPotential(s, p.id);
      const wantsShip = !savingForSettlement &&
        ((!settleSpotsNow.length && potential >= 6) || potential >= 13);
      if (wantsShip) {
        const edgeId = bestShipEdge(s, p.id);
        if (edgeId !== null) return buildShip(s, edgeId);
      }
    }
    // Xây đường hướng tới vị trí đặt nhà mới
    if (canAfford(p, COSTS.road) && countRoads(s, p.id) < LIMITS.road) {
      const settleSpots = validSettlementSpots(s, p.id);
      const savingForSettlement =
        settleSpots.length > 0 && missingFor(p, COSTS.settlement).length <= 1;
      if (!settleSpots.length && !savingForSettlement) {
        const edgeId = bestRoadEdge(s, p.id);
        if (edgeId !== null) return buildRoad(s, edgeId);
      }
    }
    // Giao dịch để đạt mục tiêu
    const bank = tryBankTrade(s, p);
    if (bank) return bank;
    if (p.difficulty !== "easy") {
      const trade = tryPlayerTrade(s, p);
      if (trade) return trade;
    }
    // Tay bài quá nhiều mà chưa xây được: mua thẻ để giảm rủi ro ra 7
    if (totalCards(p) >= 8 && canAfford(p, COSTS.devCard) && s.devDeck.length) {
      return buyDevCard(s);
    }
    return endTurn(s);
  } catch {
    // Không bao giờ để AI kẹt: kết thúc lượt nếu đang ở giai đoạn hành động
    if (s.phase === "gold") {
      const pid = aiPendingGold(s);
      if (pid) {
        const fallback = RESOURCES.find((r) => bankStock(s, r) > 0);
        if (fallback) {
          try { return chooseGoldResource(s, pid, fallback); } catch { return s; }
        }
      }
      return s;
    }
    if (s.phase === "main") {
      try { return endTurn({ ...s, tradeOffer: null, freeRoads: 0 }); } catch { return s; }
    }
    return s;
  }
}
