// ============================================================
// Engine trò chơi CATAN (logic thuần, không phụ thuộc giao diện)
// Toàn bộ trạng thái đều serializable (JSON) để đồng bộ trực tuyến
// và lưu vào localStorage.
// ============================================================

export type Resource = "wood" | "brick" | "sheep" | "wheat" | "ore";
export type Terrain = Resource | "desert";
export type DevCardType = "knight" | "roadBuilding" | "yearOfPlenty" | "monopoly" | "victoryPoint";
export type Difficulty = "easy" | "medium" | "hard";
export type Phase =
  | "setup" | "roll" | "main" | "discard" | "robber" | "steal" | "gameover";

export const RESOURCES: Resource[] = ["wood", "brick", "sheep", "wheat", "ore"];

export const RESOURCE_LABEL: Record<Resource, string> = {
  wood: "Gỗ", brick: "Gạch", sheep: "Cừu", wheat: "Lúa mì", ore: "Quặng",
};
export const RESOURCE_ICON: Record<Resource, string> = {
  wood: "🌲", brick: "🧱", sheep: "🐑", wheat: "🌾", ore: "⛰️",
};
export const TERRAIN_LABEL: Record<Terrain, string> = {
  wood: "Rừng", brick: "Đồi", sheep: "Đồng cỏ", wheat: "Cánh đồng", ore: "Núi", desert: "Sa mạc",
};
export const TERRAIN_ICON: Record<Terrain, string> = {
  wood: "🌲", brick: "🧱", sheep: "🐑", wheat: "🌾", ore: "⛰️", desert: "🏜️",
};
export const DEV_LABEL: Record<DevCardType, string> = {
  knight: "Hiệp sĩ",
  roadBuilding: "Xây dựng đường",
  yearOfPlenty: "Năm bội thu",
  monopoly: "Độc quyền",
  victoryPoint: "Điểm chiến thắng",
};
export const DEV_DESCRIPTION: Record<DevCardType, string> = {
  knight: "Di chuyển kẻ cướp và lấy 1 tài nguyên ngẫu nhiên từ đối thủ kề ô đó.",
  roadBuilding: "Xây miễn phí 2 đoạn đường.",
  yearOfPlenty: "Nhận 2 tài nguyên bất kỳ từ ngân hàng.",
  monopoly: "Chọn 1 loại tài nguyên, mọi đối thủ phải đưa hết loại đó cho bạn.",
  victoryPoint: "1 điểm chiến thắng bí mật, tự động tính vào điểm của bạn.",
};

export type ResourceHand = Record<Resource, number>;
export const emptyHand = (): ResourceHand => ({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 });

export const COSTS: Record<"road" | "settlement" | "city" | "devCard", Partial<ResourceHand>> = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
  devCard: { sheep: 1, wheat: 1, ore: 1 },
};
export const LIMITS = { road: 15, settlement: 5, city: 4 };
export const WIN_SCORE = 10;

export interface Port { id?: number; type: Resource | "any"; ratio: 2 | 3 }
export interface Hex { id: number; q: number; r: number; x: number; y: number; terrain: Terrain; number: number | null }
export interface Vertex { id: number; x: number; y: number; hexIds: number[]; port: Port | null }
export interface Edge { id: number; v1: number; v2: number; hexIds: number[] }
export interface Board { hexes: Hex[]; vertices: Vertex[]; edges: Edge[] }

export interface DevCard { type: DevCardType; boughtTurn: number }
export interface Player {
  id: string; name: string; avatar: string; color: string;
  isAI: boolean; difficulty: Difficulty;
  resources: ResourceHand; devCards: DevCard[]; knightsPlayed: number;
}
export interface Building { playerId: string; type: "settlement" | "city" }
export interface TradeOffer {
  fromId: string; toId: string;
  give: Partial<ResourceHand>; get: Partial<ResourceHand>;
}
export interface PlayerBehaviorStats {
  harvested: number;
  trades: number;
  devCardsBought: number;
  steals: number;
  roadsBuilt: number;
  settlementsBuilt: number;
  citiesBuilt: number;
}
export const emptyBehaviorStats = (): PlayerBehaviorStats => ({
  harvested: 0, trades: 0, devCardsBought: 0, steals: 0,
  roadsBuilt: 0, settlementsBuilt: 0, citiesBuilt: 0,
});

export interface PlayerConfig {
  id: string; name: string; avatar: string; color: string;
  isAI: boolean; difficulty?: Difficulty;
}

export interface GameState {
  board: Board;
  players: Player[];
  buildings: Record<number, Building>;
  roads: Record<number, string>; // edgeId -> playerId
  currentPlayer: number; // chỉ số trong players
  phase: Phase;
  setupOrder: number[];
  setupStep: number;
  setupPhase: "settlement" | "road";
  lastSetupVertex: number | null;
  dice: [number, number] | null;
  /** Bộ đếm lượt tung xúc xắc (tùy chọn để tương thích ván đã lưu cũ). */
  diceRollId?: number;
  robberHexId: number;
  robberReturnPhase: "roll" | "main";
  stealCandidates: string[];
  /** Lần cướp thẻ gần nhất (để hiện popup cho hai người liên quan; tùy chọn cho ván cũ). */
  lastSteal?: { id: number; byId: string; fromId: string; resource: Resource } | null;
  pendingDiscards: Record<string, number>;
  devDeck: DevCardType[];
  devPlayedThisTurn: boolean;
  freeRoads: number;
  tradeOffer: TradeOffer | null;
  /** Kết quả giao dịch gần nhất để popup cho mọi người cùng biết (tùy chọn cho ván cũ). */
  lastTradeResult?: {
    id: number; fromId: string; toId: string; accepted: boolean;
    give: Partial<ResourceHand>; get: Partial<ResourceHand>;
  } | null;
  /** Thẻ phát triển vừa được chơi để popup thông báo cho mọi người (tùy chọn cho ván cũ). */
  lastDevCardPlay?: {
    id: number; byId: string; type: DevCardType;
    resources?: Resource[]; taken?: number; freeRoads?: number; knightsTotal?: number;
  } | null;
  turnNumber: number;
  /** Tạm dừng ván (tùy chọn để tương thích ván đã lưu cũ). */
  paused?: boolean;
  pausedByName?: string;
  winnerId: string | null;
  /** Bộ đếm hành vi để tổng quan cuối ván (tùy chọn cho ván/mã lưu cũ). */
  behaviorStats?: Record<string, PlayerBehaviorStats>;
  longestRoadHolder: string | null;
  largestArmyHolder: string | null;
  log: string[];
}

