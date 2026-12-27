import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, ACCESS_HINT_COOKIE, accessToken } from "@/lib/access";

export async function POST(request: NextRequest) {
  const expectedCode = process.env.GAME_ACCESS_CODE;
  if (!expectedCode) return NextResponse.json({ ok: true });
  const body = await request.json().catch(() => ({}));
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (code !== expectedCode) {
    return NextResponse.json(
      { error: "Mã truy cập chưa đúng. Hãy kiểm tra lại link mời bạn nhận được." },
      { status: 401 },
    );
  }
  const response = NextResponse.json({ ok: true });
  const cookieOpts = {
    path: "/", maxAge: 60 * 60 * 24 * 180, sameSite: "lax" as const,
    secure: request.nextUrl.protocol === "https:",
  };
  response.cookies.set(ACCESS_COOKIE, await accessToken(expectedCode), {
    ...cookieOpts, httpOnly: true,
  });
  response.cookies.set(ACCESS_HINT_COOKIE, expectedCode, cookieOpts);
  return response;
}
