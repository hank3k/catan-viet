"use client";
import { useEffect, useRef, useState } from "react";
import type { GameState } from "@/lib/game";

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};

function Die({ value, rolling, delay }: { value: number; rolling: boolean; delay: string }) {
  const pips = new Set(PIP_POSITIONS[value].map(([x, y]) => `${x},${y}`));
  return (
    <div
      className={`dice-3d ${rolling ? "dice-rolling" : "dice-landed"}`}
      style={{ animationDelay: delay }}
      aria-hidden="true"
    >
      <div className="grid h-full w-full grid-cols-3 grid-rows-3 p-[14%]">
        {Array.from({ length: 9 }, (_, i) => {
          const x = i % 3;
          const y = Math.floor(i / 3);
          return (
            <span key={i} className="flex items-center justify-center">
              {pips.has(`${x},${y}`) && (
                <span className={`block h-[72%] w-[72%] rounded-full ${value === 1 ? "bg-rose-600" : "bg-slate-900"} shadow-[inset_0_2px_3px_rgba(255,255,255,0.55),0_1px_2px_rgba(0,0,0,0.45)]`} />
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

interface OverlayState {
  rollId: number;
  faces: [number, number];
  finalFaces: [number, number];
  rollerName: string;
  rolling: boolean;
}

/**
 * Lớp phủ xúc xắc giữa màn hình. Chỉ hiện khi diceRollId thật sự tăng
 * so với lần đầu quan sát (không hiện lại khi tải lại trang / re-render).
 */
export default function DiceOverlay({ game, myId }: { game: GameState | null; myId: string }) {
  const [overlay, setOverlay] = useState<OverlayState | null>(null);
  const seenRollId = useRef<number | null>(null);
  const timers = useRef<number[]>([]);

  const rollId = game?.diceRollId ?? 0;
  const dice = game?.dice ?? null;
  const roller = game
    ? game.players.find((pl) => pl.id === game.lastDiceRollerId)
      ?? game.players[game.currentPlayer]
    : null;
  const isRollOff = game?.lastDiceKind === "rolloff";
  const rollerName = roller ? (roller.id === myId ? "Bạn" : roller.name) : "";

  useEffect(() => {
    if (!game) return;
    if (seenRollId.current === null) {
      seenRollId.current = rollId;
      return;
    }
    if (rollId === seenRollId.current) return;
    const isNewRoll = rollId > seenRollId.current && dice !== null;
    seenRollId.current = rollId;
    if (!isNewRoll || !dice) return;

    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finalFaces: [number, number] = [dice[0], dice[1]];

    if (reduced) {
      setOverlay({ rollId, faces: finalFaces, finalFaces, rollerName, rolling: false });
      timers.current.push(window.setTimeout(() => setOverlay(null), 1500));
      return;
    }

    const randomFace = () => 1 + Math.floor(Math.random() * 6);
    setOverlay({
      rollId,
      faces: [randomFace(), randomFace()],
      finalFaces,
      rollerName,
      rolling: true,
    });
    const spin = window.setInterval(() => {
      setOverlay((prev) =>
        prev && prev.rollId === rollId && prev.rolling
          ? { ...prev, faces: [randomFace(), randomFace()] }
          : prev,
      );
    }, 90);
    timers.current.push(
      window.setTimeout(() => {
        window.clearInterval(spin);
        setOverlay((prev) =>
          prev && prev.rollId === rollId
            ? { ...prev, faces: prev.finalFaces, rolling: false }
            : prev,
        );
      }, 900),
    );
    timers.current.push(
      window.setTimeout(() => {
        window.clearInterval(spin);
        setOverlay((prev) => (prev && prev.rollId === rollId ? null : prev));
      }, 2200),
    );
    return () => window.clearInterval(spin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rollId, game !== null]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  if (!overlay) return null;
  const total = overlay.finalFaces[0] + overlay.finalFaces[1];
  const isSeven = total === 7 && !isRollOff;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center"
      role="status"
      aria-live="polite"
      aria-label={`${overlay.rollerName} tung xúc xắc được ${overlay.finalFaces[0]} cộng ${overlay.finalFaces[1]} bằng ${total}`}
    >
      <div className="dice-overlay-bg absolute inset-0" />
      <div className="relative flex flex-col items-center px-6 text-center">
        <p className="dice-overlay-label mb-4 rounded-full bg-slate-950/70 px-5 py-1.5 text-lg font-extrabold text-white shadow-xl ring-1 ring-white/30 backdrop-blur">
          🎲 {overlay.rollerName} {isRollOff ? "tung quyết định lượt" : "tung xúc xắc"}
        </p>
        <div className="flex items-center gap-5 sm:gap-8">
          <Die value={overlay.faces[0]} rolling={overlay.rolling} delay="0ms" />
          <Die value={overlay.faces[1]} rolling={overlay.rolling} delay="110ms" />
        </div>
        <div className={`mt-5 ${overlay.rolling ? "opacity-0" : "dice-total-pop"}`}>
          <div
            className={`dice-overlay-total text-[7rem] font-black leading-none drop-shadow-[0_10px_24px_rgba(0,0,0,0.65)] sm:text-[9rem] ${
              isSeven ? "text-rose-500" : "text-amber-300"
            }`}
            style={{ WebkitTextStroke: "3px rgba(15,23,42,0.85)" }}
          >
            {total}
          </div>
          <p className="dice-overlay-sub mt-1 text-xl font-extrabold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
            {overlay.finalFaces[0]} + {overlay.finalFaces[1]} = {total}
            {isSeven && <span className="text-rose-300"> · 🦹 Kẻ cướp xuất hiện!</span>}
          </p>
        </div>
      </div>
    </div>
  );
}
