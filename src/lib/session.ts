// src/lib/session.ts
// Edge-safe session cookie signing (Web Crypto only — no Prisma, no bcrypt).
// Middleware imports this file; src/lib/auth.ts builds on it for server code.

const SESSION_SECRET = process.env.SESSION_SECRET ||
  (process.env.NODE_ENV === "development" ? "local-development-only" : "");
export const SESSION_COOKIE_NAME = "augurai_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  userId: string;
  role: "OWNER" | "SUPERVISOR";
  exp: number; // unix seconds
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(text: string): string {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(text.length / 4) * 4, "=");
  return atob(padded);
}

export function checkSessionSecret() {
  if (SESSION_SECRET.trim().length < 32 || SESSION_SECRET === "change-me-to-a-long-random-string") {
    throw new Error("Configure a private SESSION_SECRET before serving the app.");
  }
}

async function sign(data: string): Promise<string> {
  if (process.env.NODE_ENV === "production") checkSessionSecret();
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return base64UrlEncode(new Uint8Array(signature));
}

export async function createSessionCookie(user: {
  id: string;
  role: "OWNER" | "SUPERVISOR";
}): Promise<string> {
  const payload: SessionPayload = {
    userId: user.id,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const data = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await sign(data);
  return `${data}.${sig}`;
}

export async function parseSessionCookie(
  cookieValue: string | undefined
): Promise<SessionPayload | null> {
  if (!cookieValue) return null;
  const [data, sig] = cookieValue.split(".");
  if (!data || !sig) return null;
  if ((await sign(data)) !== sig) return null;
  try {
    const payload = JSON.parse(base64UrlDecode(data)) as SessionPayload;
    if (payload.role !== "OWNER" && payload.role !== "SUPERVISOR") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}