// ---------- Tiện ích ngẫu nhiên có hạt giống (để kiểm thử) ----------
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const pips = (n: number): number => 6 - Math.abs(7 - n);
export const clone = <T,>(v: T): T => structuredClone(v);

// ---------- Tạo bàn cờ ----------
const TERRAIN_POOL: Terrain[] = [
  "wood", "wood", "wood", "wood",
  "brick", "brick", "brick",
  "sheep", "sheep", "sheep", "sheep",
  "wheat", "wheat", "wheat", "wheat",
  "ore", "ore", "ore",
  "desert",
];
export const NUMBER_TOKENS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];

export function hexCoords(): { q: number; r: number }[] {
  const coords: { q: number; r: number }[] = [];
  for (let r = -2; r <= 2; r++) {
    const qMin = Math.max(-2, -r - 2);
    const qMax = Math.min(2, -r + 2);
    for (let q = qMin; q <= qMax; q++) coords.push({ q, r });
  }
  return coords;
}

function buildGeometry(coords: { q: number; r: number }[]) {
  const SQRT3 = Math.sqrt(3);
  const centers = coords.map(({ q, r }) => ({ x: SQRT3 * (q + r / 2), y: 1.5 * r }));
  const vertexMap = new Map<string, Vertex>();
  const vertices: Vertex[] = [];
  const hexCorners: number[][] = [];
  coords.forEach((_, hi) => {
    const c = centers[hi];
    const corners: number[] = [];
    for (let i = 0; i < 6; i++) {
      const ang = ((60 * i - 30) * Math.PI) / 180;
      const x = c.x + Math.cos(ang);
      const y = c.y + Math.sin(ang);
      const key = `${(Math.round(x * 1000) / 1000).toFixed(3)},${(Math.round(y * 1000) / 1000).toFixed(3)}`;
      let v = vertexMap.get(key);
      if (!v) {
        v = { id: vertices.length, x, y, hexIds: [], port: null };
        vertexMap.set(key, v);
        vertices.push(v);
      }
      if (!v.hexIds.includes(hi)) v.hexIds.push(hi);
      corners.push(v.id);
    }
    hexCorners.push(corners);
  });
  const edgeMap = new Map<string, Edge>();
  const edges: Edge[] = [];
  hexCorners.forEach((corners, hi) => {
    for (let i = 0; i < 6; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % 6];
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      let e = edgeMap.get(key);
      if (!e) {
        e = { id: edges.length, v1: Math.min(a, b), v2: Math.max(a, b), hexIds: [] };
        edgeMap.set(key, e);
        edges.push(e);
      }
      if (!e.hexIds.includes(hi)) e.hexIds.push(hi);
    }
  });
  return { centers, vertices, edges };
}

export function createBoard(rng: () => number = Math.random): Board {
  const coords = hexCoords();
  const { centers, vertices, edges } = buildGeometry(coords);
  // Kề nhau theo tọa độ trục
  const adjacent = (a: number, b: number) => {
    const dq = coords[a].q - coords[b].q;
    const dr = coords[a].r - coords[b].r;
    return Math.abs(dq) <= 1 && Math.abs(dr) <= 1 && Math.abs(dq + dr) <= 1 && (dq !== 0 || dr !== 0);
  };
  let terrains: Terrain[] = [];
  let numbers: (number | null)[] = [];
  // Thử lại cho tới khi không có hai số 6/8 kề nhau (luật Catan)
  for (let attempt = 0; attempt < 500; attempt++) {
    terrains = shuffle(TERRAIN_POOL, rng);
    const tokens = shuffle(NUMBER_TOKENS, rng);
    let ti = 0;
    numbers = terrains.map((t) => (t === "desert" ? null : tokens[ti++]));
    let ok = true;
    for (let i = 0; i < 19 && ok; i++) {
      if (numbers[i] !== 6 && numbers[i] !== 8) continue;
      for (let j = i + 1; j < 19; j++) {
        if ((numbers[j] === 6 || numbers[j] === 8) && adjacent(i, j)) { ok = false; break; }
      }
    }
    if (ok) break;
  }
  const hexes: Hex[] = coords.map((c, i) => ({
    id: i, q: c.q, r: c.r, x: centers[i].x, y: centers[i].y,
    terrain: terrains[i], number: numbers[i],
  }));
  // 9 cảng trên 9 cạnh ven biển, rải đều quanh bản đồ.
  // Theo luật chuẩn, cả hai giao điểm ở hai đầu cạnh cảng đều được hưởng tỷ lệ cảng.
  const coastalEdges = edges
    .filter((e) => e.hexIds.length === 1)
    .map((e) => {
      const a = vertices[e.v1];
      const b = vertices[e.v2];
      return { edge: e, angle: Math.atan2((a.y + b.y) / 2, (a.x + b.x) / 2) };
    })
    .sort((a, b) => a.angle - b.angle);
  const portTypes: Omit<Port, "id">[] = shuffle(
    [
      { type: "any" as const, ratio: 3 as const }, { type: "any" as const, ratio: 3 as const },
      { type: "any" as const, ratio: 3 as const }, { type: "any" as const, ratio: 3 as const },
      ...RESOURCES.map((r) => ({ type: r, ratio: 2 as const })),
    ],
    rng,
  );
  const usedVertices = new Set<number>();
  for (let i = 0; i < 9; i++) {
    let idx = Math.floor((i * coastalEdges.length) / 9);
    while (
      usedVertices.has(coastalEdges[idx].edge.v1) ||
      usedVertices.has(coastalEdges[idx].edge.v2)
    ) {
      idx = (idx + 1) % coastalEdges.length;
    }
    const { edge } = coastalEdges[idx];
    const port: Port = { id: i, ...portTypes[i] };
    vertices[edge.v1].port = port;
    vertices[edge.v2].port = port;
    usedVertices.add(edge.v1);
    usedVertices.add(edge.v2);
  }
  return { hexes, vertices, edges };
}

