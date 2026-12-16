// src/app/owner/sales/page.tsx
"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { salePrice } from "@/lib/calculations";
import { ArrowLeft, ReceiptText, Wallet } from "lucide-react";
import { formatDateIST, todayIST } from "@/lib/dates";

const INR = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Sale = {
  id: string; date: string; partyId: string; partyName: string; vehicleNo: string | null;
  eggsStandard: number; eggsJumbo: number; eggsSmall: number; eggsDamaged: number; totalEggs: number;
  priceStatus: "PENDING" | "LOCKED"; ratePerEggInr: number | null; totalAmountInr: number | null;
  paidInr: number; ageDays: number;
};
type Party = { id: string; name: string; type: "BUYER" | "SUPPLIER"; phone: string | null; outstandingInr: number };
type Data = { sales: Sale[]; parties: Party[]; totalOutstandingInr: number; pendingCount: number };

export default function SalesPage() {
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Forms state
  const [lockForm, setLockForm] = useState<{ saleId: string; mode: "rate" | "total"; value: string } | null>(null);
  const [paymentPartyId, setPaymentPartyId] = useState("");
  const [paymentSaleId, setPaymentSaleId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState<"CASH" | "BANK">("CASH");
  const [paymentDate, setPaymentDate] = useState(formatDateIST(todayIST()));
  const [paymentNote, setPaymentNote] = useState("");
  const [dispatchPartyId, setDispatchPartyId] = useState("");
  const [dispatchDate, setDispatchDate] = useState(formatDateIST(todayIST()));
  const [dispatchVehicle, setDispatchVehicle] = useState("");
  const [dispatchStd, setDispatchStd] = useState("0");
  const [dispatchJumbo, setDispatchJumbo] = useState("0");
  const [dispatchSmall, setDispatchSmall] = useState("0");
  const [dispatchDamaged, setDispatchDamaged] = useState("0");

  async function fetchData() {
    setLoading(true); setError(null);
    try {
      const res = await fetch("/api/owner/sales");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed");
      setData(json);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { fetchData(); }, []);

  async function post(action: string, body: object) {
    if (saving) return;
    setSaving(true);
    setError(null); setSuccess(null);
    try {
      const res = await fetch("/api/owner/sales", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...body }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed");
      setSuccess("Saved");
      setData(json);
      if (action === "lock") setLockForm(null);
      if (action === "payment") {
        setPaymentPartyId(""); setPaymentSaleId(""); setPaymentAmount(""); setPaymentNote("");
      }
      if (action === "dispatch") {
        setDispatchPartyId(""); setDispatchVehicle(""); setDispatchStd("0"); setDispatchJumbo("0"); setDispatchSmall("0"); setDispatchDamaged("0");
      }
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  }

  const pendingSales = data?.sales.filter(s => s.priceStatus === "PENDING") || [];
  const selected = pendingSales.find(s => s.id === lockForm?.saleId);
  const preview = selected && lockForm ? salePrice(selected.totalEggs, lockForm.mode, Number(lockForm.value)) : null;

  function handleLock(e: FormEvent, saleId: string) {
    e.preventDefault();
    if (!lockForm || lockForm.saleId !== saleId) return;
    const val = parseFloat(lockForm.value);
    if (isNaN(val) || val <= 0) return setError("Enter positive value");
    post("lock", lockForm.mode === "rate" ? { saleId, ratePerEggInr: val } : { saleId, totalAmountInr: val });
  }

  function handlePayment(e: FormEvent) {
    e.preventDefault();
    if (!paymentPartyId || !paymentAmount) return setError("Party and amount required");
    const amt = parseFloat(paymentAmount);
    if (isNaN(amt) || amt <= 0) return setError("Amount > 0");
    post("payment", { partyId: paymentPartyId, saleId: paymentSaleId || undefined, date: paymentDate, amountInr: amt, mode: paymentMode, note: paymentNote || undefined });
  }

  function handleDispatch(e: FormEvent) {
    e.preventDefault();
    if (!dispatchPartyId || !dispatchDate) return setError("Party and date required");
    const std = parseInt(dispatchStd), jumbo = parseInt(dispatchJumbo), small = parseInt(dispatchSmall), damaged = parseInt(dispatchDamaged);
    if ([std, jumbo, small, damaged].some(n => isNaN(n) || n < 0)) return setError("Counts must be >= 0");
    if (std + jumbo + small <= 0) return setError("Total eggs > 0");
    post("dispatch", { date: dispatchDate, partyId: dispatchPartyId, vehicleNo: dispatchVehicle || undefined, eggsStandard: std, eggsJumbo: jumbo, eggsSmall: small, eggsDamaged: damaged });
  }

  return (
    <main className="frame sales">
      <Link href="/owner/dashboard" className="back-link mb-3"><ArrowLeft size={16} /> Morning digest</Link>

      <header className="mb-4">
        <h1>Sales &amp; accounts</h1>
        {data && (
          <div className="grid sm:grid-cols-2 gap-3 my-5">
            <div className="accounts-card"><div className="flex gap-2 items-center text-sm"><Wallet size={18} /> Total outstanding</div>
              <strong className="figure">₹{INR(data.totalOutstandingInr)}</strong></div>
            <div className="panel"><div className="flex gap-2 items-center text-sm muted"><ReceiptText size={18} />Pending price locks</div>
              <strong className="figure">{data.pendingCount}</strong><p className="caption mt-1">Unpriced sales are excluded from outstanding.</p></div>
          </div>
        )}
      </header>

      {error && <div role="alert" className="mb-4 p-3 bg-red-50 text-red-700 rounded text-sm">{error}</div>}
      {success && <div role="status" className="mb-4 p-3 bg-green-50 text-green-700 rounded text-sm">{success}</div>}

      {loading ? (
        <div className="text-center py-8 text-gray-500">Loading…</div>
      ) : data && !data.parties.length ? (
        <p className="rounded-xl bg-white p-5">No parties yet. <Link className="underline text-blue-700" href="/owner/setup">Add a buyer and opening outstanding</Link>.</p>
      ) : data ? (
        <fieldset disabled={saving} className="min-w-0 disabled:opacity-70">
          {/* PENDING Dispatches */}
          {pendingSales.length > 0 && (
            <section className="mb-6">
              <h2 className="font-semibold mb-2 text-orange-700">Pending Price Locks</h2>
              <div className="space-y-3">
                {pendingSales.map(s => (
                  <div key={s.id} className="panel">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">{s.partyName}</span>
                      <span className="status" data-tone="INFO">{s.ageDays}d ago</span>
                    </div>
                    <div className="text-sm mt-2">
                      <b>{s.totalEggs.toLocaleString("en-IN")} billable eggs</b> · {s.date} {s.vehicleNo}
                      <p className="caption mt-1">Standard {s.eggsStandard} · Jumbo {s.eggsJumbo} · Small {s.eggsSmall} · {s.eggsDamaged} damaged (excluded)</p>
                    </div>
                    {lockForm?.saleId === s.id ? (
                      <form onSubmit={e => handleLock(e, s.id)} className="mt-3 flex items-end gap-3 flex-wrap">
                        {(["rate", "total"] as const).map(mode => (
                          <label key={mode} className="text-sm flex-1 min-w-[120px]">
                            {mode === "rate" ? "Rate/egg ₹" : "Lump sum ₹"}
                            <input type="number" name={mode} inputMode="decimal" min="0" step={mode === lockForm.mode ? "0.01" : "any"}
                              value={mode === lockForm.mode ? lockForm.value : mode === "rate"
                                ? preview?.ratePerEggInr ?? "" : preview?.totalAmountInr.toFixed(2) ?? ""}
                              onChange={e => setLockForm({ saleId: s.id, mode, value: e.target.value })}
                              onFocus={e => e.currentTarget.select()}
                              className="block mt-1 w-full px-3 py-2 border rounded" />
                          </label>
                        ))}
                        <button type="submit" disabled={!preview} className="px-4 py-2 bg-orange-700 text-white text-sm rounded disabled:opacity-50">Lock</button>
                        <button type="button" onClick={() => setLockForm(null)} className="secondary">Cancel</button>
                      </form>
                    ) : (
                      <button onClick={() => setLockForm({ saleId: s.id, mode: "rate", value: "" })} className="mt-4 secondary">Set Price</button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid lg:grid-cols-2 gap-5">
          <section className="mb-6">
            <h2 className="font-semibold mb-2">Parties & Outstanding</h2>
            <form onSubmit={handlePayment} className="panel space-y-3 mb-4">
              <div className="grid sm:grid-cols-2 gap-2">
                <select aria-label="Payment party" value={paymentPartyId} onChange={e => { setPaymentPartyId(e.target.value); setPaymentSaleId(""); }} className="px-2 py-1 border rounded text-sm" required>
                  <option value="">Select Party</option>
                  {data.parties.map(p => <option key={p.id} value={p.id}>{p.name} ({p.type})</option>)}
                </select>
                <select aria-label="Payment for sale" value={paymentSaleId} onChange={e => setPaymentSaleId(e.target.value)} className="px-2 py-1 border rounded text-sm">
                  <option value="">Optional Sale</option>
                  {data.sales.filter(s => s.partyId === paymentPartyId).map(s => <option key={s.id} value={s.id}>{s.date} • {s.totalEggs} eggs</option>)}
                </select>
              </div>
              <div className="grid sm:grid-cols-3 gap-2">
                <input type="number" inputMode="decimal" aria-label="Amount in rupees" step="0.01" min="0.01" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} placeholder="Amount ₹" className="px-2 py-1 border rounded text-sm" required />
                <select aria-label="Payment mode" value={paymentMode} onChange={e => setPaymentMode(e.target.value as "CASH" | "BANK")} className="px-2 py-1 border rounded text-sm">
                  <option value="CASH">CASH</option>
                  <option value="BANK">BANK</option>
                </select>
                <input type="date" aria-label="Payment date" value={paymentDate} onChange={e => setPaymentDate(e.target.value)} className="px-2 py-1 border rounded text-sm" max={formatDateIST(todayIST())} />
              </div>
              <input type="text" value={paymentNote} onChange={e => setPaymentNote(e.target.value)} placeholder="Note (optional)" className="w-full px-3 py-2" />
              <button type="submit" className="px-4 py-1 bg-green-600 text-white text-sm rounded">Record Payment</button>
            </form>
            <div className="panel divide-y">
              {data.parties.map(p => (
                <div key={p.id} className="py-3 flex justify-between gap-3 items-center text-sm">
                  <div>
                    <div className="font-medium">{p.name} <span className="text-xs text-gray-500 ml-1">({p.type})</span></div>
                    <div className="text-xs text-gray-500">{p.phone || "—"}</div>
                  </div>
                  <span className="font-semibold shrink-0">₹{INR(p.outstandingInr)}</span>
                </div>
              ))}
            </div>
          </section>

          {/* New Dispatch */}
          <section className="mb-6">
            <h2 className="font-semibold mb-2">New Dispatch</h2>
            <form onSubmit={handleDispatch} className="panel space-y-3">
              <div className="grid sm:grid-cols-2 gap-2">
                <select aria-label="Dispatch buyer" value={dispatchPartyId} onChange={e => setDispatchPartyId(e.target.value)} className="px-2 py-1 border rounded text-sm" required>
                  <option value="">Select Party</option>
                  {data.parties.filter(p => p.type === "BUYER").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input type="date" aria-label="Dispatch date" value={dispatchDate} onChange={e => setDispatchDate(e.target.value)} className="px-2 py-1 border rounded text-sm" max={formatDateIST(todayIST())} required />
              </div>
              <input type="text" value={dispatchVehicle} onChange={e => setDispatchVehicle(e.target.value)} placeholder="Vehicle No (optional)" className="w-full px-3 py-2" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div><label className="block text-xs text-gray-500">Standard</label><input type="number" min="0" value={dispatchStd} onChange={e => setDispatchStd(e.target.value)} className="w-full px-2 py-1 border rounded text-sm" /></div>
                <div><label className="block text-xs text-gray-500">Jumbo</label><input type="number" min="0" value={dispatchJumbo} onChange={e => setDispatchJumbo(e.target.value)} className="w-full px-2 py-1 border rounded text-sm" /></div>
                <div><label className="block text-xs text-gray-500">Small</label><input type="number" min="0" value={dispatchSmall} onChange={e => setDispatchSmall(e.target.value)} className="w-full px-2 py-1 border rounded text-sm" /></div>
                <div><label className="block text-xs text-gray-500">Damaged</label><input type="number" min="0" value={dispatchDamaged} onChange={e => setDispatchDamaged(e.target.value)} className="w-full px-2 py-1 border rounded text-sm" /></div>
              </div>
              <button type="submit" className="px-4 py-1 bg-blue-600 text-white text-sm rounded">Create Dispatch</button>
            </form>
          </section>

          </div>
          {/* Recent Sales */}
          <section>
            <h2 className="font-semibold mb-2">Recent Sales</h2>
            <div className="panel overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr className="text-left">
                    <th className="px-2 py-1">Date</th><th className="px-2 py-1">Party</th><th className="px-2 py-1">Eggs</th><th className="px-2 py-1">Status</th><th className="px-2 py-1">Rate/Total</th><th className="px-2 py-1">Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sales.map(s => (
                    <tr key={s.id} className="border-t hover:bg-gray-50">
                      <td className="px-2 py-1">{s.date}</td>
                      <td className="px-2 py-1">{s.partyName}</td>
                      <td className="px-2 py-1">{s.totalEggs} (S:{s.eggsStandard} J:{s.eggsJumbo} Sm:{s.eggsSmall} D:{s.eggsDamaged})</td>
                      <td className="px-2 py-1">{s.priceStatus}</td>
                      <td className="px-2 py-1">
                        {s.priceStatus === "LOCKED"
                          ? `₹${s.ratePerEggInr ?? "—"}/egg · ₹${(s.totalAmountInr ?? 0).toLocaleString("en-IN")}`
                          : "—"}
                      </td>
                      <td className="px-2 py-1">₹{s.paidInr.toLocaleString("en-IN")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </fieldset>
      ) : null}
    </main>
  );
}
