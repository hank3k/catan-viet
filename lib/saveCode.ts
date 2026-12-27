// Mã lưu ván: trạng thái ván được rút gọn, nén Brotli rồi mã hóa AES-256-GCM
// phía máy chủ. Mã chứa tài nguyên bí mật của mọi người chơi nên bắt buộc mã
// hóa thật, không phải base64 thuần. Khóa suy ra từ GAME_SAVE_SECRET (SHA-256).
//
// Phiên bản 2 (tiền tố CATAN2.) ngắn hơn nhiều lần so với bản 1 vì:
// - Không chứa hình học bàn cờ (đỉnh/cạnh/tọa độ suy ra được khi khôi phục),
//   chỉ giữ địa hình + thẻ số từng ô và vị trí cảng.
// - Nhật ký chỉ giữ 30 dòng gần nhất thay vì tối đa 200 dòng.
// - Nén Brotli trước khi mã hóa (mã hóa xong thì không nén được nữa).
// Mã cũ CATAN1. vẫn khôi phục được bình thường.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";
import { rebuildBoard } from "./game";
import type { GameState, MapMode, Port, Resource, Terrain } from "./game";

export interface SavePayload {
  v: 1;
  mode: "ai" | "online";
  /** Ghế chủ phòng (trực tuyến) hoặc ghế người chơi (chơi với máy). */
  hostId: string;
  myId: string;
  savedAt: number;
  game: GameState;
}

export const SAVE_PREFIX = "CATAN2.";
const LEGACY_SAVE_PREFIX = "CATAN1.";
/** Số dòng nhật ký giữ lại trong mã lưu ván. */
const SAVED_LOG_LINES = 30;

const TERRAIN_TO_CODE: Record<Terrain, string> = {
  wood: "W", brick: "B", sheep: "S", wheat: "H", ore: "O",
  desert: "D", sea: "~", gold: "G",
};
const CODE_TO_TERRAIN: Record<string, Terrain> = Object.fromEntries(
  Object.entries(TERRAIN_TO_CODE).map(([terrain, code]) => [code, terrain as Terrain]),
);

/** Dạng gọn của ván chơi nằm trong mã CATAN2. */
interface CompactSave {
  v: 2;
  mode: "ai" | "online";
  hostId: string;
  myId: string;
  savedAt: number;
  /** Mọi trường của GameState trừ board và log (log đã rút gọn). */
  game: Omit<GameState, "board" | "log"> & { log: string[] };
  board: {
    /** Địa hình từng ô, mỗi ô một ký tự, đúng thứ tự id của ô. */
    terrains: string;
    /** Thẻ số từng ô; 0 nghĩa là ô không có số (sa mạc/biển). */
    numbers: number[];
    /** Cảng: [id giao điểm, loại cảng, tỷ lệ, id cảng]. */
    ports: [number, Resource | "any", 2 | 3, number][];
  };
}

export function getSaveSecret(): string {
  return (
    process.env.GAME_SAVE_SECRET ||
    process.env.GAME_ACCESS_CODE ||
    "catan-viet-khoa-phat-trien-cuc-bo"
  );
}

function keyFromSecret(secret: string): Buffer {
  return createHash("sha256").update(`catan-viet-save:${secret}`).digest();
}

