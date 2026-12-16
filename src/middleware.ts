// src/middleware.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { parseSessionCookie, SESSION_COOKIE_NAME } from "@/lib/session";

const OWNER_PATHS = ["/owner"];
const SUPERVISOR_PATHS = ["/supervisor"];

function matches(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Allow public paths
  if (pathname === "/login" || pathname.startsWith("/api/auth")) {
    return NextResponse.next();
  }

  const cookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await parseSessionCookie(cookie);

  if (!session) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirect", pathname);
    return NextResponse.redirect(url);
  }

  // Role enforcement
  if (matches(pathname, OWNER_PATHS) && session.role !== "OWNER") {
    return new NextResponse("Forbidden", { status: 403 });
  }
  if (matches(pathname, SUPERVISOR_PATHS) && session.role !== "SUPERVISOR") {
    const url = req.nextUrl.clone();
    url.pathname = "/owner/dashboard";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/owner/:path*", "/supervisor/:path*"],
};
