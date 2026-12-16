export const draftPrefix = (userId: string) => `augurai-draft-${userId}:`;
export const draftKey = (userId: string, shedId: string, date: string) => `${draftPrefix(userId)}${shedId}-${date}`;

export function pendingDrafts(userId: string) {
  return Object.keys(localStorage).filter(key => key.startsWith(draftPrefix(userId)));
}

// Reconnect can happen while navigating from the entry form to the shed list.
// Share the upload and never delete a newer edit saved while it was in flight.
type SyncResult = "synced" | "pending" | "locked" | "missing";
const uploads = new Map<string, Promise<SyncResult>>();

export function syncDraft(key: string): Promise<SyncResult> {
  const running = uploads.get(key);
  if (running) return running;
  const upload = sendDraft(key).finally(() => uploads.delete(key));
  uploads.set(key, upload);
  return upload;
}

async function sendDraft(key: string): Promise<SyncResult> {
  const snapshot = localStorage.getItem(key);
  if (!snapshot) return "missing";
  if (!navigator.onLine) return "pending";
  let res: Response;
  try {
    res = await fetch("/api/supervisor/entry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...JSON.parse(snapshot), submit: false }),
    });
  } catch {
    return "pending";
  }
  if (!res.ok && res.status !== 409) {
    throw new Error((await res.json()).error || "Could not sync the draft.");
  }
  if (localStorage.getItem(key) !== snapshot) return "pending";
  localStorage.removeItem(key);
  return res.ok ? "synced" : "locked";
}
