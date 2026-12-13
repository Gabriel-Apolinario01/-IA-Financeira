"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Theme = "system" | "light" | "dark";

function usePreferences() {
  const [theme, setTheme] = useState<Theme>("system");
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("finpilot.theme");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore local preferences after hydration.
      if (saved === "light" || saved === "dark") setTheme(saved);
      setCompact(localStorage.getItem("finpilot.compact") === "true");
    } catch { /* Preferences are optional in private browsing. */ }
  }, []);
  function save(key: string, value: string) {
    try { localStorage.setItem("finpilot." + key, value); } catch { /* Keep in-memory state. */ }
  }
  return {
    theme, compact,
    choose(next: Theme) { setTheme(next); save("theme", next); },
    toggle() { setCompact(!compact); save("compact", String(!compact)); },
  };
}

const Appearance = createContext<ReturnType<typeof usePreferences> | null>(null);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const preferences = usePreferences();
  return <Appearance.Provider value={preferences}>
    <div className="fp-root" data-theme={preferences.theme}>{children}</div>
  </Appearance.Provider>;
}

export function useAppearance() {
  const appearance = useContext(Appearance);
  if (!appearance) throw Error("AppearanceProvider ausente");
  return appearance;
}