export function createDevDeck(rng: () => number = Math.random): DevCardType[] {
  const deck: DevCardType[] = [
    ...Array<DevCardType>(14).fill("knight"),
    ...Array<DevCardType>(5).fill("victoryPoint"),
    ...Array<DevCardType>(2).fill("roadBuilding"),
    ...Array<DevCardType>(2).fill("yearOfPlenty"),
    ...Array<DevCardType>(2).fill("monopoly"),
  ];
  return shuffle(deck, rng);
}

export function createGame(configs: PlayerConfig[], seed?: number): GameState {
  if (configs.length < 3 || configs.length > 4) {
    throw new Error("Ván chơi cần từ 3 đến 4 người chơi.");
  }
  const rng = seed !== undefined ? mulberry32(seed) : Math.random;
  const board = createBoard(rng);
  const desert = board.hexes.find((h) => h.terrain === "desert")!;
  const n = configs.length;
  const forward = Array.from({ length: n }, (_, i) => i);
  const setupOrder = [...forward, ...[...forward].reverse()];
  const players: Player[] = configs.map((c) => ({
    id: c.id, name: c.name, avatar: c.avatar, color: c.color,
    isAI: c.isAI, difficulty: c.difficulty ?? "medium",
    resources: emptyHand(), devCards: [], knightsPlayed: 0,
  }));
  return {
    board, players, buildings: {}, roads: {},
    currentPlayer: 0, phase: "setup",
    setupOrder, setupStep: 0, setupPhase: "settlement", lastSetupVertex: null,
    dice: null, diceRollId: 0, robberHexId: desert.id, robberReturnPhase: "main",
    stealCandidates: [], lastSteal: null, pendingDiscards: {},
    devDeck: createDevDeck(rng), devPlayedThisTurn: false, freeRoads: 0,
    tradeOffer: null, lastTradeResult: null, lastDevCardPlay: null, turnNumber: 1, winnerId: null,
    behaviorStats: Object.fromEntries(players.map((p) => [p.id, emptyBehaviorStats()])),
    longestRoadHolder: null, largestArmyHolder: null,
    log: [`Ván chơi bắt đầu với ${n} người chơi. ${players[0].name} đặt nhà đầu tiên.`],
  };
}

// ---------- Truy vấn phụ trợ ----------
export const current = (s: GameState): Player => s.players[s.currentPlayer];
export const playerById = (s: GameState, id: string): Player => {
  const p = s.players.find((x) => x.id === id);
  if (!p) throw new Error("Không tìm thấy người chơi.");
  return p;
};
export const totalCards = (p: Player): number =>
  RESOURCES.reduce((sum, r) => sum + p.resources[r], 0);
export const handTotal = (h: Partial<ResourceHand>): number =>
  RESOURCES.reduce((sum, r) => sum + (h[r] ?? 0), 0);
export function canAfford(p: Player, cost: Partial<ResourceHand>): boolean {
  return RESOURCES.every((r) => p.resources[r] >= (cost[r] ?? 0));
}
function pay(p: Player, cost: Partial<ResourceHand>) {
  for (const r of RESOURCES) p.resources[r] -= cost[r] ?? 0;
}
export function describeHand(h: Partial<ResourceHand>): string {
  const parts = RESOURCES.filter((r) => (h[r] ?? 0) > 0)
    .map((r) => `${h[r]} ${RESOURCE_LABEL[r]}`);
  return parts.length ? parts.join(", ") : "không có gì";
}
function addLog(s: GameState, msg: string) {
  s.log = [...s.log.slice(-199), msg];
}

/** Bộ đếm hành vi của một người chơi; ván cũ thiếu trường thì coi như toàn 0. */
export function behaviorStatsOf(s: GameState, pid: string): PlayerBehaviorStats {
  return { ...emptyBehaviorStats(), ...(s.behaviorStats?.[pid] ?? {}) };
}
function bumpBehavior(
  s: GameState, pid: string, key: keyof PlayerBehaviorStats, amount = 1,
) {
  if (!s.behaviorStats) s.behaviorStats = {};
  if (!s.behaviorStats[pid]) s.behaviorStats[pid] = emptyBehaviorStats();
  s.behaviorStats[pid][key] += amount;
}

export function neighborVertices(board: Board, vid: number): number[] {
  const out: number[] = [];
  for (const e of board.edges) {
    if (e.v1 === vid) out.push(e.v2);
    else if (e.v2 === vid) out.push(e.v1);
  }
  return out;
}
export function edgesAtVertex(board: Board, vid: number): Edge[] {
  return board.edges.filter((e) => e.v1 === vid || e.v2 === vid);
}
export const countRoads = (s: GameState, pid: string): number =>
  Object.values(s.roads).filter((x) => x === pid).length;
export const countBuildings = (s: GameState, pid: string, type: "settlement" | "city"): number =>
  Object.values(s.buildings).filter((b) => b.playerId === pid && b.type === type).length;

/** Luật khoảng cách: không nhà nào kề đỉnh này. */
export function respectsDistance(s: GameState, vid: number): boolean {
  if (s.buildings[vid]) return false;
  return neighborVertices(s.board, vid).every((n) => !s.buildings[n]);
}
function roadConnectsTo(s: GameState, pid: string, vid: number): boolean {
  return edgesAtVertex(s.board, vid).some((e) => s.roads[e.id] === pid);
}

