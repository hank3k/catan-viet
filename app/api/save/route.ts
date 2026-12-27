import { NextRequest, NextResponse } from "next/server";
import { encodeSave, isValidSavePayload, SavePayload } from "@/lib/saveCode";

export const dynamic = "force-dynamic";

/** Tạo mã lưu ván đã mã hóa từ trạng thái ván hiện tại. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const payload: SavePayload = {
      v: 1,
      mode: body.mode,
      hostId: String(body.hostId ?? ""),
      myId: String(body.myId ?? body.hostId ?? ""),
      savedAt: Date.now(),
      game: body.game,
    };
    if (!isValidSavePayload(payload)) {
      return NextResponse.json(
        { error: "Trạng thái ván không hợp lệ, không lưu được." }, { status: 400 });
    }
    return NextResponse.json({ code: encodeSave(payload) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Đã xảy ra lỗi khi lưu ván." },
      { status: 400 });
  }
}
