"use client";

import { useContext, useEffect, useState } from "react";
import { LogOut, Wifi, WifiOff } from "lucide-react";
import { Brand } from "@/components/brand";
import { Connection, OfflineLaunch } from "@/components/offline-launch";
import { forgetWorkday } from "@/lib/workday";

export default function SupervisorLayout({ children }: { children: React.ReactNode }) {
  const launch = useContext(OfflineLaunch);
  const [offline, setOffline] = useState(!!launch);
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt(value => value + 1);
  useEffect(() => {
    const disconnect = () => setOffline(true);
    if (!navigator.onLine) disconnect();
    window.addEventListener("online", retry);
    window.addEventListener("offline", disconnect);
    return () => {
      window.removeEventListener("online", retry);
      window.removeEventListener("offline", disconnect);
    };
  }, []);
  // Wi-Fi without internet can keep navigator.onLine true throughout an
  // outage. Let only a successful request restore online controls.
  useEffect(() => {
    if (!offline) return;
    const timer = window.setInterval(() => {
      if (navigator.onLine && !document.hidden) retry();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [offline]);
  return (
    <div className="supervisor">
      <header className="topbar">
        <div className="bar-inner">
          <a href="/supervisor/dashboard"><Brand /></a>
          <span role="status" className="ml-auto flex gap-1.5 items-center text-xs muted">
            {offline ? <><WifiOff size={16} /> Offline</> : <><Wifi size={16} /> Online</>}
          </span>
          <form action="/api/auth/logout" method="post" onSubmit={forgetWorkday}>
            <button className="round-link" aria-label="Sign out" title="Sign out" disabled={offline}><LogOut size={19} /></button>
          </form>
        </div>
      </header>
      {offline && <p className="bg-[#fff1d5] text-[#714b14] px-4 py-2 text-sm text-center">
        Saved drafts sync when you reconnect with AUGURAI open.
      </p>}
      <Connection.Provider value={{ offline, setOffline, attempt }}>{children}</Connection.Provider>
    </div>
  );
}
