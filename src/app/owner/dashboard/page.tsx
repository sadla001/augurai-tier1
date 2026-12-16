// src/app/owner/dashboard/page.tsx
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDateIST, todayIST, yesterdayIST } from "@/lib/dates";

interface DigestData {
  date: string;
  totals: {
    eggs: number;
    productionPct: number | null;
    mortality: number;
    mortalityPct: number | null;
    feedPerBirdG: number | null;
    feedUsedKg: number;
    lockedRevenueInr: number;
  };
  sheds: Array<{
    id: string;
    name: string;
    status: "OPTIMAL" | "WARNING" | "CRITICAL";
    reasons: string[];
    productionPct: number | null;
    mortality: number | null;
    mortalityPct: number | null;
    feedPerBirdG: number | null;
    closingBirds: number | null;
    reportStatus: string;
    variance: { productionPct: number | null; mortality: number | null; feedPerBirdG: number | null; waterLitres: number | null } | null;
  }>;
  exceptions: Array<{ severity: "CRITICAL" | "WARNING" | "INFO"; message: string }>;
  pendingPriceLocks: { count: number; oldestDays: number };
  totalOutstandingInr: number;
  feed: Array<{ name: string; currentStockKg: number; daysRemaining: number | null; status: string }>;
}

function OwnerNav() {
  return (
    <nav aria-label="Owner" className="flex flex-wrap gap-2">
      {["Alerts", "Reports", "Feed", "Sales", "Setup"].map(label => (
        <Link key={label} className="rounded-lg bg-white border border-gray-200 px-3 py-2 text-sm font-medium hover:bg-gray-100"
          href={`/owner/${label.toLowerCase()}`}>{label}</Link>
      ))}
      <form method="post" action="/api/auth/logout">
        <button type="submit" className="px-3 py-2 text-sm font-medium text-white bg-gray-900 rounded-lg">Logout</button>
      </form>
    </nav>
  );
}

const STATUS_COLORS = {
  OPTIMAL: { bg: "bg-green-100", text: "text-green-800", border: "border-green-300" },
  WARNING: { bg: "bg-amber-100", text: "text-amber-800", border: "border-amber-300" },
  CRITICAL: { bg: "bg-red-100", text: "text-red-800", border: "border-red-300" },
} as const;

const SEVERITY_COLORS = {
  CRITICAL: { bg: "bg-red-50", border: "border-red-200", icon: "🔴" },
  WARNING: { bg: "bg-amber-50", border: "border-amber-200", icon: "🟠" },
  INFO: { bg: "bg-blue-50", border: "border-blue-200", icon: "🔵" },
} as const;

