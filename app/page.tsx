"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Board from "@/components/Board";
import ResourceIcon from "@/components/ResourceIcon";
import DiceOverlay from "@/components/DiceOverlay";
import ResourceGainOverlay, { DICE_OVERLAY_MS, GAIN_OVERLAY_MS } from "@/components/ResourceGainOverlay";
import Avatar from "@/components/Avatar";
import DevCardOverlay, { DEV_META } from "@/components/DevCardOverlay";
import StealOverlay from "@/components/StealOverlay";
import TradeResultOverlay from "@/components/TradeResultOverlay";
import DevCardPlayOverlay from "@/components/DevCardPlayOverlay";
import { MEME_AVATARS } from "@/lib/avatarImages";
import {
  GameState, PlayerConfig, Resource, DevCardType, Difficulty, ResourceHand, MapMode,
  RESOURCES, RESOURCE_LABEL, DEV_LABEL, DEV_DESCRIPTION, COSTS, LIMITS,
  createGame, current, playerById, totalCards, canAfford, emptyHand, handTotal,
  describeHand, bankRatio, bankStock, scoreOf, playableDevCards,
  countRoads, countShips, countBuildings, mapModeOf, targetPointsOf,
  validSettlementSpots, validRoadSpots, validShipSpots, validCitySpots, validSetupRoadSpots,
  placeSetupSettlement, placeSetupRoad, rollDice, rollForOrder, discardCards, moveRobber, stealFrom,
  buildRoad, buildShip, buildSettlement, buildCity, buyDevCard, playDevCard, bankTrade,
  createTradeOffer, respondTrade, cancelTrade, endTurn, setPaused, behaviorStatsOf,
  chooseGoldResource,
} from "@/lib/game";
import { chooseWinnerHonor, winnerScoreStory } from "@/lib/honors";
import {
  emptyPlayerStats, parsePlayerStats, recordFinishedGame, summarizeFinishedGame,
  type PlayerStats,
} from "@/lib/playerStats";
import { aiStep, aiAcceptsTrade, aiPendingDiscard, aiPendingGold } from "@/lib/ai";
import type { Room } from "@/lib/rooms";
import { randomBotNames } from "@/lib/botNames";

const COLORS = [
  { value: "#e11d48", label: "Đỏ" },
  { value: "#2563eb", label: "Xanh dương" },
  { value: "#16a34a", label: "Xanh lá" },
  { value: "#d97706", label: "Cam" },
  { value: "#9333ea", label: "Tím" },
  { value: "#0d9488", label: "Ngọc" },
];
const DICE_FACES = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
const RESOURCE_BG: Record<Resource, string> = {
  wood: "bg-green-800/80 ring-green-400/50",
  brick: "bg-orange-800/80 ring-orange-400/50",
  sheep: "bg-lime-700/80 ring-lime-300/50",
  wheat: "bg-yellow-600/80 ring-yellow-300/60",
  ore: "bg-slate-600/90 ring-slate-300/50",
};
const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "Dễ", medium: "Trung bình", hard: "Khó",
};

type AiSpeed = "slow" | "normal" | "fast" | "veryFast";
const AI_SPEEDS: { id: AiSpeed; label: string; icon: string; delay: number }[] = [
  { id: "slow", label: "Chậm", icon: "🐢", delay: 1800 },
  { id: "normal", label: "Thường", icon: "🚶", delay: 900 },
  { id: "fast", label: "Nhanh", icon: "🐇", delay: 350 },
  { id: "veryFast", label: "Rất nhanh", icon: "⚡", delay: 120 },
];

type Screen = "home" | "ai-setup" | "lobby" | "game" | "claim-seat";
type Selection = "road" | "ship" | "settlement" | "city" | null;
type Modal = "rules" | "bank" | "trade" | "devYear" | "devMonopoly" | "save" | null;