export function validSettlementSpots(s: GameState, pid: string, setup = false): number[] {
  return s.board.vertices
    .filter((v) => respectsDistance(s, v.id) && (setup || roadConnectsTo(s, pid, v.id)))
    .map((v) => v.id);
}
export function canBuildRoadAt(s: GameState, pid: string, edgeId: number): boolean {
  if (s.roads[edgeId]) return false;
  const e = s.board.edges[edgeId];
  if (!e) return false;
  return [e.v1, e.v2].some((vid) => {
    const b = s.buildings[vid];
    if (b?.playerId === pid) return true;
    if (b && b.playerId !== pid) return false; // bị nhà đối thủ chặn
    return roadConnectsTo(s, pid, vid);
  });
}
export function validRoadSpots(s: GameState, pid: string): number[] {
  return s.board.edges.filter((e) => canBuildRoadAt(s, pid, e.id)).map((e) => e.id);
}
export function validCitySpots(s: GameState, pid: string): number[] {
  return Object.entries(s.buildings)
    .filter(([, b]) => b.playerId === pid && b.type === "settlement")
    .map(([vid]) => Number(vid));
}
/** Tỷ lệ đổi ngân hàng tốt nhất cho một loại tài nguyên (nhờ cảng). */
export function bankRatio(s: GameState, pid: string, give: Resource): number {
  let ratio = 4;
  for (const [vid, b] of Object.entries(s.buildings)) {
    if (b.playerId !== pid) continue;
    const port = s.board.vertices[Number(vid)]?.port;
    if (!port) continue;
    if (port.type === "any") ratio = Math.min(ratio, 3);
    if (port.type === give) ratio = Math.min(ratio, 2);
  }
  return ratio;
}

// ---------- Tính điểm ----------
/** Độ dài tuyến đường liên tục dài nhất của một người chơi. */
export function longestRoadLength(s: GameState, pid: string): number {
  const ownEdges = s.board.edges.filter((e) => s.roads[e.id] === pid);
  if (!ownEdges.length) return 0;
  const adj = new Map<number, { edge: number; to: number }[]>();
  for (const e of ownEdges) {
    if (!adj.has(e.v1)) adj.set(e.v1, []);
    if (!adj.has(e.v2)) adj.set(e.v2, []);
    adj.get(e.v1)!.push({ edge: e.id, to: e.v2 });
    adj.get(e.v2)!.push({ edge: e.id, to: e.v1 });
  }
  let best = 0;
  const dfs = (vid: number, used: Set<number>, len: number) => {
    best = Math.max(best, len);
    const b = s.buildings[vid];
    if (len > 0 && b && b.playerId !== pid) return; // nhà đối thủ chặn tuyến
    for (const next of adj.get(vid) ?? []) {
      if (used.has(next.edge)) continue;
      used.add(next.edge);
      dfs(next.to, used, len + 1);
      used.delete(next.edge);
    }
  };
  for (const vid of adj.keys()) dfs(vid, new Set(), 0);
  return best;
}

function computeHolder(
  values: { id: string; value: number }[], minimum: number, currentHolder: string | null,
): string | null {
  const max = Math.max(...values.map((v) => v.value));
  if (max < minimum) return null;
  const leaders = values.filter((v) => v.value === max);
  if (leaders.length === 1) return leaders[0].id;
  if (currentHolder && leaders.some((l) => l.id === currentHolder)) return currentHolder;
  return null; // hòa và người giữ cũ không còn dẫn đầu: danh hiệu bỏ trống
}

export function computeAwards(s: GameState): { longestRoad: string | null; largestArmy: string | null } {
  return {
    longestRoad: computeHolder(
      s.players.map((p) => ({ id: p.id, value: longestRoadLength(s, p.id) })), 5, s.longestRoadHolder),
    largestArmy: computeHolder(
      s.players.map((p) => ({ id: p.id, value: p.knightsPlayed })), 3, s.largestArmyHolder),
  };
}

export interface ScoreBreakdown {
  total: number; settlements: number; cities: number; victoryCards: number;
  longestRoadLength: number; hasLongestRoad: boolean;
  knights: number; hasLargestArmy: boolean;
}
export function scoreOf(s: GameState, pid: string): ScoreBreakdown {
  const awards = computeAwards(s);
  const p = playerById(s, pid);
  const settlements = countBuildings(s, pid, "settlement");
  const cities = countBuildings(s, pid, "city");
  const victoryCards = p.devCards.filter((c) => c.type === "victoryPoint").length;
  const hasLongestRoad = awards.longestRoad === pid;
  const hasLargestArmy = awards.largestArmy === pid;
  return {
    settlements, cities, victoryCards,
    longestRoadLength: longestRoadLength(s, pid), hasLongestRoad,
    knights: p.knightsPlayed, hasLargestArmy,
    total: settlements + cities * 2 + victoryCards +
      (hasLongestRoad ? 2 : 0) + (hasLargestArmy ? 2 : 0),
  };
}

function refreshAwards(s: GameState) {
  const awards = computeAwards(s);
  if (awards.longestRoad !== s.longestRoadHolder) {
    s.longestRoadHolder = awards.longestRoad;
    if (awards.longestRoad) {
      addLog(s, `${playerById(s, awards.longestRoad).name} giành danh hiệu Đường dài nhất (+2 điểm).`);
    }
  }
  if (awards.largestArmy !== s.largestArmyHolder) {
    s.largestArmyHolder = awards.largestArmy;
    if (awards.largestArmy) {
      addLog(s, `${playerById(s, awards.largestArmy).name} giành danh hiệu Đội quân lớn nhất (+2 điểm).`);
    }
  }
}
function checkWin(s: GameState) {
  if (s.phase === "setup" || s.phase === "gameover") return;
  const p = current(s);
  if (scoreOf(s, p.id).total >= WIN_SCORE) {
    s.winnerId = p.id;
    s.phase = "gameover";
    addLog(s, `🏆 ${p.name} đạt ${scoreOf(s, p.id).total} điểm và giành chiến thắng!`);
  }
}

