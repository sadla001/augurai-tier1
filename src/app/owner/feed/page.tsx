// src/app/owner/feed/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDateIST, todayIST } from "@/lib/dates";

type FeedItem = {
  id: string;
  name: string;
  unit: string;
  currentStockKg: number;
  reorderThresholdDays: number;
  daysRemaining: number | null;
  status: "OK" | "WARNING" | "CRITICAL" | "UNKNOWN";
};

type Receipt = {
  id: string;
  feedItemName: string;
  date: string;
  partyName: string;
  vehicleNo: string | null;
  qtyKg: number;
  totalCostInr: number | null;
};

type FeedData = {
  items: FeedItem[];
  avgDailyUsageKg: number;
  receipts: Receipt[];
};

export default function FeedPage() {
  const [data, setData] = useState<FeedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [receiptForm, setReceiptForm] = useState({
    feedItemId: "",
    date: formatDateIST(todayIST()),
    partyName: "",
    vehicleNo: "",
    qtyKg: "",
    totalCostInr: "",
  });
  const [adjustForms, setAdjustForms] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/owner/feed");
      if (!res.ok) throw new Error(await res.text());
      setData(await res.json());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const handleReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting("receipt");
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/owner/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "receipt",
          feedItemId: receiptForm.feedItemId,
          date: receiptForm.date,
          partyName: receiptForm.partyName,
          vehicleNo: receiptForm.vehicleNo || undefined,
          qtyKg: parseFloat(receiptForm.qtyKg),
          totalCostInr: receiptForm.totalCostInr ? parseFloat(receiptForm.totalCostInr) : undefined,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      setSuccess("Receipt recorded");
      setReceiptForm({ ...receiptForm, partyName: "", vehicleNo: "", qtyKg: "", totalCostInr: "" });
      fetchData();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(null);
    }
  };

  const handleAdjustSubmit = async (feedItemId: string, e: React.FormEvent) => {
    e.preventDefault();
    const val = adjustForms[feedItemId];
    if (!val) return;
    setSubmitting(`adjust-${feedItemId}`);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/owner/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "adjust", feedItemId, currentStockKg: parseFloat(val) }),
      });
      if (!res.ok) throw new Error(await res.text());
      setSuccess("Stock adjusted");
      setAdjustForms({ ...adjustForms, [feedItemId]: "" });
      fetchData();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(null);
    }
  };

  const statusColor = (status: FeedItem["status"]) =>
    status === "UNKNOWN" ? "bg-gray-100 text-gray-600" :
    status === "CRITICAL" ? "bg-red-100 text-red-800" :
    status === "WARNING" ? "bg-amber-100 text-amber-800" :
    "bg-green-100 text-green-800";

  const fmtInr = (n: number | null) =>
    n != null ? "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—";

  if (loading) return <div className="p-4 text-center">Loading…</div>;

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      <header className="bg-white border-b px-4 py-3 sticky top-0 z-10 flex items-center gap-3">
        <Link href="/owner/dashboard" className="text-blue-600 text-sm font-medium">← Back</Link>
        <h1 className="text-lg font-semibold flex-1">Feed Management</h1>
      </header>

      <main className="p-4 space-y-6">
        {error && <div className="bg-red-50 text-red-700 p-3 rounded text-sm">{error}</div>}
        {success && <div className="bg-green-50 text-green-700 p-3 rounded text-sm">{success}</div>}

        {/* Record Receipt Form */}
        <section className="bg-white rounded-lg border p-4 space-y-3">
          <h2 className="font-medium text-gray-900">Record Receipt</h2>
          <form onSubmit={handleReceiptSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Feed Item</label>
                <select
                  value={receiptForm.feedItemId}
                  onChange={e => setReceiptForm({ ...receiptForm, feedItemId: e.target.value })}
                  required
                  className="w-full border rounded px-3 py-2 text-sm"
                >
                  <option value="">Select item</option>
                  {data?.items.map(i => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Date</label>
                <input
                  type="date"
                  value={receiptForm.date}
                  onChange={e => setReceiptForm({ ...receiptForm, date: e.target.value })}
                  required
                  className="w-full border rounded px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Supplier Name</label>
              <input
                type="text"
                value={receiptForm.partyName}
                onChange={e => setReceiptForm({ ...receiptForm, partyName: e.target.value })}
                required
                placeholder="e.g., ABC Feeds"
                className="w-full border rounded px-3 py-2 text-sm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Vehicle No. (optional)</label>
                <input
                  type="text"
                  value={receiptForm.vehicleNo}
                  onChange={e => setReceiptForm({ ...receiptForm, vehicleNo: e.target.value })}
                  placeholder="MH12AB1234"
                  className="w-full border rounded px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Qty (kg)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={receiptForm.qtyKg}
                  onChange={e => setReceiptForm({ ...receiptForm, qtyKg: e.target.value })}
                  required
                  className="w-full border rounded px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Total Cost ₹ (optional)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={receiptForm.totalCostInr}
                onChange={e => setReceiptForm({ ...receiptForm, totalCostInr: e.target.value })}
                placeholder="0.00"
                className="w-full border rounded px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submitting === "receipt"}
              className="w-full sm:w-auto bg-blue-600 text-white px-4 py-2 rounded text-sm disabled:opacity-50"
            >
              {submitting === "receipt" ? "Saving…" : "Record Receipt"}
            </button>
          </form>
        </section>

        {/* Feed Items */}
        <section>
          <h2 className="font-medium text-gray-900 mb-3">Feed Items</h2>
          <div className="space-y-3">
            {data?.items.map(item => (
              <div key={item.id} className="bg-white rounded-lg border p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-gray-900 truncate">{item.name}</h3>
                    <p className="text-sm text-gray-500">{item.currentStockKg.toFixed(2)} kg • {item.unit}</p>
                  </div>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColor(item.status)}`}>
                    {item.status}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-sm">
                  <span className={`${statusColor(item.status)} rounded px-2`}>
                    {item.daysRemaining === null ? "— days" : `${item.daysRemaining} days left`}
                  </span>
                  <span className="text-gray-500">Avg use: {data.avgDailyUsageKg.toFixed(2)} kg/day</span>
                </div>

                {/* Adjust Stock Form */}
                <form onSubmit={e => handleAdjustSubmit(item.id, e)} className="flex items-center gap-2 border-t pt-3">
                  <label className="text-xs text-gray-500">Adjust to (kg):</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={adjustForms[item.id] || ""}
                    onChange={e => setAdjustForms({ ...adjustForms, [item.id]: e.target.value })}
                    placeholder="0.00"
                    className="flex-1 border rounded px-3 py-2 text-sm"
                    required
                  />
                  <button
                    type="submit"
                    disabled={submitting === `adjust-${item.id}`}
                    className="px-3 py-2 text-sm bg-gray-100 text-gray-700 rounded disabled:opacity-50"
                  >
                    {submitting === `adjust-${item.id}` ? "…" : "Set"}
                  </button>
                </form>
              </div>
            ))}
            {!data?.items.length && <p className="text-center text-gray-500 py-4">No feed items. Add via database.</p>}
          </div>
        </section>

        {/* Recent Receipts */}
        <section>
          <h2 className="font-medium text-gray-900 mb-3">Recent Receipts</h2>
          <div className="bg-white rounded-lg border overflow-hidden">
            {data?.receipts.length ? (
              <div className="divide-y">
                {data.receipts.map(r => (
                  <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 truncate">{r.feedItemName}</p>
                      <p className="text-xs text-gray-500">{r.date} • {r.partyName}{r.vehicleNo ? ` • ${r.vehicleNo}` : ""}</p>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-right sm:text-left">
                      <span className="text-gray-700">{r.qtyKg.toFixed(2)} kg</span>
                      <span className={r.totalCostInr != null ? "text-gray-700" : "text-gray-400"}>
                        {fmtInr(r.totalCostInr)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="p-4 text-center text-gray-500">No receipts yet</p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
