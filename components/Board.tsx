"use client";
import { GameState, Terrain, RESOURCE_LABEL, pips } from "@/lib/game";
import { RESOURCE_IMAGE } from "@/lib/resourceImages";

const TERRAIN_FILL: Record<Terrain, string> = {
  wood: "#2f7d3a", brick: "#c05a2e", sheep: "#8fce4e",
  wheat: "#e8b93c", ore: "#7d8aa0", desert: "#ecd28a",
};
const TERRAIN_ICON: Record<Terrain, string> = {
  wood: "🌲", brick: "🧱", sheep: "🐑", wheat: "🌾", ore: "⛰️", desert: "🏜️",
};

export interface BoardProps {
  state: GameState;
  validVertices?: Set<number>;
  validEdges?: Set<number>;
  robberSelectable?: boolean;
  onVertex?: (vid: number) => void;
  onEdge?: (edgeId: number) => void;
  onHex?: (hexId: number) => void;
}

function hexPoints(x: number, y: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = ((60 * i - 30) * Math.PI) / 180;
    pts.push(`${(x + r * Math.cos(ang)).toFixed(3)},${(y + r * Math.sin(ang)).toFixed(3)}`);
  }
  return pts.join(" ");
}

export default function Board({
  state, validVertices, validEdges, robberSelectable, onVertex, onEdge, onHex,
}: BoardProps) {
  const { board } = state;
  const colorOf = (pid: string) =>
    state.players.find((p) => p.id === pid)?.color ?? "#333";
  // Mỗi cảng gồm hai giao điểm ven biển; vẽ một huy hiệu chung nối tới cả hai.
  const portGroups = (() => {
    const groups = new Map<string, typeof board.vertices>();
    for (const v of board.vertices) {
      if (!v.port) continue;
      const key = v.port.id !== undefined ? `port-${v.port.id}` : `vertex-${v.id}`;
      groups.set(key, [...(groups.get(key) ?? []), v]);
    }
    return [...groups.entries()].map(([key, vs]) => {
      const mx = vs.reduce((sum, v) => sum + v.x, 0) / vs.length;
      const my = vs.reduce((sum, v) => sum + v.y, 0) / vs.length;
      const len = Math.hypot(mx, my) || 1;
      return {
        key, vertices: vs, port: vs[0].port!,
        px: mx + (mx / len) * 0.62, py: my + (my / len) * 0.62,
      };
    });
  })();

  return (
    <svg
      viewBox="-5.9 -5.5 11.8 11"
      className="h-auto w-full select-none"
      role="img"
      aria-label="Bàn cờ Catan gồm 19 ô lục giác"
    >
      <defs>
        <radialGradient id="sea" cx="50%" cy="45%" r="65%">
          <stop offset="0%" stopColor="#1b7fa8" />
          <stop offset="70%" stopColor="#0e5a80" />
          <stop offset="100%" stopColor="#083d5c" />
        </radialGradient>
        {board.hexes.map((hex) => (
          <clipPath key={`clip-hex-${hex.id}`} id={`clip-hex-${hex.id}`}>
            <circle cx={hex.x} cy={hex.y - 0.2} r="0.34" />
          </clipPath>
        ))}
        {portGroups.filter((g) => g.port.type !== "any").map((g) => (
          <clipPath key={`clip-${g.key}`} id={`clip-${g.key}`}>
            <circle cx={g.px} cy={g.py - 0.1} r="0.17" />
          </clipPath>
        ))}
      </defs>
      <rect x="-5.9" y="-5.5" width="11.8" height="11" fill="url(#sea)" rx="0.4" />
      <circle cx="0" cy="0" r="5.15" fill="none" stroke="#ffffff33" strokeWidth="0.05" />
      <circle cx="0" cy="0" r="4.85" fill="#f3dfae" opacity="0.55" />

      {/* Các ô lục giác */}
      {board.hexes.map((hex) => (
        <g key={hex.id}>
          <polygon
            points={hexPoints(hex.x, hex.y, 0.97)}
            fill={TERRAIN_FILL[hex.terrain]}
            stroke="#00000033"
            strokeWidth="0.03"
          />
          {hex.terrain === "desert" ? (
            <text x={hex.x} y={hex.y - 0.05} textAnchor="middle" fontSize="0.5">
              {TERRAIN_ICON.desert}
            </text>
          ) : (
            <g>
              <circle cx={hex.x} cy={hex.y - 0.2} r="0.36" fill="#ffffff55" />
              <image
                href={RESOURCE_IMAGE[hex.terrain]}
                x={hex.x - 0.34} y={hex.y - 0.54} width="0.68" height="0.68"
                clipPath={`url(#clip-hex-${hex.id})`}
                preserveAspectRatio="xMidYMid slice"
              >
                <title>{RESOURCE_LABEL[hex.terrain]}</title>
              </image>
              <circle cx={hex.x} cy={hex.y - 0.2} r="0.34" fill="none" stroke="#ffffffaa" strokeWidth="0.025" />
            </g>
          )}
          {hex.number !== null && (
            <g>
              <circle
                cx={hex.x} cy={hex.y + 0.42} r="0.27"
                fill="#fdf6e0" stroke="#b89b5e" strokeWidth="0.03"
              />
              <text
                x={hex.x} y={hex.y + 0.47} textAnchor="middle"
                fontSize="0.3" fontWeight="800"
                fill={hex.number === 6 || hex.number === 8 ? "#c62828" : "#4a3b1a"}
              >
                {hex.number}
              </text>
              <text
                x={hex.x} y={hex.y + 0.66} textAnchor="middle"
                fontSize="0.16" letterSpacing="0.02"
                fill={hex.number === 6 || hex.number === 8 ? "#c62828" : "#8a744a"}
              >
                {"•".repeat(pips(hex.number))}
              </text>
            </g>
          )}
          {robberSelectable && hex.id !== state.robberHexId && (
            <polygon
              points={hexPoints(hex.x, hex.y, 0.97)}
              fill="#facc15" opacity="0.28"
              className="cursor-pointer"
              onClick={() => onHex?.(hex.id)}
            >
              <title>Đưa kẻ cướp tới ô này</title>
            </polygon>
          )}
        </g>
      ))}

      {/* Cảng giao dịch */}
      {portGroups.map((g) => (
        <g key={g.key}>
          {g.vertices.map((v) => (
            <line key={v.id} x1={v.x} y1={v.y} x2={g.px} y2={g.py} stroke="#fdf6e0" strokeWidth="0.05" strokeDasharray="0.09 0.07" />
          ))}
          <circle cx={g.px} cy={g.py} r="0.34" fill="#0a3a56" stroke="#fdf6e0" strokeWidth="0.045" />
          {g.port.type === "any" ? (
            <text x={g.px} y={g.py - 0.02} textAnchor="middle" fontSize="0.24">⚓</text>
          ) : (
            <image
              href={RESOURCE_IMAGE[g.port.type]}
              x={g.px - 0.17} y={g.py - 0.27} width="0.34" height="0.34"
              clipPath={`url(#clip-${g.key})`}
              preserveAspectRatio="xMidYMid slice"
            >
              <title>Cảng {RESOURCE_LABEL[g.port.type]} — cả hai giao điểm nối nét đứt đều được hưởng tỷ lệ này</title>
            </image>
          )}
          <text x={g.px} y={g.py + 0.24} textAnchor="middle" fontSize="0.19" fontWeight="700" fill="#fdf6e0">
            {g.port.ratio}:1
          </text>
        </g>
      ))}

      {/* Đường đã xây */}
      {board.edges.map((e) => {
        const owner = state.roads[e.id];
        if (!owner) return null;
        const a = board.vertices[e.v1];
        const b = board.vertices[e.v2];
        return (
          <g key={`road-${e.id}`}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fff" strokeWidth="0.21" strokeLinecap="round" opacity="0.85" />
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colorOf(owner)} strokeWidth="0.14" strokeLinecap="round" />
          </g>
        );
      })}

      {/* Cạnh có thể xây đường */}
      {validEdges && board.edges.filter((e) => validEdges.has(e.id)).map((e) => {
        const a = board.vertices[e.v1];
        const b = board.vertices[e.v2];
        return (
          <g key={`valid-edge-${e.id}`} className="cursor-pointer" onClick={() => onEdge?.(e.id)}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#facc15" strokeWidth="0.2" strokeLinecap="round" opacity="0.75" className="animate-pulse" />
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="0.5" />
            <title>Xây đường tại đây</title>
          </g>
        );
      })}

      {/* Kẻ cướp */}
      {(() => {
        const hex = board.hexes[state.robberHexId];
        return (
          <g>
            <circle cx={hex.x + 0.48} cy={hex.y - 0.42} r="0.3" fill="#1f2937" stroke="#f9fafb" strokeWidth="0.04" />
            <text x={hex.x + 0.48} y={hex.y - 0.3} textAnchor="middle" fontSize="0.36">🦹</text>
          </g>
        );
      })()}

      {/* Nhà và thành phố */}
      {Object.entries(state.buildings).map(([vid, b]) => {
        const v = board.vertices[Number(vid)];
        const color = colorOf(b.playerId);
        if (b.type === "city") {
          return (
            <g key={`b-${vid}`}>
              <path
                d={`M ${v.x - 0.3} ${v.y + 0.24} L ${v.x - 0.3} ${v.y - 0.05} L ${v.x - 0.08} ${v.y - 0.28} L ${v.x + 0.1} ${v.y - 0.28} L ${v.x + 0.1} ${v.y - 0.44} L ${v.x + 0.34} ${v.y - 0.44} L ${v.x + 0.34} ${v.y + 0.24} Z`}
                fill={color} stroke="#fff" strokeWidth="0.05" strokeLinejoin="round"
              />
              <text x={v.x + 0.02} y={v.y + 0.14} textAnchor="middle" fontSize="0.22">🏰</text>
            </g>
          );
        }
        return (
          <path
            key={`b-${vid}`}
            d={`M ${v.x - 0.24} ${v.y + 0.2} L ${v.x - 0.24} ${v.y - 0.04} L ${v.x} ${v.y - 0.3} L ${v.x + 0.24} ${v.y - 0.04} L ${v.x + 0.24} ${v.y + 0.2} Z`}
            fill={color} stroke="#fff" strokeWidth="0.05" strokeLinejoin="round"
          />
        );
      })}

      {/* Đỉnh có thể đặt nhà / nâng cấp */}
      {validVertices && [...validVertices].map((vid) => {
        const v = board.vertices[vid];
        return (
          <g key={`valid-v-${vid}`} className="cursor-pointer" onClick={() => onVertex?.(vid)}>
            <circle cx={v.x} cy={v.y} r="0.3" fill="#facc15" opacity="0.35" className="animate-ping" />
            <circle cx={v.x} cy={v.y} r="0.19" fill="#facc15" stroke="#fff" strokeWidth="0.05" />
            <title>Chọn vị trí này</title>
          </g>
        );
      })}
    </svg>
  );
}
