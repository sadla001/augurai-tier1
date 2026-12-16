"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Warehouse, Bell, ChartNoAxesCombined, ChevronDown, CircleUserRound, Ellipsis, House, LogOut, Settings2, Wallet, Wheat, X } from "lucide-react";
import { Brand } from "@/components/brand";
import { InstallButton } from "@/components/install";

const pages = [
  { path: "dashboard", label: "Home", icon: House },
  { path: "sheds", label: "Sheds", icon: Warehouse },
  { path: "feed", label: "Feed", icon: Wheat },
  { path: "sales", label: "Sales", icon: Wallet },
  { path: "reports", label: "Reports", icon: ChartNoAxesCombined },
  { path: "alerts", label: "Alerts", icon: Bell },
  { path: "setup", label: "Setup", icon: Settings2 },
];

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const active = pathname.startsWith("/owner/shed/") ? "sheds" : pathname.split("/")[2];
  const menu = useRef<HTMLDialogElement>(null);
  useEffect(() => { menu.current?.close(); }, [pathname]);

  const item = ({ path, label, icon: Icon }: typeof pages[number]) => (
    <Link key={path} href={`/owner/${path}`} aria-current={active === path ? "page" : undefined}
      onClick={() => menu.current?.close()}>
      <Icon size={19} /> {label}
    </Link>
  );
  return (
    <div className="workspace">
      <header className="topbar">
        <div className="bar-inner">
          <Link href="/owner/dashboard"><Brand /></Link>
          <nav aria-label="Owner" className="desktop-nav">{pages.slice(0, 5).map(item)}</nav>
          <div className="flex items-center gap-2">
            <Link href="/owner/alerts" className="round-link" aria-label="Alerts" aria-current={active === "alerts" ? "page" : undefined}><Bell size={20} /></Link>
            <button className="account" onClick={() => menu.current?.showModal()} aria-label="Owner menu" aria-haspopup="dialog">
              <CircleUserRound size={21} /> <span>Owner</span> <ChevronDown size={15} />
            </button>
          </div>
        </div>
      </header>
      {children}
      <nav aria-label="Mobile navigation" className="phone-nav">
        {pages.slice(0, 4).map(item)}
        <button onClick={() => menu.current?.showModal()} aria-haspopup="dialog"
          aria-current={pages.slice(4).some(p => p.path === active) ? "page" : undefined}>
          <Ellipsis size={20} /> More
        </button>
      </nav>
      <dialog ref={menu} aria-label="Owner menu" className="owner-menu"
        onClick={e => { if (e.target === e.currentTarget) menu.current?.close(); }}>
        <div className="p-4">
          <div className="flex items-center justify-between pl-3 mb-2">
            <h2 className="font-semibold">Owner menu</h2>
            <button className="round-link" aria-label="Close menu" onClick={() => menu.current?.close()}><X size={19} /></button>
          </div>
          <nav>{pages.slice(4).map(item)}</nav>
          <InstallButton />
          <form action="/api/auth/logout" method="post" className="border-t mt-3 pt-2">
            <button><LogOut size={19} /> Sign out</button>
          </form>
        </div>
      </dialog>
    </div>
  );
}
