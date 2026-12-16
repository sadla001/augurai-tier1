// src/app/supervisor/dashboard/page.tsx
"use client";

import { useState, useEffect, useContext } from "react";
import { CheckCircle2, ChevronRight, CloudOff, Warehouse } from "lucide-react";
import { DayPicker } from "@/components/day-picker";
import { InstallButton } from "@/components/install";
import { Connection, OfflineLaunch } from "@/components/offline-launch";
import { todayIST, yesterdayIST, formatDateIST, parseDateIST } from "@/lib/dates";
import { loadWorkday, type EntryShed } from "@/lib/workday";
import { draftKey, pendingDrafts, syncDraft } from "@/lib/drafts";

export default function SupervisorDashboard() {
  const launch = useContext(OfflineLaunch);
  const [date, setDate] = useState(() => launch?.date ?? formatDateIST(yesterdayIST()));
  const [sheds, setSheds] = useState<EntryShed[]>([]);
  const { offline, setOffline, attempt } = useContext(Connection);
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
    async function refresh() {
      setError(null);
      try {
        const data = await loadWorkday(date, signal);
        if (signal.aborted) return;
        setOffline(data.offline);
        const id = data.supervisorId;
        const keys = pendingDrafts(id);
        setSupervisorId(id);
        setSheds(data.sheds);
        setPending(keys);
        if (keys.length && !data.offline) {
          setSyncing(true);
          for (const key of keys) {
            if (signal.aborted) return;
            try { await syncDraft(key); }
            catch { setError("Some drafts could not sync. Open the pending entry to review it."); }
          }
          setPending(pendingDrafts(id));
          setSheds((await loadWorkday(date, signal)).sheds);
        }
      } catch (e) {
        if (!signal.aborted) setError(e instanceof Error ? e.message : "Could not load sheds.");
      } finally {
        if (!signal.aborted) { setLoading(false); setSyncing(false); }
      }
    }
    void refresh();
    return () => controller.abort();
  }, [date, attempt, setOffline]);

  const getStatusLabel = (shed: typeof sheds[0]) => {
    if (shed.report) {
      if (shed.report.status === "SUBMITTED" || shed.report.status === "LOCKED") return "Submitted";
      return "Draft saved";
    }
    return "Pending";
  };

  const completed = sheds.filter(s => getStatusLabel(s) === "Submitted").length;
  const remaining = sheds.length - completed;

  return (
    <main className="frame space-y-5 pb-10">
      <header className="page-head">
        <div><p className="eyebrow">Supervisor</p><h1 className="page-title">Daily entries</h1></div>
        {offline ? <time className="muted text-sm">{date} · Saved on phone</time> : <DayPicker value={date} onChange={day => {
          if (day === date) return;
          // Never pair the new day's links with the previous day's statuses.
          setLoading(true);
          setSheds([]);
          setDate(day);
          window.history.replaceState(null, "", `?date=${day}`);
        }} />}
      </header>

      {!loading && !!sheds.length && <section className="accounts-card" aria-label="Daily progress">
        <div className="flex justify-between items-center gap-2">
          <span className="font-medium">{remaining ? `${remaining} ${remaining === 1 ? "shed" : "sheds"} pending` : "All sheds submitted"}</span>
          <span className="text-sm">{completed} of {sheds.length} done</span>
        </div>
        <progress aria-label="Submitted sheds" className="w-full mt-4" value={completed} max={sheds.length} />
      </section>}

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-8 text-gray-500">Loading…</div>
      ) : error && !sheds.length ? (
        <a className="secondary" href="/supervisor/dashboard">Return to daily entries</a>
      ) : sheds.length === 0 ? (
        <div className="text-center py-8 text-gray-500">No active sheds with layer flocks.</div>
      ) : (
        <div className="space-y-4">
          {sheds.map(shed => (
            <a
              key={shed.id}
              href={`/supervisor/entry/${shed.id}?date=${date}`}
              className="panel block shed-card"
            >
              <div className="flex gap-3 items-center">
                <span className="icon-tile" data-tone={getStatusLabel(shed) === "Submitted" ? "OK" : "UNKNOWN"}>
                  {getStatusLabel(shed) === "Submitted" ? <CheckCircle2 size={21} /> : <Warehouse size={21} />}
                </span>
                <div className="flex-1">
                  <h2 className="text-lg font-semibold text-gray-900">{shed.name}</h2>
                  <p className="caption">{shed.openingBirds.toLocaleString("en-IN")} opening birds</p>
                </div>
                <span className="status" data-tone={getStatusLabel(shed) === "Submitted" ? "OK" : "UNKNOWN"}>
                  {pending.includes(draftKey(supervisorId, shed.id, date)) ? "Pending sync" : getStatusLabel(shed)}
                </span>
                <ChevronRight size={18} className="muted" />
              </div>
              {pending.includes(draftKey(supervisorId, shed.id, date)) && (
                <p className="mt-2 text-sm text-orange-600 flex items-center gap-1">
                  <CloudOff size={17} />
                  Saved on phone — will sync
                </p>
              )}
            </a>
          ))}
        </div>
      )}

      {!offline && <InstallButton />}
      {syncing && (
        <div className="fixed bottom-4 right-4 bg-gray-900 text-white px-4 py-2 rounded-lg text-sm shadow-lg">
          Syncing drafts…
        </div>
      )}
    </main>
  );
}
