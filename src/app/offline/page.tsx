"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { Brand } from "@/components/brand";
import { OfflineLaunch } from "@/components/offline-launch";
import { savedWorkday } from "@/lib/workday";
import SupervisorLayout from "../supervisor/layout";
import SupervisorDashboard from "../supervisor/dashboard/page";
import EntryPage from "../supervisor/entry/[shedId]/page";

// Public static shell only. Never put a session, report or authenticated
// server-rendered page in the service worker's cache.
export default function OfflinePage() {
  const [launch, setLaunch] = useState<{ date: string; shedId?: string } | null>();
  useEffect(() => {
    const { pathname, searchParams } = new URL(window.location.href);
    const shedId = pathname.match(/^\/supervisor\/entry\/([^/]+)$/)?.[1];
    const day = savedWorkday();
    const date = searchParams.get("date") || day?.date;
    if (day && date === day.date &&
        (pathname === "/" || pathname === "/supervisor/dashboard" || day.sheds.some(s => s.id === shedId))) {
      setLaunch({ date, shedId });
      return;
    }
    setLaunch(null);
    const retry = () => window.location.replace("/");
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  if (launch === undefined) return <main className="grid min-h-svh place-items-center"><Brand /></main>;
  if (launch) return (
    <OfflineLaunch.Provider value={launch}>
      <SupervisorLayout>{launch.shedId ? <EntryPage /> : <SupervisorDashboard />}</SupervisorLayout>
    </OfflineLaunch.Provider>
  );
  return (
    <main className="grid min-h-svh place-items-center px-6">
      <section className="max-w-sm text-center space-y-5">
        <Brand />
        <WifiOff className="mx-auto muted" size={32} />
        <h1 className="page-title">You’re offline</h1>
        <p className="muted">This page needs a connection. Only the last workday opened by a signed-in supervisor is available offline.</p>
        <a className="primary" href="/">Open AUGURAI</a>
      </section>
    </main>
  );
}
