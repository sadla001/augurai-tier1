// src/lib/dates.ts
const IST_OFFSET = 5.5 * 60 * 60 * 1000;

function toISTMidnight(d: Date): Date {
  const ist = new Date(d.getTime() + IST_OFFSET);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - IST_OFFSET);
}

export function todayIST(): Date {
  return toISTMidnight(new Date());
}

export function yesterdayIST(): Date {
  const t = todayIST();
  t.setUTCDate(t.getUTCDate() - 1);
  return t;
}

export function parseDateIST(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo || dt.getUTCDate() !== d) return null;
  return new Date(dt.getTime() - IST_OFFSET);
}

export function formatDateIST(d: Date): string {
  const ist = new Date(d.getTime() + IST_OFFSET);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
