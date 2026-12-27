// ============================================================
// Lưu trữ phòng chơi trực tuyến trong bộ nhớ máy chủ.
// LƯU Ý: dữ liệu mất khi máy chủ khởi động lại và không chia sẻ
// giữa nhiều instance. Đây là giải pháp tạm thời cho bản triển khai
// đầu tiên; README.md hướng dẫn nâng cấp lên Supabase.
// ============================================================
import { createGame, GameState, PlayerConfig, Difficulty, MapMode } from "./game";

export interface Room {
  code: string;
  /** Chế độ bản đồ của phòng; phòng cũ thiếu trường này nghĩa là bản đồ tiêu chuẩn. */
  mapMode?: MapMode;
  hostId: string;
  players: PlayerConfig[];
  status: "waiting" | "playing";
  game: GameState | null;
  /** Phòng tạo từ mã lưu ván: bạn bè cần nhận lại ghế người chơi thật của mình. */
  restored?: boolean;
  /** Các ghế người chơi thật đã có người nhận (chỉ dùng cho phòng khôi phục). */
  claimedSeats?: string[];
  version: number;
  updatedAt: number;
}

const globalStore = globalThis as unknown as { __catanRooms?: Map<string, Room> };
const rooms: Map<string, Room> = globalStore.__catanRooms ?? new Map();
globalStore.__catanRooms = rooms;

