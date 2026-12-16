"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Warehouse, ChartNoAxesCombined, CheckCircle2, ChevronRight, CircleAlert, ClipboardList,
  Egg, HeartPulse, Leaf, LoaderCircle, ReceiptText, Scale, Wallet, Wheat } from "lucide-react";
import { formatDateIST, parseDateIST, todayIST, yesterdayIST } from "@/lib/dates";
import { ALERTS } from "@/lib/alert-config";
import type { Signal, ShedStatus } from "@/lib/digest";
import { DayPicker } from "./day-picker";

type Shed = {
  id: string; name: string; status: ShedStatus; reasons: string[]; reportStatus: string;
  productionPct: number | null; mortality: number | null; mortalityPct: number | null;
  feedPerBirdG: number | null; closingBirds: number | null;
  variance: { productionPct: number | null; mortality: number | null; feedPerBirdG: number | null; waterLitres: number | null } | null;
  productionTrend: (number | null)[];
};
type Data = {
  date: string; farmName?: string; sheds: Shed[];
  totals: { eggs: number; productionPct: number | null; mortality: number; mortalityPct: number | null;
    feedUsedKg: number; feedPerBirdG: number | null; lockedRevenueInr: number };
  exceptions: (Signal & { shedId: string | null })[];
  pendingPriceLocks: { count: number; oldestDays: number };
  totalOutstandingInr: number;
  feed: { name: string; currentStockKg: number; daysRemaining: number | null; status: string }[];
};
const number = (value: number) => value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const percent = (n: number | null, places = 1) => n === null ? "—" : `${n.toFixed(places)}%`;
const change = (n: number | null) => n === null ? "—" : `${n > 0 ? "+" : ""}${percent(n)}`;

