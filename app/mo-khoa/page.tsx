"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function UnlockForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Không mở khóa được, hãy thử lại.");
      try { localStorage.setItem("catan-access-code", code.trim()); } catch { /* bỏ qua */ }
      const room = params.get("room");
      router.replace(room ? `/?room=${encodeURIComponent(room)}` : "/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không mở khóa được, hãy thử lại.");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-6xl">🏝️</p>
      <h1 className="mt-4 text-3xl font-black">CATAN Việt</h1>
      <p className="mt-2 font-medium text-slate-200">
        Đây là trò chơi riêng tư, chỉ dành cho người có link mời.
        Hãy nhập mã truy cập trong link bạn nhận được để vào chơi.
      </p>
      <form onSubmit={submit} className="card mt-6 w-full p-5">
        <label className="block text-left font-bold" htmlFor="access-code">Mã truy cập</label>
        <input
          id="access-code"
          className="input mt-2 w-full text-center text-lg tracking-widest"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Nhập mã truy cập"
          autoComplete="off"
          autoFocus
        />
        {error && <p className="mt-3 font-semibold text-red-300">{error}</p>}
        <button className="btn-primary mt-4 w-full !py-3 text-lg" disabled={busy || !code.trim()}>
          {busy ? "Đang mở khóa…" : "🔓 Vào chơi"}
        </button>
      </form>
      <p className="mt-4 text-sm text-slate-300">
        Chưa có mã? Hãy xin link mời từ người đã gửi trò chơi này cho bạn.
      </p>
    </main>
  );
}

export default function UnlockPage() {
  return (
    <Suspense fallback={
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
        <p className="text-6xl">🏝️</p>
        <h1 className="mt-4 text-3xl font-black">CATAN Việt</h1>
        <p className="mt-2 font-medium text-slate-200">Đang tải trang mở khóa…</p>
      </main>
    }>
      <UnlockForm />
    </Suspense>
  );
}
