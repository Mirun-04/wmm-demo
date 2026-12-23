"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted ? resolvedTheme === "dark" : false;

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="surface-raised-sm soft-press flex h-11 w-11 shrink-0 items-center justify-center text-foreground md:h-9 md:w-9"
    >
      {mounted ? (
        isDark ? (
          <Sun className="h-4 w-4 text-accent-text" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4 text-accent-text" strokeWidth={1.75} aria-hidden="true" />
        )
      ) : (
        <span className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
