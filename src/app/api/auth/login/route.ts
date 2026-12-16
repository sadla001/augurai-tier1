// src/app/api/auth/login/route.ts
import { NextRequest, NextResponse } from "next/server";
import { findActiveUserByPhone, verifyPassword, createSessionCookie, SESSION_COOKIE_NAME } from "@/lib/auth";
import { SESSION_TTL_SECONDS } from "@/lib/session";

export async function POST(req: NextRequest) {
  try {
    const { phone, password } = await req.json();
    if (!phone || !password) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    const user = await findActiveUserByPhone(phone);
    if (!user || !user.active) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    if (user.role !== "OWNER" && user.role !== "SUPERVISOR") {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }
    const cookieValue = await createSessionCookie({ id: user.id, role: user.role });
    const res = NextResponse.json({ role: user.role });
    const options = {
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    };
    res.cookies.set(SESSION_COOKIE_NAME, cookieValue, { ...options, httpOnly: true });
    // A per-login label for local storage, never an authentication credential.
    const supervisor = user.role === "SUPERVISOR";
    res.cookies.set("augurai_workday", supervisor ? crypto.randomUUID() : "", {
      ...options, maxAge: supervisor ? SESSION_TTL_SECONDS : 0,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }
}
