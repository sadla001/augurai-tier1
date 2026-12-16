import type { DailyReport } from "@prisma/client";
import { ALERTS as rules } from "./alert-config";
import { baseline, feedPerBirdG, productionPct, variancePct } from "./calculations";

export type ShedStatus = "OPTIMAL" | "WARNING" | "CRITICAL";

export interface Signal {
  type: string;
  severity: "CRITICAL" | "WARNING" | "INFO";
  message: string;
}

type Day = Pick<DailyReport, "date" | "mortality" | "openingBirds" | "closingBirds" |
  "eggsCollected" | "feedUsedKg" | "waterLitres">;

// Newest submitted/locked report first. The extra prior day is needed for
// yesterday's independent leakage check. Never substitute zero for missing water.
export const HISTORY_COUNT = rules.historyDays + 2;

function changes([day, ...older]: Day[]) {
  const history = older.slice(0, rules.historyDays);
  function mean(metric: (r: Day) => number | null) {
    return baseline(history.map(metric).filter((v): v is number => v !== null));
  }
  function change(metric: (r: Day) => number | null) {
    const value = metric(day);
    return value === null ? null : variancePct(value, mean(metric));
  }
  const mortality = mean(r => r.mortality);
  const rise = variancePct(day.mortality, mortality);
  const usage = change(r => r.feedUsedKg);
  return {
    mortality,
    mortalityChange: rise,
    rising: rise !== null && rise >= rules.mortalityRisePct,
    steady: usage !== null && Math.abs(usage) <= rules.unchangedFeedPct,
    production: change(r => productionPct(r.eggsCollected, r.closingBirds)),
    feed: change(r => feedPerBirdG(r.feedUsedKg, r.closingBirds)),
    water: change(r => r.waterLitres === null || !r.closingBirds ? null : r.waterLitres / r.closingBirds),
    waterTotal: change(r => r.waterLitres),
  };
}

export function shedSignals(rows: Day[], c = rows.length ? changes(rows) : null): Signal[] {
  const [day, previous] = rows;
  if (!day || !c) return [];
  const result: Signal[] = [];
  const highRate = day.openingBirds > 0 && day.mortality * 100 > rules.mortalityPct * day.openingBirds;
  if (highRate || (c.mortality !== null && day.mortality > 0 && day.mortality >= rules.mortalityMultiple * c.mortality)) {
    result.push({ type: "MORTALITY_SPIKE", severity: "CRITICAL",
      message: `Mortality spike: ${day.mortality} of ${day.openingBirds} birds — check birds today.` });
  }
  if (c.rising && Math.min(c.feed ?? 0, c.waterTotal ?? 0) <= -rules.intakePatternDropPct) {
    result.push({ type: "EARLY_WARNING", severity: "CRITICAL",
      message: "mortality rising while feed/water intake falls — check birds today, consider calling the vet." });
  }
  if (c.production !== null && c.production <= -rules.productionDropPct) {
    result.push({ type: "PRODUCTION_DROP", severity: "WARNING",
      message: `Egg production down ${-c.production}% vs baseline.` });
  }
  const drops = [c.feed !== null && c.feed <= -rules.intakeDropPct && `Feed per bird down ${-c.feed}%`,
    c.water !== null && c.water <= -rules.intakeDropPct && `Water per bird down ${-c.water}%`].filter(Boolean);
  if (drops.length) result.push({ type: "INTAKE_DROP", severity: "WARNING", message: `${drops.join("; ")} vs baseline.` });
  if (previous && +day.date - +previous.date === 86400000 && c.rising && c.steady) {
    const prior = changes(rows.slice(1));
    if (prior.rising && prior.steady) result.push({ type: "POSSIBLE_LEAKAGE", severity: "WARNING",
      message: "Mortality up but feed usage unchanged for two days — check for leakage or a data error." });
  }
  return result;
}

export function shedStatus(rows: Day[]) {
  const c = rows.length ? changes(rows) : null;
  const signals = shedSignals(rows, c);
  const status: ShedStatus = signals.some(s => s.severity === "CRITICAL") ? "CRITICAL" : signals.length ? "WARNING" : "OPTIMAL";
  return {
    status,
    variance: c && {
      productionPct: c.production, mortality: c.mortalityChange,
      feedPerBirdG: c.feed, waterLitres: c.waterTotal,
    },
    reasons: signals.map(s => s.message),
  };
}

export function feedStatus(stockKg: number, avgDailyUsageKg: number) {
  const currentStockKg = Math.max(0, stockKg);
  const days = avgDailyUsageKg > 0 ? currentStockKg / avgDailyUsageKg : null;
  const status = days === null ? "UNKNOWN" : days < rules.criticalFeedDays ? "CRITICAL"
    : days < rules.warningFeedDays ? "WARNING" : "OK";
  // Do not round 6.99 up to a misleading "7 days" next to a critical badge.
  return { currentStockKg, daysRemaining: days === null ? null : Math.floor(days * 10) / 10, status } as const;
}
