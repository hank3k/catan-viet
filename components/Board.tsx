"use client";
import { GameState, Terrain, RESOURCE_LABEL, TERRAIN_LABEL, mapModeOf, pips } from "@/lib/game";
import { RESOURCE_IMAGE } from "@/lib/resourceImages";
import { TERRAIN_IMAGE } from "@/lib/terrainImages";

const TERRAIN_FILL: Record<Terrain, string> = {
  wood: "#2f7d3a", brick: "#c05a2e", sheep: "#8fce4e",
  wheat: "#e8b93c", ore: "#7d8aa0", desert: "#ecd28a",
  sea: "#0e5a80", gold: "#f5c542",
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

/** Hoạ tiết sóng biển vẽ bằng đường cong SVG, lệch nhẹ theo từng ô cho tự nhiên. */
function wavePaths(hexId: number, x: number, y: number): string[] {
  const shift = ((hexId * 37) % 5 - 2) * 0.06;
  return [-0.42, 0, 0.42].map((dy, i) => {
    const sx = x - 0.45 + shift + (i % 2) * 0.12;
    const sy = y + dy;
    return `M ${sx.toFixed(3)} ${sy.toFixed(3)} q 0.15 -0.13 0.3 0 q 0.15 0.13 0.3 0`;
  });
}

export default function Board({
  state, validVertices, validEdges, robberSelectable, onVertex, onEdge, onHex,
}: BoardProps) {
  const { board } = state;
  const expansion = mapModeOf(state) === "expansion";
  const colorOf = (pid: string) =>
    state.players.find((p) => p.id === pid)?.color ?? "#333";

  // Khung nhìn tự tính từ bounds của các ô + lề (chừa chỗ cho huy hiệu cảng),
  // để bản tiêu chuẩn (19 ô) và bản mở rộng (71 ô) đều vừa khung.
  const margin = 1.15;
  const minX = Math.min(...board.hexes.map((h) => h.x)) - 1 - margin;
  const maxX = Math.max(...board.hexes.map((h) => h.x)) + 1 + margin;
  const minY = Math.min(...board.hexes.map((h) => h.y)) - 1 - margin;
  const maxY = Math.max(...board.hexes.map((h) => h.y)) + 1 + margin;

  // Mỗi cảng gồm hai giao điểm ven biển; vẽ một huy hiệu chung nối tới cả hai.
  // Huy hiệu lệch ra phía biển tính từ tâm ô đất kề cạnh cảng (không lệch từ
  // tâm bàn cờ) để cảng đảo chính của bản mở rộng không đè lên đảo nhỏ.
  const portGroups = (() => {
    const groups = new Map<string, typeof board.vertices>();
    for (const v of board.vertices) {
      if (!v.port) continue;
      const key = v.port.id !== undefined ? `port-${v.port.id}` : `vertex-${v.id}`;
      groups.set(key, [...(groups.get(key) ?? []), v]);
    }
    const landHexes = board.hexes.filter((h) => h.terrain !== "sea");
    const landCx = landHexes.reduce((sum, h) => sum + h.x, 0) / Math.max(1, landHexes.length);
    const landCy = landHexes.reduce((sum, h) => sum + h.y, 0) / Math.max(1, landHexes.length);
    return [...groups.entries()].map(([key, vs]) => {
      const mx = vs.reduce((sum, v) => sum + v.x, 0) / vs.length;
      const my = vs.reduce((sum, v) => sum + v.y, 0) / vs.length;
      // Ô đất kề cạnh cảng: cạnh nối hai giao điểm của cảng chạm ô đất nào
      // thì hướng ra biển là hướng từ tâm ô đất đó qua trung điểm cạnh cảng.
      let dx = mx - landCx;
      let dy = my - landCy;
      if (vs.length === 2) {
        const edge = board.edges.find(
          (e) => (e.v1 === vs[0].id && e.v2 === vs[1].id) ||
            (e.v1 === vs[1].id && e.v2 === vs[0].id),
        );
        const landHex = edge?.hexIds
          .map((id) => board.hexes[id])
          .find((h) => h.terrain !== "sea");
        if (landHex) {
          dx = mx - landHex.x;
          dy = my - landHex.y;
        }
      }
      const len = Math.hypot(dx, dy) || 1;
      return {
        key, vertices: vs, port: vs[0].port!,
        px: mx + (dx / len) * 0.62, py: my + (dy / len) * 0.62,
      };
    });
  })();

  // Vẽ ô biển trước, rồi tới ô đất (kèm viền cát) để bãi biển không bị ô biển che.
  const orderedHexes = [...board.hexes].sort(
    (a, b) => Number(a.terrain !== "sea") - Number(b.terrain !== "sea"),
  );

  return (
    <svg
      viewBox={`${minX.toFixed(3)} ${minY.toFixed(3)} ${(maxX - minX).toFixed(3)} ${(maxY - minY).toFixed(3)}`}
      className="h-auto w-full select-none"
      role="img"
      aria-label={expansion
        ? `Bàn cờ Catan mở rộng gồm ${board.hexes.length} ô: đảo chính, biển, hai đảo nhỏ có ô vàng`
        : `Bàn cờ Catan tiêu chuẩn gồm ${board.hexes.length} ô lục giác`}
    >
      <defs>
        <radialGradient id="sea" cx="50%" cy="45%" r="65%">
          <stop offset="0%" stopColor="#1b7fa8" />
          <stop offset="70%" stopColor="#0e5a80" />
          <stop offset="100%" stopColor="#083d5c" />
        </radialGradient>
        <radialGradient id="gold-hex" cx="50%" cy="42%" r="70%">
          <stop offset="0%" stopColor="#ffe98a" />
          <stop offset="55%" stopColor="#f5c542" />
          <stop offset="100%" stopColor="#d9940d" />
        </radialGradient>
        {board.hexes
          .filter((hex) => hex.terrain !== "sea" && hex.terrain !== "gold")
          .map((hex) => (
            <clipPath key={`clip-hex-${hex.id}`} id={`clip-hex-${hex.id}`}>
              <polygon points={hexPoints(hex.x, hex.y, 0.97)} />
            </clipPath>
          ))}
        {portGroups.filter((g) => g.port.type !== "any").map((g) => (
          <clipPath key={`clip-${g.key}`} id={`clip-${g.key}`}>
            <circle cx={g.px} cy={g.py - 0.1} r="0.17" />
          </clipPath>
        ))}
      </defs>
      {/* Nền biển phủ toàn bộ khung nhìn */}
      <rect
        x={minX} y={minY} width={maxX - minX} height={maxY - minY}
        fill="url(#sea)" rx="0.4"
      />

      {/* Các ô lục giác */}
      {orderedHexes.map((hex) => {
        const isSea = hex.terrain === "sea";
        const isGold = hex.terrain === "gold";
        const imageTerrain: Exclude<Terrain, "sea" | "gold"> | null =
          hex.terrain !== "sea" && hex.terrain !== "gold" ? hex.terrain : null;
        return (
          <g key={hex.id}>
            {/* Viền cát quanh ô đất tạo bãi biển */}
            {!isSea && (
              <polygon
                points={hexPoints(hex.x, hex.y, 1.07)}
                fill="#f3dfae" opacity="0.55"
              />
            )}
            <polygon
              points={hexPoints(hex.x, hex.y, 0.97)}
              fill={isSea ? "url(#sea)" : isGold ? "url(#gold-hex)" : TERRAIN_FILL[hex.terrain]}
              stroke={isSea ? "#ffffff26" : "#00000033"}
              strokeWidth="0.03"
            >
              <title>{TERRAIN_LABEL[hex.terrain]}</title>
            </polygon>
            {isSea && wavePaths(hex.id, hex.x, hex.y).map((d, i) => (
              <path
                key={i} d={d} fill="none"
                stroke="#bfe9ff" strokeWidth="0.045" strokeLinecap="round" opacity="0.55"
              />
            ))}
            {imageTerrain && (
              <image
                href={TERRAIN_IMAGE[imageTerrain]}
                x={hex.x - 1.05} y={hex.y - 1.05} width="2.1" height="2.1"
                clipPath={`url(#clip-hex-${hex.id})`}
                preserveAspectRatio="xMidYMid slice"
                transform={`rotate(${(hex.id * 60) % 360} ${hex.x} ${hex.y})`}
              >
                <title>{imageTerrain === "desert" ? "Sa mạc" : RESOURCE_LABEL[imageTerrain]}</title>
              </image>
            )}
            {isGold && (
              <g aria-hidden="true">
                <text x={hex.x - 0.55} y={hex.y - 0.42} textAnchor="middle" fontSize="0.34">✨</text>
                <text x={hex.x + 0.55} y={hex.y - 0.42} textAnchor="middle" fontSize="0.34">✨</text>
                <text x={hex.x} y={hex.y + 0.72} textAnchor="middle" fontSize="0.3">🪙</text>
              </g>
            )}
            <polygon
              points={hexPoints(hex.x, hex.y, 0.97)}
              fill="none"
              stroke={isSea ? "#ffffff1f" : "#3f2d16"}
              strokeWidth="0.035" opacity="0.55"
            />
            {hex.number !== null && (
              <g>
                <circle cx={hex.x + 0.03} cy={hex.y + 0.045} r="0.3" fill="#00000055" />
                <circle
                  cx={hex.x} cy={hex.y} r="0.3"
                  fill="#f7ecd2" stroke="#c9b183" strokeWidth="0.03"
                />
                <text
                  x={hex.x} y={hex.y + 0.07} textAnchor="middle"
                  fontSize="0.32" fontWeight="800"
                  fill={hex.number === 6 || hex.number === 8 ? "#c62828" : "#4a3b1a"}
                >
                  {hex.number}{hex.number === 6 || hex.number === 9 ? "." : ""}
                </text>
                <text
                  x={hex.x} y={hex.y + 0.25} textAnchor="middle"
                  fontSize="0.15" letterSpacing="0.02"
                  fill={hex.number === 6 || hex.number === 8 ? "#c62828" : "#8a744a"}
                >
                  {"•".repeat(pips(hex.number))}
                </text>
              </g>
            )}
            {/* Kẻ cướp chỉ xuống ô đất/ô vàng, không xuống biển */}
            {robberSelectable && !isSea && hex.id !== state.robberHexId && (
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
        );
      })}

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

      {/* Thuyền đã đóng: thân thuyền + buồm tam giác giữa cạnh, xoay theo hướng cạnh */}
      {board.edges.map((e) => {
        const owner = state.ships?.[e.id];
        if (!owner) return null;
        const a = board.vertices[e.v1];
        const b = board.vertices[e.v2];
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        const color = colorOf(owner);
        const ownerName = state.players.find((p) => p.id === owner)?.name ?? "";
        return (
          <g key={`ship-${e.id}`}>
            <line
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={color} strokeWidth="0.07" strokeLinecap="round"
              strokeDasharray="0.12 0.09" opacity="0.9"
            />
            <g transform={`translate(${mx.toFixed(3)} ${my.toFixed(3)}) rotate(${angle.toFixed(2)})`}>
              <title>Thuyền của {ownerName}</title>
              {/* Buồm tam giác */}
              <path
                d="M 0.03 -0.34 L 0.03 0.04 L 0.3 0.04 Z"
                fill="#ffffff" stroke={color} strokeWidth="0.045" strokeLinejoin="round"
              />
              <path
                d="M -0.03 -0.26 L -0.03 0.04 L -0.22 0.04 Z"
                fill={color} stroke="#fff" strokeWidth="0.04" strokeLinejoin="round"
              />
              {/* Cột buồm */}
              <line x1="0" y1="-0.38" x2="0" y2="0.12" stroke="#5b3a1a" strokeWidth="0.05" strokeLinecap="round" />
              {/* Thân thuyền */}
              <path
                d="M -0.34 0.08 L 0.34 0.08 L 0.22 0.27 L -0.22 0.27 Z"
                fill={color} stroke="#fff" strokeWidth="0.05" strokeLinejoin="round"
              />
            </g>
          </g>
        );
      })}

      {/* Cạnh có thể xây (đường hoặc thuyền, tùy nút đang chọn) */}
      {validEdges && board.edges.filter((e) => validEdges.has(e.id)).map((e) => {
        const a = board.vertices[e.v1];
        const b = board.vertices[e.v2];
        return (
          <g key={`valid-edge-${e.id}`} className="cursor-pointer" onClick={() => onEdge?.(e.id)}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#facc15" strokeWidth="0.2" strokeLinecap="round" opacity="0.75" className="animate-pulse" />
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="0.5" />
            <title>Xây tại đây</title>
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
            {/* Vùng chạm rộng hơn hình vẽ để bấm trúng trên điện thoại */}
            <circle cx={v.x} cy={v.y} r="0.46" fill="transparent" />
            <circle cx={v.x} cy={v.y} r="0.3" fill="#facc15" opacity="0.35" className="animate-ping" />
            <circle cx={v.x} cy={v.y} r="0.19" fill="#facc15" stroke="#fff" strokeWidth="0.05" />
            <title>Chọn vị trí này</title>
          </g>
        );
      })}
    </svg>
  );
}