// ---------- Giai đoạn đặt nhà ban đầu ----------
export function placeSetupSettlement(state: GameState, vid: number): GameState {
  const s = clone(state);
  if (s.phase !== "setup" || s.setupPhase !== "settlement") throw new Error("Chưa đến lượt đặt nhà.");
  const p = current(s);
  if (!validSettlementSpots(s, p.id, true).includes(vid)) {
    throw new Error("Vị trí không hợp lệ (phải trống và cách nhà khác ít nhất 2 cạnh).");
  }
  s.buildings[vid] = { playerId: p.id, type: "settlement" };
  bumpBehavior(s, p.id, "settlementsBuilt");
  s.lastSetupVertex = vid;
  s.setupPhase = "road";
  addLog(s, `${p.name} đặt một ngôi nhà.`);
  // Nhà thứ hai: nhận tài nguyên từ các ô kề
  if (s.setupStep >= s.players.length) {
    const gained: Partial<ResourceHand> = {};
    for (const hid of s.board.vertices[vid].hexIds) {
      const hex = s.board.hexes[hid];
      if (hex.terrain !== "desert") {
        p.resources[hex.terrain] += 1;
        gained[hex.terrain] = (gained[hex.terrain] ?? 0) + 1;
      }
    }
    if (handTotal(gained)) {
      bumpBehavior(s, p.id, "harvested", handTotal(gained));
      addLog(s, `${p.name} nhận tài nguyên khởi đầu: ${describeHand(gained)}.`);
    }
  }
  return s;
}

export function validSetupRoadSpots(s: GameState): number[] {
  if (s.lastSetupVertex === null) return [];
  return edgesAtVertex(s.board, s.lastSetupVertex)
    .filter((e) => !s.roads[e.id]).map((e) => e.id);
}

export function placeSetupRoad(state: GameState, edgeId: number): GameState {
  const s = clone(state);
  if (s.phase !== "setup" || s.setupPhase !== "road") throw new Error("Chưa đến lượt đặt đường.");
  const p = current(s);
  if (!validSetupRoadSpots(s).includes(edgeId)) {
    throw new Error("Đường phải nối với ngôi nhà vừa đặt.");
  }
  s.roads[edgeId] = p.id;
  bumpBehavior(s, p.id, "roadsBuilt");
  addLog(s, `${p.name} đặt một đoạn đường.`);
  s.setupStep += 1;
  s.setupPhase = "settlement";
  s.lastSetupVertex = null;
  if (s.setupStep >= s.setupOrder.length) {
    s.phase = "roll";
    s.currentPlayer = 0;
    addLog(s, `Hoàn tất đặt nhà. ${s.players[0].name} tung xúc xắc đầu tiên.`);
  } else {
    s.currentPlayer = s.setupOrder[s.setupStep];
  }
  return s;
}

// ---------- Xúc xắc, sản xuất, kẻ cướp ----------
/** Ngân hàng có 19 thẻ mỗi loại tài nguyên (luật chuẩn). */
export const BANK_SUPPLY = 19;
export function bankStock(s: GameState, resource: Resource): number {
  const held = s.players.reduce((sum, p) => sum + p.resources[resource], 0);
  return Math.max(0, BANK_SUPPLY - held);
}

export function produceResources(s: GameState, sum: number): void {
  // Tính quyền thu hoạch theo từng loại trước, để áp dụng luật thiếu thẻ ngân hàng:
  // nếu ngân hàng không đủ trả cho mọi người được hưởng thì không ai nhận loại đó,
  // trừ khi chỉ một người được hưởng thì người đó nhận phần còn lại.
  const entitled = new Map<Resource, Map<string, number>>();
  for (const hex of s.board.hexes) {
    if (hex.number !== sum || hex.id === s.robberHexId || hex.terrain === "desert") continue;
    const resource = hex.terrain;
    if (!entitled.has(resource)) entitled.set(resource, new Map());
    const byPlayer = entitled.get(resource)!;
    for (const v of s.board.vertices) {
      if (!v.hexIds.includes(hex.id)) continue;
      const b = s.buildings[v.id];
      if (!b) continue;
      const amount = b.type === "city" ? 2 : 1;
      byPlayer.set(b.playerId, (byPlayer.get(b.playerId) ?? 0) + amount);
    }
  }
  for (const [resource, byPlayer] of entitled) {
    const total = [...byPlayer.values()].reduce((a, b) => a + b, 0);
    const stock = bankStock(s, resource);
    if (total > stock && byPlayer.size > 1) {
      addLog(s, `Ngân hàng không đủ ${RESOURCE_LABEL[resource]} để trả cho mọi người, nên lượt này không ai nhận ${RESOURCE_LABEL[resource]}.`);
      continue;
    }
    for (const [pid, amount] of byPlayer) {
      const paid = Math.min(amount, stock);
      if (paid <= 0) continue;
      playerById(s, pid).resources[resource] += paid;
      bumpBehavior(s, pid, "harvested", paid);
      addLog(s, `${playerById(s, pid).name} thu hoạch ${paid} ${RESOURCE_LABEL[resource]}.`);
    }
  }
}

