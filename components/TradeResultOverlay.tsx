"use client";
import { useEffect, useRef, useState } from "react";
import {
  RESOURCES, RESOURCE_LABEL,
  type GameState, type ResourceHand,
} from "@/lib/game";
import ResourceIcon from "@/components/ResourceIcon";
import Avatar from "@/components/Avatar";

function HandIcons({ hand }: { hand: Partial<ResourceHand> }) {
  const items = RESOURCES.filter((r) => (hand[r] ?? 0) > 0);
  if (!items.length) return <span className="font-bold">không có gì</span>;
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
      {items.map((r) => (
        <span
          key={r}
          className="inline-flex items-center gap-1 rounded-full bg-black/30 py-0.5 pl-0.5 pr-2 font-extrabold"
          title={`${hand[r]} ${RESOURCE_LABEL[r]}`}
        >
          <ResourceIcon resource={r} className="h-6 w-6 rounded-full" />
          ×{hand[r]}
        </span>
      ))}
    </span>
  );
}

/**
 * Popup kết quả giao dịch (đồng ý / từ chối) hiện cho MỌI người chơi cùng biết.
 */
export default function TradeResultOverlay({ game, myId }: { game: GameState | null; myId: string }) {
  const [shownId, setShownId] = useState<number | null>(null);
  const seen = useRef<{ key: string; id: number } | null>(null);

  const result = game?.lastTradeResult ?? null;
  const key = game ? `${myId}|${game.players.map((p) => p.id).join(",")}` : "";

  useEffect(() => {
    if (!game) return;
    const id = result?.id ?? 0;
    if (!seen.current || seen.current.key !== key) {
      seen.current = { key, id: Math.max(0, id - 1) };
    }
    if (id <= seen.current.id) return;
    seen.current = { key, id };
    if (!result) return;
    setShownId(id);
    const timer = window.setTimeout(() => {
      setShownId((s) => (s === id ? null : s));
    }, 3400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.id, key, game !== null]);

  if (!game || !result || shownId !== result.id) return null;
  const from = game.players.find((p) => p.id === result.fromId);
  const to = game.players.find((p) => p.id === result.toId);
  if (!from || !to) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center px-4"
      role="status"
      aria-live="polite"
      aria-label={result.accepted
        ? `${from.name} và ${to.name} đã giao dịch thành công`
        : `${to.name} đã từ chối đề xuất giao dịch của ${from.name}`}
    >
      <div className="dice-overlay-bg absolute inset-0" />
      <div className="relative flex flex-col items-center text-center [perspective:900px]">
        <div
          key={result.id}
          className={`dev-card-pop w-80 max-w-[calc(100vw-2rem)] rounded-[1.6rem] bg-gradient-to-br p-5 shadow-[0_30px_60px_rgba(0,0,0,0.6)] ring-4 ${
            result.accepted
              ? "from-emerald-500 via-green-700 to-emerald-950 ring-emerald-300/70"
              : "from-rose-500 via-red-700 to-rose-950 ring-rose-300/70"
          }`}
        >
          <div className="rounded-[1.2rem] bg-black/25 px-4 py-5 ring-1 ring-white/40 text-white">
            <div className="text-6xl leading-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.5)]">
              {result.accepted ? "🤝" : "🙅"}
            </div>
            <div className="mt-3 flex items-center justify-center gap-2 text-lg font-black drop-shadow">
              <Avatar avatar={from.avatar} className="h-9 w-9" />
              <span>{from.name}</span>
              <span className="text-2xl">{result.accepted ? "⇄" : "✕"}</span>
              <Avatar avatar={to.avatar} className="h-9 w-9" />
              <span>{to.name}</span>
            </div>
            {result.accepted ? (
              <div className="mt-3 space-y-2 text-sm font-semibold">
                <p>{from.name} đưa <HandIcons hand={result.give} /></p>
                <p>{to.name} đưa <HandIcons hand={result.get} /></p>
                <p className="rounded-full bg-black/35 px-3 py-1 text-sm font-extrabold text-emerald-100">
                  ✅ Giao dịch thành công!
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2 text-sm font-semibold">
                <p>
                  {from.name} đề xuất <HandIcons hand={result.give} /> lấy <HandIcons hand={result.get} />
                </p>
                <p className="rounded-full bg-black/35 px-3 py-1 text-sm font-extrabold text-rose-100">
                  ❌ {to.name} đã từ chối!
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
