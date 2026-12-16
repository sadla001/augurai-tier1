// src/lib/calculations.ts
import { ALERTS } from "./alert-config";

export function roundInr(n: number): number {
  return Math.round(n * 100) / 100;
}
export function roundKg(n: number): number {
  return Math.round(n * 1000) / 1000;
}

// Keep the agreed total authoritative when it is not divisible into whole paise.
export function salePrice(eggs: number, mode: "rate" | "total", input: number) {
  if (!Number.isInteger(eggs) || eggs <= 0 || !Number.isFinite(input) || input <= 0) return null;
  const amount = roundInr(input);
  if (amount <= 0) return null;
  return mode === "rate"
    ? { ratePerEggInr: amount, totalAmountInr: roundInr(amount * eggs) }
    : { ratePerEggInr: Math.round(amount * 1e6 / eggs) / 1e6, totalAmountInr: amount };
}

export function productionPct(eggs: number, closingBirds: number): number | null {
  if (closingBirds <= 0) return null;
  return roundInr((eggs / closingBirds) * 100);
}

export function mortalityPct(mortality: number, openingBirds: number): number | null {
  if (openingBirds <= 0) return null;
  return roundInr((mortality / openingBirds) * 100);
}

export function feedPerBirdG(feedUsedKg: number, closingBirds: number): number | null {
  if (closingBirds <= 0) return null;
  return roundKg((feedUsedKg * 1000) / closingBirds);
}

export function feedPerEggG(feedUsedKg: number, eggsCollected: number): number | null {
  if (eggsCollected <= 0) return null;
  return roundKg((feedUsedKg * 1000) / eggsCollected);
}

export function baseline(values: number[]): number | null {
  const recent = values.slice(-ALERTS.historyDays);
  if (recent.length < ALERTS.minHistory) return null;
  const sum = recent.reduce((a, b) => a + b, 0);
  // Keep precision for comparisons, especially small water-per-bird values.
  return sum / recent.length;
}

export function variancePct(today: number, baselineVal: number | null): number | null {
  if (baselineVal === null || baselineVal === 0) return null;
  return roundInr(((today - baselineVal) / baselineVal) * 100);
}
