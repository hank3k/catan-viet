"use client";
import { useEffect, useRef, useState } from "react";
import {
  RESOURCES, RESOURCE_LABEL, type GameState, type Resource,
} from "@/lib/game";
import ResourceIcon from "./ResourceIcon";

const TERRAIN_LABEL: Record<string, string> = {
  wood: "Rừng", brick: "Đồi", sheep: "Đồng cỏ", wheat: "Cánh đồng",
  ore: "Núi", gold: "Ô vàng", desert: "Sa mạc", sea: "Biển",
};

/** Thời gian xúc xắc hiện trước khi thẻ tài nguyên xuất hiện (khớp DiceOverlay). */
export const DICE_OVERLAY_MS = 2200;
/** Thời gian thẻ tài nguyên ở lại để người chơi kịp nhìn. */
export const GAIN_OVERLAY_MS = 3400;

/**
 * Sau khi xúc xắc dừng, hiện thẻ tài nguyên BẠN nhận được ở lượt tung đó
 * (kèm nhà/thành phố nào sản xuất), để máy chơi nhanh cũng không bị lỡ.
 * Người chơi khác chỉ hiện tổng số thẻ nhận, không lộ loại tài nguyên.
 */
export default function ResourceGainOverlay(
  { game, myId }: { game: GameState | null; myId: string },
) {
  const [visibleId, setVisibleId] = useState<number | null>(null);
  const seenId = useRef<number | null>(null);
  const timers = useRef<number[]>([]);

  const production = game?.lastProduction ?? null;
  const productionId = production?.id ?? 0;

  useEffect(() => {
    if (!game) return;
    if (seenId.current === null) {
      seenId.current = productionId;
      return;
    }
    if (productionId === seenId.current) return;
    const isNew = productionId > seenId.current && production !== null;
    seenId.current = productionId;
    if (!isNew || !production || production.sum === 7) return;

    timers.current.forEach((t) => window.clearTimeout(t));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const delay = reduced ? 1550 : DICE_OVERLAY_MS + 50;
    timers.current = [
      window.setTimeout(() => setVisibleId(productionId), delay),
      window.setTimeout(
        () => setVisibleId((prev) => (prev === productionId ? null : prev)),
        delay + GAIN_OVERLAY_MS,
      ),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productionId, game !== null]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  if (!game || !production || visibleId !== production.id || production.sum === 7) {
    return null;
  }

  const myGains = production.gains[myId] ?? {};
  const myGold = production.gold[myId] ?? 0;
  const myCards = RESOURCES.filter((r) => (myGains[r] ?? 0) > 0);
  const mySources = production.sources.filter((src) => src.playerId === myId);
  const others = game.players
    .filter((p) => p.id !== myId)
    .map((p) => ({
      name: p.name,
      total: RESOURCES.reduce((sum, r) => sum + (production.gains[p.id]?.[r] ?? 0), 0)
        + (production.gold[p.id] ?? 0),
    }))
    .filter((o) => o.total > 0);
  const roller = game.players[game.currentPlayer];

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[65] flex justify-center px-3"
      role="status"
      aria-live="polite"
      aria-label={
        myCards.length || myGold
          ? `Bạn nhận được ${myCards.map((r) => `${myGains[r]} ${RESOURCE_LABEL[r]}`).join(", ")}${myGold ? ` và ${myGold} lượt chọn tài nguyên từ ô vàng` : ""}`
          : `Số ${production.sum}, bạn không nhận tài nguyên lượt này`
      }
    >
      <div className="gain-pop w-full max-w-xl rounded-3xl bg-slate-950/88 px-5 py-4 text-center shadow-2xl ring-2 ring-amber-400/70 backdrop-blur">
        <p className="text-base font-extrabold text-amber-200">
          🎲 {roller && roller.id === myId ? "Bạn" : roller?.name} tung ra {production.sum}
          {myCards.length || myGold
            ? " — bạn nhận được:"
            : " — bạn không nhận tài nguyên lượt này"}
        </p>
        {(myCards.length > 0 || myGold > 0) && (
          <div className="mt-3 flex flex-wrap items-end justify-center gap-3">
            {myCards.map((r: Resource) => (
              <div key={r} className="flex flex-col items-center">
                <div className="relative">
                  <ResourceIcon resource={r} className="h-16 w-16 rounded-2xl ring-2 ring-white/40 sm:h-20 sm:w-20" />
                  <span className="absolute -right-2 -top-2 rounded-full bg-amber-400 px-2 py-0.5 text-base font-black text-amber-950 shadow">
                    +{myGains[r]}
                  </span>
                </div>
                <span className="mt-1 text-sm font-extrabold text-white">
                  {RESOURCE_LABEL[r]}
                </span>
              </div>
            ))}
            {myGold > 0 && (
              <div className="flex flex-col items-center">
                <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-yellow-300 to-amber-600 text-4xl ring-2 ring-yellow-200 sm:h-20 sm:w-20">
                  ✨
                  <span className="absolute -right-2 -top-2 rounded-full bg-amber-400 px-2 py-0.5 text-base font-black text-amber-950 shadow">
                    +{myGold}
                  </span>
                </div>
                <span className="mt-1 text-sm font-extrabold text-yellow-200">
                  Chọn tài nguyên
                </span>
              </div>
            )}
          </div>
        )}
        {mySources.length > 0 && (
          <p className="mt-3 text-sm font-semibold text-slate-200">
            Từ{" "}
            {mySources
              .map((src) =>
                `${src.building === "city" ? "thành phố" : "nhà"} kề ô ${TERRAIN_LABEL[src.terrain] ?? src.terrain}${src.number ? ` số ${src.number}` : ""}`)
              .join(" · ")}
          </p>
        )}
        {others.length > 0 && (
          <p className="mt-1.5 text-sm font-semibold text-slate-400">
            {others.map((o) => `${o.name} +${o.total} thẻ`).join(" · ")}
          </p>
        )}
      </div>
    </div>
  );
}
