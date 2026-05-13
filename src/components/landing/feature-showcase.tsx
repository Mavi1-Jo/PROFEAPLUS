"use client";

import { useState } from "react";
import { FileText, CheckSquare, MessageSquare, BrainCircuit, Palette } from "lucide-react";

const FEATURES = [
  {
    id: "informes",
    icon: FileText,
    label: "Informes",
    color: "indigo",
    title: "Informes de notas en segundos",
    description:
      "La IA cruza las notas del libro de clases, el historial del alumno y tu perfil de estilo para generar un informe completo, empático y profesional. Multi-agente: un agente redacta, otro revisa, otro refina.",
    preview: [
      "📋 Seleccionas curso y alumno",
      "🤖 El sistema multiagente se activa",
      "📝 Borrador generado en ~15 segundos",
      "👀 Tú revisas y apruebas",
      "✅ Listo para entregar o exportar a PDF",
    ],
  },
  {
    id: "rubricas",
    icon: CheckSquare,
    label: "Rúbricas",
    color: "emerald",
    title: "Evaluación objetiva y detallada",
    description:
      "Pega el texto del alumno (o sube una foto del trabajo) y la IA lo evalúa con tu rúbrica personalizada. Te entrega nota sugerida, fortalezas, áreas de mejora y un feedback listo para compartir con el apoderado.",
    preview: [
      "📎 Subes el trabajo del alumno (texto o imagen)",
      "📊 Seleccionas tu rúbrica o la IA crea una",
      "🎯 Nota sugerida con justificación detallada",
      "💬 Feedback personalizado al alumno",
      "✍️ Tú corriges antes de guardar",
    ],
  },
  {
    id: "comunicaciones",
    icon: MessageSquare,
    label: "Comunicaciones",
    color: "violet",
    title: "Avisos y felicitaciones al instante",
    description:
      "¿Necesitas avisar un atraso? ¿Felicitar a un alumno? ¿Citar a reunión? Elige el motivo y el tono, y la IA genera un mensaje profesional con asunto, cuerpo y llamado a la acción listos para copiar.",
    preview: [
      "📢 Eliges: felicitación, atraso, reunión, etc.",
      "🎨 Seleccionas tono: cercano, formal, neutral",
      "✉️ Se genera asunto + cuerpo + cierre",
      "📋 Copias y pegas directo al correo",
      "📨 El apoderado recibe un mensaje humano",
    ],
  },
  {
    id: "memoria",
    icon: BrainCircuit,
    label: "Memoria",
    color: "amber",
    title: "La IA recuerda a cada alumno",
    description:
      "Profe A+ acumula todo lo que has hecho con cada alumno: informes, evaluaciones, comunicaciones. Luego sintetiza su evolución, detecta patrones y te sugiere un plan de acción pedagógico.",
    preview: [
      "🗂️ Historial completo del alumno centralizado",
      "📈 Evolución detectada automáticamente",
      "💪 Fortalezas basadas en evidencia real",
      "🎯 Plan de acción sugerido para el semestre",
      "🔄 Se actualiza con cada interacción nueva",
    ],
  },
  {
    id: "estilo",
    icon: Palette,
    label: "Tu Estilo",
    color: "rose",
    title: "La IA que escribe como tú",
    description:
      "Pega un texto que hayas escrito (un informe antiguo, un mail a apoderados) y Profe A+ analiza tu nivel de formalidad, tus frases favoritas y tu tono. Desde ese momento, todo lo que genera suena a ti.",
    preview: [
      "📝 Pegas un ejemplo de cómo escribes",
      "🔍 La IA detecta tu tono y muletillas",
      "🎭 Se crea tu Perfil de Estilo único",
      "✨ Todos los textos generados suenan a ti",
      "🔒 Tu perfil queda guardado para siempre",
    ],
  },
];

const COLOR_MAP: Record<string, { bg: string; text: string; border: string; activeBg: string }> = {
  indigo: {
    bg: "bg-indigo-50 dark:bg-indigo-950/30",
    text: "text-indigo-600 dark:text-indigo-400",
    border: "border-indigo-200 dark:border-indigo-800",
    activeBg: "bg-indigo-600 dark:bg-indigo-500",
  },
  emerald: {
    bg: "bg-emerald-50 dark:bg-emerald-950/30",
    text: "text-emerald-600 dark:text-emerald-400",
    border: "border-emerald-200 dark:border-emerald-800",
    activeBg: "bg-emerald-600 dark:bg-emerald-500",
  },
  violet: {
    bg: "bg-violet-50 dark:bg-violet-950/30",
    text: "text-violet-600 dark:text-violet-400",
    border: "border-violet-200 dark:border-violet-800",
    activeBg: "bg-violet-600 dark:bg-violet-500",
  },
  amber: {
    bg: "bg-amber-50 dark:bg-amber-950/30",
    text: "text-amber-600 dark:text-amber-400",
    border: "border-amber-200 dark:border-amber-800",
    activeBg: "bg-amber-600 dark:bg-amber-500",
  },
  rose: {
    bg: "bg-rose-50 dark:bg-rose-950/30",
    text: "text-rose-600 dark:text-rose-400",
    border: "border-rose-200 dark:border-rose-800",
    activeBg: "bg-rose-600 dark:bg-rose-500",
  },
};

export function FeatureShowcase() {
  const [active, setActive] = useState(0);

  const feature = FEATURES[active];
  const colors = COLOR_MAP[feature.color];

  return (
    <div className="grid md:grid-cols-[220px_1fr] gap-6">
      {/* Tabs */}
      <div className="flex md:flex-col gap-2 overflow-x-auto md:overflow-visible pb-2 md:pb-0">
        {FEATURES.map((f, i) => {
          const isActive = i === active;
          const Icon = f.icon;
          return (
            <button
              key={f.id}
              onClick={() => setActive(i)}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap ${
                isActive
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-lg"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div
        key={feature.id}
        className={`rounded-2xl border ${colors.border} ${colors.bg} p-8 animate-in fade-in slide-in-from-right-4 duration-300`}
      >
        <h3 className={`text-2xl font-bold text-slate-900 dark:text-white mb-3`}>
          {feature.title}
        </h3>
        <p className="text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
          {feature.description}
        </p>
        <div className="space-y-2.5">
          {feature.preview.map((step, i) => (
            <div
              key={i}
              className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300"
            >
              <span className={`${colors.text} font-bold text-xs mt-0.5`}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>{step}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
