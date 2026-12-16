"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

type AlertRow = {
  id: string;
  date: string;
  shedId: string | null;
  severity: "CRITICAL" | "WARNING" | "INFO";
  message: string;
  type: string;
  acknowledgedAt: string | null;
  acknowledgedBy?: { name: string } | null;
  ackNote: string | null;
};

const colors = {
  CRITICAL: "bg-red-50 text-red-800",
  WARNING: "bg-amber-50 text-amber-900",
  INFO: "bg-blue-50 text-blue-800",
};
const timestamp = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
});

export default function AlertsPage() {
  const [data, setData] = useState<{ active: AlertRow[]; history: AlertRow[] }>();
  const [view, setView] = useState<"active" | "history">("active");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setError("");
    try {
      const res = await fetch("/api/owner/alerts");
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setError("Could not load alerts. Check your connection and sign-in.");
    }
  }
  useEffect(() => { void load(); }, []);

  async function acknowledge(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const note = new FormData(event.currentTarget).get("note");
    setBusy(id);
    setNotice("");
    setError("");
    try {
      const res = await fetch("/api/owner/alerts", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, note }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      setNotice("Acknowledged. The alert is now in History.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not acknowledge the alert.");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
      <Link href="/owner/dashboard" className="text-sm text-blue-700">← Morning digest</Link>
      <h1 className="text-2xl font-bold">Alerts</h1>
      <div className="flex gap-2">
        {(["active", "history"] as const).map(key => (
          <button key={key} aria-pressed={key === view} onClick={() => { setView(key); setNotice(""); }}
            className="capitalize rounded-lg border px-4 py-2.5 bg-white aria-pressed:bg-gray-900 aria-pressed:text-white">
            {key} {data && `(${data[key].length})`}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-red-800">{error} <button className="underline" onClick={load}>Refresh</button></p>}
      {notice && <p role="status" className="text-green-800">{notice}</p>}
      {!data && !error && <p>Loading alerts…</p>}
      {data && !data[view].length && (
        <p className="rounded-xl border bg-white p-6 text-gray-600">
          {view === "active" ? "No active alerts." : "Acknowledged and automatically cleared alerts will appear here."}
        </p>
      )}
      {data?.[view].map(row => (
        <article key={row.id} className="rounded-xl border bg-white p-4 space-y-3">
          <header className="flex gap-3 items-center text-sm">
            <span className={`text-xs font-semibold px-2 py-1 rounded ${colors[row.severity]}`}>{row.severity}</span>
            <time className="text-gray-500">{row.date}</time>
          </header>
          <p className="font-medium break-words">{row.message}</p>
          {row.acknowledgedAt ? (
            <div className="text-sm text-gray-600 border-t pt-3 space-y-1">
              <p>{row.acknowledgedBy?.name ?? "Automatic"} · {timestamp.format(new Date(row.acknowledgedAt))} IST</p>
              {row.ackNote && <p className="break-words">{row.ackNote}</p>}
            </div>
          ) : (
            <>
              <Link className="inline-block text-sm text-blue-700"
                href={row.shedId ? `/owner/shed/${row.shedId}` : row.type === "PRICE_LOCK_PENDING" ? "/owner/sales" : "/owner/feed"}>
                {row.shedId ? "View shed" : row.type === "PRICE_LOCK_PENDING" ? "Review sales" : "Review feed"} →
              </Link>
              <form onSubmit={e => acknowledge(e, row.id)} className="flex flex-col sm:flex-row gap-2">
                <input name="note" aria-label="Acknowledgement note" placeholder="Optional note" maxLength={500}
                  className="min-w-0 flex-1 border rounded-lg px-3 py-2.5" />
                <button disabled={!!busy} className="bg-gray-900 text-white rounded-lg px-4 py-2.5 disabled:opacity-60">
                  {busy === row.id ? "Saving…" : "Acknowledge"}
                </button>
              </form>
            </>
          )}
        </article>
      ))}
    </main>
  );
}