export default function OwnerDashboardPage() {
  const router = useRouter();
  const [date, setDate] = useState(() => formatDateIST(yesterdayIST()));
  const [data, setData] = useState<DigestData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const maxDate = formatDateIST(todayIST());

  useEffect(() => {
    const fetchDigest = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/owner/digest?date=${date}`);
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) router.push("/login");
          throw new Error("Failed to load digest");
        }
        const json = await res.json();
        setData(json);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unknown error");
      } finally {
        setLoading(false);
      }
    };
    fetchDigest();
  }, [date, router]);

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newDate = e.target.value;
    setDate(newDate);
    router.push(`/owner/dashboard?date=${newDate}`);
  };

  const formatInr = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const change = (n: number | null) => n === null ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-8">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold text-gray-900">AUGURAI</h1>
            <OwnerNav />
          </div>
          {[...Array(6)].map((_, i) => (
            <div key={i} className="animate-pulse bg-white rounded-xl p-4 border border-gray-200">
              <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
              <div className="h-4 bg-gray-200 rounded w-1/2"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-8 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <button onClick={() => window.location.reload()} className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800">Retry</button>
        </div>
      </div>
    );
  }

  const { totals, sheds, exceptions, pendingPriceLocks, totalOutstandingInr, feed } = data!;

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">AUGURAI</h1>
            <p className="text-sm text-gray-500">Owner Dashboard — {data!.date}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center w-full sm:w-auto">
            <div className="flex items-center gap-2">
              <label htmlFor="date-picker" className="text-sm font-medium text-gray-700">Date</label>
              <input
                id="date-picker"
                type="date"
                value={date}
                onChange={handleDateChange}
                max={maxDate}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-gray-900 focus:border-transparent"
              />
            </div>
            <OwnerNav />
          </div>
        </div>

        {!sheds.length && (
          <section className="rounded-xl border bg-white p-5 space-y-3">
            <h2 className="font-semibold">Set up your first shed</h2>
            <p>Add the farm, opening flock, feed stock and buyer balances to start your morning digest.</p>
            <Link className="inline-block rounded-lg bg-green-800 text-white px-4 py-3" href="/owner/setup">Enter opening balances</Link>
          </section>
        )}

        {/* (a) Exceptions */}
        <section aria-label="Exceptions">
          <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
            Active alerts &amp; missing entries
            {exceptions.length > 0 && (
              <span className="px-2 py-0.5 text-xs font-medium bg-gray-100 text-gray-700 rounded-full">{exceptions.length}</span>
            )}
          </h2>
          {exceptions.length === 0 ? (
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center">
              <div className="text-3xl mb-2">✅</div>
              <p className="text-green-800 font-medium">No active alerts or missing entries</p>
            </div>
          ) : (
            <ul className="space-y-2" role="list">
              {exceptions.map((ex, i) => {
                const colors = SEVERITY_COLORS[ex.severity];
                return (
                  <li key={i} className={`${colors.bg} border-l-4 ${colors.border} rounded-r-xl p-3 flex items-start gap-3`}>
                    <span className="text-lg mt-0.5" aria-hidden="true">{colors.icon}</span>
                    <p className="text-sm text-gray-800 flex-1">{ex.message}</p>
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${ex.severity === "CRITICAL" ? "bg-red-100 text-red-800" : ex.severity === "WARNING" ? "bg-amber-100 text-amber-800" : "bg-blue-100 text-blue-800"}`}>
                      {ex.severity}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-label="Daily totals">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">
            {data!.date === formatDateIST(yesterdayIST()) ? "Yesterday" : data!.date} · Farm totals
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatCard label="Eggs" value={totals.eggs.toLocaleString("en-IN")} icon="🥚" />
            <StatCard label="Production %" value={totals.productionPct !== null ? `${totals.productionPct.toFixed(1)}%` : "—"} icon="📈" />
            <StatCard label="Mortality" value={totals.mortalityPct === null ? "—" : `${totals.mortality} (${totals.mortalityPct.toFixed(2)}%)`} icon="🐔" />
            <StatCard label="Feed (kg)" value={totals.feedUsedKg.toFixed(1)} icon="🌽" />
            <StatCard label="Feed/bird (g)" value={totals.feedPerBirdG?.toFixed(1) ?? "—"} icon="⚖️" />
            <StatCard label="Locked Revenue" value={`₹${formatInr(totals.lockedRevenueInr)}`} icon="💰" />
          </div>
        </section>

        {/* (c) Shed cards */}
        <section aria-label="Sheds">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">Sheds</h2>
          <div className="space-y-3">
            {sheds.map((shed) => {
              const colors = STATUS_COLORS[shed.status];
              return (
                <Link
                  key={shed.id}
                  href={`/owner/shed/${shed.id}`}
                  className={`block bg-white border ${colors.border} rounded-xl p-4 hover:shadow-md transition-shadow`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-gray-100 rounded-lg text-xl">🏠</div>
                      <div>
                        <h3 className="font-semibold text-gray-900">{shed.name}</h3>
                        <p className="text-sm text-gray-500">{shed.reportStatus === "MISSING" ? "No entry submitted" : "Report submitted"}</p>
                      </div>
                    </div>
                    <span className={`px-3 py-1 text-xs font-semibold rounded-full ${colors.bg} ${colors.text} whitespace-nowrap`}>
                      {shed.status}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                    <Metric label="Production %" value={shed.productionPct !== null ? `${shed.productionPct.toFixed(1)}%` : "—"} />
                    <Metric label="Mortality" value={shed.mortality !== null ? shed.mortality.toString() : "—"} sub={shed.mortalityPct !== null ? `${shed.mortalityPct.toFixed(2)}%` : undefined} />
                    <Metric label="Feed/bird (g)" value={shed.feedPerBirdG !== null ? shed.feedPerBirdG.toFixed(1) : "—"} />
                    <Metric label="Closing Birds" value={shed.closingBirds !== null ? shed.closingBirds.toLocaleString("en-IN") : "—"} />
                  </div>
                  {shed.variance && (
                    <p className="mt-3 text-sm text-gray-600">
                      {Object.values(shed.variance).every(v => v === null) ? "Not enough history for a comparison." : (
                        <>vs 7-day baseline: Production {change(shed.variance.productionPct)} · Mortality {change(shed.variance.mortality)}
                          {" · "}Feed/bird {change(shed.variance.feedPerBirdG)} · Water {change(shed.variance.waterLitres)}</>
                      )}
                    </p>
                  )}
                  {shed.reasons.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-gray-100 space-y-1">
                      {shed.reasons.map((r, i) => (
                        <p key={i} className="text-sm text-gray-600 flex items-center gap-1">
                          <span className="text-amber-500">⚠</span> {r}
                        </p>
                      ))}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        </section>

        {/* (d) Money row */}
        <section aria-label="Money">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">Money</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-sm text-gray-500 mb-1">Pending Price Locks</p>
              <p className="text-2xl font-bold text-gray-900">{pendingPriceLocks.count}</p>
              {pendingPriceLocks.count > 0 && (
                <p className="text-sm text-gray-500 mt-1">Oldest: {pendingPriceLocks.oldestDays} days</p>
              )}
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-sm text-gray-500 mb-1">Total Outstanding</p>
              <p className="text-2xl font-bold text-gray-900">₹{formatInr(totalOutstandingInr)}</p>
            </div>
          </div>
        </section>

        {/* (e) Feed stock */}
        <section aria-label="Feed stock">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">Feed Stock</h2>
          <div className="space-y-2">
            {feed.map((f, i) => {
              const days = f.daysRemaining;
              let badgeClass = "bg-green-100 text-green-800";
              let badgeText = days !== null ? `${days} days` : "—";
              if (days !== null) {
                if (f.status === "CRITICAL") badgeClass = "bg-red-100 text-red-800";
                else if (f.status === "WARNING") badgeClass = "bg-amber-100 text-amber-800";
              }
              return (
                <div key={i} className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-gray-100 rounded-lg text-xl">🌾</div>
                    <div>
                      <p className="font-medium text-gray-900">{f.name}</p>
                      <p className="text-sm text-gray-500">{f.currentStockKg.toFixed(1)} kg in stock</p>
                    </div>
                  </div>
                  <span className={`px-3 py-1 text-sm font-medium rounded-full ${badgeClass} whitespace-nowrap`}>
                    {badgeText}
                  </span>
                </div>
              );
            })}
            {feed.length === 0 && (
              <div className="bg-white border border-gray-200 rounded-xl p-4 text-center text-gray-500">
                No feed stock recorded
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 text-center">
      <div className="text-2xl mb-1">{icon}</div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500 mt-1">{label}</p>
    </div>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-gray-50 rounded-lg p-3">
      <p className="text-lg font-semibold text-gray-900">
        {value}
        {sub ? <span className="ml-1 text-sm font-normal text-gray-500">({sub})</span> : null}
      </p>
      <p className="mt-1 text-xs text-gray-500">{label}</p>
    </div>
  );
}
