"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";

export type Theme = "dark" | "light";

const STORAGE_KEY = "spotaya-theme";
const DEFAULT_THEME: Theme = "dark";

const listeners = new Set<() => void>();
let currentTheme: Theme = DEFAULT_THEME;

function readStoredTheme(): Theme {
  if (typeof window === "undefined") return DEFAULT_THEME;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") {
      currentTheme = saved;
      return saved;
    }
  } catch {
    // ignore storage access issues
  }
  const domTheme = document.documentElement.dataset.theme;
  if (domTheme === "light" || domTheme === "dark") {
    currentTheme = domTheme;
    return domTheme;
  }
  return DEFAULT_THEME;
}

function applyThemeToDom(theme: Theme, animate = false) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (animate) {
    root.classList.add("theme-transitioning");
    window.setTimeout(() => {
      root.classList.remove("theme-transitioning");
    }, 320);
  }
  root.classList.toggle("dark", theme === "dark");
  root.dataset.theme = theme;
}

function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      const next = readStoredTheme();
      applyThemeToDom(next, true);
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getClientThemeSnapshot(): Theme {
  return readStoredTheme();
}

function getServerThemeSnapshot(): Theme {
  return DEFAULT_THEME;
}

const subscribeMounted = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

type ThemeContextValue = {
  theme: Theme;
  mounted: boolean;
  setTheme: (next: Theme) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribeTheme, getClientThemeSnapshot, getServerThemeSnapshot);
  const mounted = useSyncExternalStore(subscribeMounted, getClientMounted, getServerMounted);

  useEffect(() => {
    applyThemeToDom(theme, false);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    currentTheme = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    applyThemeToDom(next, true);
    for (const listener of listeners) listener();
  }, []);

  const toggleTheme = useCallback(() => {
    const active = readStoredTheme();
    setTheme(active === "dark" ? "light" : "dark");
  }, [setTheme]);

  return (
    <ThemeContext.Provider value={{ theme: mounted ? theme : DEFAULT_THEME, mounted, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      theme: currentTheme,
      mounted: false,
      setTheme: () => {},
      toggleTheme: () => {},
    };
  }
  return ctx;
}

/**
 * Blocking inline script to apply the saved theme before first paint (zero FOUC).
 * Defaults to "dark" to showcase the nocturnal trunk-spot + Glue Dots aesthetic,
 * while immediately respecting any user toggle stored in localStorage.
 */
export function ThemeInitScript() {
  const code = `(function(){try{var t=localStorage.getItem('${STORAGE_KEY}');var d=t==='light'?false:true;var r=document.documentElement;r.classList.toggle('dark',d);r.dataset.theme=d?'dark':'light';}catch(e){document.documentElement.classList.add('dark');document.documentElement.dataset.theme='dark';}})();`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}

export function ThemeToggle({
  lightLabel = "Switch to light mode",
  darkLabel = "Switch to dark mode",
  lightText = "Light",
  darkText = "Dark",
  compact = false,
  className = "",
}: {
  lightLabel?: string;
  darkLabel?: string;
  lightText?: string;
  darkText?: string;
  compact?: boolean;
  className?: string;
}) {
  const { theme, mounted, toggleTheme } = useTheme();
  const isDark = !mounted || theme === "dark";
  const label = isDark ? lightLabel : darkLabel;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`group relative inline-flex items-center justify-center gap-1.5 rounded-full border border-line bg-surface/90 text-ink hover:border-ochre/60 hover:text-ochre-dark transition-all duration-300 shadow-xs hover:shadow-md active:scale-95 ${
        compact ? "h-9 w-9" : "h-9 px-3"
      } ${className}`}
    >
      <span className="relative flex h-4 w-4 items-center justify-center">
        {/* Sun icon (shown when dark -> click to go light) */}
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`absolute transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDark
              ? "rotate-0 scale-100 opacity-100 text-ochre-bright"
              : "-rotate-90 scale-0 opacity-0"
          }`}
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>

        {/* Moon icon (shown when light -> click to go dark) */}
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`absolute transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDark
              ? "rotate-90 scale-0 opacity-0"
              : "rotate-0 scale-100 opacity-100 text-pine-text"
          }`}
        >
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
        </svg>
      </span>

      {!compact && (
        <span className="hidden lg:inline text-[11px] font-semibold tracking-wide">
          {isDark ? lightText : darkText}
        </span>
      )}
    </button>
  );
}