export function rollDice(state: GameState, dice?: [number, number]): GameState {
  const s = clone(state);
  if (s.phase !== "roll") throw new Error("Chưa đến lượt tung xúc xắc.");
  const d: [number, number] = dice ?? [
    1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6),
  ];
  s.dice = d;
  s.diceRollId = (s.diceRollId ?? 0) + 1;
  const sum = d[0] + d[1];
  const p = current(s);
  addLog(s, `🎲 ${p.name} tung được ${d[0]} + ${d[1]} = ${sum}.`);
  if (sum === 7) {
    s.robberReturnPhase = "main";
    s.pendingDiscards = {};
    for (const pl of s.players) {
      const total = totalCards(pl);
      if (total > 7) s.pendingDiscards[pl.id] = Math.floor(total / 2);
    }
    if (Object.keys(s.pendingDiscards).length) {
      s.phase = "discard";
      const names = Object.keys(s.pendingDiscards)
        .map((id) => `${playerById(s, id).name} bỏ ${s.pendingDiscards[id]} thẻ`).join(", ");
      addLog(s, `Ra 7! ${names}.`);
    } else {
      s.phase = "robber";
      addLog(s, `Ra 7! ${p.name} phải di chuyển kẻ cướp.`);
    }
  } else {
    produceResources(s, sum);
    s.phase = "main";
  }
  return s;
}

export function discardCards(
  state: GameState, pid: string, cards: Partial<ResourceHand>,
): GameState {
  const s = clone(state);
  if (s.phase !== "discard") throw new Error("Hiện không cần bỏ thẻ.");
  const required = s.pendingDiscards[pid];
  if (!required) throw new Error("Người chơi này không cần bỏ thẻ.");
  if (handTotal(cards) !== required) throw new Error(`Phải bỏ đúng ${required} thẻ.`);
  const p = playerById(s, pid);
  if (!canAfford(p, cards)) throw new Error("Không đủ thẻ để bỏ như đã chọn.");
  pay(p, cards);
  delete s.pendingDiscards[pid];
  addLog(s, `${p.name} đã bỏ ${required} thẻ tài nguyên.`);
  if (!Object.keys(s.pendingDiscards).length) {
    s.phase = "robber";
    addLog(s, `${current(s).name} di chuyển kẻ cướp.`);
  }
  return s;
}

/** Bỏ thẻ tự động (cho AI / người chơi vắng mặt): bỏ loại đang thừa nhất. */
export function autoDiscard(state: GameState, pid: string): GameState {
  const required = state.pendingDiscards[pid];
  if (!required) return state;
  const p = playerById(state, pid);
  const hand = { ...p.resources };
  const cards: Partial<ResourceHand> = {};
  for (let i = 0; i < required; i++) {
    const richest = RESOURCES.reduce((a, b) => (hand[b] > hand[a] ? b : a));
    hand[richest] -= 1;
    cards[richest] = (cards[richest] ?? 0) + 1;
  }
  return discardCards(state, pid, cards);
}

export function moveRobber(state: GameState, hexId: number): GameState {
  const s = clone(state);
  if (s.phase !== "robber") throw new Error("Chưa đến lượt di chuyển kẻ cướp.");
  if (hexId === s.robberHexId) throw new Error("Phải di chuyển kẻ cướp sang ô khác.");
  if (!s.board.hexes[hexId]) throw new Error("Ô không hợp lệ.");
  s.robberHexId = hexId;
  const p = current(s);
  const hex = s.board.hexes[hexId];
  addLog(s, `🦹 ${p.name} đưa kẻ cướp tới ${TERRAIN_LABEL[hex.terrain]}${hex.number ? ` số ${hex.number}` : ""}.`);
  const candidates = new Set<string>();
  for (const v of s.board.vertices) {
    if (!v.hexIds.includes(hexId)) continue;
    const b = s.buildings[v.id];
    if (b && b.playerId !== p.id && totalCards(playerById(s, b.playerId)) > 0) {
      candidates.add(b.playerId);
    }
  }
  s.stealCandidates = [...candidates];
  if (s.stealCandidates.length) {
    s.phase = "steal";
  } else {
    s.phase = s.robberReturnPhase;
  }
  return s;
}

export function stealFrom(state: GameState, targetId: string, rng: () => number = Math.random): GameState {
  const s = clone(state);
  if (s.phase !== "steal") throw new Error("Chưa đến lượt lấy tài nguyên.");
  if (!s.stealCandidates.includes(targetId)) throw new Error("Không thể lấy tài nguyên từ người này.");
  const p = current(s);
  const target = playerById(s, targetId);
  const pool: Resource[] = [];
  for (const r of RESOURCES) for (let i = 0; i < target.resources[r]; i++) pool.push(r);
  if (!pool.length) throw new Error("Đối thủ không còn tài nguyên.");
  const stolen = pool[Math.floor(rng() * pool.length)];
  target.resources[stolen] -= 1;
  p.resources[stolen] += 1;
  bumpBehavior(s, p.id, "steals");
  s.lastSteal = { id: (s.lastSteal?.id ?? 0) + 1, byId: p.id, fromId: target.id, resource: stolen };
  addLog(s, `${p.name} lấy 1 thẻ tài nguyên từ ${target.name}.`);
  s.stealCandidates = [];
  s.phase = s.robberReturnPhase;
  return s;
}

