import { NextRequest, NextResponse } from "next/server";
import { decodeSave } from "@/lib/saveCode";
import { createRoomFromSave } from "@/lib/rooms";

export const dynamic = "force-dynamic";

/**
 * Khôi phục ván từ mã lưu.
 * - Ván chơi với máy: trả trạng thái ván (ở trạng thái tạm dừng) + ghế người chơi.
 * - Ván trực tuyến: tạo phòng mới chứa sẵn ván, người khôi phục giữ ghế chủ phòng cũ,
 *   bạn bè vào bằng link mời rồi nhận lại ghế của mình.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const payload = decodeSave(String(body.code ?? ""));
    if (payload.mode === "online") {
      const { room, playerId } = createRoomFromSave(payload.game, payload.hostId);
      return NextResponse.json({ mode: "online", room, playerId });
    }
    const me = payload.game.players.find((p) => p.id === payload.myId);
    const game = {
      ...payload.game,
      paused: true,
      pausedByName: me?.name ?? "Người chơi",
    };
    return NextResponse.json({ mode: "ai", game, myId: payload.myId });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Không khôi phục được ván." },
      { status: 400 });
  }
}
