// src/app/owner/shed/[shedId]/page.tsx
"use client";

import { useEffect, useId, useState } from "react";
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

function TrendChart({
  title,
  unit,
  values,
  dates,
  color,
}: {
  title: string;
  unit: string;
  values: (number | null)[];
  dates: string[];
  color: string;
}) {
  const id = useId();
  const [cursor, setCursor] = useState<number | null>(null);
  const points = values
    .map((v, i) => ({ v, i }))
    .filter((p): p is { v: number; i: number } => p.v !== null);
  if (points.length < 2) {
    return (
      <section className="panel">
        <h2 className="font-medium">{title}</h2>
        <p className="mt-2 text-gray-500">Not enough history yet.</p>
      </section>
    );
  }
  const min = Math.min(...points.map((p) => p.v));
  const max = Math.max(...points.map((p) => p.v));
  const range = max - min;
  const width = 320;
  const height = 90;
  const pad = 6;
  const coords = points.map((p) => {
    const x = pad + (p.i / Math.max(1, values.length - 1)) * (width - 2 * pad);
    const y = range ? height - pad - ((p.v - min) / range) * (height - 2 * pad) : height / 2;
    return { x, y, ...p };
  });
  const current = coords[cursor ?? coords.length - 1] ?? coords[coords.length - 1];
  const line = coords.map(p => `${p.x},${p.y}`).join(" ");
  return (
    <section className="panel">
      <h2>{title}</h2>
      <div className="flex items-baseline justify-between">
        <strong className="figure">{current.v}{unit}</strong>
        <time className="caption">{dates[current.i]}</time>
      </div>
      <div className="relative mt-4">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full" aria-hidden="true">
          <defs><linearGradient id={id} x2="0" y2="1">
            <stop stopColor={color} stopOpacity=".2" /><stop offset="1" stopColor={color} stopOpacity=".01" />
          </linearGradient></defs>
          {[6,45,84].map(y => <path key={y} d={`M6 ${y}H314`} stroke="#dce6df" strokeDasharray="3 3" />)}
          <polygon points={`${coords[0].x},90 ${line} ${coords[coords.length-1].x},90`} fill={`url(#${id})`} />
          <polyline points={line} stroke={color} strokeWidth="2.5" strokeLinejoin="round" fill="none" />
          <circle cx={current.x} cy={current.y} r="5" fill={color} stroke="white" strokeWidth="2" />
        </svg>
        <input type="range" aria-label={`Explore ${title}`} min="0" max={coords.length-1}
          value={cursor ?? coords.length-1} aria-valuetext={`${dates[current.i]}: ${current.v}${unit}`}
          className="absolute inset-0 opacity-0 w-full h-full cursor-ew-resize"
          onChange={e => setCursor(Number(e.target.value))} />
      </div>
      <p className="caption flex justify-between mt-3"><span>Low {min}{unit}</span><span>High {max}{unit}</span></p>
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
  const dates = days.map(d => d.date);
  return (
    <main className="frame space-y-5">
        <Link href="/owner/dashboard" className="back-link">← Morning digest</Link>
        <h1>{data.shed.name}</h1>
        <section className="panel">
          <div className="flex flex-wrap items-center gap-3">
            <span className="status" data-tone={days.length ? data.status : "UNKNOWN"}>
              {days.length ? data.status : "Awaiting entry"}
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
            <p className="mt-3 text-sm muted">{days.length ? "No warnings for the latest submitted day." : "Trends will appear after two entries."}</p>
          )}
        </section>

        <div className="flex gap-2 items-center">
          <h2 className="mr-auto">Trends</h2>
          <div className="segments">
            {[7, 30].map(n => (
              <button key={n} onClick={() => setPeriod(n)} aria-pressed={period === n}>{n} days</button>
            ))}
          </div>
        </div>
        {days.length > 1 && <p className="caption">Drag across a chart to inspect a submitted day.</p>}
        <div key={period} className="grid lg:grid-cols-3 gap-4">
          <TrendChart dates={dates} title="Egg production" unit="%" color="#237352" values={days.map((d) => d.productionPct)} />
          <TrendChart dates={dates} title="Mortality (birds/day)" unit="" color="#98603c" values={days.map((d) => d.mortality)} />
          <TrendChart dates={dates} title="Feed per bird" unit=" g" color="#51747d" values={days.map((d) => d.feedPerBirdG)} />
        </div>

        <section className="panel">
          <h2>Bird ledger</h2>
          <p className="caption mt-1">{data.ledger.length ? `Last ${data.ledger.length} entries` : "No submitted entries yet."}</p>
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
    </main>
  );
}
