import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { formatDateIST, todayIST } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { reportRange, reportSummary } from "@/lib/reports";

type Props = { searchParams: Promise<{ from?: string; to?: string; view?: string }> };
const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const input = "block w-full min-w-0 rounded-lg border px-2 py-2.5 mt-1 text-base bg-white";

function Summary({ title, row }: {
  title: string;
  row: Awaited<ReturnType<typeof reportSummary>>["totals"];
}) {
  const optional = (v: number | null, unit = "") => v === null ? "—" : `${number.format(v)}${unit}`;
  const values = [
    ["Eggs collected", number.format(row.eggsCollected)],
    ["Damaged eggs", number.format(row.eggsDamaged)],
    ["Production", optional(row.productionPct, "%")],
    ["Mortality", number.format(row.mortality)],
    ["Mortality rate", optional(row.mortalityPct, "%")],
    ["Feed (kg)", number.format(row.feedUsedKg)],
    ["Feed/bird (g)", optional(row.feedPerBirdG)],
    ["Feed/egg (g)", optional(row.feedPerEggG)],
    ["Billable eggs", number.format(row.billableEggs)],
    ["Unpriced sales", number.format(row.pending)],
    ["Locked revenue", money.format(row.lockedRevenueInr)],
  ];
  return (
    <section className="rounded-xl border bg-white p-4 space-y-3">
      <header className="flex flex-wrap justify-between items-center gap-2 border-b pb-3">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-sm text-gray-500">{row.entries} shed {row.entries === 1 ? "entry" : "entries"}</span>
      </header>
      <dl className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
        {values.map(([key, value]) => (
          <div key={key}>
            <dt className="text-xs text-gray-600">{key}</dt>
            <dd className="font-semibold tabular-nums break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default async function ReportsPage({ searchParams }: Props) {
  await requireRole("OWNER");
  const params = await searchParams;
  const range = reportRange(params.from, params.to);
  const weekly = params.view === "weekly";
  const data = range ? await prisma.$transaction(tx => reportSummary(tx, range, weekly)) : null;
  const today = formatDateIST(todayIST());
  const from = range ? formatDateIST(range.gte) : params.from;
  const to = range ? formatDateIST(range.lte) : params.to;

  return (
    <main className="max-w-6xl mx-auto px-4 py-6 space-y-5">
      <Link href="/owner/dashboard" className="text-sm text-blue-700">← Morning digest</Link>
      <h1 className="text-2xl font-bold">Reports</h1>
      <form key={`${from}-${to}-${weekly}`} action="/owner/reports" method="get"
        className="bg-white border rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 items-end gap-3 text-sm font-medium">
          <label className="min-w-0">From (IST)
            <input className={input} type="date" name="from" required defaultValue={from} max={today} />
          </label>
          <label className="min-w-0">Through (IST)
            <input className={input} type="date" name="to" required defaultValue={to} max={today} />
          </label>
          <label>Summary
            <select className={input} name="view" defaultValue={weekly ? "weekly" : "daily"}>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
          <button className="bg-gray-900 text-white rounded-lg px-3 py-3">Show report</button>
        </div>
        <div className="flex flex-wrap gap-2 border-t pt-3">
          {["daily", "sales"].map(file => (
            <button key={file} formAction="/api/owner/reports" name="csv" value={file}
              className="text-sm font-medium rounded-lg px-3 py-2.5 border text-blue-800 hover:bg-blue-50">
              {file === "daily" ? "Daily reports CSV" : "Sales CSV"} ↓
            </button>
          ))}
        </div>
      </form>
      {!data ? <p role="alert" className="text-red-800">Choose a valid date range ending no later than today.</p>
        : !data.periods.length ? (
          <p className="bg-white border rounded-xl p-5">
            No submitted reports or sales in this range. Choose other dates or{" "}
            <Link className="text-blue-700 underline" href="/owner/setup">enter opening balances</Link>.
          </p>
        ) : (
          <>
            <Summary title={`Total · ${from} to ${to}`} row={data.totals} />
            <p className="text-sm text-gray-600">
              Submitted and locked entries only. Rates are weighted by bird-days. Revenue excludes unpriced sales.
              {weekly && " Weeks run Monday–Sunday, limited to the selected dates."}
            </p>
            {data.periods.map(row => (
              <Summary key={row.from} title={weekly ? `${row.from} to ${row.to}` : row.from} row={row} />
            ))}
          </>
        )}
    </main>
  );
}
