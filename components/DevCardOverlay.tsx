"use client";
import { useEffect, useRef, useState } from "react";
import { DEV_LABEL, DEV_DESCRIPTION, type DevCardType, type GameState } from "@/lib/game";

export const DEV_META: Record<DevCardType, { icon: string; short: string; card: string; chip: string }> = {
  knight: {
    icon: "⚔️", short: "Hiệp sĩ",
    card: "from-rose-500 via-red-600 to-rose-900 ring-rose-300/70",
    chip: "bg-rose-500/25 ring-rose-300/50 hover:bg-rose-500/40",
  },
  roadBuilding: {
    icon: "🛤️", short: "Xây đường",
    card: "from-sky-500 via-blue-600 to-blue-900 ring-sky-300/70",
    chip: "bg-sky-500/25 ring-sky-300/50 hover:bg-sky-500/40",
  },
  yearOfPlenty: {
    icon: "🌟", short: "Năm bội thu",
    card: "from-emerald-500 via-green-600 to-emerald-900 ring-emerald-300/70",
    chip: "bg-emerald-500/25 ring-emerald-300/50 hover:bg-emerald-500/40",
  },
  monopoly: {
    icon: "👑", short: "Độc quyền",
    card: "from-violet-500 via-purple-600 to-purple-900 ring-violet-300/70",
    chip: "bg-violet-500/25 ring-violet-300/50 hover:bg-violet-500/40",
  },
  victoryPoint: {
    icon: "🏆", short: "Điểm thắng",
    card: "from-amber-400 via-yellow-500 to-amber-700 ring-amber-200/80",
    chip: "bg-amber-400/25 ring-amber-300/60 hover:bg-amber-400/40",
  },
};

/**
 * Popup thẻ phát triển vừa mua của người chơi local.
 * Chỉ hiện khi số thẻ của mình thật sự tăng so với lần đầu quan sát
 * (không hiện khi tải lại trang, không hiện thẻ của đối thủ).
 */
export default function DevCardOverlay({ game, myId }: { game: GameState | null; myId: string }) {
  const [shown, setShown] = useState<{ type: DevCardType; seq: number } | null>(null);
  const seen = useRef<{ key: string; count: number } | null>(null);
  const seq = useRef(0);

  const me = game?.players.find((p) => p.id === myId) ?? null;
  const count = me?.devCards.length ?? 0;
  const last = me && count > 0 ? me.devCards[count - 1] : null;
  const key = game ? `${myId}|${game.players.map((p) => p.id).join(",")}` : "";

  useEffect(() => {
    if (!game || !me) return;
    if (!seen.current || seen.current.key !== key) {
      seen.current = { key, count };
      return;
    }
    const prev = seen.current.count;
    seen.current = { key, count };
    if (count <= prev || !last) return;
    seq.current += 1;
    const currentSeq = seq.current;
    setShown({ type: last.type, seq: currentSeq });
    const timer = window.setTimeout(() => {
      setShown((s) => (s && s.seq === currentSeq ? null : s));
    }, 2400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, key, game !== null]);

  if (!shown) return null;
  const meta = DEV_META[shown.type];

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center px-4"
      role="status"
      aria-live="polite"
      aria-label={`Bạn vừa mua thẻ phát triển ${DEV_LABEL[shown.type]}`}
    >
      <div className="dice-overlay-bg absolute inset-0" />
      <div className="relative flex flex-col items-center text-center [perspective:900px]">
        <p className="mb-4 rounded-full bg-slate-950/70 px-5 py-1.5 text-lg font-extrabold text-white shadow-xl ring-1 ring-white/30 backdrop-blur">
          🃏 Bạn vừa mua thẻ phát triển
        </p>
        <div
          key={shown.seq}
          className={`dev-card-pop w-60 rounded-[1.6rem] bg-gradient-to-br ${meta.card} p-5 shadow-[0_30px_60px_rgba(0,0,0,0.6)] ring-4 sm:w-64`}
        >
          <div className="rounded-[1.2rem] bg-black/25 px-4 py-6 ring-1 ring-white/40">
            <div className="text-7xl leading-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.5)]">{meta.icon}</div>
            <div className="mt-4 text-2xl font-black text-white drop-shadow">{DEV_LABEL[shown.type]}</div>
            <p className="mt-2 text-sm font-semibold leading-relaxed text-white/90">
              {DEV_DESCRIPTION[shown.type]}
            </p>
            {shown.type === "victoryPoint" && (
              <p className="mt-2 rounded-full bg-black/35 px-3 py-1 text-xs font-extrabold text-amber-100">
                🤫 Điểm bí mật — đối thủ không biết
              </p>
            )}
          </div>
        </div>
        <p className="mt-4 text-base font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
          Thẻ đã nằm cùng tài nguyên của bạn, dưới tên người chơi.
        </p>
      </div>
    </div>
  );
}
