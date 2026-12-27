import { NextRequest, NextResponse } from "next/server";
import { createRoom } from "@/lib/rooms";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim().slice(0, 24) || "Người chơi";
    const avatar = String(body.avatar ?? "meme-0").slice(0, 16);
    const color = String(body.color ?? "#e11d48");
    const mapMode = body.mapMode === "expansion" ? "expansion" : "standard";
    const { room, playerId } = createRoom(name, avatar, color, mapMode);
    return NextResponse.json({ room, playerId });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Đã xảy ra lỗi." }, { status: 400 });
  }
}
