// src/app/owner/shed/[shedId]/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type Day = {
  date: string;
  openingBirds: number;
  mortality: number;
  closingBirds: number;
  eggsCollected: number;
  productionPct: number | null;
  mortalityPct: number | null;
  feedPerBirdG: number | null;
};
type ShedData = {
  shed: { id: string; name: string; capacityBirds: number };
  flock: { batchCode: string; currentBirds: number; ageWeeks: number } | null;
  status: "OPTIMAL" | "WARNING" | "CRITICAL";
  reasons: string[];
  days: Day[];
  ledger: { date: string; opening: number; mortality: number; closing: number }[];
};

const STATUS_STYLES = {
  OPTIMAL: "bg-green-100 text-green-800",
  WARNING: "bg-amber-100 text-amber-800",
  CRITICAL: "bg-red-100 text-red-800",
} as const;

function TrendChart({
  title,
  unit,
  values,
  color,
}: {
  title: string;
  unit: string;
  values: (number | null)[];
  color: string;
}) {
  const points = values
    .map((v, i) => ({ v, i }))
    .filter((p): p is { v: number; i: number } => p.v !== null);
  if (points.length < 2) {
    return (
      <section className="rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="font-medium">{title}</h2>
        <p className="mt-2 text-gray-500">Not enough history yet.</p>
      </section>
    );
  }
  const min = Math.min(...points.map((p) => p.v));
  const max = Math.max(...points.map((p) => p.v));
  const range = max - min || 1;
  const width = 320;
  const height = 90;
  const pad = 6;
  const coords = points.map((p) => {
    const x = pad + (p.i / Math.max(1, values.length - 1)) * (width - 2 * pad);
    const y = height - pad - ((p.v - min) / range) * (height - 2 * pad);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const last = points[points.length - 1].v;
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-medium">{title}</h2>
        <p className="text-sm text-gray-500">
          latest <strong className="text-gray-900">{last}{unit}</strong> · range {min}{unit}–{max}{unit}
        </p>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full" role="img" aria-label={title}>
        <polyline points={coords.join(" ")} fill="none" stroke={color} strokeWidth="2" />
      </svg>
    </section>
  );
}

export default function ShedPage() {
  const params = useParams<{ shedId: string }>();
  const [data, setData] = useState<ShedData | null>(null);
  const [period, setPeriod] = useState(7);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/owner/shed/${params.shedId}`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || "Failed to load shed");
        setData(json);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load shed"));
  }, [params.shedId]);

  if (error)
    return (
      <main className="flex min-h-screen items-center justify-center px-4 text-center">{error}</main>
    );
  if (!data)
    return <main className="flex min-h-screen items-center justify-center">Loading shed…</main>;

  const days = data.days.slice(-period);
  return (
    <main className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white px-5 py-4">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <h1 className="text-xl font-semibold">{data.shed.name}</h1>
          <Link href="/owner/dashboard" className="font-medium text-green-700">
            Morning digest
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_STYLES[data.status]}`}>
              {data.status}
            </span>
            {data.flock && (
              <p className="text-gray-700">
                Batch {data.flock.batchCode} · {data.flock.ageWeeks} weeks ·{" "}
                {data.flock.currentBirds.toLocaleString("en-IN")} birds
              </p>
            )}
          </div>
          {data.reasons.length > 0 ? (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-gray-800">
              {data.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-gray-600">No warnings for the latest submitted day.</p>
          )}
        </section>

        <div className="flex gap-2 items-center">
          <h2 className="font-semibold mr-auto">Submitted days</h2>
          {[7, 30].map(n => (
            <button key={n} onClick={() => setPeriod(n)} aria-pressed={period === n}
              className="rounded-lg border bg-white px-4 py-2.5 aria-pressed:bg-gray-900 aria-pressed:text-white">{n} days</button>
          ))}
        </div>
        <TrendChart title="Egg production %" unit="%" color="#15803d" values={days.map((d) => d.productionPct)} />
        <TrendChart title="Mortality (birds/day)" unit="" color="#b91c1c" values={days.map((d) => d.mortality)} />
        <TrendChart title="Feed per bird (g)" unit="g" color="#b45309" values={days.map((d) => d.feedPerBirdG)} />

        <section className="rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="font-medium">Bird ledger</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Opening</th>
                  <th className="py-2 pr-3 font-medium">Mortality</th>
                  <th className="py-2 font-medium">Closing</th>
                </tr>
              </thead>
              <tbody>
                {[...data.ledger].reverse().map((row) => (
                  <tr key={row.date} className="border-b border-gray-100">
                    <td className="py-2 pr-3">{row.date}</td>
                    <td className="py-2 pr-3">{row.opening.toLocaleString("en-IN")}</td>
                    <td className="py-2 pr-3">{row.mortality}</td>
                    <td className="py-2">{row.closing.toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
