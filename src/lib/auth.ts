// src/lib/auth.ts
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import {
  SESSION_COOKIE_NAME,
  parseSessionCookie,
  type SessionPayload,
} from "@/lib/session";

export { SESSION_COOKIE_NAME, createSessionCookie, parseSessionCookie } from "@/lib/session";
export type { SessionPayload } from "@/lib/session";

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return parseSessionCookie(cookie);
}

export async function requireRole(allowedRole: "OWNER" | "SUPERVISOR"): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    const err = new Error("UNAUTHENTICATED") as Error & { code: string };
    err.code = "UNAUTHENTICATED";
    throw err;
  }
  if (session.role !== allowedRole) {
    const err = new Error("FORBIDDEN") as Error & { code: string };
    err.code = "FORBIDDEN";
    throw err;
  }
  return session;
}

// ---------- Password ----------
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

// ---------- User lookup ----------
export async function findActiveUserByPhone(phone: string) {
  return prisma.user.findUnique({
    where: { phone },
    select: { id: true, name: true, phone: true, passwordHash: true, role: true, active: true },
  });
}