export const PLAYER_COLORS = ["#e11d48", "#2563eb", "#16a34a", "#d97706", "#9333ea", "#0d9488"];
const AI_NAMES = ["Máy An", "Máy Bình", "Máy Chi", "Máy Dũng", "Máy Hà"];
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function newCode(): string {
  let code = "";
  do {
    code = Array.from({ length: 6 }, () =>
      CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
  } while (rooms.has(code));
  return code;
}
export const newPlayerId = (): string =>
  `p-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;

/** Sức chứa phòng: bản mở rộng 6 người, bản tiêu chuẩn 4 người. */
export const roomCapacity = (room: Room): number =>
  room.mapMode === "expansion" ? 6 : 4;

function freeColor(room: Room, preferred?: string): string {
  const used = new Set(room.players.map((p) => p.color));
  if (preferred && !used.has(preferred)) return preferred;
  return PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0];
}

export function createRoom(
  name: string, avatar: string, color: string, mapMode: MapMode = "standard",
): { room: Room; playerId: string } {
  const playerId = newPlayerId();
  const room: Room = {
    code: newCode(), hostId: playerId, mapMode,
    players: [{ id: playerId, name, avatar, color, isAI: false }],
    status: "waiting", game: null, version: 1, updatedAt: Date.now(),
  };
  rooms.set(room.code, room);
  return { room, playerId };
}

export function getRoom(code: string): Room | null {
  return rooms.get(code.toUpperCase()) ?? null;
}

export function joinRoom(
  code: string, name: string, avatar: string, color: string,
): { room: Room; playerId: string } {
  const room = getRoom(code);
  if (!room) throw new Error("Không tìm thấy phòng với mã này.");
  if (room.status !== "waiting") throw new Error("Phòng đã bắt đầu chơi.");
  if (room.players.length >= roomCapacity(room)) {
    throw new Error(`Phòng đã đủ ${roomCapacity(room)} người chơi.`);
  }
  const playerId = newPlayerId();
  room.players.push({ id: playerId, name, avatar, color: freeColor(room, color), isAI: false });
  touch(room);
  return { room, playerId };
}

export function addAI(code: string, hostId: string, difficulty: Difficulty): Room {
  const room = mustRoom(code);
  if (room.hostId !== hostId) throw new Error("Chỉ chủ phòng mới thêm được máy.");
  if (room.status !== "waiting") throw new Error("Phòng đã bắt đầu chơi.");
  if (room.players.length >= roomCapacity(room)) {
    throw new Error(`Phòng đã đủ ${roomCapacity(room)} người chơi.`);
  }
  const aiCount = room.players.filter((p) => p.isAI).length;
  // Máy dùng avatar meme (chỉ lưu id chuỗi, không import ảnh base64 phía máy chủ),
  // ưu tiên meme chưa ai trong phòng dùng.
  const usedAvatars = new Set(room.players.map((p) => p.avatar));
  const memeIds = Array.from({ length: 8 }, (_, i) => `meme-${i}`);
  const avatar = memeIds.find((id) => !usedAvatars.has(id)) ?? memeIds[(aiCount + 1) % 8];
  room.players.push({
    id: newPlayerId(), name: AI_NAMES[aiCount] ?? `Máy ${aiCount + 1}`,
    avatar, color: freeColor(room), isAI: true, difficulty,
  });
  touch(room);
  return room;
}

export function removePlayer(code: string, hostId: string, targetId: string): Room {
  const room = mustRoom(code);
  if (room.hostId !== hostId) throw new Error("Chỉ chủ phòng mới xóa được người chơi.");
  if (room.status !== "waiting") throw new Error("Phòng đã bắt đầu chơi.");
  room.players = room.players.filter((p) => p.id !== targetId || p.id === room.hostId);
  touch(room);
  return room;
}

export function startRoom(code: string, hostId: string): Room {
  const room = mustRoom(code);
  if (room.hostId !== hostId) throw new Error("Chỉ chủ phòng mới bắt đầu được ván chơi.");
  if (room.players.length < 3) throw new Error("Cần ít nhất 3 người chơi (có thể thêm máy).");
  room.game = createGame(room.players, undefined, room.mapMode ?? "standard");
  room.status = "playing";
  touch(room);
  return room;
}

export function updateRoomGame(
  code: string, playerId: string, game: GameState, baseVersion: number,
): { room: Room; conflict: boolean } {
  const room = mustRoom(code);
  if (!room.players.some((p) => p.id === playerId)) {
    throw new Error("Bạn không thuộc phòng này.");
  }
  if (baseVersion !== room.version) return { room, conflict: true };
  room.game = game;
  touch(room);
  return { room, conflict: false };
}

function mustRoom(code: string): Room {
  const room = getRoom(code);
  if (!room) throw new Error("Không tìm thấy phòng với mã này.");
  return room;
}
function touch(room: Room) {
  room.version += 1;
  room.updatedAt = Date.now();
}

/** Tạo phòng mới chứa sẵn ván đã lưu (ở trạng thái tạm dừng), người khôi phục giữ ghế chủ phòng cũ. */
export function createRoomFromSave(game: GameState, hostId: string): { room: Room; playerId: string } {
  const host = game.players.find((p) => p.id === hostId);
  if (!host || host.isAI) throw new Error("Ghế chủ phòng trong mã lưu không hợp lệ.");
  const pausedGame: GameState = { ...game, paused: true, pausedByName: host.name };
  const room: Room = {
    code: newCode(), hostId,
    mapMode: game.mapMode ?? (game.players.length > 4 ? "expansion" : "standard"),
    players: game.players.map((p) => ({
      id: p.id, name: p.name, avatar: p.avatar, color: p.color,
      isAI: p.isAI, difficulty: p.difficulty,
    })),
    status: "playing", game: pausedGame, version: 1, updatedAt: Date.now(),
    restored: true, claimedSeats: [hostId],
  };
  rooms.set(room.code, room);
  return { room, playerId: hostId };
}

/** Nhận lại một ghế người chơi thật chưa có người nhận trong phòng khôi phục. */
export function claimSeat(code: string, seatId: string): { room: Room; playerId: string } {
  const room = mustRoom(code);
  if (!room.restored || room.status !== "playing") {
    throw new Error("Phòng này không phải phòng khôi phục từ ván đã lưu.");
  }
  const seat = room.players.find((p) => p.id === seatId);
  if (!seat || seat.isAI) throw new Error("Ghế người chơi không hợp lệ.");
  room.claimedSeats = room.claimedSeats ?? [];
  if (room.claimedSeats.includes(seatId)) {
    throw new Error(`Ghế của ${seat.name} đã có người nhận. Hãy chọn ghế của chính bạn.`);
  }
  room.claimedSeats.push(seatId);
  touch(room);
  return { room, playerId: seatId };
}
