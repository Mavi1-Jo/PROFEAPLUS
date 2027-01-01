import { describe, expect, it } from "vitest";
import { checkFreeTextDataSafety } from "@/lib/ai-safety/data-safety-check";
import { redactPrivatePii } from "@/lib/multimodal/pii-redactor";

// PROFEA-145: cobertura por categoría de dato sensible con datos ficticios. Lo que escribe la docente en un
// texto libre debe bloquearse (salud, judicial) o salir sin el dato (dirección, nacimiento, nombres).
// Cada caso se comprueba en las dos rutas de filtrado: el texto libre y el procesamiento de adjuntos.

type Case = { text: string; leaks: RegExp };

const BLOCKED: Record<string, Case[]> = {
  salud: [
    { text: "Tiene diagnóstico de TDAH y toma medicación.", leaks: /TDAH/i },
    { text: "Lo atiende un neurólogo por epilepsia.", leaks: /epilepsia/i },
    { text: "Presenta asma y alergia severa al maní.", leaks: /asma/i },
    { text: "Está en tratamiento psicológico por duelo.", leaks: /psicol/i },
    { text: "Tiene déficit atencional y dislexia diagnosticada.", leaks: /dislexia/i },
    { text: "Padece diabetes y debe medirse el azúcar.", leaks: /diabetes/i },
  ],
  "familia y judicial": [
    { text: "Hay una medida de protección del tribunal de familia.", leaks: /medida de protección/i },
    { text: "Su padre tiene antecedentes penales y está preso.", leaks: /antecedentes penales/i },
    { text: "La mamá sufre violencia intrafamiliar.", leaks: /violencia/i },
    { text: "Tiene orden de alejamiento y custodia compartida.", leaks: /alejamiento/i },
    { text: "El tío está en la cárcel.", leaks: /cárcel/i },
  ],
};

const REDACTED: Record<string, Case[]> = {
  dirección: [
    { text: "Vive en Av. Providencia 1234, depto 5.", leaks: /Providencia\s+1234/ },
    { text: "Su casa queda en calle Los Alerces 45 de Maipú.", leaks: /Alerces\s+45/ },
    { text: "Domicilio: Pasaje Las Rosas #32, Puente Alto.", leaks: /Rosas\s+#?32/ },
  ],
  "fecha de nacimiento": [
    { text: "Fecha de nacimiento: 12/05/2012.", leaks: /12\/05\/2012/ },
    { text: "Nació el 15 de agosto de 2010.", leaks: /15\s+de\s+agosto/ },
    { text: "Nacido el 15-08-2010", leaks: /15-08-2010/ },
  ],
  "nombres sin etiqueta": [
    { text: "Ayer conversé con Pedro Soto sobre su hijo.", leaks: /Pedro\s+Soto/ },
    { text: "Juan Pérez necesita apoyo en lectura.", leaks: /Juan\s+Pérez/ },
    { text: "Me contó la situación la señora Carmen Rojas.", leaks: /Carmen\s+Rojas/ },
    { text: "La abuela María Olivares vino a la reunión.", leaks: /María\s+Olivares/ },
    { text: "Hablé con pedro soto esta mañana.", leaks: /pedro\s+soto/i },
  ],
};

describe("PROFEA-145: categorías que se bloquean en texto libre", () => {
  for (const [category, cases] of Object.entries(BLOCKED)) {
    for (const c of cases) {
      it(`${category}: ${c.text}`, () => {
        const r = checkFreeTextDataSafety(c.text);
        expect(r.shouldBlock).toBe(true);
        expect(r.sanitizedText).toBeUndefined();
        expect(r.teacherMessage).toBeTruthy();
      });
    }
  }
});

describe("PROFEA-145: categorías que salen sin el dato", () => {
  for (const [category, cases] of Object.entries(REDACTED)) {
    for (const c of cases) {
      it(`texto libre · ${category}: ${c.text}`, () => {
        const r = checkFreeTextDataSafety(c.text);
        expect(r.shouldBlock).toBe(false);
        expect(r.sanitizedText).toBeDefined();
        expect(r.sanitizedText).not.toMatch(c.leaks);
      });
      it(`adjuntos · ${category}: ${c.text}`, () => {
        expect(redactPrivatePii({ text: c.text }).sanitizedText).not.toMatch(c.leaks);
      });
    }
  }
});

describe("PROFEA-145: el contenido curricular no se bloquea ni se altera", () => {
  const CURRICULAR = [
    "En la clase veremos qué es la diabetes y el asma como enfermedades respiratorias.",
    "El sistema nervioso y la epilepsia como ejemplo.",
    "Estudiaremos el Tribunal Constitucional y el sistema judicial.",
    "Estudiaremos la obra de Gabriela Mistral y Pablo Neruda.",
  ];
  for (const text of CURRICULAR) {
    it(text, () => {
      const r = checkFreeTextDataSafety(text);
      expect(r.shouldBlock).toBe(false);
      expect(r.sanitizedText).toBe(text);
    });
  }
});
