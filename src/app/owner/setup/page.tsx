// src/app/owner/setup/page.tsx
"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type Flock = {
  id: string;
  batchCode: string;
  initialBirds: number;
  currentBirds: number;
  ageWeeksAtStart: number;
  startDate: string;
};
type Shed = { id: string; name: string; capacityBirds: number; active: boolean; flocks: Flock[] };
type SetupData = {
  farm: { id: string; name: string; location: string | null } | null;
  sheds: Shed[];
  feedItems: { id: string; name: string; currentStockKg: number; reorderThresholdDays: number }[];
  parties: { id: string; name: string; type: string; phone: string | null; openingOutstandingInr: number }[];
  users: { id: string; name: string; phone: string; role: string; active: boolean }[];
};

const inputCls =
  "w-full rounded-lg border border-gray-300 px-4 py-3 text-base focus:border-transparent focus:ring-2 focus:ring-green-600";
const btnCls =
  "rounded-lg bg-green-700 px-5 py-3 font-medium text-white hover:bg-green-800 disabled:opacity-50";
const sectionCls = "space-y-4 rounded-xl border border-gray-200 bg-white p-5";
const labelCls = "mb-1 block text-sm font-medium text-gray-700";

function Field({
  label,
  name,
  defaultValue,
  type = "text",
  required = false,
}: {
  label: string;
  name: string;
  defaultValue?: string | number;
  type?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <input
        name={name}
        type={type}
        step={type === "number" ? "any" : undefined}
        min={type === "number" ? 0 : undefined}
        defaultValue={defaultValue}
        required={required}
        className={inputCls}
      />
    </div>
  );
}

