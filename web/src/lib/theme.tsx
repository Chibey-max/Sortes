"use client";

import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Theme = "light" | "dark";
const KEY = "sortes:theme";
export const THEME_EVENT = "sortes:theme";
const Ctx = createContext<{ theme: Theme; setTheme: (t: Theme) => void }>({ theme: "light", setTheme: () => {} });

function applyTheme(t: Theme) {
  const el = document.documentElement;
  el.dataset.theme = t;
  el.style.colorScheme = t;
  try { localStorage.setItem(KEY, t); } catch {}
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Runs before hydration (see layout) so a dark-mode visitor never sees a white flash. */
export const THEME_BOOT = `try{var t=localStorage.getItem("${KEY}");if(t!=="dark"&&t!=="light"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}var e=document.documentElement;e.dataset.theme=t;e.style.colorScheme=t}catch(e){}`;

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Server and first client render are both "light" so hydration matches; the real theme lands in an effect.
  const [theme, set] = useState<Theme>("light");
  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    if (t === "dark" || t === "light") set(t);
  }, []);
  const setTheme = useCallback((t: Theme) => {
    applyTheme(t);
    // Palette is already on <html>; let the heavy page catch up without blocking the paint.
    startTransition(() => set(t));
  }, []);
  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
