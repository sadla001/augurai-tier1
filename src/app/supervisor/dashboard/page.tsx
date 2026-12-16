// src/app/supervisor/dashboard/page.tsx
"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { todayIST, yesterdayIST, formatDateIST, parseDateIST } from "@/lib/dates";

import { draftKey, pendingDrafts, syncDraft } from "@/lib/drafts";

export default function SupervisorDashboard() {
  const router = useRouter();
  const [date, setDate] = useState<string>(() => formatDateIST(yesterdayIST()));
  const [sheds, setSheds] = useState<Array<{
    id: string;
    name: string;
    capacityBirds: number;
    flockId: string;
    openingBirds: number;
    report: {
      id: string;
      status: "DRAFT" | "SUBMITTED" | "LOCKED";
      mortality: number;
      eggsCollected: number;
      eggsDamaged: number;
      feedUsedKg: number;
      waterLitres: number | null;
      note: string | null;
    } | null;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [pending, setPending] = useState<string[]>([]);
  const [supervisorId, setSupervisorId] = useState("");

  const todayStr = formatDateIST(todayIST());

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("date");
    if (requested && parseDateIST(requested) && requested <= todayStr) setDate(requested);
  }, [todayStr]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const res = await fetch(`/api/supervisor/entry?date=${date}`, { signal });
      if (res.status === 401 || res.status === 403) router.push("/login");
      if (!res.ok) throw new Error("Failed to load sheds.");
      return res.json();
    }
    async function refresh() {
      setLoading(true);
      setError(null);
      try {
        const data = await load();
        const id = data.supervisorId;
        const keys = pendingDrafts(id);
        setSupervisorId(id);
        setSheds(data.sheds);
        if (keys.length) {
          setSyncing(true);
          for (const key of keys) {
            if (signal.aborted) return;
            try { await syncDraft(key); }
            catch { setError("Some drafts could not sync. Open the pending entry to review it."); }
          }
          setPending(pendingDrafts(id));
          setSheds((await load()).sheds);
        } else setPending([]);
      } catch (e) {
        if (!signal.aborted) setError(e instanceof Error ? e.message : "Could not load sheds.");
      } finally {
        if (!signal.aborted) { setLoading(false); setSyncing(false); }
      }
    }
    void refresh();
    window.addEventListener("online", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("online", refresh);
    };
  }, [date, router]);

  const getStatusLabel = (shed: typeof sheds[0]) => {
    if (shed.report) {
      if (shed.report.status === "SUBMITTED" || shed.report.status === "LOCKED") return "Submitted";
      return "Draft saved";
    }
    return "Pending";
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    router.push("/login");
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <header className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Supervisor Dashboard</h1>
        <button
          onClick={handleLogout}
          className="px-4 py-2 bg-red-600 text-white rounded-lg text-base font-medium touch-target"
        >
          Logout
        </button>
      </header>

      <div className="mb-6">
        <label htmlFor="date-picker" className="block text-sm font-medium text-gray-700 mb-1">
          Report Date
        </label>
        <input
          id="date-picker"
          type="date"
          max={todayStr}
          value={date}
          onChange={e => { if (e.target.value) setDate(e.target.value); }}
          className="w-full max-w-xs px-4 py-3 border border-gray-300 rounded-lg text-base touch-target bg-white"
        />
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-8 text-gray-500">Loading…</div>
      ) : sheds.length === 0 ? (
        <div className="text-center py-8 text-gray-500">No active sheds with layer flocks.</div>
      ) : (
        <div className="space-y-4">
          {sheds.map(shed => (
            <article
              key={shed.id}
              onClick={() => router.push(`/supervisor/entry/${shed.id}?date=${date}`)}
              className="bg-white border border-gray-200 rounded-xl p-4 touch-target active:bg-gray-50 cursor-pointer"
            >
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">{shed.name}</h2>
                  <p className="text-sm text-gray-500 mt-1">Opening birds: <span className="font-medium">{shed.openingBirds}</span></p>
                </div>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                  shed.report?.status === "SUBMITTED" || shed.report?.status === "LOCKED"
                    ? "bg-green-100 text-green-800"
                    : shed.report?.status === "DRAFT"
                    ? "bg-blue-100 text-blue-800"
                    : "bg-yellow-100 text-yellow-800"
                }`}>
                  {getStatusLabel(shed)}
                </span>
              </div>
              {pending.includes(draftKey(supervisorId, shed.id, date)) && (
                <p className="mt-2 text-sm text-orange-600 flex items-center gap-1">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                  Saved on phone — will sync
                </p>
              )}
            </article>
          ))}
        </div>
      )}

      {syncing && (
        <div className="fixed bottom-4 right-4 bg-gray-900 text-white px-4 py-2 rounded-lg text-sm shadow-lg">
          Syncing drafts…
        </div>
      )}
    </div>
  );
}
