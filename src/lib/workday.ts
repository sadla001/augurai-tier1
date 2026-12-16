export type EntryShed = {
  id: string;
  name: string;
  openingBirds: number;
  report: {
    status: "DRAFT" | "SUBMITTED" | "LOCKED";
    mortality: number;
    eggsCollected: number;
    eggsDamaged: number;
    feedUsedKg: number;
    waterLitres: number | null;
    note: string | null;
    closingBirds: number;
  } | null;
};

type Workday = { supervisorId: string; date: string; sheds: EntryShed[] };
const key = "augurai-workday-v1";

// Only the most recently opened supervisor day is available offline. Unlike
// queued drafts, this snapshot is disposable and must not survive a new login.
function label() {
  return document.cookie.match(/(?:^|; *)augurai_workday=([^;]+)/)?.[1];
}

export function forgetWorkday() {
  try { localStorage.removeItem(key); } catch { /* Storage disabled. */ }
}

export function savedWorkday(): Workday | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (saved?.label && saved.label === label()) return saved.day;
  } catch { /* Ignore unavailable or invalid local storage. */ }
  forgetWorkday();
  return null;
}

function remember(day: Workday, session: string) {
  try {
    localStorage.setItem(key, JSON.stringify({ label: session, day }));
  } catch {
    forgetWorkday();
  }
}

export function updateSavedReport(entry: { supervisorId: string; date: string; shedId: string }, report: EntryShed["report"]) {
  const day = savedWorkday();
  const session = label();
  if (!session || !day || day.supervisorId !== entry.supervisorId || day.date !== entry.date) return;
  const shed = day.sheds.find(s => s.id === entry.shedId);
  if (!shed) return;
  if (!report) return forgetWorkday(); // Conflict: refresh the authoritative entry online.
  shed.report = report;
  remember(day, session);
}

export async function loadWorkday(date: string, signal: AbortSignal) {
  const session = label();
  let response: Response;
  try {
    response = await fetch(`/api/supervisor/entry?date=${encodeURIComponent(date)}`, { signal, cache: "no-store" });
  } catch (error) {
    if (signal.aborted) throw error;
    const saved = savedWorkday();
    if (saved?.date === date) return { ...saved, offline: true };
    throw new Error(saved ? `Only ${saved.date} is saved on this phone. Reconnect to open another day.`
      : "Connect to load the shed list for this day.");
  }
  if (response.status === 401 || response.status === 403) {
    forgetWorkday();
    window.location.replace("/login");
    throw new Error("Sign in again to continue.");
  }
  if (!response.ok) throw new Error("Failed to load sheds.");
  const day: Workday = await response.json();
  signal.throwIfAborted();
  if (session && session === label()) remember(day, session);
  return { ...day, offline: false };
}
