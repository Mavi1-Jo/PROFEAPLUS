import Link from "next/link";
import { LogIn, ShieldAlert } from "lucide-react";

export function UnauthenticatedSessionNotice({
  isAuthenticated,
}: {
  isAuthenticated: boolean;
}) {
  if (isAuthenticated) return null;

  return (
    <div className="mb-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
        <div className="min-w-0">
          <span className="text-sm font-medium text-amber-800 dark:text-amber-200">
            Estás navegando sin sesión.
          </span>
          <span className="text-sm text-amber-700/80 dark:text-amber-300/70 ml-1 hidden sm:inline">
            Inicia sesión para guardar tus cursos, planificaciones y materiales.
          </span>
        </div>
      </div>
      <Link
        href="/login"
        className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-amber-950 text-amber-700 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900 transition-colors whitespace-nowrap"
      >
        <LogIn className="w-3.5 h-3.5" />
        Iniciar sesión
      </Link>
    </div>
  );
}
