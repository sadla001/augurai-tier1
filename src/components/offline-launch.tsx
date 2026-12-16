"use client";

import { createContext } from "react";

// The static fallback has no Next route params. Supply the original navigation
// explicitly after hydration, including the saved date for a home-screen start.
export const OfflineLaunch = createContext<{ date: string; shedId?: string } | null>(null);

export const Connection = createContext({
  offline: false,
  setOffline: (_offline: boolean) => {},
  attempt: 0,
});