export default function SetupPage() {
  const [data, setData] = useState<SetupData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/owner/setup")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load setup");
        setData(json);
      })
      .catch((e) => setMessage({ type: "error", text: e instanceof Error ? e.message : "Failed to load" }))
      .finally(() => setLoading(false));
  }, []);

  async function post(action: string, fields: Record<string, unknown>) {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/owner/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...fields }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      setData(json);
      setMessage({ type: "success", text: "Saved." });
    } catch (e) {
      setMessage({ type: "error", text: e instanceof Error ? e.message : "Save failed" });
    } finally {
      setSaving(false);
    }
  }

  function submit(action: string, extra: Record<string, unknown> = {}) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const fields: Record<string, unknown> = { ...extra };
      fd.forEach((value, key) => {
        fields[key] = value;
      });
      void post(action, fields);
    };
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center">Loading setup…</main>;
  if (!data)
    return (
      <main className="flex min-h-screen items-center justify-center px-4 text-center">
        {message?.text ?? "Could not load setup."}
      </main>
    );

  return (
    <main className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white px-5 py-4">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <h1 className="text-xl font-semibold">Setup &amp; opening balances</h1>
          <Link href="/owner/dashboard" className="font-medium text-green-700">
            Dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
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

        <section className={sectionCls}>
          <h2 className="text-lg font-medium">Farm</h2>
          <form onSubmit={submit("updateFarm")} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Farm name" name="name" defaultValue={data.farm?.name ?? ""} required />
              <Field label="Location" name="location" defaultValue={data.farm?.location ?? ""} required />
            </div>
            <button className={btnCls} disabled={saving}>Save farm</button>
          </form>
        </section>

        <section className={sectionCls}>
          <h2 className="text-lg font-medium">Sheds &amp; opening birds</h2>
          {data.sheds.length === 0 && <p className="text-gray-600">No sheds yet. Add the first one below.</p>}
          {data.sheds.map((shed) => {
            const flock = shed.flocks[0];
            const ageWeeks = flock
              ? Math.max(
                  0,
                  Math.round((Date.now() - new Date(flock.startDate).getTime()) / (7 * 24 * 60 * 60 * 1000))
                )
              : 0;
            return (
              <div key={shed.id} className="space-y-4 rounded-lg border border-gray-100 p-4">
                <form onSubmit={submit("updateShed", { shedId: shed.id, active: shed.active })} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Shed name" name="name" defaultValue={shed.name} required />
                    <Field label="Capacity (birds)" name="capacityBirds" type="number" defaultValue={shed.capacityBirds} required />
                  </div>
                  <button className={btnCls} disabled={saving}>Save shed</button>
                </form>
                <form onSubmit={submit("setFlockOpening", { shedId: shed.id })} className="space-y-3">
                  <p className="text-sm font-medium text-gray-700">Opening flock for {shed.name}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Batch code" name="batchCode" defaultValue={flock?.batchCode ?? ""} required />
                    <Field label="Age (weeks today)" name="ageWeeks" type="number" defaultValue={ageWeeks} required />
                    <Field label="Initial birds" name="initialBirds" type="number" defaultValue={flock?.initialBirds ?? shed.capacityBirds} required />
                    <Field label="Current birds" name="currentBirds" type="number" defaultValue={flock?.currentBirds ?? shed.capacityBirds} required />
                  </div>
                  <button className={btnCls} disabled={saving}>Save opening birds</button>
                </form>
              </div>
            );
          })}
          <form onSubmit={submit("createShed")} className="space-y-3 border-t border-gray-100 pt-4">
            <p className="text-sm font-medium text-gray-700">Add a shed</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Shed name" name="name" required />
              <Field label="Capacity (birds)" name="capacityBirds" type="number" required />
            </div>
            <button className={btnCls} disabled={saving}>Add shed</button>
          </form>
        </section>

        <section className={sectionCls}>
          <h2 className="text-lg font-medium">Feed stock (opening)</h2>
          {data.feedItems.length === 0 && <p className="text-gray-600">No feed items yet.</p>}
          {data.feedItems.map((item) => (
            <form key={item.id} onSubmit={submit("updateFeedItem", { feedItemId: item.id })} className="space-y-3">
              <p className="font-medium">{item.name}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Stock (kg)" name="currentStockKg" type="number" defaultValue={Math.max(0, item.currentStockKg)} required />
                <Field label="Reorder warning (days)" name="reorderThresholdDays" type="number" defaultValue={item.reorderThresholdDays} required />
              </div>
              <button className={btnCls} disabled={saving}>Save {item.name}</button>
            </form>
          ))}
          <form onSubmit={submit("createFeedItem")} className="space-y-3 border-t border-gray-100 pt-4">
            <p className="text-sm font-medium text-gray-700">Add a feed item</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Name" name="name" required />
              <Field label="Stock (kg)" name="currentStockKg" type="number" required />
              <Field label="Reorder warning (days)" name="reorderThresholdDays" type="number" defaultValue={7} required />
            </div>
            <button className={btnCls} disabled={saving}>Add feed item</button>
          </form>
        </section>

        <section className={sectionCls}>
          <h2 className="text-lg font-medium">Parties &amp; opening outstanding</h2>
          {data.parties.length === 0 && <p className="text-gray-600">No parties yet.</p>}
          {data.parties.map((party) => (
            <form key={party.id} onSubmit={submit("updateParty", { partyId: party.id })} className="space-y-3">
              <p className="font-medium">
                {party.name} <span className="text-sm font-normal text-gray-500">({party.type})</span>
              </p>
              <Field label="Opening outstanding (₹)" name="openingOutstandingInr" type="number" defaultValue={party.openingOutstandingInr} required />
              <button className={btnCls} disabled={saving}>Save outstanding</button>
            </form>
          ))}
          <form onSubmit={submit("createParty")} className="space-y-3 border-t border-gray-100 pt-4">
            <p className="text-sm font-medium text-gray-700">Add a party</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" name="name" required />
              <div>
                <label className={labelCls}>Type</label>
                <select name="type" className={inputCls} defaultValue="BUYER">
                  <option value="BUYER">Buyer</option>
                  <option value="SUPPLIER">Supplier</option>
                </select>
              </div>
              <Field label="Phone (optional)" name="phone" type="tel" />
              <Field label="Opening outstanding (₹)" name="openingOutstandingInr" type="number" defaultValue={0} required />
            </div>
            <button className={btnCls} disabled={saving}>Add party</button>
          </form>
        </section>

        <section className={sectionCls}>
          <h2 className="text-lg font-medium">Users</h2>
          {data.users.map((user) => (
            <form key={user.id} onSubmit={submit("resetPassword", { userId: user.id })} className="space-y-3">
              <p className="font-medium">
                {user.name} <span className="text-sm font-normal text-gray-500">{user.phone} · {user.role}</span>
              </p>
              <Field label="New password" name="password" type="password" required />
              <button className={btnCls} disabled={saving}>Reset password</button>
            </form>
          ))}
          <form onSubmit={submit("createSupervisor")} className="space-y-3 border-t border-gray-100 pt-4">
            <p className="text-sm font-medium text-gray-700">Add a supervisor</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Name" name="name" required />
              <Field label="Phone (login)" name="phone" type="tel" required />
              <Field label="Password" name="password" type="password" required />
            </div>
            <button className={btnCls} disabled={saving}>Add supervisor</button>
          </form>
        </section>
      </div>
    </main>
  );
}
