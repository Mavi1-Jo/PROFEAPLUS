import { ShieldCheck, Info, AlertTriangle, AlertCircle } from "lucide-react";

export type SafeModeNoticeVariant = "green" | "yellow" | "red" | "neutral";

export interface SafeModeNoticeProps {
  variant?: SafeModeNoticeVariant;
  title?: string;
  description?: string;
  compact?: boolean;
  showTeacherReview?: boolean;
  className?: string;
}

export function SafeModeNotice({ 
  variant = "neutral", 
  title,
  description,
  compact = true,
  showTeacherReview = true,
  className = "" 
}: SafeModeNoticeProps) {
  let defaultTitle = "";
  let defaultDescription = "";
  let Icon = Info;
  let boxClasses = "";
  let iconColor = "";

  switch (variant) {
    case "green":
      defaultTitle = "IA como apoyo";
      defaultDescription = "Genera un borrador editable para ahorrar tiempo. La decisión final sigue siendo del docente.";
      Icon = ShieldCheck;
      boxClasses = "bg-green-50/50 border-green-200 text-green-900 dark:bg-green-950/30 dark:border-green-900/60 dark:text-green-100";
      iconColor = "text-green-600 dark:text-green-400";
      break;
    case "yellow":
      defaultTitle = "Modo seguro activado";
      defaultDescription = "Profe A+ protege datos personales antes de usar IA. El resultado será un borrador editable y requiere revisión docente.";
      Icon = AlertTriangle;
      boxClasses = "bg-yellow-50/50 border-yellow-200 text-yellow-900 dark:bg-yellow-950/30 dark:border-yellow-900/60 dark:text-yellow-100";
      iconColor = "text-yellow-600 dark:text-yellow-400";
      break;
    case "red":
      defaultTitle = "Contenido sensible detectado";
      defaultDescription = "No enviaremos estos datos a la IA. Reformula la solicitud usando solo necesidades pedagógicas observables.";
      Icon = AlertCircle;
      boxClasses = "bg-red-50/50 border-red-200 text-red-900 dark:bg-red-950/30 dark:border-red-900/60 dark:text-red-100";
      iconColor = "text-red-600 dark:text-red-400";
      break;
    case "neutral":
    default:
      defaultTitle = "Borrador con IA";
      defaultDescription = "La IA ayuda a preparar una propuesta, pero no reemplaza el criterio profesional docente.";
      Icon = Info;
      boxClasses = "bg-blue-50/50 border-blue-200 text-blue-900 dark:bg-blue-950/30 dark:border-blue-900/60 dark:text-blue-100";
      iconColor = "text-blue-600 dark:text-blue-400";
      break;
  }

  const displayTitle = title || defaultTitle;
  const displayDescription = description || defaultDescription;
  
  return (
    <div className={`${boxClasses} border rounded-lg p-3 ${className}`}>
      <div className="flex items-start gap-2">
        <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${iconColor}`} />
        <div className="flex flex-col gap-1">
          <h5 className="text-sm font-semibold">
            {displayTitle}
          </h5>
          {!compact && (
            <p className="text-xs opacity-90 leading-relaxed">
              {displayDescription}
            </p>
          )}
          {compact && displayDescription && (
            <p className="text-xs opacity-90 leading-relaxed">
              {displayDescription}
            </p>
          )}
          {showTeacherReview && variant !== "red" && (
            <div className="text-[11px] font-medium opacity-80 mt-1 flex items-center gap-1">
              • Revisión docente requerida
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