function ModalBox({ title, onClose, children, wide = false }: {
  title: string; onClose?: () => void; children: React.ReactNode; wide?: boolean;
}) {
  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
      <div className={`modal-box card max-h-[92vh] w-full overflow-y-auto bg-[#0d3550] p-5 ${wide ? "max-w-3xl" : "max-w-lg"}`}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-extrabold">{title}</h2>
          {onClose && (
            <button onClick={onClose} aria-label="Đóng" className="btn-secondary !px-3 !py-1">✕</button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

function CostIcons({ cost, extra }: { cost: Partial<ResourceHand>; extra?: string }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      {RESOURCES.filter((r) => (cost[r] ?? 0) > 0).map((r) => (
        <span key={r} className="inline-flex items-center gap-0.5" title={`${cost[r]} ${RESOURCE_LABEL[r]}`}>
          <ResourceIcon resource={r} className="cost-icon h-5 w-5 rounded-md" />
          <span className="font-extrabold">×{cost[r]}</span>
        </span>
      ))}
      {extra && <span className="cost-extra">{extra}</span>}
    </span>
  );
}

const MAP_MODE_OPTIONS: {
  id: MapMode; title: string; summary: string; description: string;
}[] = [
  {
    id: "standard",
    title: "🗺️ Bản đồ tiêu chuẩn",
    summary: "19 ô lục giác · 3–4 người · thắng 10 điểm",
    description: "Đảo quen thuộc, ván gọn và nhanh.",
  },
  {
    id: "expansion",
    title: "⛵ Bản đồ mở rộng",
    summary: "Đảo chính 30 ô + biển + 2 đảo nhỏ có ô vàng ✨ · 3–6 người · thắng 12 điểm",
    description: "Đóng thuyền vượt biển, giành ô vàng trên đảo nhỏ.",
  },
];

function MapModePicker({ value, onChange }: {
  value: MapMode; onChange: (mode: MapMode) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="Chọn bản đồ">
      {MAP_MODE_OPTIONS.map((option) => {
        const selected = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            aria-pressed={selected}
            className={`rounded-2xl px-4 py-3.5 text-left ring-2 transition ${selected
              ? "bg-amber-400/25 ring-amber-400"
              : "bg-white/10 ring-white/20 hover:bg-white/20"}`}
          >
            <span className="flex items-center justify-between gap-2 text-lg font-extrabold">
              {option.title}
              {selected && <span className="text-amber-300" aria-hidden="true">✓</span>}
            </span>
            <span className="mt-1 block text-sm font-bold leading-snug text-amber-100">
              {option.summary}
            </span>
            <span className="mt-0.5 block text-sm font-medium text-slate-300">
              {option.description}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function RulesContent() {
  return (
    <div className="space-y-4 text-[15px] leading-relaxed text-slate-100">
      <section>
        <h3 className="font-extrabold text-amber-300">🎯 Mục tiêu</h3>
        <p>Là người đầu tiên đạt <b>10 điểm chiến thắng</b> ở bản đồ tiêu chuẩn
          (hoặc <b>12 điểm</b> ở bản đồ mở rộng ⛵) trong lượt của mình: nhà 1 điểm,
          thành phố 2 điểm, Đường dài nhất và Đội quân lớn nhất mỗi danh hiệu 2 điểm,
          thẻ Điểm chiến thắng 1 điểm.</p>
      </section>
      <section>
        <h3 className="font-extrabold text-amber-300">🏠 Bắt đầu ván</h3>
        <p>Trước hết mỗi người tung 2 xúc xắc quyết định lượt: thứ tự đặt nhà xếp theo
          điểm tung giảm dần (tung 8 đặt trước 7, 7 đặt trước 3); ai hòa điểm với nhau
          thì chỉ những người hòa tung lại để phân thứ tự. Sau đó mỗi người lần lượt đặt
          1 nhà + 1 đường, rồi đặt nhà + đường thứ hai theo thứ tự ngược lại.
          Nhà thứ hai cho bạn tài nguyên từ các ô kề nó. Nhà phải cách mọi nhà khác ít nhất 2 cạnh.</p>
      </section>
      <section>
        <h3 className="font-extrabold text-amber-300">🎲 Mỗi lượt</h3>
        <p>Tung 2 xúc xắc. Các ô có số bằng tổng điểm sẽ sản xuất tài nguyên cho nhà (1 thẻ)
          và thành phố (2 thẻ) kề ô. Sau đó bạn có thể giao dịch, xây dựng, mua thẻ rồi kết thúc lượt.</p>
      </section>
      <section>
        <h3 className="font-extrabold text-amber-300">🦹 Ra 7 — kẻ cướp</h3>
        <p>Người có trên 7 thẻ tài nguyên phải bỏ một nửa (làm tròn xuống). Theo luật gốc,
          người tung <b>bắt buộc di chuyển kẻ cướp sang một ô khác</b> (không được giữ nguyên
          chỗ cũ; chơi Hiệp sĩ cũng vậy), ô đó ngừng sản xuất, rồi lấy ngẫu nhiên 1 thẻ từ
          đối thủ kề ô. Không muốn chặn hay cướp của ai thì đưa kẻ cướp về <b>sa mạc</b> hoặc
          ô không có nhà/thành phố nào kề.</p>
      </section>
      <section>
        <h3 className="font-extrabold text-amber-300">🔨 Chi phí xây dựng</h3>
        <ul className="list-inside list-disc">
          <li>Đường: 1 Gỗ + 1 Gạch (tối đa 15)</li>
          <li>Thuyền ⛵ (chỉ bản mở rộng): 1 Gỗ + 1 Cừu (tối đa 15)</li>
          <li>Nhà: 1 Gỗ + 1 Gạch + 1 Cừu + 1 Lúa mì (tối đa 5)</li>
          <li>Thành phố: 2 Lúa mì + 3 Quặng (tối đa 4, nâng cấp từ nhà)</li>
          <li>Thẻ phát triển: 1 Cừu + 1 Lúa mì + 1 Quặng</li>
        </ul>
      </section>
      <section>
        <h3 className="font-extrabold text-amber-300">🤝 Giao dịch</h3>
        <p>Đổi với ngân hàng theo tỷ lệ 4:1, hoặc 3:1 / 2:1 nếu nhà/thành phố của bạn đặt tại
          một trong hai giao điểm của cảng tương ứng (nét đứt nối tới huy hiệu cảng).
          Bạn cũng có thể đề xuất trao đổi trực tiếp với người chơi khác trong lượt của mình;
          không đổi một loại tài nguyên lấy chính loại đó. Ngân hàng có 19 thẻ mỗi loại
          ở bản tiêu chuẩn (24 thẻ ở bản mở rộng):
          nếu không đủ trả thu hoạch cho mọi người được hưởng thì lượt đó không ai nhận loại ấy
          (chỉ một người được hưởng thì người đó nhận phần còn lại).</p>
      </section>
      <section>
        <h3 className="font-extrabold text-amber-300">🃏 Thẻ phát triển</h3>
        <ul className="list-inside list-disc">
          <li><b>Hiệp sĩ:</b> di chuyển kẻ cướp; 3 hiệp sĩ trở lên và nhiều nhất sẽ giữ Đội quân lớn nhất.</li>
          <li><b>Xây dựng đường:</b> xây miễn phí 2 đoạn đường.</li>
          <li><b>Năm bội thu:</b> nhận 2 tài nguyên bất kỳ.</li>
          <li><b>Độc quyền:</b> thu hết 1 loại tài nguyên từ mọi đối thủ.</li>
          <li><b>Điểm chiến thắng:</b> 1 điểm bí mật.</li>
        </ul>
        <p className="mt-1">Mỗi lượt chỉ chơi được 1 thẻ, và không chơi thẻ vừa mua trong cùng lượt.
          Thẻ được chơi bất cứ lúc nào trong lượt của bạn, kể cả trước khi tung xúc xắc
          (ví dụ chơi Hiệp sĩ để đuổi kẻ cướp khỏi ô của mình). Tài nguyên của bạn chỉ mình
          bạn thấy chi tiết; với đối thủ, bạn chỉ thấy tổng số thẻ tài nguyên và số thẻ
          phát triển úp của họ.</p>
      </section>
      <section>
        <h3 className="font-extrabold text-amber-300">🛤️ Đường dài nhất</h3>
        <p>Tuyến đường liên tục từ 5 đoạn trở lên và dài nhất bàn sẽ nhận 2 điểm.
          Nhà của đối thủ đặt giữa tuyến sẽ chặn tuyến đường của bạn, và bạn không xây
          đường xuyên qua nhà đối thủ được. Khi hòa, người đang giữ danh hiệu vẫn giữ;
          nếu người giữ bị vượt qua mà hai người khác hòa nhau thì danh hiệu tạm bỏ trống.
          Điều này cũng áp dụng cho Đội quân lớn nhất (từ 3 hiệp sĩ đã chơi).</p>
      </section>
      <section>
        <h3 className="font-extrabold text-amber-300">⛵ Bản đồ mở rộng &amp; thuyền</h3>
        <ul className="list-inside list-disc">
          <li><b>Bản đồ:</b> đảo chính 30 ô đất, biển bao quanh và 2 đảo nhỏ (mỗi đảo 3 ô,
            trong đó có 1 ô vàng ✨). Chơi 3–6 người, thắng khi đạt <b>12 điểm</b>.
            Nhà ban đầu chỉ đặt trên đảo chính.</li>
          <li><b>Ô vàng ✨:</b> khi xúc xắc ra số của ô vàng, nhà kề ô được chọn
            1 tài nguyên bất kỳ từ ngân hàng, thành phố kề ô được chọn 2 tài nguyên.
            Loại tài nguyên ngân hàng đã hết hàng thì không chọn được.</li>
          <li><b>Thuyền ⛵:</b> đóng bằng 1 Gỗ + 1 Cừu, tối đa 15 thuyền, đặt trên cạnh
            ven biển (cạnh chạm ít nhất một ô biển). Cạnh ven biển đặt được cả đường
            lẫn thuyền, nhưng mỗi cạnh chỉ chứa một quân.</li>
          <li><b>Chuyển tiếp đường ↔ thuyền:</b> đường và thuyền không nối trực tiếp
            tại giao điểm trống; muốn chuyển từ đường sang thuyền (hoặc ngược lại)
            phải đi qua nhà/thành phố của chính bạn tại giao điểm nối. Nhà mới phải
            nối với đường hoặc tuyến thuyền của bạn.</li>
          <li><b>Đường dài nhất</b> tính cả đường lẫn thuyền trong một tuyến liên tục
            (chuyển loại tại nhà/thành phố của bạn như trên).</li>
          <li>Thẻ <b>Xây dựng đường</b> chỉ xây đường, không đóng được thuyền.</li>
          <li>Kẻ cướp không xuống biển, chỉ di chuyển tới ô đất hoặc ô vàng.</li>
          <li>Ngân hàng có <b>24 thẻ</b> mỗi loại tài nguyên và bộ thẻ phát triển
            gồm <b>35 lá</b> (20 Hiệp sĩ, 6 Điểm chiến thắng, mỗi loại thẻ tiến bộ 3 lá).</li>
        </ul>
        <p className="mt-1">Giới hạn hiện tại: chưa có cướp biển trên biển, thuyền đã đóng
          thì không di chuyển được, và chưa có giai đoạn xây dựng phụ cho ván 5–6 người —
          mọi người chỉ xây dựng trong lượt của mình.</p>
      </section>
    </div>
  );
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("home");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState(MEME_AVATARS[0].id);
  const [color, setColor] = useState(COLORS[0].value);
  const [joinCode, setJoinCode] = useState("");
  const [mapMode, setMapMode] = useState<MapMode>("standard");
  const [aiCount, setAiCount] = useState(4);
  const [aiDifficulty, setAiDifficulty] = useState<Difficulty>("medium");
  const [lobbyDifficulty, setLobbyDifficulty] = useState<Difficulty>("medium");

  const [mode, setMode] = useState<"ai" | "online">("ai");
  const [myId, setMyId] = useState("human");
  const [roomCode, setRoomCode] = useState("");
  const [room, setRoom] = useState<Room | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [hasSavedGame, setHasSavedGame] = useState(false);
  const [winnerDismissed, setWinnerDismissed] = useState(false);
  const [tick, setTick] = useState(0);
  const [playerStats, setPlayerStats] = useState<PlayerStats>(emptyPlayerStats);
  const [aiSpeed, setAiSpeed] = useState<AiSpeed>("normal");
  const [boardZoom, setBoardZoom] = useState<100 | 140 | 180>(100);

  const [discardSel, setDiscardSel] = useState<ResourceHand>(emptyHand());
  const [bankGive, setBankGive] = useState<Resource>("wood");
  const [bankGet, setBankGet] = useState<Resource>("ore");
  const [tradeTarget, setTradeTarget] = useState("");
  const [tradeGive, setTradeGive] = useState<ResourceHand>(emptyHand());
  const [tradeGet, setTradeGet] = useState<ResourceHand>(emptyHand());
  const [yearPicks, setYearPicks] = useState<Resource[]>([]);
  const [saveCodeInput, setSaveCodeInput] = useState("");
  const [savedCode, setSavedCode] = useState("");
  const [pendingRoom, setPendingRoom] = useState<Room | null>(null);

  const versionRef = useRef(0);
  const pushingRef = useRef(false);
  const isHost = mode === "online" && room?.hostId === myId;

  const showError = (e: unknown) => {
    setError(e instanceof Error ? e.message : "Đã xảy ra lỗi, vui lòng thử lại.");
    window.setTimeout(() => setError(""), 4500);
  };
  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 3500);
  };

  // ---------- Khởi tạo từ trình duyệt ----------
  useEffect(() => {
    try {
      const profile = JSON.parse(localStorage.getItem("catan-profile") ?? "null");
      if (profile) {
        setName(profile.name ?? "");
        // Hồ sơ cũ lưu emoji hình thú thì tự chuyển sang meme đầu tiên.
        setAvatar(MEME_AVATARS.some((a) => a.id === profile.avatar) ? profile.avatar : MEME_AVATARS[0].id);
        setColor(profile.color ?? COLORS[0].value);
      }
      setHasSavedGame(Boolean(localStorage.getItem("catan-ai-game")));
      setPlayerStats(parsePlayerStats(localStorage.getItem("catan-stats")));
      const savedSpeed = localStorage.getItem("catan-ai-speed");
      if (AI_SPEEDS.some((s) => s.id === savedSpeed)) setAiSpeed(savedSpeed as AiSpeed);
      const savedMapMode = localStorage.getItem("catan-map-mode");
      if (savedMapMode === "standard" || savedMapMode === "expansion") {
        setMapMode(savedMapMode);
      }
      const params = new URLSearchParams(window.location.search);
      const code = params.get("room");
      if (code) setJoinCode(code.toUpperCase());
      const session = JSON.parse(localStorage.getItem("catan-room") ?? "null");
      if (session?.code && session?.playerId && (!code || code.toUpperCase() === session.code)) {
        void resumeRoom(session.code, session.playerId);
      } else if (code) {
        void checkRestoredRoom(code.toUpperCase());
      }
    } catch { /* bỏ qua dữ liệu hỏng */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("catan-profile", JSON.stringify({ name, avatar, color }));
    } catch { /* bỏ qua */ }
  }, [name, avatar, color]);

  useEffect(() => {
    try { localStorage.setItem("catan-ai-speed", aiSpeed); } catch { /* bỏ qua */ }
  }, [aiSpeed]);

  const chooseMapMode = useCallback((m: MapMode) => {
    setMapMode(m);
    try { localStorage.setItem("catan-map-mode", m); } catch { /* bỏ qua */ }
  }, []);

  const api = useCallback(async (url: string, body?: unknown) => {
    const res = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.room) throw new Error(data.error ?? "Máy chủ không phản hồi.");
    return data;
  }, []);

  const enterRoom = useCallback((r: Room, playerId: string) => {
    setMode("online");
    setRoom(r);
    setRoomCode(r.code);
    setMyId(playerId);
    versionRef.current = r.version;
    try {
      localStorage.setItem("catan-room", JSON.stringify({ code: r.code, playerId }));
    } catch { /* bỏ qua */ }
    if (r.status === "playing" && r.game) {
      setGame(r.game);
      setScreen("game");
    } else {
      setScreen("lobby");
    }
  }, []);

  const resumeRoom = useCallback(async (code: string, playerId: string) => {
    try {
      const data = await api(`/api/rooms/${code}`);
      if (data.room.players.some((p: PlayerConfig) => p.id === playerId)) {
        enterRoom(data.room, playerId);
      }
    } catch { /* phòng không còn tồn tại */ }
  }, [api, enterRoom]);

  // ---------- Đồng bộ phòng trực tuyến (polling) ----------
  useEffect(() => {
    if (mode !== "online" || !roomCode || (screen !== "lobby" && screen !== "game")) return;
    const timer = window.setInterval(async () => {
      if (pushingRef.current) return;
      try {
        const data = await api(`/api/rooms/${roomCode}`);
        const r: Room = data.room;
        if (r.version > versionRef.current) {
          versionRef.current = r.version;
          setRoom(r);
          if (r.status === "playing" && r.game) {
            setGame(r.game);
            setScreen("game");
          }
        }
      } catch { /* thử lại ở lần polling sau */ }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [mode, roomCode, screen, api]);

  const pushGame = useCallback(async (next: GameState) => {
    if (mode !== "online" || !roomCode) return;
    pushingRef.current = true;
    try {
      const data = await api(`/api/rooms/${roomCode}`, {
        action: "update", playerId: myId, game: next, baseVersion: versionRef.current,
      });
      versionRef.current = data.room.version;
      setRoom(data.room);
      if (data.conflict) {
        if (data.room.game) setGame(data.room.game);
        showNotice("Trạng thái đã được cập nhật từ người chơi khác.");
      }
    } catch (e) {
      showError(e);
    } finally {
      pushingRef.current = false;
      setTick((t) => t + 1);
    }
  }, [mode, roomCode, myId, api]);

  const applyState = useCallback((next: GameState) => {
    setGame(next);
    if (mode === "ai") {
      try {
        localStorage.setItem("catan-ai-game", JSON.stringify({ game: next, myId }));
        setHasSavedGame(true);
      } catch { /* bỏ qua */ }
    } else {
      void pushGame(next);
    }
  }, [mode, myId, pushGame]);

  /** Thực hiện một hành động của người chơi local; trả về trạng thái mới hoặc null nếu lỗi. */
  const act = useCallback((fn: (s: GameState) => GameState): GameState | null => {
    if (!game) return null;
    if (game.paused) { showNotice("Ván đang tạm dừng."); return null; }
    try {
      const next = fn(game);
      applyState(next);
      return next;
    } catch (e) {
      showError(e);
      return null;
    }
  }, [game, applyState]);

  // Sau mỗi lần tung xúc xắc, giữ máy chờ tới khi xúc xắc và thẻ tài nguyên
  // bạn nhận được hiện xong, để máy chơi nhanh cũng không làm bạn lỡ mất.
  const eventHoldUntilRef = useRef(0);
  const seenRollRef = useRef<number | null>(null);
  useEffect(() => {
    if (!game) return;
    const rollId = game.diceRollId ?? 0;
    if (seenRollRef.current === null) {
      seenRollRef.current = rollId;
      return;
    }
    if (rollId <= seenRollRef.current) return;
    seenRollRef.current = rollId;
    const production = game.lastProduction;
    const holdMs = production && production.sum !== 7
      ? DICE_OVERLAY_MS + GAIN_OVERLAY_MS + 200
      : DICE_OVERLAY_MS + 150;
    eventHoldUntilRef.current = Date.now() + holdMs;
  }, [game]);

  // ---------- AI tự động chơi ----------
  useEffect(() => {
    if (screen !== "game" || !game || game.phase === "gameover" || game.paused) return;
    if (mode === "online" && !isHost) return;
    const offerToAI = game.tradeOffer &&
      playerById(game, game.tradeOffer.toId).isAI;
    const aiDiscard = game.phase === "discard" ? aiPendingDiscard(game) : null;
    const aiGold = game.phase === "gold" ? aiPendingGold(game) : null;
    const currentIsAI = current(game).isAI;
    if (!offerToAI && !aiDiscard && !aiGold && !currentIsAI) return;
    if (game.phase === "discard" && !aiDiscard) return;
    if (game.phase === "gold" && !aiGold) return;
    const timer = window.setTimeout(() => {
      if (pushingRef.current) { setTick((t) => t + 1); return; }
      try {
        let next: GameState;
        if (offerToAI && game.tradeOffer) {
          const accept = aiAcceptsTrade(game, game.tradeOffer);
          next = respondTrade(game, game.tradeOffer.toId, accept);
        } else {
          next = aiStep(game);
        }
        if (next !== game) applyState(next);
      } catch (e) {
        showError(e);
      }
    }, Math.max(
      AI_SPEEDS.find((s) => s.id === aiSpeed)?.delay ?? 900,
      eventHoldUntilRef.current - Date.now() + 150,
    ));
    return () => window.clearTimeout(timer);
  }, [game, screen, mode, isHost, tick, applyState, aiSpeed]);

  // Ghi thống kê mỗi ván kết thúc đúng một lần (chống trùng bằng dấu vân tay ván).
  useEffect(() => {
    if (!game || game.phase !== "gameover" || !game.winnerId) return;
    const summary = summarizeFinishedGame(game, myId);
    if (!summary) return;
    setPlayerStats((prev) => {
      const next = recordFinishedGame(prev, summary);
      if (next !== prev) {
        try { localStorage.setItem("catan-stats", JSON.stringify(next)); } catch { /* bỏ qua */ }
      }
      return next;
    });
  }, [game, myId]);

  function clearPlayerStats() {
    if (!window.confirm("Xóa toàn bộ thống kê của bạn trên trình duyệt này?")) return;
    const empty = emptyPlayerStats();
    setPlayerStats(empty);
    try { localStorage.setItem("catan-stats", JSON.stringify(empty)); } catch { /* bỏ qua */ }
    showNotice("Đã xóa thống kê.");
  }

  // ---------- Các luồng bắt đầu ----------
  const displayName = name.trim() || "Người chơi";

  async function createRoomFlow() {
    setBusy(true);
    try {
      const data = await api("/api/rooms", { name: displayName, avatar, color, mapMode: mapMode });
      enterRoom(data.room, data.playerId);
    } catch (e) { showError(e); } finally { setBusy(false); }
  }

  async function joinRoomFlow() {
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) { showError(new Error("Hãy nhập mã phòng gồm 6 ký tự.")); return; }
    setBusy(true);
    try {
      const session = JSON.parse(localStorage.getItem("catan-room") ?? "null");
      const existing = await api(`/api/rooms/${code}`);
      if (session?.code === code && session?.playerId &&
          existing.room.players.some((p: PlayerConfig) => p.id === session.playerId)) {
        enterRoom(existing.room, session.playerId);
        return;
      }
      if (existing.room.status === "playing") {
        if (existing.room.restored) {
          setPendingRoom(existing.room);
          setScreen("claim-seat");
          return;
        }
        throw new Error("Phòng đã bắt đầu chơi.");
      }
      const data = await api(`/api/rooms/${code}`, {
        action: "join", name: displayName, avatar, color,
      });
      enterRoom(data.room, data.playerId);
    } catch (e) { showError(e); } finally { setBusy(false); }
  }

  async function lobbyAction(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const data = await api(`/api/rooms/${roomCode}`, { playerId: myId, ...body });
      versionRef.current = data.room.version;
      setRoom(data.room);
      if (data.room.status === "playing" && data.room.game) {
        setGame(data.room.game);
        setWinnerDismissed(false);
        setScreen("game");
      }
    } catch (e) { showError(e); } finally { setBusy(false); }
  }

  function startAIGame() {
    const others = COLORS.map((c) => c.value).filter((c) => c !== color);
    // Tên máy bốc ngẫu nhiên mỗi ván, tránh trùng tên người chơi.
    const botNames = randomBotNames(aiCount - 1, [displayName]);
    const configs: PlayerConfig[] = [
      { id: "human", name: displayName, avatar, color, isAI: false },
      ...Array.from({ length: aiCount - 1 }, (_, i) => ({
        id: `ai-${i}`, name: botNames[i],
        avatar: MEME_AVATARS.filter((a) => a.id !== avatar)[i % (MEME_AVATARS.length - 1)].id,
        color: others[i], isAI: true, difficulty: aiDifficulty,
      })),
    ];
    setMode("ai");
    setMyId("human");
    setRoom(null);
    setRoomCode("");
    const g = createGame(configs, undefined, mapMode);
    setGame(g);
    setSelection(null);
    setWinnerDismissed(false);
    setScreen("game");
    try {
      localStorage.setItem("catan-ai-game", JSON.stringify({ game: g, myId: "human" }));
      setHasSavedGame(true);
    } catch { /* bỏ qua */ }
  }

  function continueSavedGame() {
    try {
      const saved = JSON.parse(localStorage.getItem("catan-ai-game") ?? "null");
      if (!saved?.game) throw new Error("Không có ván đã lưu.");
      setMode("ai");
      setMyId(saved.myId ?? "human");
      setGame(saved.game);
      setWinnerDismissed(false);
      setScreen("game");
    } catch (e) { showError(e); }
  }

  function playAgain() {
    if (!game) return;
    setWinnerDismissed(false);
    setSelection(null);
    if (mode === "online") {
      if (isHost) void lobbyAction({ action: "restart" });
      else showNotice("Hãy chờ chủ phòng bắt đầu ván mới.");
      return;
    }
    // Chơi lại ván mới: máy đổi tên ngẫu nhiên cho đỡ nhàm.
    const freshBotNames = randomBotNames(
      game.players.filter((p) => p.isAI).length,
      game.players.filter((p) => !p.isAI).map((p) => p.name),
    );
    let botIndex = 0;
    const configs: PlayerConfig[] = game.players.map((p) => ({
      id: p.id, name: p.isAI ? freshBotNames[botIndex++] : p.name,
      avatar: p.avatar, color: p.color,
      isAI: p.isAI, difficulty: p.difficulty,
    }));
    const g = createGame(configs, undefined, mapModeOf(game));
    setGame(g);
    try {
      localStorage.setItem("catan-ai-game", JSON.stringify({ game: g, myId }));
    } catch { /* bỏ qua */ }
  }

  function leaveToHome() {
    setScreen("home");
    setSelection(null);
    setModal(null);
    if (mode === "online") {
      try { localStorage.removeItem("catan-room"); } catch { /* bỏ qua */ }
      setRoom(null);
      setRoomCode("");
    }
  }

  async function copyInvite() {
    // Kèm mã truy cập riêng tư vào link mời để bạn bè mở là vào thẳng phòng.
    let accessCode = "";
    try {
      accessCode = localStorage.getItem("catan-access-code") ?? "";
      if (!accessCode) {
        const hint = document.cookie.split("; ").find((c) => c.startsWith("catan-access-hint="));
        accessCode = hint ? decodeURIComponent(hint.split("=").slice(1).join("=")) : "";
        if (accessCode) localStorage.setItem("catan-access-code", accessCode);
      }
    } catch { /* bỏ qua */ }
    const link = `${window.location.origin}/?room=${roomCode}` +
      (accessCode ? `&vao=${encodeURIComponent(accessCode)}` : "");
    try {
      await navigator.clipboard.writeText(link);
      showNotice("Đã sao chép đường link mời bạn bè.");
    } catch {
      showNotice(`Link mời: ${link}`);
    }
  }

  // ---------- Tạm dừng, lưu ván, khôi phục ----------
  const canPauseOrSave = mode === "ai" || isHost;

  function togglePause() {
    if (!game || !canPauseOrSave) return;
    applyState(setPaused(game, !game.paused, game.players.find((p) => p.id === myId)?.name ?? displayName));
  }

  async function createSaveCode() {
    if (!game || !canPauseOrSave) return;
    setBusy(true);
    try {
      const data = await api("/api/save", {
        game, mode, myId,
        hostId: mode === "online" ? room?.hostId ?? myId : myId,
      });
      setSavedCode(data.code);
      setModal("save");
    } catch (e) { showError(e); } finally { setBusy(false); }
  }

  async function copySavedCode() {
    try {
      await navigator.clipboard.writeText(savedCode);
      showNotice("Đã sao chép mã lưu ván. Hãy cất giữ cẩn thận nhé.");
    } catch {
      showNotice("Hãy bôi đen mã lưu ván rồi sao chép thủ công.");
    }
  }

  async function restoreFromCode() {
    const code = saveCodeInput.trim();
    if (!code) { showError(new Error("Hãy dán mã lưu ván bắt đầu bằng CATAN2. (mã cũ CATAN1. vẫn dùng được).")); return; }
    setBusy(true);
    try {
      const data = await api("/api/save/restore", { code });
      setSaveCodeInput("");
      setWinnerDismissed(false);
      setSelection(null);
      if (data.mode === "online") {
        enterRoom(data.room, data.playerId);
        showNotice("Đã khôi phục ván trực tuyến. Sao chép link mời gửi bạn bè vào lại, đủ người rồi bấm Tiếp tục chơi.");
      } else {
        setMode("ai");
        setMyId(data.myId);
        setRoom(null);
        setRoomCode("");
        setGame(data.game);
        setScreen("game");
        try {
          localStorage.setItem("catan-ai-game", JSON.stringify({ game: data.game, myId: data.myId }));
          setHasSavedGame(true);
        } catch { /* bỏ qua */ }
        showNotice("Đã khôi phục ván chơi với máy. Bấm Tiếp tục chơi khi sẵn sàng.");
      }
    } catch (e) { showError(e); } finally { setBusy(false); }
  }

  async function checkRestoredRoom(code: string) {
    try {
      const data = await api(`/api/rooms/${code}`);
      if (data.room.status === "playing" && data.room.restored) {
        setPendingRoom(data.room);
        setScreen("claim-seat");
      }
    } catch { /* phòng không tồn tại, ở lại trang chủ */ }
  }

  async function claimSeatFlow(seatId: string) {
    if (!pendingRoom) return;
    setBusy(true);
    try {
      const data = await api(`/api/rooms/${pendingRoom.code}`, { action: "claimSeat", seatId });
      setPendingRoom(null);
      enterRoom(data.room, data.playerId);
      showNotice("Đã vào lại đúng ghế của bạn. Chờ chủ phòng bấm Tiếp tục chơi nhé.");
    } catch (e) {
      showError(e);
      try {
        const fresh = await api(`/api/rooms/${pendingRoom.code}`);
        setPendingRoom(fresh.room);
      } catch { /* bỏ qua */ }
    } finally { setBusy(false); }
  }

  // ---------- Thông tin suy ra từ ván chơi ----------
  const me = game?.players.find((p) => p.id === myId) ?? null;
  const isMyTurn = Boolean(game && me && current(game).id === myId);
  const effectiveSelection: Selection =
    selection ?? (game && isMyTurn && (game.phase === "main" || game.phase === "roll") && game.freeRoads > 0 ? "road" : null);

  const validVertices = useMemo(() => {
    if (!game || !me || !isMyTurn) return undefined;
    if (game.phase === "setup" && game.setupPhase === "settlement") {
      return new Set(validSettlementSpots(game, myId, true));
    }
    if (effectiveSelection === "settlement") return new Set(validSettlementSpots(game, myId));
    if (effectiveSelection === "city") return new Set(validCitySpots(game, myId));
    return undefined;
  }, [game, me, isMyTurn, effectiveSelection, myId]);

  const validEdges = useMemo(() => {
    if (!game || !me || !isMyTurn) return undefined;
    if (game.phase === "setup" && game.setupPhase === "road") {
      return new Set(validSetupRoadSpots(game));
    }
    if (effectiveSelection === "road") return new Set(validRoadSpots(game, myId));
    if (effectiveSelection === "ship") return new Set(validShipSpots(game, myId));
    return undefined;
  }, [game, me, isMyTurn, effectiveSelection, myId]);

  function onVertexClick(vid: number) {
    if (!game) return;
    if (game.phase === "setup") act((s) => placeSetupSettlement(s, vid));
    else if (effectiveSelection === "settlement") { act((s) => buildSettlement(s, vid)); setSelection(null); }
    else if (effectiveSelection === "city") { act((s) => buildCity(s, vid)); setSelection(null); }
  }
  function onEdgeClick(edgeId: number) {
    if (!game) return;
    if (game.phase === "setup") act((s) => placeSetupRoad(s, edgeId));
    else if (effectiveSelection === "road") {
      const next = act((s) => buildRoad(s, edgeId));
      setSelection(next && next.freeRoads > 0 ? "road" : null);
    } else if (effectiveSelection === "ship") {
      act((s) => buildShip(s, edgeId));
      setSelection(null);
    }
  }
  function onHexClick(hexId: number) {
    act((s) => moveRobber(s, hexId));
  }

  function statusText(): string {
    if (!game) return "";
    const cur = current(game);
    const who = cur.id === myId ? "Bạn" : cur.name;
    switch (game.phase) {
      case "rolloff": {
        const round = game.rollOff?.round ?? 1;
        return `🎲 Tung xúc xắc quyết định lượt${round > 1 ? ` (vòng ${round}, tung lại do hòa)` : ""}: ${isMyTurn ? "đến lượt bạn tung!" : `đang chờ ${who} tung…`} Điểm cao đặt nhà trước.`;
      }
      case "setup":
        return game.setupPhase === "settlement"
          ? `${who} đang đặt nhà (vòng ${game.setupStep < game.players.length ? 1 : 2}/2). Chọn một điểm sáng trên bàn cờ.`
          : `${who} đang đặt đường cạnh ngôi nhà vừa đặt.`;
      case "roll": return `Đến lượt ${who}. ${isMyTurn ? "Hãy tung xúc xắc!" : "Đang chờ tung xúc xắc…"}`;
      case "discard": {
        const names = Object.keys(game.pendingDiscards)
          .map((id) => playerById(game, id).name).join(", ");
        return `Ra 7! ${names} phải bỏ một nửa số thẻ.`;
      }
      case "robber": return `${who} phải di chuyển kẻ cướp sang ô khác.`;
      case "steal": return `${who} chọn đối thủ để lấy 1 thẻ tài nguyên.`;
      case "gold": {
        const names = Object.entries(game.pendingGold ?? {})
          .filter(([, n]) => n > 0)
          .map(([id]) => (id === myId ? "Bạn" : playerById(game, id).name))
          .join(", ");
        const mine = (game.pendingGold?.[myId] ?? 0) > 0;
        return `✨ Ô vàng sản xuất! ${names} đang chọn tài nguyên từ ngân hàng.${mine ? " Hãy chọn trong hộp thoại." : ""}`;
      }
      case "main": return `Lượt của ${who}${game.dice ? ` (xúc xắc ${game.dice[0] + game.dice[1]})` : ""}. ${isMyTurn ? "Giao dịch, xây dựng hoặc kết thúc lượt." : "Đang chờ hành động…"}`;
      case "gameover": return game.winnerId === myId ? "Bạn đã chiến thắng! 🎉" : `${playerById(game, game.winnerId!).name} đã chiến thắng.`;
      default: return "";
    }
  }

  const previewGame = useMemo(
    () => createGame([
      { id: "a", name: "A", avatar: "meme-1", color: COLORS[0].value, isAI: true },
      { id: "b", name: "B", avatar: "meme-2", color: COLORS[1].value, isAI: true },
      { id: "c", name: "C", avatar: "meme-3", color: COLORS[2].value, isAI: true },
    ], 7, mapMode),
    [mapMode],
  );

  const toasts = (
    <>
      {error && (
        <div className="fixed bottom-5 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-xl bg-rose-600 px-4 py-3 text-center font-bold shadow-2xl">
          {error}
        </div>
      )}
      {notice && (
        <div className="fixed bottom-5 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-xl bg-emerald-600 px-4 py-3 text-center font-bold shadow-2xl">
          {notice}
        </div>
      )}
    </>
  );

  const profilePicker = (
    <div className="card space-y-4 p-5">
      <div>
        <label className="label" htmlFor="player-name">Tên của bạn</label>
        <input
          id="player-name" className="input" maxLength={24}
          placeholder="Ví dụ: Huỳnh" value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div>
        <span className="label">Hình đại diện meme</span>
        <div className="flex flex-wrap gap-2">
          {MEME_AVATARS.map((a) => (
            <button
              key={a.id} onClick={() => setAvatar(a.id)}
              aria-label={`Chọn hình đại diện ${a.label}`} title={a.label}
              aria-pressed={avatar === a.id}
              className={`flex w-[76px] flex-col items-center gap-1 rounded-xl px-2 py-2 ring-2 transition ${avatar === a.id ? "bg-amber-400/30 ring-amber-400" : "bg-white/10 ring-transparent hover:bg-white/20"}`}
            >
              <Avatar avatar={a.id} label={a.label} className="h-12 w-12" />
              <span className="text-center text-[11px] font-bold leading-tight">{a.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <span className="label">Màu quân</span>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <button
              key={c.value} onClick={() => setColor(c.value)}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 font-bold ring-2 transition ${color === c.value ? "bg-white/20 ring-amber-400" : "bg-white/10 ring-transparent hover:bg-white/20"}`}
            >
              <span className="h-4 w-4 rounded-full ring-2 ring-white/70" style={{ background: c.value }} />
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  // ---------- Màn hình trang chủ ----------
  if (screen === "home") {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:py-12">
        {toasts}
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-amber-400/15 px-4 py-1.5 font-extrabold tracking-widest text-amber-300 ring-1 ring-amber-400/40">
              🏝️ BOARD GAME CHIẾN THUẬT
            </div>
            <h1 className="text-6xl font-black tracking-tight sm:text-7xl">
              CATAN <span className="text-amber-400">VIỆT</span>
            </h1>
            <p className="mt-3 text-2xl font-extrabold text-slate-100 sm:text-3xl">
              KHÁM PHÁ VÙNG ĐẤT MỚI
            </p>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-slate-300">
              Thu thập gỗ, gạch, cừu, lúa mì và quặng; xây đường, dựng nhà, nâng cấp thành phố
              và giao dịch khôn ngoan để trở thành người đầu tiên đạt 10 điểm chiến thắng
              ở bản đồ tiêu chuẩn — hoặc đóng thuyền vượt biển, giành ô vàng và chạm mốc
              12 điểm ở bản đồ mở rộng cho 3–6 người. Chơi cùng bạn bè qua mạng hoặc đấu
              với máy ngay trên trình duyệt.
            </p>
            <div className="mt-6">{profilePicker}</div>
          </div>
          <div className="float-slow pointer-events-none mx-auto w-full max-w-[520px]">
            <Board state={previewGame} />
          </div>
        </div>

        <section className="card mt-8 p-5" aria-label="Chọn bản đồ cho phòng chơi">
          <h2 className="mb-1 text-xl font-extrabold">🗺️ Chọn bản đồ</h2>
          <p className="mb-3 font-semibold text-slate-300">
            Chủ phòng chọn bản đồ khi tạo phòng chơi với bạn bè; bàn cờ xem trước ở trên
            đổi theo lựa chọn này. Chơi với máy sẽ chọn bản đồ riêng ở màn hình thiết lập.
          </p>
          <MapModePicker value={mapMode} onChange={chooseMapMode} />
        </section>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <button className="btn-primary !py-4 text-lg" disabled={busy} onClick={createRoomFlow}>
            🏠 Tạo phòng chơi
          </button>
          <button className="btn-secondary !py-4 text-lg" onClick={() => setScreen("ai-setup")}>
            🤖 Chơi với máy
          </button>
          <button className="btn-secondary !py-4 text-lg" onClick={() => setModal("rules")}>
            📖 Hướng dẫn luật chơi
          </button>
          {hasSavedGame ? (
            <button className="btn-secondary !py-4 text-lg" onClick={continueSavedGame}>
              ▶️ Chơi tiếp ván đã lưu
            </button>
          ) : (
            <div className="card flex items-center justify-center px-4 py-4 text-center font-bold text-slate-300">
              👥 {mapMode === "expansion" ? "3–6" : "3–4"} người chơi · 🏆 thắng {mapMode === "expansion" ? 12 : 10} điểm · ⏱️ 30–60 phút
            </div>
          )}
        </div>

        <section className="card mt-4 p-5" aria-label="Thống kê của bạn">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="flex-1 text-xl font-extrabold">📊 Thống kê của bạn</h2>
            {playerStats.games > 0 && (
              <button
                className="rounded-lg bg-white/10 px-3 py-1.5 text-sm font-bold ring-1 ring-white/25 hover:bg-rose-500/40"
                onClick={clearPlayerStats}
              >
                🗑 Xóa thống kê
              </button>
            )}
          </div>
          {playerStats.games === 0 ? (
            <p className="mt-2 font-semibold text-slate-300">
              Chưa có ván hoàn thành nào được ghi nhận trên trình duyệt này.
              Hãy chơi ván đầu tiên — thắng thua, điểm số và danh hiệu của bạn sẽ hiện tại đây! 🎲
            </p>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
                {[
                  ["🎲", String(playerStats.games), "Ván đã hoàn thành"],
                  ["🏆", String(playerStats.wins), "Ván thắng"],
                  ["📈", `${Math.round((playerStats.wins / playerStats.games) * 100)}%`, "Tỷ lệ thắng"],
                  ["⭐", (playerStats.totalScore / playerStats.games).toFixed(1), "Điểm trung bình"],
                  ["⚡", playerStats.fastestWinTurns !== null ? `${playerStats.fastestWinTurns} lượt` : "—", "Thắng nhanh nhất"],
                  ["🛤️", String(playerStats.longestRoadTitles), "Lần giữ Đường dài nhất"],
                  ["⚔️", String(playerStats.largestArmyTitles), "Lần giữ Đội quân lớn nhất"],
                  ["🛡️", String(playerStats.knightsPlayed), "Hiệp sĩ đã chơi"],
                ].map(([icon, value, label]) => (
                  <div key={label} className="rounded-2xl bg-white/10 px-3 py-4 ring-1 ring-white/15">
                    <div className="text-2xl">{icon}</div>
                    <div className="mt-1 text-2xl font-black text-amber-300">{value}</div>
                    <div className="mt-0.5 text-xs font-bold text-slate-300">{label}</div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs font-semibold text-slate-400">
                Thống kê lưu trên trình duyệt này, tính cả ván chơi với máy và ván trực tuyến đã hoàn thành.
              </p>
            </>
          )}
        </section>

        <div className="card mt-4 flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="label" htmlFor="join-code">Tham gia phòng bằng mã phòng</label>
            <input
              id="join-code" className="input uppercase tracking-[0.3em]"
              placeholder="Ví dụ: ABC123" maxLength={6} value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => { if (e.key === "Enter") void joinRoomFlow(); }}
            />
          </div>
          <button className="btn-primary !py-3" disabled={busy} onClick={joinRoomFlow}>
            🚪 Tham gia phòng
          </button>
        </div>

        <div className="card mt-4 flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="label" htmlFor="save-code">💾 Khôi phục ván đã lưu</label>
            <input
              id="save-code" className="input"
              placeholder="Dán mã lưu ván bắt đầu bằng CATAN2.…"
              value={saveCodeInput}
              onChange={(e) => setSaveCodeInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void restoreFromCode(); }}
            />
            <p className="mt-1.5 text-sm text-slate-300">
              Ván chơi với máy vào thẳng ván cũ; ván trực tuyến tạo phòng mới để bạn bè vào lại đúng ghế.
            </p>
          </div>
          <button className="btn-primary !py-3" disabled={busy} onClick={restoreFromCode}>
            💾 Khôi phục ván
          </button>
        </div>

        <div className="mt-8 grid gap-4 text-center sm:grid-cols-3">
          <div className="card p-5">
            <div className="flex justify-center gap-1.5">
              {RESOURCES.map((r) => (
                <ResourceIcon key={r} resource={r} className="h-11 w-11 rounded-xl" />
              ))}
            </div>
            <h3 className="mt-2 font-extrabold">5 loại tài nguyên</h3>
            <p className="mt-1 text-slate-300">Rừng, đồi, đồng cỏ, cánh đồng và núi sản xuất theo xúc xắc.</p>
          </div>
          {[
            ["⚓🤝", "Cảng & giao dịch", "Đổi 4:1 với ngân hàng, ưu đãi tại cảng, hoặc mặc cả với bạn chơi."],
            ["🦹🃏", "Kẻ cướp & thẻ phát triển", "Hiệp sĩ, độc quyền, năm bội thu… và nỗi ám ảnh mang tên số 7."],
          ].map(([icon, title, desc]) => (
            <div key={title} className="card p-5">
              <div className="text-3xl">{icon}</div>
              <h3 className="mt-2 font-extrabold">{title}</h3>
              <p className="mt-1 text-slate-300">{desc}</p>
            </div>
          ))}
        </div>

        {modal === "rules" && (
          <ModalBox title="📖 Hướng dẫn luật chơi" onClose={() => setModal(null)}>
            <RulesContent />
          </ModalBox>
        )}
      </main>
    );
  }

  // ---------- Màn hình thiết lập chơi với máy ----------
  if (screen === "ai-setup") {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-10">
        {toasts}
        <button className="btn-secondary mb-6" onClick={() => setScreen("home")}>← Về trang chủ</button>
        <h1 className="text-4xl font-black">🤖 Chơi với máy</h1>
        <p className="mt-2 text-slate-300">
          Đấu với các đối thủ máy biết xây dựng, giao dịch và dùng thẻ phát triển.
          Ván chơi được lưu tự động trên trình duyệt của bạn.
        </p>
        <div className="mt-6 space-y-4">
          {profilePicker}
          <div className="card space-y-5 p-5">
            <div>
              <span className="label">Bản đồ</span>
              <MapModePicker
                value={mapMode}
                onChange={(mode) => {
                  chooseMapMode(mode);
                  if (mode === "standard" && aiCount > 4) setAiCount(4);
                }}
              />
            </div>
            <div>
              <span className="label">Số người chơi</span>
              <div className="flex flex-wrap gap-2">
                {(mapMode === "expansion" ? [3, 4, 5, 6] : [3, 4]).map((n) => (
                  <button
                    key={n} onClick={() => setAiCount(n)}
                    className={`btn min-w-[7.5rem] flex-1 ${aiCount === n ? "btn-primary" : "btn-secondary"}`}
                  >{n} người ({n - 1} máy)</button>
                ))}
              </div>
            </div>
            <div>
              <span className="label">Độ khó của máy</span>
              <div className="flex gap-2">
                {(Object.keys(DIFFICULTY_LABEL) as Difficulty[]).map((d) => (
                  <button
                    key={d} onClick={() => setAiDifficulty(d)}
                    className={`btn flex-1 ${aiDifficulty === d ? "btn-primary" : "btn-secondary"}`}
                  >{d === "easy" ? "😊" : d === "medium" ? "😐" : "😈"} {DIFFICULTY_LABEL[d]}</button>
                ))}
              </div>
            </div>
            <button className="btn-primary w-full !py-4 text-lg" onClick={startAIGame}>
              🎲 Bắt đầu ván chơi
            </button>
          </div>
        </div>
      </main>
    );
  }

  // ---------- Chọn ghế khi vào lại phòng khôi phục ----------
  if (screen === "claim-seat" && pendingRoom) {
    const claimed = new Set(pendingRoom.claimedSeats ?? []);
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-10">
        {toasts}
        <button className="btn-secondary mb-6" onClick={() => { setPendingRoom(null); setScreen("home"); }}>
          ← Về trang chủ
        </button>
        <h1 className="text-4xl font-black">💾 Vào lại ván đã lưu</h1>
        <p className="mt-2 text-slate-300">
          Phòng <b className="text-amber-300">{pendingRoom.code}</b> đang tạm dừng chờ mọi người vào lại.
          Hãy chọn đúng ghế người chơi của bạn trong ván cũ:
        </p>
        <div className="card mt-6 p-5">
          <ul className="space-y-2">
            {pendingRoom.players.map((p) => {
              const taken = p.isAI || claimed.has(p.id);
              return (
                <li key={p.id} className="flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3">
                  <Avatar avatar={p.avatar} label={`Ảnh đại diện của ${p.name}`} className="h-10 w-10" />
                  <span className="h-4 w-4 rounded-full ring-2 ring-white/70" style={{ background: p.color }} />
                  <span className="flex-1 font-bold">
                    {p.name}
                    {p.id === pendingRoom.hostId && <span className="text-slate-300"> · 👑 Chủ phòng</span>}
                    {p.isAI && <span className="text-slate-300"> · Máy {DIFFICULTY_LABEL[p.difficulty ?? "medium"]}</span>}
                    {!p.isAI && claimed.has(p.id) && <span className="text-emerald-300"> · Đã vào lại ✓</span>}
                  </span>
                  {!taken && (
                    <button className="btn-primary !px-4 !py-2" disabled={busy} onClick={() => claimSeatFlow(p.id)}>
                      Đây là ghế của tôi
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-sm font-semibold text-slate-300">
            Ghế máy giữ nguyên là máy. Khi mọi người vào đủ, chủ phòng sẽ bấm Tiếp tục chơi.
          </p>
        </div>
      </main>
    );
  }

  // ---------- Sảnh chờ phòng trực tuyến ----------
  if (screen === "lobby") {
    const lobbyExpansion = room?.mapMode === "expansion";
    const lobbyCapacity = lobbyExpansion ? 6 : 4;
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-10">
        {toasts}
        <button className="btn-secondary mb-6" onClick={leaveToHome}>← Rời phòng</button>
        <h1 className="text-4xl font-black">🏠 Phòng chơi trực tuyến</h1>
        <div className="card mt-6 p-6 text-center">
          <p className="font-bold text-slate-300">Mã phòng — chia sẻ cho bạn bè</p>
          <p className="my-2 text-6xl font-black tracking-[0.25em] text-amber-400">{roomCode}</p>
          <p className="mb-3 font-extrabold text-amber-200">
            {lobbyExpansion
              ? "⛵ Bản đồ mở rộng · 3–6 người · thắng 12 điểm"
              : "🗺️ Bản đồ tiêu chuẩn · 3–4 người · thắng 10 điểm"}
          </p>
          <button className="btn-secondary" onClick={copyInvite}>🔗 Sao chép link mời</button>
        </div>

        <div className="card mt-4 p-5">
          <h2 className="mb-3 text-lg font-extrabold">
            Người chơi đang chờ ({room?.players.length ?? 0}/{lobbyCapacity})
          </h2>
          <ul className="space-y-2">
            {room?.players.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3">
                <Avatar avatar={p.avatar} label={`Ảnh đại diện của ${p.name}`} className="h-10 w-10" />
                <span className="h-4 w-4 rounded-full ring-2 ring-white/70" style={{ background: p.color }} />
                <span className="flex-1 font-bold">
                  {p.name}
                  {p.id === myId && <span className="text-amber-300"> (bạn)</span>}
                  {p.id === room.hostId && <span className="text-slate-300"> · 👑 Chủ phòng</span>}
                  {p.isAI && <span className="text-slate-300"> · Máy {DIFFICULTY_LABEL[p.difficulty ?? "medium"]}</span>}
                </span>
                {isHost && p.id !== myId && (
                  <button
                    className="btn-danger !px-3 !py-1 text-sm" disabled={busy}
                    onClick={() => lobbyAction({ action: "removePlayer", targetId: p.id })}
                  >Xóa</button>
                )}
              </li>
            ))}
          </ul>
          {(room?.players.length ?? 0) < 3 && (
            <p className="mt-3 font-semibold text-amber-200">
              Cần ít nhất 3 người chơi để bắt đầu. Hãy mời thêm bạn bè hoặc thêm máy.
            </p>
          )}
        </div>

        {isHost ? (
          <div className="card mt-4 space-y-4 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="label" htmlFor="lobby-difficulty">Độ khó khi thêm máy</label>
                <select
                  id="lobby-difficulty" className="input"
                  value={lobbyDifficulty}
                  onChange={(e) => setLobbyDifficulty(e.target.value as Difficulty)}
                >
                  {(Object.keys(DIFFICULTY_LABEL) as Difficulty[]).map((d) => (
                    <option key={d} value={d} className="text-slate-900">{DIFFICULTY_LABEL[d]}</option>
                  ))}
                </select>
              </div>
              <button
                className="btn-secondary !py-3"
                disabled={busy || (room?.players.length ?? 0) >= lobbyCapacity}
                onClick={() => lobbyAction({ action: "addAI", difficulty: lobbyDifficulty })}
              >🤖 Thêm máy</button>
            </div>
            <button
              className="btn-primary w-full !py-4 text-lg"
              disabled={busy || (room?.players.length ?? 0) < 3}
              onClick={() => lobbyAction({ action: "start" })}
            >🎲 Bắt đầu trò chơi</button>
          </div>
        ) : (
          <p className="card mt-4 p-5 text-center font-bold text-slate-200">
            ⏳ Đang chờ chủ phòng bắt đầu trò chơi…
          </p>
        )}
      </main>
    );
  }

  // ---------- Màn hình trận đấu ----------
  if (!game || !me) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        {toasts}
        <p className="text-xl font-bold">Chưa có ván chơi nào.</p>
        <button className="btn-primary mt-4" onClick={() => setScreen("home")}>Về trang chủ</button>
      </main>
    );
  }

  const expansion = mapModeOf(game) === "expansion";
  const targetPoints = targetPointsOf(game);
  const inMain = isMyTurn && game.phase === "main";
  const canRoad = (inMain || (isMyTurn && game.phase === "roll" && game.freeRoads > 0)) &&
    countRoads(game, myId) < LIMITS.road &&
    (game.freeRoads > 0 || canAfford(me, COSTS.road)) && validRoadSpots(game, myId).length > 0;
  const canShip = expansion && inMain && countShips(game, myId) < LIMITS.ship &&
    canAfford(me, COSTS.ship) && validShipSpots(game, myId).length > 0;
  const canSettlement = inMain && countBuildings(game, myId, "settlement") < LIMITS.settlement &&
    canAfford(me, COSTS.settlement) && validSettlementSpots(game, myId).length > 0;
  const canCity = inMain && countBuildings(game, myId, "city") < LIMITS.city &&
    canAfford(me, COSTS.city) && validCitySpots(game, myId).length > 0;
  const canBuyDev = inMain && game.devDeck.length > 0 && canAfford(me, COSTS.devCard);
  const playable = playableDevCards(game, myId);
  const myScore = scoreOf(game, myId);
  const devCounts = (Object.keys(DEV_LABEL) as DevCardType[]).map((type) => ({
    type, count: me.devCards.filter((c) => c.type === type).length,
  })).filter((d) => d.count > 0);
  const playDev = (type: DevCardType) => {
    if (type === "knight" || type === "roadBuilding") {
      const next = act((s) => playDevCard(s, type));
      if (next && type === "roadBuilding") setSelection("road");
    } else if (type === "yearOfPlenty") {
      setYearPicks([]);
      setModal("devYear");
    } else if (type === "monopoly") {
      setModal("devMonopoly");
    }
  };
  const discardRequired = game.pendingDiscards[myId] ?? 0;
  const goldPending = game.phase === "gold" ? (game.pendingGold?.[myId] ?? 0) : 0;
  const incomingOffer = game.tradeOffer?.toId === myId ? game.tradeOffer : null;
  const outgoingOffer = game.tradeOffer?.fromId === myId ? game.tradeOffer : null;

  const actionBtn = (
    label: string, cost: React.ReactNode, enabled: boolean,
    onClick: () => void, active = false,
  ) => (
    <button
      onClick={onClick} disabled={!enabled}
      className={`action-btn btn flex-col items-start gap-0.5 px-3 py-2.5 text-left ${active ? "bg-amber-400 text-amber-950" : "bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20"}`}
    >
      <span className="action-btn-label font-extrabold">{label}</span>
      <span className={`action-btn-cost${typeof cost === "string" ? " action-btn-note" : ""} text-xs font-semibold ${active ? "text-amber-900" : "text-slate-300"}`}>{cost}</span>
    </button>
  );

  const countPicker = (
    hand: ResourceHand, setHand: (h: ResourceHand) => void,
    maxOf: (r: Resource) => number,
  ) => (
    <div className="space-y-2">
      {RESOURCES.map((r) => (
        <div key={r} className="flex items-center gap-3 rounded-xl bg-white/10 px-3 py-2">
          <ResourceIcon resource={r} className="h-9 w-9" />
          <span className="flex-1 font-bold">{RESOURCE_LABEL[r]}</span>
          <button
            className="btn-secondary !px-3 !py-1" disabled={hand[r] <= 0}
            onClick={() => setHand({ ...hand, [r]: hand[r] - 1 })} aria-label={`Giảm ${RESOURCE_LABEL[r]}`}
          >−</button>
          <span className="w-6 text-center text-lg font-extrabold">{hand[r]}</span>
          <button
            className="btn-secondary !px-3 !py-1" disabled={hand[r] >= maxOf(r)}
            onClick={() => setHand({ ...hand, [r]: hand[r] + 1 })} aria-label={`Tăng ${RESOURCE_LABEL[r]}`}
          >+</button>
        </div>
      ))}
    </div>
  );

  return (
    <main className="game-main mx-auto w-full max-w-[1440px] px-3 py-4 sm:px-4">
      {toasts}
      <DiceOverlay game={game} myId={myId} />
      <ResourceGainOverlay game={game} myId={myId} />
      <DevCardOverlay game={game} myId={myId} />
      <StealOverlay game={game} myId={myId} />
      <TradeResultOverlay game={game} myId={myId} />
      <DevCardPlayOverlay game={game} myId={myId} />
      {/* Thanh trạng thái trên cùng */}
      <header className="game-header card mb-3 flex flex-wrap items-center gap-3 px-4 py-3">
        <span className="game-logo text-2xl font-black">CATAN <span className="text-amber-400">VIỆT</span></span>
        {mode === "online" && (
          <span className="game-room-badge rounded-full bg-white/10 px-3 py-1 font-bold ring-1 ring-white/25">
            Phòng {roomCode}
          </span>
        )}
        <span className="game-map-badge rounded-full bg-amber-400/20 px-3 py-1 font-extrabold text-amber-200 ring-1 ring-amber-400/40">
          {expansion ? "⛵ Bản mở rộng" : "🗺️ Bản tiêu chuẩn"} · thắng {targetPoints} điểm
        </span>
        <span className="game-status flex-1 font-bold text-slate-100">{statusText()}</span>
        {game.dice && (
          <span key={`${game.turnNumber}-${game.dice.join("-")}`} className="game-dice-face dice-pop text-4xl leading-none" aria-label={`Xúc xắc ${game.dice[0]} và ${game.dice[1]}`}>
            {DICE_FACES[game.dice[0] - 1]}{DICE_FACES[game.dice[1] - 1]}
          </span>
        )}
        {game.players.some((p) => p.isAI) && (mode === "ai" || isHost) && (
          <div
            className="ai-speed-group flex items-center gap-1 rounded-full bg-white/10 p-1 ring-1 ring-white/25"
            role="group"
            aria-label="Tốc độ máy chơi"
          >
            <span className="ai-speed-label px-2 text-sm font-extrabold text-slate-200">
              {aiSpeed === "slow" ? "🐢" : "🐇"} Tốc độ máy:
            </span>
            {AI_SPEEDS.map((speed) => (
              <button
                key={speed.id}
                onClick={() => setAiSpeed(speed.id)}
                aria-pressed={aiSpeed === speed.id}
                title={`Máy chơi ${speed.label.toLowerCase()} (nghỉ ${speed.delay}ms giữa các bước)`}
                className={`rounded-full px-2.5 py-1 text-sm font-extrabold transition ${aiSpeed === speed.id ? "bg-amber-400 text-amber-950" : "text-slate-200 hover:bg-white/20"}`}
              >
                {speed.icon} <span className="ai-speed-name">{speed.label}</span>
              </button>
            ))}
          </div>
        )}
        {canPauseOrSave && !game.paused && game.phase !== "gameover" && (
          <>
            <button className="btn-secondary px-3 py-1.5" onClick={togglePause} title="Tạm dừng" aria-label="Tạm dừng">⏸ <span className="header-btn-label">Tạm dừng</span></button>
            <button className="btn-secondary px-3 py-1.5" disabled={busy} onClick={createSaveCode} title="Lưu ván & lấy mã" aria-label="Lưu ván và lấy mã">💾 <span className="header-btn-label">Lưu ván & lấy mã</span></button>
          </>
        )}
        <button className="btn-secondary px-3 py-1.5" onClick={() => setModal("rules")} title="Luật chơi" aria-label="Luật chơi">📖 <span className="header-btn-label">Luật chơi</span></button>
        <button className="btn-secondary px-3 py-1.5" onClick={leaveToHome} title="Trang chủ" aria-label="Trang chủ">🏠 <span className="header-btn-label">Trang chủ</span></button>
        <button
          className="btn-secondary fullscreen-btn px-3 py-1.5"
          title="Toàn màn hình (ẩn thanh địa chỉ, bàn cờ to hơn)"
          aria-label="Bật hoặc tắt toàn màn hình"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
            else void document.documentElement.requestFullscreen().catch(() => {});
          }}
        >⛶ <span className="header-btn-label">Toàn màn hình</span></button>
      </header>

      <div className="game-grid grid gap-3 lg:grid-cols-[270px_minmax(0,1fr)_310px]">
        {/* Danh sách người chơi */}
        <aside className="game-players order-1">
          <div className="game-players-list flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible" data-count={game.players.length} style={{ "--player-count": game.players.length } as React.CSSProperties}>
            {game.players.map((p, idx) => {
              const sc = scoreOf(game, p.id);
              const active = idx === game.currentPlayer && game.phase !== "gameover";
              return (
                <div
                  key={p.id}
                  className={`player-card card min-w-[235px] flex-1 p-3 lg:min-w-0 ${p.id === myId ? "player-card-me max-lg:order-first" : ""} ${active ? "!bg-amber-400/20 ring-2 !ring-amber-400" : ""}`}
                >
                  <div className="flex items-center gap-2">
                    <Avatar avatar={p.avatar} label={`Ảnh đại diện của ${p.name}`} className="player-avatar h-10 w-10" />
                    <span className="player-color-dot h-4 w-4 shrink-0 rounded-full ring-2 ring-white/70" style={{ background: p.color }} />
                    <span className="player-name flex-1 truncate font-extrabold">
                      {p.name}<span className="player-suffix">{p.id === myId ? " (bạn)" : ""}{p.isAI ? " (máy)" : ""}</span>
                    </span>
                    <span className="player-score rounded-lg bg-amber-400 px-2 py-0.5 font-black text-amber-950">
                      {p.id === myId ? sc.total : sc.total - sc.victoryCards}⭐
                    </span>
                  </div>
                  {p.id === myId ? (
                    <>
                      <div className="resource-grid mt-2 grid grid-cols-5 gap-1" aria-label="Tài nguyên của bạn">
                        {RESOURCES.map((r) => (
                          <div
                            key={r}
                            title={`${RESOURCE_LABEL[r]}: ${p.resources[r]} · đổi ngân hàng ${bankRatio(game, myId, r)}:1`}
                            className={`resource-cell rounded-lg px-0.5 py-1 text-center ring-2 ring-amber-300/80 ${RESOURCE_BG[r]} ${p.resources[r] === 0 ? "opacity-45" : ""}`}
                          >
                            <ResourceIcon resource={r} className="resource-cell-icon mx-auto h-9 w-9 rounded-md" />
                            <div className="resource-cell-count text-lg font-black leading-tight">{p.resources[r]}</div>
                          </div>
                        ))}
                      </div>
                      {totalCards(p) > 7 && (
                        <p className="over7-warning mt-1.5 rounded-lg bg-rose-500/25 px-2 py-1 text-xs font-extrabold text-rose-100 ring-1 ring-rose-300/40">
                          ⚠️ {totalCards(p)} thẻ — ra 7 sẽ phải bỏ {Math.floor(totalCards(p) / 2)} thẻ
                        </p>
                      )}
                      <div className="dev-in-card mt-2" aria-label="Thẻ phát triển của bạn">
                        {devCounts.length === 0 ? (
                          <p className="dev-empty text-xs font-semibold text-slate-400">🃏 Chưa có thẻ phát triển</p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {devCounts.map(({ type, count }) => {
                              const canPlay = type !== "victoryPoint" && isMyTurn && playable.includes(type);
                              const reason = type === "victoryPoint"
                                ? "Điểm bí mật, tự động tính vào điểm của bạn"
                                : !isMyTurn
                                  ? "Chỉ chơi được trong lượt của bạn"
                                  : game.devPlayedThisTurn
                                    ? "Bạn đã chơi 1 thẻ phát triển trong lượt này"
                                    : "Thẻ vừa mua, lượt sau mới chơi được";
                              return (
                                <button
                                  key={type}
                                  disabled={!canPlay}
                                  onClick={() => playDev(type)}
                                  title={`${DEV_LABEL[type]}: ${DEV_DESCRIPTION[type]}${canPlay ? " — bấm để chơi thẻ" : ` (${reason})`}`}
                                  aria-label={`Thẻ ${DEV_LABEL[type]} × ${count}${canPlay ? ", bấm để chơi" : `, ${reason}`}`}
                                  className={`rounded-xl px-2.5 py-1.5 text-sm font-extrabold ring-1 transition ${DEV_META[type].chip} ${canPlay ? "cursor-pointer text-white" : "cursor-not-allowed text-white/60 opacity-60"}`}
                                >
                                  {DEV_META[type].icon} {DEV_META[type].short} ×{count}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {isMyTurn && (game.phase === "roll" || game.phase === "main") && game.devPlayedThisTurn && devCounts.length > 0 && (
                          <p className="mt-1 text-xs font-semibold text-slate-400">
                            Đã chơi 1 thẻ phát triển trong lượt này.
                          </p>
                        )}
                      </div>
                    </>
                  ) : (
                    <div
                      className="opponent-chips mt-2 flex flex-wrap gap-1.5 text-sm font-bold"
                      aria-label={`Tổng số thẻ của ${p.name}`}
                    >
                      <span className="rounded-lg bg-white/10 px-2.5 py-1 ring-1 ring-white/20" title={`${totalCards(p)} thẻ tài nguyên`}>
                        🎴 {totalCards(p)} <span className="chip-word">thẻ tài nguyên</span>
                      </span>
                      <span className="rounded-lg bg-white/10 px-2.5 py-1 ring-1 ring-white/20" title={`${p.devCards.length} thẻ phát triển úp`}>
                        🃏 {p.devCards.length} <span className="chip-word">thẻ phát triển úp</span>
                      </span>
                    </div>
                  )}
                  <div className="player-counts mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm font-semibold text-slate-200">
                    <span>🏠 {countBuildings(game, p.id, "settlement")}</span>
                    <span>🏰 {countBuildings(game, p.id, "city")}</span>
                    <span title={sc.hasLongestRoad ? "Đang giữ Đường dài nhất +2 điểm" : undefined}>🛤️ {countRoads(game, p.id)}{sc.hasLongestRoad ? "★" : ""}</span>
                    {expansion && <span>⛵ {countShips(game, p.id)}</span>}
                    <span className={sc.hasLargestArmy ? "counts-knights has-army" : "counts-knights"} title={sc.hasLargestArmy ? "Đang giữ Đội quân lớn nhất +2 điểm" : undefined}>⚔️ {p.knightsPlayed}{sc.hasLargestArmy ? "★" : ""}</span>
                  </div>
                  {(sc.hasLongestRoad || sc.hasLargestArmy) && (
                    <div className="achievement-in-card mt-1.5 flex flex-wrap gap-1 text-xs font-extrabold">
                      {sc.hasLongestRoad && <span className="rounded-full bg-sky-500/30 px-2 py-0.5 ring-1 ring-sky-300/50">🛤️ Đường dài nhất ({sc.longestRoadLength})</span>}
                      {sc.hasLargestArmy && <span className="rounded-full bg-rose-500/30 px-2 py-0.5 ring-1 ring-rose-300/50">⚔️ Đội quân lớn nhất</span>}
                    </div>
                  )}
                  {active && <p className="player-active-line mt-1 text-xs font-extrabold text-amber-300">● Đang đến lượt</p>}
                </div>
              );
            })}
          </div>
          <p className="mt-1 hidden text-xs font-semibold text-slate-400 lg:block">
            Điểm của đối thủ chưa gồm thẻ Điểm chiến thắng bí mật của họ.
          </p>
        </aside>

          {/* Thẻ phát triển của bạn: thanh riêng đầy ngang ở màn hình dọc,
              vì ô người chơi quá nhỏ chứa không hết các thẻ */}
          {(devCounts.length > 0 || totalCards(me) > 7 || myScore.hasLongestRoad || myScore.hasLargestArmy) && (
            <div className="dev-hand-bar" aria-label="Thẻ phát triển của bạn">
              {totalCards(me) > 7 && (
                <span className="dev-hand-warning">⚠️ {totalCards(me)} thẻ — ra 7 bỏ {Math.floor(totalCards(me) / 2)}</span>
              )}
              {myScore.hasLongestRoad && (
                <span className="dev-hand-chip dev-hand-achievement">🛤️ Đường dài nhất ({myScore.longestRoadLength}) +2⭐</span>
              )}
              {myScore.hasLargestArmy && (
                <span className="dev-hand-chip dev-hand-achievement">⚔️ Đội quân lớn nhất +2⭐</span>
              )}
              {devCounts.map(({ type, count }) => {
                const canPlay = type !== "victoryPoint" && isMyTurn && playable.includes(type);
                return (
                  <button
                    key={type}
                    disabled={!canPlay}
                    onClick={() => playDev(type)}
                    className={`dev-hand-chip ${DEV_META[type].chip} ${canPlay ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}
                  >
                    {DEV_META[type].icon} {DEV_META[type].short} ×{count}
                  </button>
                );
              })}
            </div>
          )}
        {/* Bàn cờ */}
        <section className="game-board card order-2 p-2 sm:p-3">
          {game.phase === "rolloff" && game.rollOff && (
            <div className="rolloff-panel mb-2 rounded-2xl bg-amber-400/15 px-3 py-2 ring-1 ring-amber-400/40">
              <p className="rolloff-title text-center font-extrabold text-amber-200">
                🎲 Tung xúc xắc quyết định lượt
                {game.rollOff.round > 1 ? ` — vòng ${game.rollOff.round} (tung lại do hòa)` : ""}
                <span className="rolloff-suffix">{" "}· điểm cao đặt nhà trước</span>
              </p>
              <div className="rolloff-chips mt-2 flex flex-wrap justify-center gap-2">
                {game.players.map((pl) => {
                  const roll = game.rollOff!.rolls[pl.id];
                  const contender = game.rollOff!.contenders.includes(pl.id);
                  const isCurrent = game.players[game.currentPlayer]?.id === pl.id;
                  return (
                    <span
                      key={pl.id}
                      className={`rolloff-chip rounded-full px-3 py-1 text-sm font-extrabold ring-1 ${
                        roll
                          ? "bg-amber-400 text-amber-950 ring-amber-200"
                          : isCurrent
                            ? "bg-white/25 text-white ring-amber-300"
                            : contender
                              ? "bg-white/10 text-slate-200 ring-white/25"
                              : "bg-white/5 text-slate-500 ring-white/10 line-through"
                      }`}
                    >
                      {pl.name}{pl.id === myId ? " (bạn)" : ""}
                      {roll ? `: ${roll[0]} + ${roll[1]} = ${roll[0] + roll[1]}` : contender ? <span className="rolloff-wait">: chờ tung</span> : ""}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
          <div className="board-zoom-bar flex items-center justify-end gap-1 pb-1" role="group" aria-label="Phóng to bàn cờ">
            <span className="mr-1 text-sm font-extrabold text-slate-300">🔍 Bàn cờ:</span>
            {([100, 140, 180] as const).map((zoom) => (
              <button
                key={zoom}
                onClick={() => setBoardZoom(zoom)}
                aria-pressed={boardZoom === zoom}
                className={`rounded-full px-2.5 py-1 text-sm font-extrabold transition ${boardZoom === zoom ? "bg-amber-400 text-amber-950" : "bg-white/10 text-slate-200 ring-1 ring-white/25 hover:bg-white/20"}`}
              >
                {zoom}%
              </button>
            ))}
          </div>
          <div className={`game-board-wrap ${boardZoom > 100 ? "max-h-[80vh] overflow-auto" : ""}`}>
            <div
              style={{ width: `${boardZoom}%` }}
              className={boardZoom === 100
                ? `board-inner board-zoom-100 mx-auto w-full ${expansion ? "max-w-[880px]" : "max-w-[680px]"}`
                : "board-inner"}
            >
              <Board
                state={game}
                validVertices={validVertices}
                validEdges={validEdges}
                robberSelectable={isMyTurn && game.phase === "robber"}
                onVertex={onVertexClick}
                onEdge={onEdgeClick}
                onHex={onHexClick}
              />
            </div>
          </div>
          {effectiveSelection && game.phase === "main" && (
            <div className="board-hint flex items-center justify-center gap-3 pb-1 pt-2">
              <span className="font-bold text-amber-200">
                {effectiveSelection === "road" && (game.freeRoads > 0
                  ? `Chọn vị trí xây đường miễn phí (còn ${game.freeRoads} đoạn)`
                  : "Chọn cạnh sáng màu để xây đường")}
                {effectiveSelection === "ship" && "Chọn cạnh ven biển sáng màu để đóng thuyền ⛵"}
                {effectiveSelection === "settlement" && "Chọn điểm sáng để xây nhà"}
                {effectiveSelection === "city" && "Chọn ngôi nhà của bạn để nâng cấp thành phố"}
              </span>
              {game.freeRoads === 0 && (
                <button className="btn-secondary !px-3 !py-1" onClick={() => setSelection(null)}>Hủy</button>
              )}
            </div>
          )}
          {isMyTurn && game.phase === "robber" && (
            <p className="board-hint pb-1 pt-2 text-center font-bold text-amber-200">
              🦹 Nhấn ô sáng màu để đưa kẻ cướp tới đó (bắt buộc dời sang ô khác).
            </p>
          )}
        </section>

        {/* Hành động + nhật ký */}
        <aside className="game-actions order-3 flex flex-col gap-3">
          <div className="actions-card card p-3">
            <h2 className="actions-title mb-2 font-extrabold">⚡ Hành động</h2>
            <div className="actions-grid grid grid-cols-2 gap-2">
              <button
                className="btn-primary action-primary col-span-2 py-3 text-lg"
                disabled={!isMyTurn || (game.phase !== "roll" && game.phase !== "rolloff")}
                onClick={() => act((s) => (s.phase === "rolloff" ? rollForOrder(s) : rollDice(s)))}
              >{game.phase === "rolloff" ? "🎲 Tung quyết định lượt" : "🎲 Tung xúc xắc"}</button>
              {actionBtn("🛤️ Xây đường", game.freeRoads > 0 ? `Miễn phí (còn ${game.freeRoads})` : <CostIcons cost={COSTS.road} />,
                canRoad, () => setSelection(selection === "road" ? null : "road"), effectiveSelection === "road")}
              {expansion && actionBtn("⛵ Xây thuyền",
                <CostIcons cost={COSTS.ship} extra={`· còn ${LIMITS.ship - countShips(game, myId)} thuyền`} />,
                inMain && canAfford(me, COSTS.ship),
                () => {
                  if (canShip) {
                    setSelection(selection === "ship" ? null : "ship");
                  } else if (countShips(game, myId) >= LIMITS.ship) {
                    showNotice("Bạn đã dùng hết 15 chiếc thuyền.");
                  } else {
                    showNotice("Chưa đóng thuyền được: thuyền phải nối với nhà/thành phố ven biển hoặc thuyền của bạn, không nối trực tiếp với đường. Hãy xây đường ra bờ biển rồi đặt nhà ven biển trước nhé.");
                  }
                }, effectiveSelection === "ship")}
              {actionBtn("🏠 Xây nhà", <CostIcons cost={COSTS.settlement} />,
                inMain && canAfford(me, COSTS.settlement),
                () => {
                  if (canSettlement) {
                    setSelection(selection === "settlement" ? null : "settlement");
                  } else if (countBuildings(game, myId, "settlement") >= LIMITS.settlement) {
                    showNotice("Bạn đã dùng hết 5 ngôi nhà. Nâng cấp một nhà thành thành phố để lấy lại quân nhà rồi mới xây tiếp được.");
                  } else {
                    showNotice(expansion
                      ? "Chưa có vị trí xây nhà hợp lệ: nhà phải nối với đường/thuyền của bạn và cách nhà khác ít nhất 2 giao điểm. Xây đường hoặc đóng thuyền vươn ra trước nhé."
                      : "Chưa có vị trí xây nhà hợp lệ: nhà phải nối với đường của bạn và cách nhà khác ít nhất 2 giao điểm. Xây đường vươn ra trước nhé.");
                  }
                }, effectiveSelection === "settlement")}
              {actionBtn("🏰 Lên thành phố", <CostIcons cost={COSTS.city} />, canCity,
                () => setSelection(selection === "city" ? null : "city"), effectiveSelection === "city")}
              {actionBtn("🃏 Mua thẻ PT", <CostIcons cost={COSTS.devCard} extra={`· còn ${game.devDeck.length} thẻ`} />,
                canBuyDev, () => act((s) => buyDevCard(s)))}
              {actionBtn("⚓ Đổi ngân hàng", "Tỷ lệ 4:1, 3:1 hoặc 2:1 tại cảng", inMain,
                () => setModal("bank"))}
              {actionBtn("🤝 Giao dịch", "Đề xuất trao đổi tài nguyên",
                inMain && !game.tradeOffer,
                () => {
                  setTradeTarget(game.players.find((p) => p.id !== myId)?.id ?? "");
                  setTradeGive(emptyHand());
                  setTradeGet(emptyHand());
                  setModal("trade");
                })}
              {actionBtn("🦹 Dời kẻ cướp",
                game.phase === "robber" && isMyTurn
                  ? "Bắt buộc dời sang ô khác (sa mạc cũng được)"
                  : "Khi ra 7 hoặc chơi Hiệp sĩ",
                isMyTurn && game.phase === "robber", () => showNotice("Hãy nhấn vào ô sáng màu trên bàn cờ."))}
              <button
                className="btn-danger action-primary col-span-2 py-3 text-lg"
                disabled={!inMain}
                onClick={() => { setSelection(null); act((s) => endTurn(s)); }}
              >⏭️ Kết thúc lượt</button>
            </div>
            {outgoingOffer && (
              <div className="mt-3 rounded-xl bg-sky-500/20 p-3 font-semibold ring-1 ring-sky-300/40">
                Đang chờ {playerById(game, outgoingOffer.toId).name} trả lời đề xuất đổi{" "}
                {describeHand(outgoingOffer.give)} lấy {describeHand(outgoingOffer.get)}.
                <button
                  className="btn-secondary ml-2 !px-3 !py-1 text-sm"
                  onClick={() => act((s) => cancelTrade(s, myId))}
                >Hủy đề xuất</button>
              </div>
            )}
            {isMyTurn && game.phase === "steal" && (
              <div className="mt-3 rounded-xl bg-rose-500/20 p-3 ring-1 ring-rose-300/40">
                <p className="mb-2 font-extrabold">🦹 Lấy 1 thẻ ngẫu nhiên từ:</p>
                <div className="flex flex-wrap gap-2">
                  {game.stealCandidates.map((id) => {
                    const target = playerById(game, id);
                    return (
                      <button key={id} className="btn-primary" onClick={() => act((s) => stealFrom(s, id))}>
                        <Avatar avatar={target.avatar} label={`Ảnh đại diện của ${target.name}`} className="h-7 w-7" />
                        {target.name} ({totalCards(target)} thẻ)
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="log-card card flex min-h-0 flex-1 flex-col p-3">
            <h2 className="log-title mb-2 font-extrabold">📜 Nhật ký trò chơi</h2>
            <ul className="log-scroll max-h-64 flex-1 space-y-1 overflow-y-auto pr-1 text-sm font-medium text-slate-200 lg:max-h-none">
              {[...game.log].reverse().map((line, i) => (
                <li key={`${game.log.length - i}`} className={i === 0 ? "font-bold text-amber-100" : ""}>{line}</li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {/* ---------- Các hộp thoại trong trận ---------- */}
      {modal === "rules" && (
        <ModalBox title="📖 Hướng dẫn luật chơi" onClose={() => setModal(null)}>
          <RulesContent />
        </ModalBox>
      )}

      {discardRequired > 0 && game.phase === "discard" && (
        <ModalBox title={`🦹 Ra 7! Hãy bỏ ${discardRequired} thẻ`}>
          <p className="mb-3 font-medium text-slate-200">
            Bạn đang có {totalCards(me)} thẻ nên phải bỏ một nửa. Đã chọn {handTotal(discardSel)}/{discardRequired} thẻ.
          </p>
          {countPicker(discardSel, setDiscardSel, (r) => me.resources[r])}
          <button
            className="btn-primary mt-4 w-full !py-3"
            disabled={handTotal(discardSel) !== discardRequired}
            onClick={() => {
              if (act((s) => discardCards(s, myId, discardSel))) setDiscardSel(emptyHand());
            }}
          >Xác nhận bỏ thẻ</button>
        </ModalBox>
      )}

      {goldPending > 0 && (
        <ModalBox title="✨ Ô vàng! Chọn tài nguyên">
          <p className="mb-3 font-medium text-slate-200">
            Nhà/thành phố của bạn kề ô vàng vừa sản xuất. Bạn còn{" "}
            <b className="text-amber-300">{goldPending} lượt chọn</b> — mỗi lần bấm
            nhận 1 tài nguyên bất kỳ từ ngân hàng.
          </p>
          <div className="grid grid-cols-5 gap-2">
            {RESOURCES.map((r) => {
              const stock = bankStock(game, r);
              return (
                <button
                  key={r}
                  disabled={stock <= 0}
                  onClick={() => act((s) => chooseGoldResource(s, myId, r))}
                  className="rounded-xl bg-white/10 px-1 py-3 text-center ring-1 ring-white/25 hover:bg-amber-400/25 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={`Nhận 1 ${RESOURCE_LABEL[r]} từ ô vàng, ngân hàng còn ${stock}`}
                >
                  <ResourceIcon resource={r} className="mx-auto h-12 w-12" />
                  <div className="text-xs font-extrabold">{RESOURCE_LABEL[r]}</div>
                  <div className="text-xs font-bold text-slate-300">
                    {stock > 0 ? `ngân hàng còn ${stock}` : "hết hàng"}
                  </div>
                </button>
              );
            })}
          </div>
        </ModalBox>
      )}

      {incomingOffer && (
        <ModalBox title="🤝 Đề xuất giao dịch">
          <p className="text-lg font-semibold leading-relaxed">
            <Avatar avatar={playerById(game, incomingOffer.fromId).avatar} label={`Ảnh đại diện của ${playerById(game, incomingOffer.fromId).name}`} className="mr-1 inline-block h-8 w-8 align-middle" />
            <b>{playerById(game, incomingOffer.fromId).name}</b> muốn đổi{" "}
            <b className="text-amber-300">{describeHand(incomingOffer.give)}</b> để lấy{" "}
            <b className="text-amber-300">{describeHand(incomingOffer.get)}</b> của bạn.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button className="btn-danger !py-3" onClick={() => act((s) => respondTrade(s, myId, false))}>
              ✕ Từ chối
            </button>
            <button
              className="btn-primary !py-3"
              disabled={!canAfford(me, incomingOffer.get)}
              onClick={() => act((s) => respondTrade(s, myId, true))}
            >✓ Chấp nhận</button>
          </div>
          {!canAfford(me, incomingOffer.get) && (
            <p className="mt-3 font-semibold text-rose-200">Bạn không đủ tài nguyên để chấp nhận.</p>
          )}
        </ModalBox>
      )}

      {modal === "bank" && (
        <ModalBox title="⚓ Đổi tài nguyên với ngân hàng" onClose={() => setModal(null)}>
          <p className="mb-3 font-medium text-slate-200">
            Tỷ lệ mặc định 4:1. Nhà tại cảng cho tỷ lệ 3:1 hoặc 2:1 với loại tài nguyên của cảng.
          </p>
          <span className="label">Bạn đưa</span>
          <div className="mb-4 grid grid-cols-5 gap-2">
            {RESOURCES.map((r) => (
              <button
                key={r} onClick={() => setBankGive(r)}
                className={`rounded-xl px-1 py-2 text-center ring-2 ${bankGive === r ? "bg-amber-400/30 ring-amber-400" : "bg-white/10 ring-transparent"}`}
              >
                <ResourceIcon resource={r} className="mx-auto h-10 w-10" />
                <div className="text-xs font-extrabold">{RESOURCE_LABEL[r]}</div>
                <div className="text-xs font-bold text-slate-300">
                  có {me.resources[r]} · {bankRatio(game, myId, r)}:1
                </div>
              </button>
            ))}
          </div>
          <span className="label">Bạn nhận 1 thẻ</span>
          <div className="mb-4 grid grid-cols-5 gap-2">
            {RESOURCES.map((r) => (
              <button
                key={r} onClick={() => setBankGet(r)} disabled={r === bankGive}
                className={`rounded-xl px-1 py-2 text-center ring-2 disabled:opacity-30 ${bankGet === r ? "bg-amber-400/30 ring-amber-400" : "bg-white/10 ring-transparent"}`}
              >
                <ResourceIcon resource={r} className="mx-auto h-10 w-10" />
                <div className="text-xs font-extrabold">{RESOURCE_LABEL[r]}</div>
              </button>
            ))}
          </div>
          <button
            className="btn-primary w-full !py-3"
            disabled={bankGive === bankGet || me.resources[bankGive] < bankRatio(game, myId, bankGive)}
            onClick={() => { if (act((s) => bankTrade(s, bankGive, bankGet))) setModal(null); }}
          >
            Đổi {bankRatio(game, myId, bankGive)} {RESOURCE_LABEL[bankGive]} lấy 1 {RESOURCE_LABEL[bankGet]}
          </button>
        </ModalBox>
      )}

      {modal === "trade" && (
        <ModalBox title="🤝 Giao dịch với người chơi" onClose={() => setModal(null)}>
          <label className="label" htmlFor="trade-target">Đề xuất với</label>
          <select
            id="trade-target" className="input mb-4" value={tradeTarget}
            onChange={(e) => setTradeTarget(e.target.value)}
          >
            {game.players.filter((p) => p.id !== myId).map((p) => (
              <option key={p.id} value={p.id} className="text-slate-900">
                {p.name}{p.isAI ? " (máy)" : ""} — {totalCards(p)} thẻ tài nguyên, {p.devCards.length} thẻ phát triển úp
              </option>
            ))}
          </select>
          <span className="label">Bạn cho đi</span>
          {countPicker(tradeGive, setTradeGive, (r) => me.resources[r])}
          <span className="label mt-4">Bạn muốn nhận</span>
          {countPicker(tradeGet, setTradeGet, () => 9)}
          <button
            className="btn-primary mt-4 w-full !py-3"
            disabled={!tradeTarget || !handTotal(tradeGive) || !handTotal(tradeGet)}
            onClick={() => {
              if (act((s) => createTradeOffer(s, tradeTarget, tradeGive, tradeGet))) {
                setModal(null);
                showNotice("Đã gửi đề xuất giao dịch.");
              }
            }}
          >Gửi đề xuất</button>
        </ModalBox>
      )}

      {modal === "devYear" && (
        <ModalBox title="🌟 Năm bội thu" onClose={() => setModal(null)}>
          <p className="mb-3 font-medium">Chọn 2 tài nguyên muốn nhận từ ngân hàng ({yearPicks.length}/2).</p>
          <div className="grid grid-cols-5 gap-2">
            {RESOURCES.map((r) => (
              <button
                key={r} disabled={yearPicks.length >= 2}
                onClick={() => setYearPicks([...yearPicks, r])}
                className="rounded-xl bg-white/10 px-1 py-3 text-center ring-1 ring-white/25 hover:bg-white/20 disabled:opacity-40"
              >
                <ResourceIcon resource={r} className="mx-auto h-12 w-12" />
                <div className="text-xs font-extrabold">{RESOURCE_LABEL[r]}</div>
                {yearPicks.filter((x) => x === r).length > 0 && (
                  <div className="font-black text-amber-300">×{yearPicks.filter((x) => x === r).length}</div>
                )}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button className="btn-secondary !py-3" onClick={() => setYearPicks([])}>Chọn lại</button>
            <button
              className="btn-primary !py-3" disabled={yearPicks.length !== 2}
              onClick={() => {
                if (act((s) => playDevCard(s, "yearOfPlenty", {
                  resource: yearPicks[0], resource2: yearPicks[1],
                }))) setModal(null);
              }}
            >Nhận tài nguyên</button>
          </div>
        </ModalBox>
      )}

      {modal === "devMonopoly" && (
        <ModalBox title="👑 Độc quyền" onClose={() => setModal(null)}>
          <p className="mb-3 font-medium">Chọn loại tài nguyên mà mọi đối thủ phải đưa hết cho bạn.</p>
          <div className="grid grid-cols-5 gap-2">
            {RESOURCES.map((r) => (
              <button
                key={r}
                onClick={() => {
                  if (act((s) => playDevCard(s, "monopoly", { resource: r }))) setModal(null);
                }}
                className="rounded-xl bg-white/10 px-1 py-3 text-center ring-1 ring-white/25 hover:bg-white/20"
              >
                <ResourceIcon resource={r} className="mx-auto h-12 w-12" />
                <div className="text-xs font-extrabold">{RESOURCE_LABEL[r]}</div>
              </button>
            ))}
          </div>
        </ModalBox>
      )}

      {game.paused && game.phase !== "gameover" && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 px-4 backdrop-blur-[2px]" role="status" aria-live="polite">
          <div className="card w-full max-w-md p-6 text-center">
            <p className="text-6xl">⏸</p>
            <h2 className="mt-3 text-3xl font-black">Ván đang tạm dừng</h2>
            <p className="mt-2 font-semibold text-slate-200">
              {game.pausedByName ? `${game.pausedByName} đã tạm dừng ván chơi.` : "Ván chơi đang được tạm dừng."}
              {mode === "online" && !isHost ? " Chờ chủ phòng tiếp tục nhé." : ""}
            </p>
            <p className="mt-1 text-sm text-slate-300">Nhạc nền vẫn nghe được ở góc dưới bên trái 🎵</p>
            <div className="mt-5 grid gap-2">
              {canPauseOrSave && (
                <button className="btn-primary !py-3 text-lg" onClick={togglePause}>▶ Tiếp tục chơi</button>
              )}
              {canPauseOrSave && (
                <button className="btn-secondary !py-3" disabled={busy} onClick={createSaveCode}>
                  💾 Lưu ván & lấy mã
                </button>
              )}
              {mode === "online" && isHost && (
                <button className="btn-secondary !py-3" onClick={copyInvite}>
                  🔗 Sao chép link mời bạn bè vào lại
                </button>
              )}
              <button className="btn-secondary !py-3" onClick={leaveToHome}>🏠 Về trang chủ</button>
            </div>
          </div>
        </div>
      )}

      {modal === "save" && (
        <ModalBox title="💾 Mã lưu ván của bạn" onClose={() => setModal(null)}>
          <p className="font-semibold text-slate-200">
            Hãy sao chép và cất giữ mã này. Sau này dán mã vào mục
            <b> “💾 Khôi phục ván đã lưu”</b> ở trang chủ để chơi tiếp đúng trạng thái này,
            kể cả sau nhiều ngày hay khi máy chủ khởi động lại.
          </p>
          <textarea
            className="input mt-3 h-28 w-full break-all text-xs"
            readOnly value={savedCode}
            onFocus={(e) => e.target.select()}
            aria-label="Mã lưu ván"
          />
          <button className="btn-primary mt-3 w-full !py-3" onClick={copySavedCode}>
            📋 Sao chép mã lưu ván ({savedCode.length.toLocaleString("vi-VN")} ký tự)
          </button>
          <p className="mt-3 text-sm font-semibold text-amber-200">
            ⚠️ Mã này chứa toàn bộ ván chơi đã mã hóa. Ai có mã đều khôi phục được ván,
            nên chỉ chia sẻ cho người chơi cùng ván.
          </p>
          {mode === "ai" && (
            <p className="mt-2 text-sm text-slate-300">
              Ván chơi với máy cũng đang tự lưu trên trình duyệt này, tải lại trang vẫn chơi tiếp được.
              Mã lưu ván hữu ích khi đổi máy hoặc muốn giữ ván lâu dài.
            </p>
          )}
          {mode === "online" && (
            <p className="mt-2 text-sm text-slate-300">
              Khi khôi phục, ván mở lại ở trạng thái tạm dừng trong phòng mới;
              bạn bè vào bằng link mời và nhận lại đúng ghế của mình.
            </p>
          )}
        </ModalBox>
      )}

      {game.phase === "gameover" && game.winnerId && !winnerDismissed && (() => {
        const winner = playerById(game, game.winnerId);
        const winnerScore = scoreOf(game, winner.id);
        const honor = chooseWinnerHonor({
          score: winnerScore,
          behavior: behaviorStatsOf(game, winner.id),
          totalRoads: countRoads(game, winner.id),
          totalShips: countShips(game, winner.id),
          targetPoints: targetPointsOf(game),
        });
        const ranking = [...game.players].sort(
          (a, b) => scoreOf(game, b.id).total - scoreOf(game, a.id).total,
        );
        return (
          <ModalBox
            wide
            title={game.winnerId === myId ? "🏆 Bạn đã chiến thắng!" : "🏁 Ván chơi kết thúc"}
          >
            <div className="rounded-3xl bg-gradient-to-br from-amber-400/30 via-yellow-500/15 to-transparent p-5 text-center ring-1 ring-amber-300/50">
              <Avatar
                avatar={winner.avatar}
                label={`Ảnh đại diện của ${winner.name}`}
                className="mx-auto h-16 w-16"
              />
              <p className="mt-2 text-xl font-black">
                {winner.name}{winner.id === myId ? " (bạn)" : ""} đạt {winnerScore.total} điểm
              </p>
              <p className="mt-2 text-3xl font-black text-amber-300">{honor.title}</p>
              <p className="mx-auto mt-2 max-w-xl font-semibold leading-relaxed text-slate-100">
                {honor.description}
              </p>
              <p className="mt-2 text-sm font-bold text-slate-300">
                {winnerScoreStory(winnerScore)} Ván kéo dài {game.turnNumber} lượt.
              </p>
            </div>

            <h3 className="mb-2 mt-5 font-extrabold">📋 Tổng quan ván chơi</h3>
            <div className="overflow-x-auto rounded-2xl ring-1 ring-white/15">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-white/10 text-slate-200">
                  <tr>
                    {["Hạng", "Người chơi", "Điểm", "Nhà / Thành phố", "Đường dài nhất", "Hiệp sĩ", "Thẻ còn cầm", "Thu hoạch", "Giao dịch", "Cướp thẻ", "Thẻ đã mua", "Đã xây"].map((h) => (
                      <th key={h} className="whitespace-nowrap px-3 py-2 font-extrabold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ranking.map((player, index) => {
                    const sc = scoreOf(game, player.id);
                    const behavior = behaviorStatsOf(game, player.id);
                    return (
                      <tr
                        key={player.id}
                        className={player.id === winner.id ? "bg-amber-400/20 font-bold" : "bg-white/5"}
                      >
                        <td className="px-3 py-2.5 font-black">
                          {index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `${index + 1}`}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <span className="flex items-center gap-2">
                            <Avatar avatar={player.avatar} label={`Ảnh đại diện của ${player.name}`} className="h-8 w-8" />
                            <span className="h-3.5 w-3.5 rounded-full ring-2 ring-white/70" style={{ background: player.color }} />
                            <span className="font-extrabold">
                              {player.name}{player.id === myId ? " (bạn)" : ""}{player.isAI ? " (máy)" : ""}
                            </span>
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="rounded-lg bg-amber-400 px-2 py-0.5 font-black text-amber-950">{sc.total}⭐</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">🏠 {sc.settlements} · 🏰 {sc.cities}</td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          🛤️ {sc.longestRoadLength}{sc.hasLongestRoad ? " 👑" : ""}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          ⚔️ {sc.knights}{sc.hasLargestArmy ? " 👑" : ""}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">🃏 {player.devCards.length}</td>
                        <td className="px-3 py-2.5">🌾 {behavior.harvested}</td>
                        <td className="px-3 py-2.5">🤝 {behavior.trades}</td>
                        <td className="px-3 py-2.5">🦹 {behavior.steals}</td>
                        <td className="px-3 py-2.5">🎴 {behavior.devCardsBought}</td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          🛤️{behavior.roadsBuilt} ⛵{behavior.shipsBuilt ?? 0} 🏠{behavior.settlementsBuilt} 🏰{behavior.citiesBuilt}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs font-semibold text-slate-400">
              👑 là người đang giữ danh hiệu Đường dài nhất / Đội quân lớn nhất.
              Ván cũ hoặc mã lưu cũ có thể thiếu một phần bộ đếm hành vi.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button className="btn-secondary !py-3" onClick={() => setWinnerDismissed(true)}>
                Xem bàn cờ
              </button>
              <button className="btn-primary !py-3" onClick={playAgain}>
                🎲 Chơi ván mới
              </button>
            </div>
            {mode === "online" && !isHost && (
              <p className="mt-3 text-center font-semibold text-slate-300">
                Chủ phòng sẽ bắt đầu ván mới cho cả phòng.
              </p>
            )}
          </ModalBox>
        );
      })()}
    </main>
  );
}
