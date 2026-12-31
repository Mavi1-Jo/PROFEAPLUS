"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

/** PROFEA-952: la opción de tema con texto en el menú; las clases `dark:` evitan diferencias al hidratar. */
export function ThemeMenuItem({ className = "" }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "light" ? "dark" : "light")}
      className={`flex w-full items-center gap-2.5 px-3 rounded-md text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-all cursor-pointer ${className}`}
    >
      <Sun className="hidden dark:block w-3.5 h-3.5 shrink-0" />
      <Moon className="dark:hidden w-3.5 h-3.5 shrink-0" />
      <span className="hidden dark:inline">Modo claro</span>
      <span className="dark:hidden">Modo oscuro</span>
    </button>
  );
}
