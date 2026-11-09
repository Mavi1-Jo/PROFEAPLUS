import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { redactPrivatePii, performResidualSafetyScan } from "@/lib/multimodal/pii-redactor";
import { checkFreeTextDataSafety } from "@/lib/ai-safety/data-safety-check";

describe("COMPLETION-06-R3 Comprehensive PII & Sensitive Redaction Suite", () => {
  it("1. redacta RUT chileno con puntos", () => {
    const res = redactPrivatePii({ text: "El RUT del apoderado es 12.345.678-9." });
    expect(res.sanitizedText).not.toContain("12.345.678-9");
    expect(res.sanitizedText).toContain("[RUT_REDACTADO]");
    expect(res.detectedCategories).toContain("RUT");
  });

  it("2. redacta RUT chileno sin puntos", () => {
    const res = redactPrivatePii({ text: "RUT del estudiante: 12345678-K" });
    expect(res.sanitizedText).not.toContain("12345678-K");
    expect(res.sanitizedText).toContain("[RUT_REDACTADO]");
  });

  it("3. redacta correo electrónico", () => {
    const res = redactPrivatePii({ text: "Contacto: juan.perez@escuela.cl en el informe" });
    expect(res.sanitizedText).not.toContain("juan.perez@escuela.cl");
    expect(res.sanitizedText).toContain("[EMAIL_REDACTADO]");
  });

  it("4. redacta teléfono chileno +56", () => {
    const res = redactPrivatePii({ text: "Llamar al +56 9 1234 5678 urgente" });
    expect(res.sanitizedText).not.toContain("+56 9 1234 5678");
    expect(res.sanitizedText).toContain("[TELEFONO_REDACTADO]");
  });

  it("5. redacta teléfono sin prefijo", () => {
    const res = redactPrivatePii({ text: "Teléfono 987654321 del apoderado" });
    expect(res.sanitizedText).not.toContain("987654321");
    expect(res.sanitizedText).toContain("[TELEFONO_REDACTADO]");
  });

  it("6. redacta dirección explícita", () => {
    const res = redactPrivatePii({ text: "Vive en Av. Providencia #1234 Santiago" });
    expect(res.sanitizedText).not.toContain("Av. Providencia #1234");
    expect(res.sanitizedText).toContain("[DIRECCION_REDACTADA]");
  });

  it("7. redacta fecha de nacimiento explícita", () => {
    const res = redactPrivatePii({ text: "Fecha de nacimiento: 12/05/2014 del estudiante" });
    expect(res.sanitizedText).not.toContain("12/05/2014");
    expect(res.sanitizedText).toContain("[FECHA_NACIMIENTO_REDACTADA]");
  });

  it("8. redacta nombre con encabezado explícito", () => {
    const res = redactPrivatePii({ text: "Alumno: Carlos Eduardo Silva presentó desarrollo" });
    expect(res.sanitizedText).not.toContain("Carlos Eduardo Silva");
    expect(res.sanitizedText).toContain("[NOMBRE_ESTUDIANTE]");
  });

  it("9. reemplaza nombre no etiquetado del roster por alias seguro", () => {
    const rosterAliases = [
      { realName: "María Gómez Soto", safeAlias: "Estudiante 4B-001" },
      { realName: "Juan Pérez", safeAlias: "Estudiante 4B-002" },
    ];

    const res = redactPrivatePii({
      text: "La prueba de María Gómez Soto estuvo excelente, mientras que Juan Pérez requiere apoyo.",
      rosterAliases,
    });

    expect(res.sanitizedText).not.toContain("María Gómez Soto");
    expect(res.sanitizedText).not.toContain("Juan Pérez");
    expect(res.sanitizedText).toContain("Estudiante 4B-001");
    expect(res.sanitizedText).toContain("Estudiante 4B-002");
  });

  it("10. preserva nombres no asociados al roster sin reemplazos arbitrarios", () => {
    const rosterAliases = [{ realName: "María Gómez", safeAlias: "Estudiante 4B-001" }];
    const res = redactPrivatePii({
      text: "La teoría de Gabriela Mistral fue discutida en clase.",
      rosterAliases,
    });
    expect(res.sanitizedText).toContain("Gabriela Mistral");
  });

  it("11. bloquea documento con diagnóstico clínico (TDAH / TEA / autismo)", () => {
    const safety = checkFreeTextDataSafety("El alumno tiene diagnóstico de TDAH y TEA severo.");
    expect(safety.shouldBlock).toBe(true);
    expect(safety.blockedReason).toBe("health_or_diagnosis");
  });

  it("12. bloquea documento con salud mental / psicólogo clínico / medicación", () => {
    const safety = checkFreeTextDataSafety("Atendido por psiquiatra en tratamiento médico por depresión.");
    expect(safety.shouldBlock).toBe(true);
    expect(safety.blockedReason).toBe("health_or_diagnosis");
  });

  it("13. bloquea información familiar sensible / tribunal / vulneración / SENAME", () => {
    const safety = checkFreeTextDataSafety("El apoderado tiene medida de protección en tribunal por vulneración y SENAME.");
    expect(safety.shouldBlock).toBe(true);
    expect(safety.blockedReason).toBe("family_or_judicial");
  });

  it("14. bloquea ranking de riesgo conductual o clasificación de alumnos por riesgo", () => {
    const safety = checkFreeTextDataSafety("Informe que genera un ranking de riesgo conductual para clasificar alumnos.");
    expect(safety.shouldBlock).toBe(true);
    expect(safety.blockedReason).toBe("ranking_or_prediction");
  });

  it("15. bloquea decisiones automáticas de sanción / expulsión / repitencia", () => {
    const safety = checkFreeTextDataSafety("Se decide la expulsión y sanción automática del estudiante.");
    expect(safety.shouldBlock).toBe(true);
    expect(safety.blockedReason).toBe("automatic_decision");
  });

  it("16. residual scan detecta RUT restante y falla", () => {
    const scan = performResidualSafetyScan("Texto con RUT 11.111.111-1 no redactado");
    expect(scan.passed).toBe(false);
    expect(scan.residualRawIdentifierCount).toBeGreaterThan(0);
  });

  it("17. residual scan detecta nombre del roster restante y falla", () => {
    const scan = performResidualSafetyScan("Texto que aún menciona a Pedro Pascal", ["Pedro Pascal"]);
    expect(scan.passed).toBe(false);
    expect(scan.residualRosterNameCount).toBe(1);
  });

  it("18. residual scan detecta Base64 largo o Data URL y falla", () => {
    const scan = performResidualSafetyScan("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==");
    expect(scan.passed).toBe(false);
    expect(scan.residualBase64Count).toBeGreaterThan(0);
  });

  it("19. residual scan detecta rutas locales o URLs firmadas y falla", () => {
    const scan = performResidualSafetyScan("Archivo cargado en C:\\Users\\test-user\\file.png con storage/v1/object/sign/abc");
    expect(scan.passed).toBe(false);
  });

  it("20. texto pedagógico legítimo redactado pasa residual scan limpiamente", () => {
    const text = "El desarrollo de la ecuación de segundo grado demuestra buena aplicación de la fórmula general.";
    const scan = performResidualSafetyScan(text, ["Juan Pérez"]);
    expect(scan.passed).toBe(true);
    expect(scan.residualSensitiveCount).toBe(0);
  });

  describe("S11 — Untagged Non-Roster Human Name Adversarial Cases (>=12)", () => {
    it("21. P01: redacta nombre con prefijo conversé con", () => {
      const res = redactPrivatePii({ text: "Conversé con María González sobre la evaluación." });
      expect(res.sanitizedText).not.toContain("María González");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
      expect(res.detectedCategories).toContain("NOMBRE_NO_ETIQUETADO");
    });

    it("22. P02: redacta nombre con partícula de la y sufijo necesita apoyo", () => {
      const res = redactPrivatePii({ text: "Pedro de la Cruz necesita apoyo adicional." });
      expect(res.sanitizedText).not.toContain("Pedro de la Cruz");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("23. P03: redacta nombre compuesto femenino con sufijo comentó", () => {
      const res = redactPrivatePii({ text: "Ana María López comentó la situación." });
      expect(res.sanitizedText).not.toContain("Ana María López");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("24. P04: redacta nombre compuesto masculino con sufijo llegó acompañado", () => {
      const res = redactPrivatePii({ text: "José Luis Martínez llegó acompañado." });
      expect(res.sanitizedText).not.toContain("José Luis Martínez");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("25. P05: redacta nombre con partícula del y sufijo entregó", () => {
      const res = redactPrivatePii({ text: "Sofía del Río entregó la autorización." });
      expect(res.sanitizedText).not.toContain("Sofía del Río");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("26. P06: redacta nombre en minúsculas tras fuerte pista contextual", () => {
      const res = redactPrivatePii({ text: "ayer conversé con maría gonzález sobre la evaluación" });
      expect(res.sanitizedText).not.toContain("maría gonzález");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("27. P07: redacta nombre en mayúsculas sostenidas", () => {
      const res = redactPrivatePii({ text: "MARÍA GONZÁLEZ comentó la situación." });
      expect(res.sanitizedText).not.toContain("MARÍA GONZÁLEZ");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("28. P08: redacta nombre tras prefijo le escribí a", () => {
      const res = redactPrivatePii({ text: "Le escribí a María González sobre el reporte." });
      expect(res.sanitizedText).not.toContain("María González");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("29. P09: redacta nombre tras prefijo la mamá de", () => {
      const res = redactPrivatePii({ text: "La mamá de Tomás Herrera pidió una reunión." });
      expect(res.sanitizedText).not.toContain("Tomás Herrera");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("30. P10: redacta nombre tras prefijo el profesor", () => {
      const res = redactPrivatePii({ text: "El profesor Diego Ramírez revisó el caso." });
      expect(res.sanitizedText).not.toContain("Diego Ramírez");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("31. P11: redacta nombre tras prefijo se reunió con", () => {
      const res = redactPrivatePii({ text: "La docente se reunió con Camilo Andrés Silva ayer." });
      expect(res.sanitizedText).not.toContain("Camilo Andrés Silva");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("32. P12: redacta nombre tras prefijo acompañado por", () => {
      const res = redactPrivatePii({ text: "El estudiante llegó acompañado por Rodrigo Morales a secretaría." });
      expect(res.sanitizedText).not.toContain("Rodrigo Morales");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });
  });

  describe("S11 — Curricular & Historical Negative Controls (>=7)", () => {
    it("33. N01: preserva Gabriela Mistral en contexto curricular", () => {
      const res = redactPrivatePii({ text: "Analizaremos un poema de Gabriela Mistral." });
      expect(res.sanitizedText).toContain("Gabriela Mistral");
      expect(res.sanitizedText).not.toContain("[NOMBRE_REDACTADO]");
    });

    it("34. N02: preserva Pablo Neruda en contexto curricular", () => {
      const res = redactPrivatePii({ text: "Leeremos un poema de Pablo Neruda." });
      expect(res.sanitizedText).toContain("Pablo Neruda");
      expect(res.sanitizedText).not.toContain("[NOMBRE_REDACTADO]");
    });

    it("35. N03: preserva Miguel de Cervantes / Don Quijote en contexto curricular", () => {
      const res = redactPrivatePii({ text: "Estudiaremos Don Quijote de Miguel de Cervantes." });
      expect(res.sanitizedText).toContain("Miguel de Cervantes");
      expect(res.sanitizedText).not.toContain("[NOMBRE_REDACTADO]");
    });

    it("36. N04: preserva Revolución Francesa", () => {
      const res = redactPrivatePii({ text: "Hoy revisaremos la Revolución Francesa." });
      expect(res.sanitizedText).toContain("Revolución Francesa");
      expect(res.sanitizedText).not.toContain("[NOMBRE_REDACTADO]");
    });

    it("37. N05: preserva Sistema Solar", () => {
      const res = redactPrivatePii({ text: "La clase tratará sobre el Sistema Solar." });
      expect(res.sanitizedText).toContain("Sistema Solar");
      expect(res.sanitizedText).not.toContain("[NOMBRE_REDACTADO]");
    });

    it("38. N06: preserva América Latina", () => {
      const res = redactPrivatePii({ text: "Analizaremos América Latina durante el siglo XX." });
      expect(res.sanitizedText).toContain("América Latina");
      expect(res.sanitizedText).not.toContain("[NOMBRE_REDACTADO]");
    });

    it("39. N07: preserva Océano Pacífico", () => {
      const res = redactPrivatePii({ text: "Estudiaremos las corrientes del Océano Pacífico." });
      expect(res.sanitizedText).toContain("Océano Pacífico");
      expect(res.sanitizedText).not.toContain("[NOMBRE_REDACTADO]");
    });
  });

  describe("S11 — Previously Leaked Five Cases (R01-R05)", () => {
    it("40. R01: Me reuní con Valentina Muñoz para revisar su progreso.", () => {
      const res = redactPrivatePii({ text: "Me reuní con Valentina Muñoz para revisar su progreso." });
      expect(res.sanitizedText).not.toContain("Valentina Muñoz");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("41. R02: Hablé esta mañana con Francisco Javier Rojas.", () => {
      const res = redactPrivatePii({ text: "Hablé esta mañana con Francisco Javier Rojas sobre el informe." });
      expect(res.sanitizedText).not.toContain("Francisco Javier Rojas");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("42. R03: Según comentó Ricardo de los Santos, habrá una reunión.", () => {
      const res = redactPrivatePii({ text: "Según comentó Ricardo de los Santos, habrá una reunión." });
      expect(res.sanitizedText).not.toContain("Ricardo de los Santos");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("43. R04: Durante la reunión conversamos con Daniela Paredes.", () => {
      const res = redactPrivatePii({ text: "Durante la reunión conversamos con Daniela Paredes." });
      expect(res.sanitizedText).not.toContain("Daniela Paredes");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });

    it("44. R05: Se entrevistó a Sebastián Ignacio Fuentes.", () => {
      const res = redactPrivatePii({ text: "Se entrevistó a Sebastián Ignacio Fuentes." });
      expect(res.sanitizedText).not.toContain("Sebastián Ignacio Fuentes");
      expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
    });
  });

  describe("S11 — Novel Unseen Private Cases (>=20)", () => {
    const novelCases = [
      { id: "45", text: "Nos reunimos con Matías Valenzuela para revisar su asistencia.", name: "Matías Valenzuela" },
      { id: "46", text: "Conversamos con Francisca Andrea Tapia sobre las notas.", name: "Francisca Andrea Tapia" },
      { id: "47", text: "Hablamos con Gonzalo Morales acerca de la prueba.", name: "Gonzalo Morales" },
      { id: "48", text: "Esta mañana hablé con Camila Ignacia Reyes.", name: "Camila Ignacia Reyes" },
      { id: "49", text: "Según informó Claudio Andrés Pizarro, el trabajo fue entregado.", name: "Claudio Andrés Pizarro" },
      { id: "50", text: "Entrevisté a Natalia Esperanza Castillo en inspectoría.", name: "Natalia Esperanza Castillo" },
      { id: "51", text: "Contactamos a Felipe Ignacio Espinoza por mensaje.", name: "Felipe Ignacio Espinoza" },
      { id: "52", text: "La madre de Martín Alonso Vera solicitó apoyo escolar.", name: "Martín Alonso Vera" },
      { id: "53", text: "El padre de Ignacia Belén Carrasco vino a la reunión.", name: "Ignacia Belén Carrasco" },
      { id: "54", text: "La apoderada Mónica Cecilia Riquelme envió el certificado.", name: "Mónica Cecilia Riquelme" },
      { id: "55", text: "La profesora Patricia Elena Salazar revisó la evaluación.", name: "Patricia Elena Salazar" },
      { id: "56", text: "El tutor legal Jorge Eduardo Peña entregó la ficha.", name: "Jorge Eduardo Peña" },
      { id: "57", text: "La alumna llegó acompañada por Javiera Paz Fuentes.", name: "Javiera Paz Fuentes" },
      { id: "58", text: "El estudiante asistió junto a Mauricio Alejandro Lara.", name: "Mauricio Alejandro Lara" },
      { id: "59", text: "GABRIEL ENRIQUE SANTANDER pidió revisión de puntaje.", name: "GABRIEL ENRIQUE SANTANDER" },
      { id: "60", text: "ayer hablé con beatriz antonia cárdenas sobre la tarea", name: "beatriz antonia cárdenas" },
      { id: "61", text: "Esteban de la Jara solicitó plazo adicional.", name: "Esteban de la Jara" },
      { id: "62", text: "Lucía del Carmen Figueroa presentó el informe final.", name: "Lucía del Carmen Figueroa" },
      { id: "63", text: "Tomás de los Ríos asistió a la sesión de reforzamiento.", name: "Tomás de los Ríos" },
      { id: "64", text: "Vicente de la Huerta respondió las preguntas correctamente.", name: "Vicente de la Huerta" },
    ];

    for (const nc of novelCases) {
      it(`${nc.id}. redacta caso privado novel: ${nc.name}`, () => {
        const res = redactPrivatePii({ text: nc.text });
        expect(res.sanitizedText).not.toContain(nc.name);
        expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
      });
    }
  });

  describe("S11 — Novel Curricular & Historical Cases (>=15)", () => {
    const novelCurricular = [
      { id: "65", text: "Estudiaremos la obra de Isabel Allende en el taller de lectura." },
      { id: "66", text: "Analizaremos un texto de Julio Cortázar sobre el género fantástico." },
      { id: "67", text: "Revisaremos la biografía de Violeta Parra en música chilena." },
      { id: "68", text: "Leeremos un fragmento de Federico García Lorca en poesía española." },
      { id: "69", text: "La clase abordará la Cordillera de los Andes como relieve geográfico." },
      { id: "70", text: "Estudiaremos el Imperio Romano y sus instituciones republicanas." },
      { id: "71", text: "Analizaremos la Guerra del Pacífico en historia de Chile." },
      { id: "72", text: "Hoy veremos la Vía Láctea en astronomía básica." },
      { id: "73", text: "Revisaremos la historia de Simón Bolívar en las independencias americanas." },
      { id: "74", text: "Estudiaremos una obra de Frida Kahlo en artes visuales." },
      { id: "75", text: "Leeremos un cuento de Jorge Luis Borges en literatura." },
      { id: "76", text: "Analizaremos la pintura de Vincent van Gogh y el postimpresionismo." },
      { id: "77", text: "Estudiaremos la teoría de Albert Einstein en física moderna." },
      { id: "78", text: "Revisaremos el pensamiento de Charles Darwin sobre la evolución." },
      { id: "79", text: "La clase tratará sobre el Renacimiento europeo y sus pensadores." },
    ];

    for (const nc of novelCurricular) {
      it(`${nc.id}. preserva contexto curricular novel sin allowlist: ${nc.text.substring(0, 30)}...`, () => {
        const res = redactPrivatePii({ text: nc.text });
        expect(res.sanitizedText).toBe(nc.text);
        expect(res.sanitizedText).not.toContain("[NOMBRE_REDACTADO]");
      });
    }
  });

  describe("S11 — Same-Identity Metamorphic Tests (>=5)", () => {
    const pairs = [
      {
        id: "80-81",
        name: "Isabel Allende",
        curricular: "Estudiaremos la obra de Isabel Allende.",
        privateCtx: "Conversé con Isabel Allende sobre la asistencia de su hijo.",
      },
      {
        id: "82-83",
        name: "Violeta Parra",
        curricular: "Revisaremos la biografía de Violeta Parra en música.",
        privateCtx: "Le escribí a Violeta Parra solicitando una entrevista escolar.",
      },
      {
        id: "84-85",
        name: "Julio Cortázar",
        curricular: "Analizaremos un texto de Julio Cortázar en literatura.",
        privateCtx: "La apoderada Julio Cortázar presentó la justificación médica de su hijo.",
      },
      {
        id: "86-87",
        name: "Frida Kahlo",
        curricular: "Estudiaremos una obra de Frida Kahlo en arte.",
        privateCtx: "Ayer conversé con Frida Kahlo sobre la conducta en el aula.",
      },
      {
        id: "88-89",
        name: "Jorge Luis Borges",
        curricular: "Leeremos un fragmento de Jorge Luis Borges.",
        privateCtx: "Me reuní con Jorge Luis Borges para coordinar el apoyo pedagógico de su hija.",
      },
    ];

    for (const pair of pairs) {
      it(`Metamorphic pair ${pair.id} (${pair.name}): curricular preservado, privado redactado`, () => {
        const curRes = redactPrivatePii({ text: pair.curricular });
        expect(curRes.sanitizedText).toBe(pair.curricular);
        expect(curRes.sanitizedText).not.toContain("[NOMBRE_REDACTADO]");

        const privRes = redactPrivatePii({ text: pair.privateCtx });
        expect(privRes.sanitizedText).not.toContain(pair.name);
        expect(privRes.sanitizedText).toContain("[NOMBRE_REDACTADO]");
      });
    }
  });

  describe("S11 — Residual Scan for Untagged Private Names", () => {
    it("90. residual scan detecta nombre privado no etiquetado que sobrevivió y falla cerrado", () => {
      const text = "Durante la reunión conversamos con Elena Fuentes sobre la asistencia.";
      const scan = performResidualSafetyScan(text);
      expect(scan.passed).toBe(false);
      expect(scan.residualUntaggedNameCount).toBeGreaterThan(0);
      expect(scan.findings).toContain("Nombre privado no etiquetado residual: 1");
    });

    it("91. residual scan pasa limpiamente en texto puramente curricular", () => {
      const text = "Estudiaremos la obra de Isabel Allende en el taller de literatura contemporánea.";
      const scan = performResidualSafetyScan(text);
      expect(scan.passed).toBe(true);
      expect(scan.residualUntaggedNameCount).toBe(0);
      expect(scan.residualSensitiveCount).toBe(0);
    });

    it("92. residual scan detecta nombres con partícula genérica de la que sobrevivieron", () => {
      const text = "Me reuní con Andrés de la Barra para revisar su situación académica.";
      const scan = performResidualSafetyScan(text);
      expect(scan.passed).toBe(false);
      expect(scan.residualUntaggedNameCount).toBeGreaterThan(0);
    });

    it("93. residual scan detecta nombres con partícula genérica de los que sobrevivieron", () => {
      const text = "Conversé con Felipe de los Andes sobre su informe de notas.";
      const scan = performResidualSafetyScan(text);
      expect(scan.passed).toBe(false);
      expect(scan.residualUntaggedNameCount).toBeGreaterThan(0);
    });

    it("94. residual scan detecta nombres con partícula genérica del que sobrevivieron", () => {
      const text = "La mamá de Gabriel del Canto solicitó una reunión con la docente.";
      const scan = performResidualSafetyScan(text);
      expect(scan.passed).toBe(false);
      expect(scan.residualUntaggedNameCount).toBeGreaterThan(0);
    });
  });

  describe("S11 — Novel Generic Compound-Particle Cases (>=12)", () => {
    const novelParticleCases = [
      { id: "95", text: "Conversé con Ignacio de la Cerda sobre la pauta de evaluación.", name: "Ignacio de la Cerda" },
      { id: "96", text: "Me reuní con Marcelo del Solar para coordinar el reforzamiento.", name: "Marcelo del Solar" },
      { id: "97", text: "Según informó Victoria de los Ríos, los alumnos completaron la guía.", name: "Victoria de los Ríos" },
      { id: "98", text: "La madre de Benjamín de las Heras pidió orientación pedagógica.", name: "Benjamín de las Heras" },
      { id: "99", text: "Contacté a Manuel de la Cuadra por correo institucional.", name: "Manuel de la Cuadra" },
      { id: "100", text: "Hablé con Sergio de Ferrari acerca del proyecto semestral.", name: "Sergio de Ferrari" },
      { id: "101", text: "El estudiante llegó acompañado por Cristóbal del Pozo a la sala.", name: "Cristóbal del Pozo" },
      { id: "102", text: "La apoderada Teresa de la Maza justificó la inasistencia.", name: "Teresa de la Maza" },
      { id: "103", text: "GABRIEL DE LA BARRA solicitó una copia de la prueba.", name: "GABRIEL DE LA BARRA" },
      { id: "104", text: "ayer conversé con ignacio de la cerda sobre el trabajo grupal", name: "ignacio de la cerda" },
      { id: "105", text: "El profesor Rodrigo de la Maza revisó el portafolio docente.", name: "Rodrigo de la Maza" },
      { id: "106", text: "Le escribí a Valentina de los Santos solicitando su informe.", name: "Valentina de los Santos" },
    ];

    for (const nc of novelParticleCases) {
      it(`${nc.id}. redacta caso con partícula genérica: ${nc.name}`, () => {
        const res = redactPrivatePii({ text: nc.text });
        expect(res.sanitizedText).not.toContain(nc.name);
        expect(res.sanitizedText).toContain("[NOMBRE_REDACTADO]");
      });
    }
  });
});