function encrypt(plain: Buffer, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFromSecret(secret), iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

function decrypt(body: string, secret: string): Buffer {
  let raw: Buffer;
  try {
    raw = Buffer.from(body, "base64url");
  } catch {
    throw new Error("Mã lưu ván bị hỏng, không đọc được.");
  }
  if (raw.length < 12 + 16 + 2) throw new Error("Mã lưu ván bị hỏng hoặc thiếu ký tự.");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const encrypted = raw.subarray(28);
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyFromSecret(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  } catch {
    throw new Error("Mã lưu ván không hợp lệ hoặc đã bị sửa đổi.");
  }
}

function compactPayload(payload: SavePayload): CompactSave {
  const { board, log, ...rest } = payload.game;
  return {
    v: 2,
    mode: payload.mode,
    hostId: payload.hostId,
    myId: payload.myId,
    savedAt: payload.savedAt,
    game: { ...rest, log: log.slice(-SAVED_LOG_LINES) },
    board: {
      terrains: board.hexes.map((h) => TERRAIN_TO_CODE[h.terrain]).join(""),
      numbers: board.hexes.map((h) => h.number ?? 0),
      ports: board.vertices
        .filter((v) => v.port)
        .map((v) => [v.id, v.port!.type, v.port!.ratio, v.port!.id ?? -1]),
    },
  };
}

function expandPayload(compact: CompactSave): SavePayload {
  const mapMode: MapMode = compact.game.mapMode === "expansion" ? "expansion" : "standard";
  const terrains = [...compact.board.terrains].map((code) => {
    const terrain = CODE_TO_TERRAIN[code];
    if (!terrain) throw new Error("Mã lưu ván không chứa một ván chơi hợp lệ.");
    return terrain;
  });
  const numbers = compact.board.numbers.map((n) => (n === 0 ? null : n));
  const ports = compact.board.ports.map(([vertexId, type, ratio, id]) => {
    const port: Port = id >= 0 ? { id, type, ratio } : { type, ratio };
    return { vertexId, port };
  });
  const board = rebuildBoard(mapMode, terrains, numbers, ports);
  return {
    v: 1,
    mode: compact.mode,
    hostId: compact.hostId,
    myId: compact.myId,
    savedAt: compact.savedAt,
    game: { ...compact.game, board },
  };
}

export function encodeSave(payload: SavePayload, secret: string = getSaveSecret()): string {
  const json = Buffer.from(JSON.stringify(compactPayload(payload)), "utf8");
  const compressed = brotliCompressSync(json, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  });
  return SAVE_PREFIX + encrypt(compressed, secret);
}

export function decodeSave(code: string, secret: string = getSaveSecret()): SavePayload {
  const text = code.trim();
  const isV2 = text.startsWith(SAVE_PREFIX);
  if (!isV2 && !text.startsWith(LEGACY_SAVE_PREFIX)) {
    throw new Error(
      "Mã lưu ván không đúng định dạng. Hãy dán nguyên mã bắt đầu bằng CATAN2. (mã cũ CATAN1. vẫn dùng được).",
    );
  }
  const plain = decrypt(text.slice(isV2 ? SAVE_PREFIX.length : LEGACY_SAVE_PREFIX.length), secret);
  let parsed: unknown;
  try {
    const json = isV2
      ? brotliDecompressSync(plain, { maxOutputLength: 2_000_000 }).toString("utf8")
      : plain.toString("utf8");
    parsed = JSON.parse(json);
  } catch {
    throw new Error("Mã lưu ván bị hỏng, không đọc được.");
  }
  let payload: SavePayload;
  if (isV2) {
    const compact = parsed as CompactSave;
    if (!compact || compact.v !== 2 || !compact.game || !compact.board) {
      throw new Error("Mã lưu ván không chứa một ván chơi hợp lệ.");
    }
    payload = expandPayload(compact);
  } else {
    payload = parsed as SavePayload;
  }
  if (!isValidSavePayload(payload)) {
    throw new Error("Mã lưu ván không chứa một ván chơi hợp lệ.");
  }
  return payload;
}

/** Kiểm tra cấu trúc cơ bản của dữ liệu ván trong mã lưu. */
export function isValidSavePayload(value: unknown): value is SavePayload {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<SavePayload>;
  if (p.v !== 1 || (p.mode !== "ai" && p.mode !== "online")) return false;
  if (typeof p.hostId !== "string" || typeof p.myId !== "string") return false;
  const g = p.game as GameState | undefined;
  if (!g || typeof g !== "object") return false;
  const expansion = g.mapMode === "expansion";
  if (g.mapMode !== undefined && g.mapMode !== "standard" && !expansion) return false;
  if (!Array.isArray(g.players) || g.players.length < 3 ||
      g.players.length > (expansion ? 6 : 4)) return false;
  if (!g.board || !Array.isArray(g.board.hexes) ||
      g.board.hexes.length !== (expansion ? 71 : 19)) return false;
  if (!Array.isArray(g.board.vertices) || !Array.isArray(g.board.edges)) return false;
  if (typeof g.phase !== "string" || typeof g.currentPlayer !== "number") return false;
  if (!g.players.every((pl) => pl && typeof pl.id === "string" && typeof pl.name === "string")) {
    return false;
  }
  return g.players.some((pl) => pl.id === p.hostId);
}
