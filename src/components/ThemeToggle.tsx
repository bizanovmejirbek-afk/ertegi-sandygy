"use client";

import { useTheme } from "@/lib/theme";

/** Round 44×44 day/night switch. */
export function ThemeToggle() {
  const [theme, set] = useTheme();
  const night = theme === "night";
  return (
    <button
      type="button"
      aria-pressed={night}
      aria-label={night ? "Күндізгі режимге ауыстыру" : "Түнгі режимге ауыстыру"}
      onClick={() => set(night ? "day" : "night")}
      className="grid size-11 cursor-pointer place-items-center rounded-full border-[1.5px] border-ink bg-transparent p-0 text-ink hover:bg-ink/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {night ? (
        <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" aria-hidden="true">
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
        </svg>
      )}
    </button>
  );
}
