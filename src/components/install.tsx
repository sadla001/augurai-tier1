"use client";

import { Download, X } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type InstallPrompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const Install = createContext<(() => void) | null>(null);

export function InstallProvider({ children }: { children: ReactNode }) {
  const guide = useRef<HTMLDialogElement>(null);
  const prompt = useRef<InstallPrompt | null>(null);
  const [platform, setPlatform] = useState<"ios" | "android" | "desktop" | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !window.isSecureContext || !("serviceWorker" in navigator)) return;
    // An offline launch already has a worker. Don't re-register an old shell.
    if (navigator.onLine) {
      navigator.serviceWorker.register(`/sw.js?v=${process.env.NEXT_PUBLIC_PWA_VERSION}`)
        .catch(() => console.warn("AUGURAI offline launch is unavailable."));
    }
    const standalone = window.matchMedia("(display-mode: standalone)");
    if (standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone) return;
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setPlatform(apple ? "ios" : /Android/.test(navigator.userAgent) ? "android" : "desktop");
    function available(event: Event) {
      event.preventDefault();
      prompt.current = event as InstallPrompt;
    }
    function installed() {
      setPlatform(null);
      guide.current?.close();
    }
    window.addEventListener("beforeinstallprompt", available);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", available);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  async function install() {
    const event = prompt.current;
    if (event) {
      prompt.current = null;
      try {
        await event.prompt();
        if ((await event.userChoice).outcome === "accepted") setPlatform(null);
        return;
      } catch { /* The browser can withdraw a previously offered prompt. */ }
    }
    guide.current?.showModal();
  }

  return (
    <Install.Provider value={platform ? install : null}>
      {children}
      <dialog className="owner-menu" ref={guide} aria-labelledby="install-heading">
        <div className="p-6">
          <div className="flex items-center gap-3">
            <span className="brand-mark" aria-hidden="true" />
            <h2 id="install-heading" className="font-semibold">Install AUGURAI</h2>
            <button className="round-link ml-auto" aria-label="Close instructions" onClick={() => guide.current?.close()}><X size={18} /></button>
          </div>
          <p className="my-4 text-sm leading-6">
            {platform === "ios" ? <>In Safari, tap <strong>Share</strong> and choose <strong>Add to Home Screen</strong>. Leave <strong>Open as Web App</strong> on if shown, then tap <strong>Add</strong>.</>
              : platform === "android" ? <>In Chrome, open the <strong>⋮</strong> menu. Choose <strong>Add to Home screen</strong>, then <strong>Install</strong>.</>
                : <>In Chrome or Edge, choose <strong>Install AUGURAI</strong> from the address bar or browser menu. In Safari on Mac, choose <strong>File → Add to Dock</strong>.</>}
          </p>
          <p className="muted text-sm">Open the new icon while online first. Supervisors can then save drafts offline for the last day they opened.</p>
        </div>
      </dialog>
    </Install.Provider>
  );
}

export function InstallButton() {
  const install = useContext(Install);
  if (!install) return null;
  return <button className="install-app" onClick={install}><Download size={17} /> Install app</button>;
}
