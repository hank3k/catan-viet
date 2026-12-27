// Mã lưu ván: toàn bộ trạng thái ván được mã hóa AES-256-GCM phía máy chủ.
// Mã chứa tài nguyên bí mật của mọi người chơi nên bắt buộc mã hóa thật,
// không phải base64 thuần. Khóa suy ra từ GAME_SAVE_SECRET (băm SHA-256).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { GameState } from "./game";

export interface SavePayload {
  v: 1;
  mode: "ai" | "online";
  /** Ghế chủ phòng (trực tuyến) hoặc ghế người chơi (chơi với máy). */
  hostId: string;
  myId: string;
  savedAt: number;
  game: GameState;
}

export const SAVE_PREFIX = "CATAN1.";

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

export function encodeSave(payload: SavePayload, secret: string = getSaveSecret()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFromSecret(secret), iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return SAVE_PREFIX + Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decodeSave(code: string, secret: string = getSaveSecret()): SavePayload {
  const text = code.trim();
  if (!text.startsWith(SAVE_PREFIX)) {
    throw new Error("Mã lưu ván không đúng định dạng. Hãy dán nguyên mã bắt đầu bằng CATAN1.");
  }
  let raw: Buffer;
  try {
    raw = Buffer.from(text.slice(SAVE_PREFIX.length), "base64url");
  } catch {
    throw new Error("Mã lưu ván bị hỏng, không đọc được.");
  }
  if (raw.length < 12 + 16 + 2) throw new Error("Mã lưu ván bị hỏng hoặc thiếu ký tự.");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const encrypted = raw.subarray(28);
  let plain: string;
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyFromSecret(secret), iv);
    decipher.setAuthTag(tag);
    plain = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Mã lưu ván không hợp lệ hoặc đã bị sửa đổi.");
  }
  let payload: unknown;
  try {
    payload = JSON.parse(plain);
  } catch {
    throw new Error("Mã lưu ván bị hỏng, không đọc được.");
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
