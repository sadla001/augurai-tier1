// src/app/supervisor/entry/[shedId]/page.tsx
"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { formatDateIST, yesterdayIST } from "@/lib/dates";
import { draftKey, syncDraft } from "@/lib/drafts";

type Report = {
  status: string;
  mortality: number;
  eggsCollected: number;
  eggsDamaged: number;
  feedUsedKg: number;
  waterLitres: number | null;
  note: string | null;
  closingBirds: number;
} | null;
type Shed = { id: string; name: string; openingBirds: number; report: Report };

const inputCls =
  "w-full rounded-lg border border-gray-300 px-4 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-green-600";
const labelCls = "mb-1 block text-sm font-medium text-gray-700";

function EntryForm() {
  const params = useParams<{ shedId: string }>();
  const searchParams = useSearchParams();
  const shedId = params.shedId;
  const date = searchParams.get("date") || formatDateIST(yesterdayIST());
  const [supervisorId, setSupervisorId] = useState("");
  const key = draftKey(supervisorId, shedId, date);

  const [shed, setShed] = useState<Shed | null>(null);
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
    setLoading(true);
    setShed(null);
    setResult(null);
    setMessage(null);
    fetch(`/api/supervisor/entry?date=${date}`, { signal: controller.signal })
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load");
        const found = (json.sheds as Shed[]).find((s) => s.id === shedId);
        if (!found) throw new Error("Shed not found for this date.");
        setShed(found);
        setSupervisorId(json.supervisorId);
        const localKey = draftKey(json.supervisorId, shedId, date);
        if (found.report && found.report.status !== "DRAFT") localStorage.removeItem(localKey);
        const local = localStorage.getItem(localKey);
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
  }, [shedId, date]);

  useEffect(() => {
    if (!supervisorId || loading) return;
    const reconnect = () => {
      if (localStorage.getItem(key)) void uploadDraft(key);
    };
    reconnect();
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, [key, supervisorId, loading]);

  async function uploadDraft(localKey: string) {
    setSaving(true);
    try {
      const result = await syncDraft(localKey);
      if (result === "locked") return window.location.reload();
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
      if (res.status === 409) return window.location.reload();
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      localStorage.removeItem(key);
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
    <main className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white px-5 py-4">
        <div className="mx-auto flex max-w-xl items-center justify-between">
          <h1 className="text-xl font-semibold">
            {shed.name} · {date}
          </h1>
          <Link href={`/supervisor/dashboard?date=${date}`} className="font-medium text-green-700">
            All sheds
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-xl space-y-5 px-4 py-6">
        <p className="text-gray-700">
          Opening birds: <strong>{shed.openingBirds.toLocaleString("en-IN")}</strong>
        </p>

        {message && (
          <div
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
          <div className="rounded-xl border border-gray-200 bg-white p-5 text-gray-800">
            <p>Production: <strong>{result.productionPct ?? "—"}%</strong></p>
            <p>Mortality: <strong>{result.mortalityPct ?? "—"}%</strong></p>
            <p>Feed per bird: <strong>{result.feedPerBirdG ?? "—"} g</strong></p>
          </div>
        )}

        {locked ? (
          <div className="space-y-2 rounded-xl border border-gray-200 bg-white p-5 text-gray-800">
            <p className="font-medium">Already submitted — read only.</p>
            <p>Mortality: {shed.report?.mortality}</p>
            <p>Eggs collected: {shed.report?.eggsCollected}</p>
            <p>Eggs damaged: {shed.report?.eggsDamaged}</p>
            <p>Feed used: {shed.report?.feedUsedKg} kg</p>
            <p>Closing birds: {shed.report?.closingBirds}</p>
          </div>
        ) : (
          <form
            className="space-y-4 rounded-xl border border-gray-200 bg-white p-5"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void send(true);
            }}
          >
            {fields.map((f) => (
              <div key={f.key}>
                <label htmlFor={f.key} className={labelCls}>{f.label}</label>
                <input
                  id={f.key}
                  disabled={saving}
                  type={f.type}
                  inputMode={f.type === "number" ? "decimal" : undefined}
                  min={f.type === "number" ? 0 : undefined}
                  step={f.key === "feedUsedKg" || f.key === "waterLitres" ? "any" : 1}
                  required={f.required}
                  value={values[f.key]}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  className={inputCls}
                />
              </div>
            ))}
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void send(false)}
                className="flex-1 rounded-lg border border-green-700 px-5 py-4 font-medium text-green-800 disabled:opacity-50"
              >
                Save draft
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-lg bg-green-700 px-5 py-4 font-medium text-white hover:bg-green-800 disabled:opacity-50"
              >
                {saving ? "Saving…" : "Submit"}
              </button>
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
