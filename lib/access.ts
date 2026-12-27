// Cổng truy cập riêng tư: chỉ ai có link kèm mã (hoặc nhập đúng mã) mới chơi được.
// Mã thật nằm trong biến môi trường GAME_ACCESS_CODE trên máy chủ, không có trong mã nguồn.
export const ACCESS_COOKIE = "catan-access";
export const ACCESS_HINT_COOKIE = "catan-access-hint";
export const ACCESS_PARAM = "vao";

export async function accessToken(code: string): Promise<string> {
  const data = new TextEncoder().encode(`catan-viet:${code}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
