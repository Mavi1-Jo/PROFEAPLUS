"use client";

import { useState, useEffect, useRef } from "react";

const DEMO_LINES = [
  "Estimada familia López,",
  "",
  "Es un gusto comunicarme con ustedes para compartir los",
  "avances de Martina durante este segundo semestre.",
  "",
  "Martina ha demostrado una notable mejora en comprensión",
  "lectora, participando activamente en las discusiones de",
  "clase y mostrando una capacidad analítica que destaca",
  "entre sus compañeros.",
  "",
  "En matemáticas, si bien ha progresado en operaciones",
  "básicas, sugiero que reforcemos juntos la resolución",
  "de problemas con enunciados más extensos.",
  "",
  "Les invito a coordinar una reunión para conversar sobre",
  "cómo seguir apoyando su desarrollo. ¡Estoy muy orgullosa",
  "de lo lejos que ha llegado!",
  "",
  "Con cariño,",
  "Profesora Claudia Morales",
];

const AGENT_STEPS = [
  { label: "Analizando historial del alumno...", delay: 0 },
  { label: "Cargando perfil de estilo de la profesora...", delay: 800 },
  { label: "Agente Redactor: generando borrador...", delay: 1600 },
  { label: "Agente Revisor: verificando coherencia...", delay: 3500 },
  { label: "Agente Refinador: aplicando estilo personal...", delay: 5000 },
  { label: "✓ Informe finalizado", delay: 6500 },
];

export function TypewriterDemo() {
  const [visibleChars, setVisibleChars] = useState(0);
  const [activeSteps, setActiveSteps] = useState<number[]>([]);
  const [hasStarted, setHasStarted] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const fullText = DEMO_LINES.join("\n");

  // Intersection Observer to start animation when visible
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasStarted) {
          setHasStarted(true);
        }
      },
      { threshold: 0.3 }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, [hasStarted]);

  // Typewriter effect
  useEffect(() => {
    if (!hasStarted) return;

    const interval = setInterval(() => {
      setVisibleChars((prev) => {
        if (prev >= fullText.length) {
          clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, 25);

    return () => clearInterval(interval);
  }, [hasStarted, fullText.length]);

  // Agent step reveals
  useEffect(() => {
    if (!hasStarted) return;

    AGENT_STEPS.forEach((step, index) => {
      setTimeout(() => {
        setActiveSteps((prev) => [...prev, index]);
      }, step.delay);
    });
  }, [hasStarted]);

  const displayedText = fullText.slice(0, visibleChars);
  const isTyping = visibleChars < fullText.length && hasStarted;

  return (
    <div ref={containerRef} className="relative">
      {/* Label */}
      <div className="flex items-center gap-2 mb-4">
        <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-widest">
          Demo en vivo — así trabaja Profe A+
        </span>
      </div>

      <div className="grid md:grid-cols-[280px_1fr] gap-4 md:gap-6">
        {/* Left: Agent Progress */}
        <div className="bg-slate-900 dark:bg-slate-800 rounded-2xl p-5 border border-slate-800 dark:border-slate-700">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">
            Agentes IA
          </p>
          <div className="space-y-3">
            {AGENT_STEPS.map((step, i) => (
              <div
                key={i}
                className={`flex items-start gap-2 text-sm transition-all duration-500 ${
                  activeSteps.includes(i)
                    ? "opacity-100 translate-y-0"
                    : "opacity-0 translate-y-2"
                }`}
              >
                <span className={`mt-0.5 text-xs ${
                  i === AGENT_STEPS.length - 1
                    ? "text-green-400"
                    : "text-indigo-400"
                }`}>
                  {i === AGENT_STEPS.length - 1 ? "●" : "▸"}
                </span>
                <span className={`${
                  i === AGENT_STEPS.length - 1
                    ? "text-green-400 font-semibold"
                    : "text-slate-400"
                }`}>
                  {step.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Generated Text */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl shadow-slate-200/50 dark:shadow-black/30 overflow-hidden">
          {/* Fake window bar */}
          <div className="flex items-center gap-2 px-4 py-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800">
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-red-400/80" />
              <div className="w-3 h-3 rounded-full bg-amber-400/80" />
              <div className="w-3 h-3 rounded-full bg-green-400/80" />
            </div>
            <span className="text-xs text-slate-400 ml-2 font-medium">informe_martina_lopez.txt</span>
          </div>
          {/* Text content */}
          <div className="p-6 min-h-[320px] font-mono text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
            {displayedText}
            {isTyping && (
              <span className="inline-block w-[2px] h-[1em] bg-indigo-500 animate-pulse ml-[1px] align-text-bottom" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