function ProductionTrend({ points }: { points: Shed["productionTrend"] }) {
  const values = points.filter((v): v is number => v !== null);
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const range = Math.max(2, Math.max(...values) - min);
  const xy = values.map((v, i) => `${2 + i * 92 / (values.length - 1)},${31 - (v - min) * 26 / range}`).join(" ");
  return (
    <svg viewBox="0 0 96 36" width="96" role="img" aria-label={`Production over ${values.length} submitted days`} className="text-[#47835e]">
      <polygon points={`2,36 ${xy} 94,36`} fill="currentColor" opacity=".1" />
      <polyline points={xy} stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

function ShedCard({ shed, expanded }: { shed: Shed; expanded: boolean }) {
  const v = shed.variance;
  const missing = shed.reportStatus === "MISSING";
  const status = missing ? "Pending" : shed.status === "OPTIMAL" ? "Optimal" : shed.status === "WARNING" ? "Warning" : "Critical";
  return (
    <Link href={`/owner/shed/${shed.id}`} className="panel shed-card">
      <div className="flex gap-2 items-center">
        <Warehouse size={20} className="text-[#578164]" />
        <h3 className="font-semibold text-lg mr-auto">{shed.name}</h3>
        <span className="status" data-tone={shed.status}>{status}</span><ChevronRight size={17} className="muted" />
      </div>
      {missing ? <p className="muted mt-4 text-sm">{shed.reasons[0]}</p> : <>
        <div className="flex items-end justify-between my-4">
          <div><p className="caption">Production</p><strong className="figure">{percent(shed.productionPct)}</strong></div>
          <ProductionTrend points={shed.productionTrend} />
        </div>
        <dl className="shed-metrics">
          <div><dt>Birds</dt><dd>{shed.closingBirds?.toLocaleString("en-IN")}</dd></div>
          <div><dt>Mortality</dt><dd>{shed.mortality} <small>{percent(shed.mortalityPct, 2)}</small></dd></div>
          <div><dt>Feed/bird</dt><dd>{shed.feedPerBirdG === null ? "—" : `${shed.feedPerBirdG.toFixed(1)} g`}</dd></div>
        </dl>
        {v && (expanded || shed.status !== "OPTIMAL") && (
          <div className="mt-4 text-xs muted leading-relaxed">
            {Object.values(v).every(n => n === null) ? "Not enough history for a comparison." :
              <>vs 7-day baseline · Mortality {change(v.mortality)} · Feed/bird {change(v.feedPerBirdG)}
                {expanded && <> · Production {change(v.productionPct)} · Water {change(v.waterLitres)}</>}</>}
          </div>
        )}
        {expanded && shed.reasons.map(reason => <p className="text-sm mt-3" key={reason}>{reason}</p>)}
      </>}
    </Link>
  );
}

function Exceptions({ data }: { data: Data }) {
  return (
    <section className="panel">
      <div className="section-head">
        <h2>Needs attention <span className="count">{data.exceptions.length}</span></h2>
        <Link href="/owner/alerts">Alerts <ArrowRight size={15} /></Link>
      </div>
      {!data.exceptions.length && <p className="flex items-center gap-2 py-5 text-sm muted"><CheckCircle2 size={19} /> No active alerts or missing entries.</p>}
      {data.exceptions.map((a, i) => {
        const sale = a.type === "PRICE_LOCK_PENDING";
        const Icon = sale ? ReceiptText : a.type === "MISSING" ? ClipboardList : a.shedId ? HeartPulse : Wheat;
        const href = a.shedId ? `/owner/shed/${a.shedId}` : sale ? "/owner/sales" : "/owner/feed";
        return (
          <Link key={i} href={href} className="exception">
            <span className="icon-tile" data-tone={a.severity}><Icon size={19} /></span>
            <div className="flex-1">
              <p className="eyebrow" data-tone={a.severity}>{a.severity}</p>
              <p className="text-sm leading-snug">{a.message}</p>
            </div>
            <ChevronRight size={18} className="muted" />
          </Link>
        );
      })}
    </section>
  );
}

function Overview({ data }: { data: Data }) {
  const { totals: t, pendingPriceLocks: pending } = data;
  const metrics = [
    { icon: Egg, label: "Eggs collected", value: number(t.eggs) },
    { icon: ChartNoAxesCombined, label: "Production", value: percent(t.productionPct) },
    { icon: HeartPulse, label: "Mortality", value: `${t.mortality}`, unit: percent(t.mortalityPct, 2) },
    { icon: Wheat, label: "Feed used", value: number(t.feedUsedKg), unit: "kg" },
    { icon: Scale, label: "Feed per bird", value: t.feedPerBirdG?.toFixed(1) ?? "—", unit: "g" },
    { icon: ReceiptText, label: "Locked revenue", value: `₹${number(t.lockedRevenueInr)}` },
  ];
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[1.8fr_1fr]">
        <Exceptions data={data} />
        <Link href="/owner/sales" className="accounts-card">
          <div className="flex items-center gap-2 font-medium"><Wallet size={20} /> Sales &amp; accounts <ArrowRight size={18} className="ml-auto" /></div>
          <div className="my-5"><p className="text-sm opacity-80">Total outstanding</p>
            <strong className="block text-3xl tracking-tight font-semibold mt-1">₹{number(data.totalOutstandingInr)}</strong>
          </div>
          <div className="flex justify-between gap-2 pt-4 border-t border-white/20 text-sm">
            <span>{pending.count} pending price {pending.count === 1 ? "lock" : "locks"}</span>
            {pending.count > 0 && <span>Oldest: {pending.oldestDays} days</span>}
          </div>
        </Link>
      </div>
      <section aria-label="Farm totals">
        <div className="section-head mb-3">
          <h2>Farm totals</h2>
          <span className="caption">{data.sheds.filter(s => s.reportStatus !== "MISSING").length} of {data.sheds.length} sheds reported</span>
        </div>
        <dl className="totals">
          {metrics.map(({ label, value, unit, icon: Icon }) => (
            <div key={label}><dt><Icon size={16} />{label}</dt><dd>{value} {unit && <small>{unit}</small>}</dd></div>
          ))}
        </dl>
      </section>
    </>
  );
}

export function Digest({ shedsOnly = false }: { shedsOnly?: boolean }) {
  const [date, setDate] = useState(() => formatDateIST(yesterdayIST()));
  const [data, setData] = useState<Data>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("date");
    if (requested && parseDateIST(requested) && requested <= formatDateIST(todayIST())) setDate(requested);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetch(`/api/owner/digest?date=${date}`, { signal: controller.signal }).then(async res => {
      if (res.status === 401) window.location.replace("/login");
      if (!res.ok) throw new Error();
      setData(await res.json());
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [date, retry]);

  return (
    <main className="frame space-y-6">
      <header className="page-head">
        <div>
          <h1>{shedsOnly ? "Sheds" : "Morning digest"}</h1>
          {data?.farmName && <p className="flex items-center gap-1.5 text-sm muted mt-2"><Leaf size={15} />{data.farmName}</p>}
        </div>
        <DayPicker value={date} onChange={day => {
          window.history.replaceState(null, "", `?date=${day}`);
          setDate(day);
        }} />
      </header>
      {failed ? <div role="alert" className="panel flex items-center gap-3"><CircleAlert size={20} /> Could not load farm records.
        <button className="secondary ml-auto" onClick={() => setRetry(n => n + 1)}>Retry</button></div>
        : !data || data.date !== date ? <div className="panel flex gap-2 muted items-center" role="status"><LoaderCircle size={20} className="animate-spin" /> Loading farm records…</div>
        : <>
          {!data.sheds.length && <section className="panel space-y-3"><h2>Set up your first shed</h2>
            <p className="muted">Add the farm, opening flock, feed stock and buyer balances to start your morning digest.</p>
            <Link className="primary" href="/owner/setup">Enter opening balances <ArrowRight size={16} /></Link>
          </section>}
          {!shedsOnly && <Overview data={data} />}
          {!!data.sheds.length && <section>
            {!shedsOnly && <div className="section-head mb-3"><h2>Shed overview</h2>
              <Link href={`/owner/sheds?date=${date}`}>All sheds <ArrowRight size={15} /></Link></div>}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {data.sheds.map(shed => <ShedCard key={shed.id} shed={shed} expanded={shedsOnly} />)}
            </div>
          </section>}
          {!shedsOnly && <section className="panel">
            <div className="section-head"><h2>Feed stock</h2><Link href="/owner/feed">Manage feed <ArrowRight size={15} /></Link></div>
            {!data.feed.length && <p className="mt-3 muted">No stock recorded. <Link className="underline" href="/owner/setup">Add feed items</Link></p>}
            <div className="grid sm:grid-cols-3 gap-5 mt-4">
              {data.feed.map(f => <div key={f.name}>
                <div className="flex items-center justify-between text-sm gap-2">
                  <strong className="font-semibold">{f.name}</strong>
                  <span className="status" data-tone={f.status}>{f.daysRemaining === null ? "No usage" : `${f.daysRemaining} days`}</span>
                </div>
                <div className="stock-bar"><span data-tone={f.status} style={{ width: `${Math.min(100, (f.daysRemaining ?? 0) / ALERTS.warningFeedDays * 100)}%` }} /></div>
                <p className="caption">{number(f.currentStockKg)} kg in stock</p>
              </div>)}
            </div>
          </section>}
        </>}
    </main>
  );
}
