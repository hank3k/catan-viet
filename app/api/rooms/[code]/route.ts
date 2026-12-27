import { NextRequest, NextResponse } from "next/server";
import {
  getRoom, joinRoom, addAI, removePlayer, startRoom, updateRoomGame, claimSeat,
} from "@/lib/rooms";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ code: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  const { code } = await ctx.params;
  const room = getRoom(code);
  if (!room) {
    return NextResponse.json({ error: "Không tìm thấy phòng với mã này." }, { status: 404 });
  }
  return NextResponse.json({ room });
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const { code } = await ctx.params;
  try {
    const body = await req.json();
    switch (body.action) {
      case "join": {
        const name = String(body.name ?? "").trim().slice(0, 24) || "Người chơi";
        const { room, playerId } = joinRoom(
          code, name, String(body.avatar ?? "meme-0").slice(0, 16), String(body.color ?? "#2563eb"));
        return NextResponse.json({ room, playerId });
      }
      case "addAI":
        return NextResponse.json({ room: addAI(code, body.playerId, body.difficulty ?? "medium") });
      case "removePlayer":
        return NextResponse.json({ room: removePlayer(code, body.playerId, body.targetId) });
      case "start":
      case "restart":
        return NextResponse.json({ room: startRoom(code, body.playerId) });
      case "claimSeat": {
        const { room, playerId } = claimSeat(code, String(body.seatId ?? ""));
        return NextResponse.json({ room, playerId });
      }
      case "update": {
        const { room, conflict } = updateRoomGame(
          code, body.playerId, body.game, Number(body.baseVersion));
        return NextResponse.json({ room, conflict }, { status: conflict ? 409 : 200 });
      }
      default:
        return NextResponse.json({ error: "Hành động không hợp lệ." }, { status: 400 });
    }
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Đã xảy ra lỗi." }, { status: 400 });
  }
}
