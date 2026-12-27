"use client";
import { useEffect, useRef, useState } from "react";
import { DEV_LABEL, RESOURCE_LABEL, type GameState } from "@/lib/game";
import { DEV_META } from "@/components/DevCardOverlay";
import Avatar from "@/components/Avatar";
import ResourceIcon from "@/components/ResourceIcon";

/**
 * Popup thông báo cho MỌI người chơi khi có ai chơi thẻ phát triển,
 * kèm hiệu ứng cụ thể (hiệp sĩ di chuyển kẻ cướp, độc quyền thu bao nhiêu thẻ…).
 */
export default function DevCardPlayOverlay({ game, myId }: { game: GameState | null; myId: string }) {
  const [shownId, setShownId] = useState<number | null>(null);
  const seen = useRef<{ key: string; id: number } | null>(null);

  const play = game?.lastDevCardPlay ?? null;
  const key = game ? `${myId}|${game.players.map((p) => p.id).join(",")}` : "";

  useEffect(() => {
    if (!game) return;
    const id = play?.id ?? 0;
    if (!seen.current || seen.current.key !== key) {
      seen.current = { key, id: Math.max(0, id - 1) };
    }
    if (id <= seen.current.id) return;
    seen.current = { key, id };
    if (!play) return;
    setShownId(id);
    const timer = window.setTimeout(() => {
      setShownId((s) => (s === id ? null : s));
    }, 3400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play?.id, key, game !== null]);

  if (!game || !play || shownId !== play.id) return null;
  const by = game.players.find((p) => p.id === play.byId);
  if (!by) return null;
  const meta = DEV_META[play.type];
  const mine = play.byId === myId;

  let effect: React.ReactNode = null;
  if (play.type === "knight") {
    effect = (
      <>
        🦹 Kẻ cướp sắp di chuyển!
        {play.knightsTotal ? ` (Hiệp sĩ thứ ${play.knightsTotal} của ${mine ? "bạn" : by.name})` : ""}
      </>
    );
  } else if (play.type === "roadBuilding") {
    effect = <>🛤️ Xây miễn phí {play.freeRoads ?? 2} đoạn đường!</>;
  } else if (play.type === "yearOfPlenty" && play.resources?.length) {
    effect = (
      <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
        Nhận
        {play.resources.map((r, i) => (
          <span
            key={i}
            className="inline-flex items-center gap-1 rounded-full bg-black/30 py-0.5 pl-0.5 pr-2 font-extrabold"
          >
            <ResourceIcon resource={r} className="h-6 w-6 rounded-full" />
            {RESOURCE_LABEL[r]}
          </span>
        ))}
        từ ngân hàng!
      </span>
    );
  } else if (play.type === "monopoly" && play.resources?.length) {
    const r = play.resources[0];
    effect = (
      <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
        Thu toàn bộ
        <span className="inline-flex items-center gap-1 rounded-full bg-black/30 py-0.5 pl-0.5 pr-2 font-extrabold">
          <ResourceIcon resource={r} className="h-6 w-6 rounded-full" />
          {RESOURCE_LABEL[r]}
        </span>
        của mọi người: <strong>{play.taken ?? 0} thẻ</strong>!
      </span>
    );
  }

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center px-4"
      role="status"
      aria-live="polite"
      aria-label={`${by.name} đã chơi thẻ ${DEV_LABEL[play.type]}`}
    >
      <div className="dice-overlay-bg absolute inset-0" />
      <div className="relative flex flex-col items-center text-center [perspective:900px]">
        <div
          key={play.id}
          className={`dev-card-pop w-80 max-w-[calc(100vw-2rem)] rounded-[1.6rem] bg-gradient-to-br p-5 shadow-[0_30px_60px_rgba(0,0,0,0.6)] ring-4 ${meta.card}`}
        >
          <div className="rounded-[1.2rem] bg-black/25 px-4 py-5 ring-1 ring-white/40 text-white">
            <div className="text-6xl leading-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.5)]">
              {meta.icon}
            </div>
            <div className="mt-3 flex items-center justify-center gap-2 text-lg font-black drop-shadow">
              <Avatar avatar={by.avatar} className="h-9 w-9" />
              <span>{mine ? "Bạn" : by.name} đã chơi thẻ</span>
            </div>
            <div className="mt-1 text-2xl font-black uppercase tracking-wide drop-shadow">
              {DEV_LABEL[play.type]}
            </div>
            {effect && (
              <p className="mx-auto mt-3 w-fit max-w-full rounded-2xl bg-black/35 px-3 py-1.5 text-sm font-bold text-white">
                {effect}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
