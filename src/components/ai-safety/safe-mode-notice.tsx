import { ShieldCheck } from "lucide-react";

interface SafeModeNoticeProps {
  variant?: "compact" | "expanded";
  showTrafficLight?: boolean;
  className?: string;
}

export function SafeModeNotice({ variant = "compact", showTrafficLight = false, className = "" }: SafeModeNoticeProps) {
  return (
    <div className={`bg-blue-50/50 border border-blue-200 text-blue-900 rounded-lg p-4 ${className}`}>
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-blue-600" />
        <h5 className="text-sm font-semibold text-blue-800">
          Modo seguro activado
        </h5>
      </div>
      <div className="text-xs text-blue-700/90 mt-2 flex flex-col gap-2">
        <p>Profe A+ protege la identidad del estudiante antes de usar IA.</p>
        
        {variant === "expanded" && (
          <p>
            La IA recibe un alias seguro y contexto pedagógico mínimo. Evita escribir nombres, diagnósticos, RUT, datos familiares o información privada en el texto libre.
          </p>
        )}

        {showTrafficLight && (
          <div className="mt-2 space-y-1.5 bg-white/60 p-2.5 rounded-md border border-blue-100">
            <div className="flex items-start gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500 mt-1 shrink-0" />
              <span className="text-xs leading-tight"><strong>Verde:</strong> actividades, objetivos o dificultades pedagógicas generales.</span>
            </div>
            <div className="flex items-start gap-2">
              <div className="w-2 h-2 rounded-full bg-yellow-500 mt-1 shrink-0" />
              <span className="text-xs leading-tight"><strong>Amarillo:</strong> observaciones de aprendizaje sin datos sensibles.</span>
            </div>
            <div className="flex items-start gap-2">
              <div className="w-2 h-2 rounded-full bg-red-500 mt-1 shrink-0" />
              <span className="text-xs leading-tight"><strong>Rojo:</strong> nombres, RUT, diagnósticos, datos familiares, salud, sanciones o decisiones finales.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
