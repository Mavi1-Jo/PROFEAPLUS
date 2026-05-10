import { AlertTriangle } from "lucide-react";

interface ContentLimitNoticeProps {
  className?: string;
}

export function ContentLimitNotice({ className }: ContentLimitNoticeProps) {
  return (
    <div
      className={`flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/40 dark:bg-amber-950/30 dark:text-amber-300 ${className ?? ""}`}
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <div>
        <span className="font-medium">Contenido acortado automáticamente.</span>{" "}
        La IA generó un texto más extenso de lo recomendado. Se guardó una versión acotada para mantener buen rendimiento. Revísala antes de aprobarla o usarla.
      </div>
    </div>
  );
}
