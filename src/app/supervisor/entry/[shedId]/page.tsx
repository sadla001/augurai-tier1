// src/app/supervisor/entry/[shedId]/page.tsx
"use client";

import { Suspense, useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Connection, OfflineLaunch } from "@/components/offline-launch";
import { formatDateIST, yesterdayIST } from "@/lib/dates";
import { draftKey, pendingDrafts, syncDraft } from "@/lib/drafts";
import { loadWorkday, updateSavedReport, type EntryShed } from "@/lib/workday";
import { ArrowLeft, Bird, CheckCheck, Droplets, Egg, EggOff, HeartPulse, NotebookPen, Save, Send, Wheat } from "lucide-react";

const icons = { mortality: HeartPulse, eggsCollected: Egg, eggsDamaged: EggOff, feedUsedKg: Wheat, waterLitres: Droplets, note: NotebookPen };

function EntryForm() {
  const params = useParams<{ shedId: string }>();
  const searchParams = useSearchParams();
  const launch = useContext(OfflineLaunch);
  const shedId = launch?.shedId ?? params.shedId;
  const date = launch?.date || searchParams.get("date") || formatDateIST(yesterdayIST());
  const [supervisorId, setSupervisorId] = useState("");
  const key = draftKey(supervisorId, shedId, date);

  const [shed, setShed] = useState<EntryShed | null>(null);
  const { offline, setOffline, attempt } = useContext(Connection);
  const opened = useRef("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [result, setResult] = useState<{
    productionPct: number | null;
    mortalityPct: number | null;
    feedPerBirdG: number | null;
  } | null>(null);
  const [values, setValues] = useState({
    mortality: "",
    eggsCollected: "",
    eggsDamaged: "0",
    feedUsedKg: "",
    waterLitres: "",
    note: "",
  });

  useEffect(() => {
    const controller = new AbortController();
    loadWorkday(date, controller.signal)
      .then((json) => {
        const found = json.sheds.find((s) => s.id === shedId);
        if (!found) throw new Error("Shed not found for this date.");
        const localKey = draftKey(json.supervisorId, shedId, date);
        if (opened.current && opened.current !== localKey) return window.location.reload();
        setOffline(json.offline);
        setShed(found);
        setSupervisorId(json.supervisorId);
        if (found.report && found.report.status !== "DRAFT") localStorage.removeItem(localKey);
        const local = localStorage.getItem(localKey);
        if (!json.offline) {
          if (local) void uploadDraft(localKey);
          for (const other of pendingDrafts(json.supervisorId)) {
            if (other !== localKey) void syncDraft(other).catch(() => {
              setMessage({ type: "error", text: "Another draft needs review. Check All sheds." });
            });
          }
        } else if (local) {
          setMessage({ type: "success", text: "Saved on phone — pending sync. Will sync when online." });
        }
        // Re-check locks on reconnect without replacing unsaved edits.
        if (opened.current === localKey) return;
        opened.current = localKey;
        const draft = local ? JSON.parse(local) : found.report;
        setValues({
          mortality: String(draft?.mortality ?? ""),
          eggsCollected: String(draft?.eggsCollected ?? ""),
          eggsDamaged: String(draft?.eggsDamaged ?? "0"),
          feedUsedKg: String(draft?.feedUsedKg ?? ""),
          waterLitres: String(draft?.waterLitres ?? ""),
          note: draft?.note ?? "",
        });
      })
      .catch(e => { if (!controller.signal.aborted) setMessage({ type: "error", text: e.message }); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [shedId, date, attempt, setOffline]);

  async function uploadDraft(localKey: string) {
    setSaving(true);
    try {
      const result = await syncDraft(localKey);
      if (result === "locked") return window.location.reload();
      if (result === "pending") setOffline(true);
      setMessage({ type: "success", text: result === "pending"
        ? "Saved on phone — pending sync. Will sync when online."
        : "Draft synced. Submit when ready." });
    } catch (e) {
      setMessage({ type: "error", text: e instanceof Error ? e.message : "Draft not synced." });
    } finally {
      setSaving(false);
    }
  }

  function payload(submit: boolean) {
    return {
      supervisorId,
      shedId,
      date,
      mortality: Number(values.mortality),
      eggsCollected: Number(values.eggsCollected),
      eggsDamaged: Number(values.eggsDamaged || 0),
      feedUsedKg: Number(values.feedUsedKg),
      ...(values.waterLitres === "" ? {} : { waterLitres: Number(values.waterLitres) }),
      note: values.note,
      submit,
    };
  }

  function guard(): string | null {
    if (!shed) return "Still loading.";
    if (!values.mortality || !values.eggsCollected) return "Enter mortality and eggs collected, even if zero.";
    const mortality = Number(values.mortality);
    const eggs = Number(values.eggsCollected);
    if (!Number.isInteger(mortality) || mortality < 0) return "Mortality must be a whole number, 0 or more.";
    if (mortality > shed.openingBirds)
      return `Mortality cannot exceed opening birds (${shed.openingBirds}). Check the number.`;
    if (!Number.isInteger(eggs) || eggs < 0) return "Eggs collected must be a whole number, 0 or more.";
    if (eggs > 2 * (shed.openingBirds - mortality))
      return "Eggs collected looks too high for the number of birds. Check the number.";
    if (!(Number(values.feedUsedKg) > 0)) return "Feed used (kg) must be more than 0.";
    if (!Number.isInteger(Number(values.eggsDamaged)) || Number(values.eggsDamaged) < 0) return "Enter a whole number of damaged eggs.";
    if (Number(values.waterLitres) < 0) return "Water cannot be negative.";
    return null;
  }

  async function send(submit: boolean) {
    if (submit && (offline || !navigator.onLine)) {
      setMessage({ type: "error", text: "Save a draft now. Reconnect to submit." });
      return;
    }
    const problem = guard();
    if (problem) {
      setMessage({ type: "error", text: problem });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      if (!submit) {
        localStorage.setItem(key, JSON.stringify(payload(false)));
        await uploadDraft(key);
        return;
      }
      const res = await fetch("/api/supervisor/entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload(submit)),
      });
      if (res.status === 409) {
        updateSavedReport({ supervisorId, shedId, date }, null);
        return window.location.reload();
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      localStorage.removeItem(key);
      updateSavedReport({ supervisorId, shedId, date }, json);
      setResult(json);
      setShed((s) => (s ? { ...s, report: json } : s));
      setMessage({ type: "success", text: "Submitted. This day is now locked." });
    } catch (e) {
      setMessage({ type: "error", text: submit && e instanceof TypeError
        ? "Submission not confirmed. Save a draft and check again when online."
        : e instanceof Error ? e.message : "Save failed" });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center">Loading…</main>;
  if (!shed)
    return (
      <main className="flex min-h-screen items-center justify-center px-4 text-center">
        {message?.text ?? "Shed not found."}
      </main>
    );

  const locked = shed.report?.status === "SUBMITTED" || shed.report?.status === "LOCKED";

  const fields: { label: string; key: keyof typeof values; type: string; required?: boolean }[] = [
    { label: "Mortality (birds died)", key: "mortality", type: "number", required: true },
    { label: "Eggs collected", key: "eggsCollected", type: "number", required: true },
    { label: "Eggs damaged", key: "eggsDamaged", type: "number" },
    { label: "Feed used (kg)", key: "feedUsedKg", type: "number", required: true },
    { label: "Water (litres, optional)", key: "waterLitres", type: "number" },
    { label: "Note (optional)", key: "note", type: "text" },
  ];

  return (
    <main className="frame space-y-4 pb-6">
      <header className="flex justify-between items-center">
        <a href={`/supervisor/dashboard?date=${date}`} className="back-link"><ArrowLeft size={17} /> All sheds</a>
        <time className="text-sm muted">{date} · IST</time>
      </header>

      <div className="page-head">
        <h1 className="page-title">{shed.name}</h1>
        <p className="flex gap-2 items-center text-sm muted"><Bird size={18} />Opening birds <strong>{shed.openingBirds.toLocaleString("en-IN")}</strong></p>
      </div>

      <div className="space-y-4">
        {message && (
          <div
            role={message.type === "error" ? "alert" : "status"}
            className={`rounded-lg border px-4 py-3 text-sm ${
              message.type === "success"
                ? "border-green-200 bg-green-50 text-green-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {message.text}
          </div>
        )}

        {result && (
          <div className="panel text-sm space-y-1">
            <p>Production: <strong>{result.productionPct ?? "—"}%</strong></p>
            <p>Mortality: <strong>{result.mortalityPct ?? "—"}%</strong></p>
            <p>Feed per bird: <strong>{result.feedPerBirdG ?? "—"} g</strong></p>
          </div>
        )}

        {locked ? (
          <div className="panel space-y-2">
            <p className="font-medium flex gap-2 items-center mb-4 text-[#24613d]"><CheckCheck size={20} /> Already submitted — read only.</p>
            <p>Mortality: {shed.report?.mortality}</p>
            <p>Eggs collected: {shed.report?.eggsCollected}</p>
            <p>Eggs damaged: {shed.report?.eggsDamaged}</p>
            <p>Feed used: {shed.report?.feedUsedKg} kg</p>
            <p>Water: {shed.report?.waterLitres == null ? "—" : `${shed.report.waterLitres} L`}</p>
            <p>Closing birds: {shed.report?.closingBirds}</p>
            {shed.report?.note && <p>Note: {shed.report.note}</p>}
          </div>
        ) : (
          <form
            className="entry-form"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void send(true);
            }}
          >
            <div className="panel">
            {fields.map((f) => {
              const Icon = icons[f.key];
              return (
              <div key={f.key} className="entry-field">
                <label htmlFor={f.key}><Icon size={18} />{f.label}</label>
                <input
                  id={f.key}
                  disabled={saving}
                  type={f.type}
                  inputMode={f.type !== "number" ? undefined : f.key === "feedUsedKg" || f.key === "waterLitres" ? "decimal" : "numeric"}
                  placeholder={f.type === "text" ? "Anything unusual?" : "—"}
                  onFocus={e => { if (e.target.value === "0") e.target.select(); }}
                  min={f.type === "number" ? 0 : undefined}
                  step={f.key === "feedUsedKg" || f.key === "waterLitres" ? "any" : 1}
                  required={f.required}
                  value={values[f.key]}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  className="rounded-lg"
                />
              </div>
            );})}
            </div>
            <div className="entry-actions">
              <p className="caption text-center mb-3">{offline ? "Save a draft now. Reconnect to submit." : "Submitting makes this entry read-only."}</p>
              <div className="flex gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => void send(false)}
                className="secondary flex-1"
              >
                <Save size={18} /> Save draft
              </button>
              <button
                type="submit"
                disabled={saving || offline}
                className="primary flex-1"
              >
                <Send size={18} />{saving ? "Saving…" : "Submit"}
              </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

export default function EntryPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center">Loading…</main>}>
      <EntryForm />
    </Suspense>
  );
}
