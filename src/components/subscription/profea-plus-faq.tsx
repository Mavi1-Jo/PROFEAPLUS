"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const FAQS = [
  {
    question: "¿Cómo funciona el plan de Profe A+?",
    answer: "Profe A+ funciona con un acceso mensual simple para docentes. No necesitas elegir entre múltiples planes ni configurar paquetes adicionales para comenzar."
  },
  {
    question: "¿La IA reemplaza al docente?",
    answer: "No. La IA entrega borradores y sugerencias. El docente siempre revisa, adapta y valida cada resultado antes de aplicarlo en el aula."
  },
  {
    question: "¿Puedo reutilizar materiales?",
    answer: "Sí. La idea es que puedas guardar, adaptar y reutilizar materiales en distintos momentos, semestres o años escolares."
  },
  {
    question: "¿Cuándo estará disponible la activación?",
    answer: "La activación de pago se habilitará cuando termine la migración segura del sistema. Por ahora, tu acceso de siempre sigue funcionando."
  }
];

export function ProfeaPlusFAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <div className="w-full max-w-3xl mx-auto space-y-6">
      <div className="text-center">
        <h3 className="text-2xl font-bold">Preguntas frecuentes</h3>
      </div>
      
      <div className="space-y-3">
        {FAQS.map((faq, i) => {
          const isOpen = openIndex === i;
          return (
            <div key={i} className="bg-card rounded-lg border overflow-hidden">
              <button
                onClick={() => setOpenIndex(isOpen ? null : i)}
                className="w-full px-6 py-4 flex items-center justify-between text-left focus:outline-none focus:bg-muted/50 transition-colors hover:bg-muted/30"
              >
                <span className="text-base font-semibold">{faq.question}</span>
                <ChevronDown className={cn("w-5 h-5 text-muted-foreground transition-transform duration-200", isOpen && "rotate-180")} />
              </button>
              {isOpen && (
                <div className="px-6 pb-4 pt-1 text-muted-foreground leading-relaxed animate-in slide-in-from-top-1 fade-in-0 duration-200">
                  {faq.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