// ---------- Xây dựng ----------
function requireMain(s: GameState) {
  if (s.phase !== "main") throw new Error("Chỉ thực hiện được trong lượt hành động của bạn.");
}
export function buildRoad(state: GameState, edgeId: number): GameState {
  const s = clone(state);
  // Đường miễn phí từ thẻ Xây dựng đường được đặt ngay cả trước khi tung xúc xắc.
  if (!(s.phase === "main" || (s.phase === "roll" && s.freeRoads > 0))) {
    throw new Error("Chỉ thực hiện được trong lượt hành động của bạn.");
  }
  const p = current(s);
  if (countRoads(s, p.id) >= LIMITS.road) throw new Error("Đã dùng hết 15 đoạn đường.");
  if (!canBuildRoadAt(s, p.id, edgeId)) throw new Error("Không thể xây đường tại vị trí này.");
  if (s.freeRoads > 0) {
    s.freeRoads -= 1;
  } else {
    if (!canAfford(p, COSTS.road)) throw new Error("Không đủ tài nguyên xây đường (1 Gỗ + 1 Gạch).");
    pay(p, COSTS.road);
  }
  s.roads[edgeId] = p.id;
  bumpBehavior(s, p.id, "roadsBuilt");
  addLog(s, `${p.name} xây một đoạn đường.`);
  refreshAwards(s);
  checkWin(s);
  return s;
}
export function buildSettlement(state: GameState, vid: number): GameState {
  const s = clone(state);
  requireMain(s);
  const p = current(s);
  if (countBuildings(s, p.id, "settlement") >= LIMITS.settlement) {
    throw new Error("Đã dùng hết 5 ngôi nhà (hãy nâng cấp thành phố).");
  }
  if (!validSettlementSpots(s, p.id).includes(vid)) {
    throw new Error("Vị trí không hợp lệ: cần nối với đường của bạn và cách nhà khác ít nhất 2 cạnh.");
  }
  if (!canAfford(p, COSTS.settlement)) {
    throw new Error("Không đủ tài nguyên xây nhà (1 Gỗ + 1 Gạch + 1 Cừu + 1 Lúa mì).");
  }
  pay(p, COSTS.settlement);
  s.buildings[vid] = { playerId: p.id, type: "settlement" };
  bumpBehavior(s, p.id, "settlementsBuilt");
  addLog(s, `${p.name} xây một ngôi nhà mới (+1 điểm).`);
  refreshAwards(s);
  checkWin(s);
  return s;
}
export function buildCity(state: GameState, vid: number): GameState {
  const s = clone(state);
  requireMain(s);
  const p = current(s);
  if (countBuildings(s, p.id, "city") >= LIMITS.city) throw new Error("Đã dùng hết 4 thành phố.");
  const b = s.buildings[vid];
  if (!b || b.playerId !== p.id || b.type !== "settlement") {
    throw new Error("Chỉ nâng cấp được ngôi nhà của chính bạn.");
  }
  if (!canAfford(p, COSTS.city)) throw new Error("Không đủ tài nguyên nâng cấp (2 Lúa mì + 3 Quặng).");
  pay(p, COSTS.city);
  s.buildings[vid] = { playerId: p.id, type: "city" };
  bumpBehavior(s, p.id, "citiesBuilt");
  addLog(s, `${p.name} nâng cấp một ngôi nhà thành thành phố (+1 điểm).`);
  checkWin(s);
  return s;
}

// ---------- Thẻ phát triển ----------
export function buyDevCard(state: GameState): GameState {
  const s = clone(state);
  requireMain(s);
  const p = current(s);
  if (!s.devDeck.length) throw new Error("Bộ thẻ phát triển đã hết.");
  if (!canAfford(p, COSTS.devCard)) {
    throw new Error("Không đủ tài nguyên mua thẻ (1 Cừu + 1 Lúa mì + 1 Quặng).");
  }
  pay(p, COSTS.devCard);
  const card = s.devDeck.pop()!;
  p.devCards.push({ type: card, boughtTurn: s.turnNumber });
  bumpBehavior(s, p.id, "devCardsBought");
  addLog(s, `${p.name} mua một thẻ phát triển.`);
  checkWin(s);
  return s;
}
export function playableDevCards(s: GameState, pid: string): DevCardType[] {
  const p = playerById(s, pid);
  if (s.devPlayedThisTurn) return [];
  if (s.phase !== "roll" && s.phase !== "main") return [];
  const types = new Set<DevCardType>();
  for (const c of p.devCards) {
    if (c.type !== "victoryPoint" && c.boughtTurn < s.turnNumber) types.add(c.type);
  }
  return [...types];
}
export interface DevOptions { resource?: Resource; resource2?: Resource }
export function playDevCard(state: GameState, type: DevCardType, opts: DevOptions = {}): GameState {
  const s = clone(state);
  const p = current(s);
  if (s.phase !== "roll" && s.phase !== "main") throw new Error("Chưa thể chơi thẻ lúc này.");
  if (s.devPlayedThisTurn) throw new Error("Mỗi lượt chỉ chơi được 1 thẻ phát triển.");
  if (type === "victoryPoint") throw new Error("Thẻ điểm chiến thắng tự động tính điểm, không cần chơi.");
  const idx = p.devCards.findIndex((c) => c.type === type && c.boughtTurn < s.turnNumber);
  if (idx < 0) throw new Error("Không có thẻ này, hoặc thẻ vừa mua trong lượt này chưa chơi được.");
  p.devCards.splice(idx, 1);
  s.devPlayedThisTurn = true;
  const announce = (extra: Partial<NonNullable<GameState["lastDevCardPlay"]>> = {}) => {
    s.lastDevCardPlay = {
      id: (s.lastDevCardPlay?.id ?? 0) + 1, byId: p.id, type, ...extra,
    };
  };
  if (type === "knight") {
    p.knightsPlayed += 1;
    s.robberReturnPhase = s.phase;
    s.phase = "robber";
    announce({ knightsTotal: p.knightsPlayed });
    addLog(s, `⚔️ ${p.name} chơi thẻ Hiệp sĩ (tổng ${p.knightsPlayed}).`);
    refreshAwards(s);
  } else if (type === "roadBuilding") {
    s.freeRoads += Math.min(2, LIMITS.road - countRoads(s, p.id));
    announce({ freeRoads: s.freeRoads });
    addLog(s, `🛤️ ${p.name} chơi thẻ Xây dựng đường: xây miễn phí ${s.freeRoads} đoạn đường.`);
  } else if (type === "yearOfPlenty") {
    if (!opts.resource || !opts.resource2) throw new Error("Hãy chọn 2 tài nguyên muốn nhận.");
    const needed = opts.resource === opts.resource2 ? 2 : 1;
    if (bankStock(s, opts.resource) < needed || bankStock(s, opts.resource2) < 1) {
      throw new Error("Ngân hàng không còn đủ tài nguyên đã chọn.");
    }
    p.resources[opts.resource] += 1;
    p.resources[opts.resource2] += 1;
    announce({ resources: [opts.resource, opts.resource2] });
    addLog(s, `🌟 ${p.name} chơi thẻ Năm bội thu, nhận ${RESOURCE_LABEL[opts.resource]} và ${RESOURCE_LABEL[opts.resource2]}.`);
  } else if (type === "monopoly") {
    if (!opts.resource) throw new Error("Hãy chọn loại tài nguyên độc quyền.");
    let taken = 0;
    for (const other of s.players) {
      if (other.id === p.id) continue;
      taken += other.resources[opts.resource];
      other.resources[opts.resource] = 0;
    }
    p.resources[opts.resource] += taken;
    announce({ resources: [opts.resource], taken });
    addLog(s, `👑 ${p.name} chơi thẻ Độc quyền ${RESOURCE_LABEL[opts.resource]}, thu được ${taken} thẻ.`);
  }
  checkWin(s);
  return s;
}

