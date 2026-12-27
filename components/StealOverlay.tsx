"use client";
import { useEffect, useRef, useState } from "react";
import { RESOURCE_LABEL, type GameState, type Resource } from "@/lib/game";
import { RESOURCE_IMAGE } from "@/lib/resourceImages";

const RESOURCE_CARD: Record<Resource, string> = {
  wood: "from-green-500 via-emerald-700 to-green-950 ring-green-300/70",
  brick: "from-orange-500 via-red-700 to-orange-950 ring-orange-300/70",
  sheep: "from-lime-400 via-green-600 to-lime-900 ring-lime-200/70",
  wheat: "from-amber-400 via-yellow-600 to-amber-900 ring-amber-200/80",
  ore: "from-slate-400 via-slate-600 to-slate-950 ring-slate-200/70",
};

interface ShownSteal {
  id: number;
  resource: Resource;
  mine: boolean;
  otherName: string;
}

/**
 * Popup thẻ tài nguyên vừa cướp / bị cướp.
 * Chỉ hai người liên quan thấy loại thẻ; người chơi khác không thấy.
 */
export default function StealOverlay({ game, myId }: { game: GameState | null; myId: string }) {
  const [shown, setShown] = useState<ShownSteal | null>(null);
  const seen = useRef<{ key: string; id: number } | null>(null);

  const lastSteal = game?.lastSteal ?? null;
  const key = game ? `${myId}|${game.players.map((p) => p.id).join(",")}` : "";

  useEffect(() => {
    if (!game) return;
    const id = lastSteal?.id ?? 0;
    if (!seen.current || seen.current.key !== key) {
      // Lần đầu quan sát: nếu ván vừa có một vụ cướp (ví dụ trạng thái đồng bộ
      // về theo đợt hoặc mới tải lại trang), vẫn hiện popup một lần cho rõ.
      seen.current = { key, id: Math.max(0, id - 1) };
    }
    if (id <= seen.current.id) return;
    seen.current = { key, id };
    if (!lastSteal || (lastSteal.byId !== myId && lastSteal.fromId !== myId)) return;
    const mine = lastSteal.byId === myId;
    const otherId = mine ? lastSteal.fromId : lastSteal.byId;
    const otherName = game.players.find((p) => p.id === otherId)?.name ?? "Đối thủ";
    setShown({ id, resource: lastSteal.resource, mine, otherName });
    const timer = window.setTimeout(() => {
      setShown((s) => (s && s.id === id ? null : s));
    }, 3200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastSteal?.id, key, game !== null]);

  if (!shown) return null;
  const label = RESOURCE_LABEL[shown.resource];

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center px-4"
      role="status"
      aria-live="polite"
      aria-label={shown.mine
        ? `Bạn cướp được 1 ${label} từ ${shown.otherName}`
        : `${shown.otherName} đã cướp của bạn 1 ${label}`}
    >
      <div className="dice-overlay-bg absolute inset-0" />
      <div className="relative flex flex-col items-center text-center [perspective:900px]">
        <p className="mb-4 rounded-full bg-slate-950/70 px-5 py-1.5 text-lg font-extrabold text-white shadow-xl ring-1 ring-white/30 backdrop-blur">
          {shown.mine ? `🦹 Bạn cướp được từ ${shown.otherName}` : `😱 ${shown.otherName} đã cướp của bạn`}
        </p>
        <div
          key={shown.id}
          className={`dev-card-pop w-56 rounded-[1.6rem] bg-gradient-to-br ${RESOURCE_CARD[shown.resource]} p-5 shadow-[0_30px_60px_rgba(0,0,0,0.6)] ring-4 sm:w-60`}
        >
          <div className="rounded-[1.2rem] bg-black/25 px-4 py-6 ring-1 ring-white/40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={RESOURCE_IMAGE[shown.resource]}
              alt={label}
              className="mx-auto h-28 w-28 rounded-3xl object-cover shadow-[0_12px_24px_rgba(0,0,0,0.5)] ring-2 ring-white/50"
            />
            <div className="mt-4 text-3xl font-black text-white drop-shadow">1 {label}</div>
          </div>
        </div>
        <p className="mt-4 text-base font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
          {shown.mine
            ? "Thẻ đã vào kho tài nguyên của bạn."
            : "Thẻ đã rời khỏi kho tài nguyên của bạn."}
        </p>
      </div>
    </div>
  );
}
