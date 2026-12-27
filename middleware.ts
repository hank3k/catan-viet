import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, ACCESS_HINT_COOKIE, ACCESS_PARAM, accessToken } from "@/lib/access";

const PUBLIC_PATHS = ["/mo-khoa", "/api/access", "/robots.txt"];

export async function middleware(request: NextRequest) {
  const code = process.env.GAME_ACCESS_CODE;
  if (!code) return NextResponse.next(); // chưa đặt mã (môi trường phát triển) thì mở

  const { pathname, searchParams } = request.nextUrl;
  const expected = await accessToken(code);

  // Link kèm mã đúng (?vao=...): mở khóa bằng cookie rồi bỏ mã khỏi địa chỉ.
  const supplied = searchParams.get(ACCESS_PARAM);
  if (supplied === code) {
    const url = request.nextUrl.clone();
    url.searchParams.delete(ACCESS_PARAM);
    const response = NextResponse.redirect(url);
    const cookieOpts = {
      path: "/", maxAge: 60 * 60 * 24 * 180, sameSite: "lax" as const,
      secure: request.nextUrl.protocol === "https:",
    };
    response.cookies.set(ACCESS_COOKIE, expected, { ...cookieOpts, httpOnly: true });
    // Cookie gợi ý để trang tạo link mời kèm mã cho bạn bè.
    response.cookies.set(ACCESS_HINT_COOKIE, code, cookieOpts);
    return response;
  }

  if (PUBLIC_PATHS.some((p) => pathname === p)) return NextResponse.next();
  if (request.cookies.get(ACCESS_COOKIE)?.value === expected) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Trò chơi riêng tư. Hãy mở link mời có kèm mã truy cập." },
      { status: 401 },
    );
  }
  const url = request.nextUrl.clone();
  url.pathname = "/mo-khoa";
  url.search = "";
  // Giữ lại mã phòng để sau khi mở khóa vào thẳng phòng được mời.
  const room = searchParams.get("room");
  if (room) url.searchParams.set("room", room);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