// ---------- Giao dịch ----------
export function bankTrade(state: GameState, give: Resource, get: Resource): GameState {
  const s = clone(state);
  requireMain(s);
  if (give === get) throw new Error("Hãy chọn hai loại tài nguyên khác nhau.");
  const p = current(s);
  const ratio = bankRatio(s, p.id, give);
  if (p.resources[give] < ratio) {
    throw new Error(`Cần ${ratio} ${RESOURCE_LABEL[give]} để đổi lấy 1 ${RESOURCE_LABEL[get]} (tỷ lệ ${ratio}:1).`);
  }
  if (bankStock(s, get) < 1) {
    throw new Error(`Ngân hàng đã hết ${RESOURCE_LABEL[get]}.`);
  }
  p.resources[give] -= ratio;
  p.resources[get] += 1;
  bumpBehavior(s, p.id, "trades");
  addLog(s, `${p.name} đổi ${ratio} ${RESOURCE_LABEL[give]} lấy 1 ${RESOURCE_LABEL[get]} với ngân hàng.`);
  return s;
}
export function createTradeOffer(
  state: GameState, toId: string,
  give: Partial<ResourceHand>, get: Partial<ResourceHand>,
): GameState {
  const s = clone(state);
  requireMain(s);
  const p = current(s);
  if (toId === p.id) throw new Error("Không thể giao dịch với chính mình.");
  playerById(s, toId);
  if (!handTotal(give) || !handTotal(get)) {
    throw new Error("Đề xuất phải có tài nguyên cho đi và nhận về.");
  }
  if (RESOURCES.some((r) => (give[r] ?? 0) > 0 && (get[r] ?? 0) > 0)) {
    throw new Error("Không thể đổi một loại tài nguyên lấy chính loại đó.");
  }
  if (!canAfford(p, give)) throw new Error("Bạn không đủ tài nguyên để đề xuất như vậy.");
  s.tradeOffer = { fromId: p.id, toId, give: { ...give }, get: { ...get } };
  addLog(s, `${p.name} đề xuất đổi ${describeHand(give)} lấy ${describeHand(get)} với ${playerById(s, toId).name}.`);
  return s;
}
export function respondTrade(state: GameState, responderId: string, accept: boolean): GameState {
  const s = clone(state);
  const offer = s.tradeOffer;
  if (!offer) throw new Error("Không có đề xuất giao dịch nào.");
  if (offer.toId !== responderId) throw new Error("Đề xuất này không dành cho bạn.");
  const from = playerById(s, offer.fromId);
  const to = playerById(s, offer.toId);
  if (!accept) {
    s.lastTradeResult = {
      id: (s.lastTradeResult?.id ?? 0) + 1,
      fromId: from.id, toId: to.id, accepted: false,
      give: { ...offer.give }, get: { ...offer.get },
    };
    addLog(s, `${to.name} từ chối đề xuất giao dịch của ${from.name}.`);
    s.tradeOffer = null;
    return s;
  }
  if (!canAfford(from, offer.give)) throw new Error(`${from.name} không còn đủ tài nguyên.`);
  if (!canAfford(to, offer.get)) throw new Error(`${to.name} không đủ tài nguyên để chấp nhận.`);
  pay(from, offer.give);
  pay(to, offer.get);
  for (const r of RESOURCES) {
    from.resources[r] += offer.get[r] ?? 0;
    to.resources[r] += offer.give[r] ?? 0;
  }
  bumpBehavior(s, from.id, "trades");
  bumpBehavior(s, to.id, "trades");
  s.lastTradeResult = {
    id: (s.lastTradeResult?.id ?? 0) + 1,
    fromId: from.id, toId: to.id, accepted: true,
    give: { ...offer.give }, get: { ...offer.get },
  };
  addLog(s, `🤝 ${from.name} và ${to.name} đã giao dịch thành công.`);
  s.tradeOffer = null;
  return s;
}
export function cancelTrade(state: GameState, pid: string): GameState {
  const s = clone(state);
  if (!s.tradeOffer || s.tradeOffer.fromId !== pid) throw new Error("Không có đề xuất của bạn để hủy.");
  s.tradeOffer = null;
  addLog(s, `${playerById(s, pid).name} hủy đề xuất giao dịch.`);
  return s;
}

// ---------- Kết thúc lượt ----------
export function endTurn(state: GameState): GameState {
  const s = clone(state);
  requireMain(s);
  const p = current(s);
  addLog(s, `${p.name} kết thúc lượt.`);
  s.tradeOffer = null;
  s.freeRoads = 0;
  s.dice = null;
  s.devPlayedThisTurn = false;
  s.currentPlayer = (s.currentPlayer + 1) % s.players.length;
  s.turnNumber += 1;
  s.phase = "roll";
  addLog(s, `Đến lượt ${current(s).name}.`);
  return s;
}

// ---------- Tạm dừng ván ----------
export function setPaused(state: GameState, paused: boolean, byName: string): GameState {
  const s = clone(state);
  s.paused = paused;
  s.pausedByName = paused ? byName : undefined;
  addLog(s, paused ? `⏸ ${byName} đã tạm dừng ván chơi.` : `▶ ${byName} tiếp tục ván chơi.`);
  return s;
}
