// src/app/api/auth/login/route.ts
import { NextRequest, NextResponse } from "next/server";
import { findActiveUserByPhone, verifyPassword, createSessionCookie, SESSION_COOKIE_NAME } from "@/lib/auth";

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
    res.cookies.set(SESSION_COOKIE_NAME, cookieValue, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }
}
