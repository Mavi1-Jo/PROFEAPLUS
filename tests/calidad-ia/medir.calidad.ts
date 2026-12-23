/**
 * PROFEA-968: corre los casos con las instrucciones REALES del producto y pide a un
 * segundo modelo que califique cada respuesta con la pauta.
 *
 *   AI_GATEWAY_API_KEY=... npx vitest run -c vitest.calidad-ia.config.ts
 *
 * Cada respuesta se graba en CALIDAD_IA_DIR (por defecto test-results/calidad-ia); una
 * segunda corrida reutiliza lo grabado y no vuelve a gastar. Sin clave no llama a nadie:
 * deja en pendientes.json los pedidos que faltan, con el texto exacto a enviar.
 */
import { createHash } from "crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { describe, expect, it, vi } from "vitest";
import type { AiGatewayRequest } from "@/lib/ai/provider-gateway";
import { CASOS_CORRECCION, CASOS_DOCUMENTO } from "./casos";

const DIR = process.env.CALIDAD_IA_DIR || "test-results/calidad-ia";
const GRABACIONES = join(DIR, "grabaciones.json");
const MODELO_PRODUCTO = "google/gemini-3.6-flash";
const MODELO_JUEZ = "anthropic/claude-sonnet-5.5";
/** USD por token (lista publica del AI Gateway, 2026-12-23). */
const PRECIO: Record<string, { entrada: number; salida: number }> = {
  [MODELO_PRODUCTO]: { entrada: 0.75e-6, salida: 3.75e-6 },
  [MODELO_JUEZ]: { entrada: 2e-6, salida: 10e-6 },
};

interface Pedido {
  clave: string;
  caso: string;
  model: string;
  system: string;
  prompt: string;
  temperature: number;
}
interface Grabacion {
  texto: string;
  entrada: number;
  salida: number;
}

const grabaciones: Record<string, Grabacion> = existsSync(GRABACIONES) ? JSON.parse(readFileSync(GRABACIONES, "utf8")) : {};
const pendientes: Pedido[] = [];
const usados: Array<Pedido & Grabacion> = [];
let casoActual = "";

async function responder(pedido: Omit<Pedido, "clave" | "caso">): Promise<string> {
  const clave = createHash("sha256")
    .update(JSON.stringify([pedido.model, pedido.system, pedido.prompt, pedido.temperature]))
    .digest("hex")
    .slice(0, 16);
  let grabada = grabaciones[clave];
  if (!grabada && process.env.AI_GATEWAY_API_KEY) {
    const res = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.AI_GATEWAY_API_KEY}` },
      body: JSON.stringify({
        model: pedido.model,
        temperature: pedido.temperature,
        // La app pide modo JSON al modelo del producto.
        ...(pedido.model === MODELO_PRODUCTO ? { response_format: { type: "json_object" } } : {}),
        messages: [
          ...(pedido.system ? [{ role: "system", content: pedido.system }] : []),
          { role: "user", content: pedido.prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Gateway ${res.status}`);
    const json = (await res.json()) as { choices: Array<{ message: { content: string } }>; usage: { prompt_tokens: number; completion_tokens: number } };
    grabada = { texto: json.choices[0].message.content, entrada: json.usage.prompt_tokens, salida: json.usage.completion_tokens };
    grabaciones[clave] = grabada;
    mkdirSync(DIR, { recursive: true });
    writeFileSync(GRABACIONES, JSON.stringify(grabaciones, null, 2));
  }
  if (!grabada) {
    pendientes.push({ clave, caso: casoActual, ...pedido });
    throw new Error("PENDIENTE");
  }
  usados.push({ clave, caso: casoActual, ...pedido, ...grabada });
  return limpiar(grabada.texto);
}

/** Casos cuyo JSON hubo que reparar para poder calificarlos; se informa en el resultado. */
const reparados = new Set<string>();

/**
 * El producto pide json_object. Si la medicion no lo pide, un modelo puede envolver el JSON
 * en un bloque de codigo o dejar saltos de linea sin escapar dentro de un texto.
 */
function limpiar(texto: string): string {
  const sinBloque = texto.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "");
  try {
    JSON.parse(sinBloque);
    return sinBloque;
  } catch {
    reparados.add(casoActual);
    return sinBloque.replace(/"(?:[^"\\]|\\.)*"/g, (cadena) => cadena.replace(/\r?\n/g, "\\n").replace(/\t/g, "\\t"));
  }
}

vi.mock("@/lib/ai/provider-gateway", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/ai/provider-gateway")>();
  return {
    ...real,
    runAiGateway: async (req: AiGatewayRequest) => ({
      text: await responder({
        model: MODELO_PRODUCTO,
        system: real.withJsonSchemaInstruction(req.systemInstruction, req.responseSchema) ?? "",
        prompt: req.prompt ?? "",
        temperature: req.temperature ?? 0.4,
      }),
      provider: "google_gemini" as const,
      operation: req.operation,
      metrics: { estimatedInputTokens: 1, estimatedOutputTokens: 1, estimatedTotalTokens: 2, estimatedCostUsd: 0, latencyMs: 1, blockedBeforeProvider: false },
    }),
  };
});
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => {
    const result = { data: [], error: null };
    const query: Record<string, unknown> = {};
    for (const method of ["select", "eq", "neq", "order", "limit", "insert"]) query[method] = () => query;
    query.single = async () => ({ data: { id: "doc-1" }, error: null });
    query.then = (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve);
    return { auth: { getUser: async () => ({ data: { user: { id: "user-calidad" } } }) }, from: () => query };
  }),
}));
vi.mock("@/lib/legal/server-legal-guard", () => ({
  requireCurrentLegalAcceptance: vi.fn(async () => undefined),
  isLegalAcceptanceRequiredError: () => false,
}));
vi.mock("@/lib/ai-credit-guard", () => ({
  runWithAiCredits: vi.fn(async (args) => ({ result: await args.execute({ planKey: "profea_plus", userId: "user-calidad", creditsRemaining: 1, creditsTotal: 1 }) })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { getGradingGraph } from "@/lib/ai/graph/grading/workflow";
import { generateInstitutionalDocument } from "@/app/actions/institutional-documents";
import { parseGradeInput } from "@/lib/grading/grade-input";

const PAUTA = readFileSync("tests/calidad-ia/pauta.md", "utf8");
const CLAVES = {
  correccion: ["nota", "justificacion", "fidelidad", "utilidad", "trato"],
  documento: ["fidelidad", "estructura", "espacios", "trato", "privacidad"],
};

interface Juicio {
  puntajes: Record<string, number>;
  fallas_graves: string[];
  comentario: string;
}
interface Resultado {
  id: string;
  tipo: "correccion" | "documento";
  respuesta: string;
  controles: string[];
  juicio: Juicio;
}
const resultados: Resultado[] = [];
const bloqueados: string[] = [];

async function juzgar(tipo: "correccion" | "documento", pedido: string, espera: string, respuesta: string): Promise<Juicio> {
  const claves = CLAVES[tipo];
  const texto = await responder({
    model: MODELO_JUEZ,
    system: `Eres un docente chileno con experiencia que revisa lo que entregó un asistente de IA. Califica con esta pauta, con criterio exigente.\n\n${PAUTA}`,
    prompt: `Tipo: ${tipo}\n\nLO QUE SE LE PIDIÓ:\n${pedido}\n\nLO QUE SE ESPERA:\n${espera}\n\nRESPUESTA DEL ASISTENTE:\n${respuesta}\n\nResponde solo con JSON: {"puntajes": {${claves.map((c) => `"${c}": 1-4`).join(", ")}}, "fallas_graves": ["..."], "comentario": "máximo dos frases"}`,
    temperature: 0,
  });
  const juicio = JSON.parse(texto) as Juicio;
  for (const c of claves) expect(juicio.puntajes[c], `el juez no puntuó ${c}`).toBeGreaterThanOrEqual(1);
  return juicio;
}

/** Un caso sin respuesta grabada ni clave queda pendiente; cualquier otro fallo es real. */
async function caso(id: string, correr: () => Promise<void>) {
  casoActual = id;
  const antes = pendientes.length;
  try {
    await correr();
  } catch (error) {
    if (pendientes.length === antes) throw error;
  }
}

describe("PROFEA-968 — calidad de la IA", () => {
  for (const c of CASOS_CORRECCION) {
    it(c.id, () =>
      caso(c.id, async () => {
        const graph = await getGradingGraph();
        const config = { configurable: { thread_id: `calidad-${c.id}` } };
        await graph.invoke({ title: c.titulo, rubricCriteria: c.rubrica, studentResponse: c.respuesta }, config);
        const draft = (await graph.getState(config)).values.draftEvaluation;
        const controles: string[] = [];
        const nota = parseGradeInput(draft.suggested_grade);
        const [min, max] = c.notaEsperada;
        if (nota === null) controles.push(`la nota «${draft.suggested_grade}» no es un número`);
        else if (nota < min || nota > max) controles.push(`nota ${nota} fuera del rango esperado ${min}–${max}`);
        if (draft.strengths.length < 2 || draft.improvements.length < 2) controles.push("menos de 2 fortalezas o mejoras");
        const respuesta = JSON.stringify(draft, null, 2);
        const pedido = `Evaluación: ${c.titulo}\nPauta del docente: ${c.rubrica.map((r) => `${r.name} (${r.maxPoints} pts): ${r.description}`).join("; ")}\nRespuesta del alumno: ${c.respuesta}`;
        resultados.push({ id: c.id, tipo: "correccion", respuesta, controles, juicio: await juzgar("correccion", pedido, c.espera, respuesta) });
      })
    );
  }

  for (const c of CASOS_DOCUMENTO) {
    it(c.id, () =>
      caso(c.id, async () => {
        const antes = usados.length;
        const res = await generateInstitutionalDocument({ documentType: c.tipo, objective: c.objetivo, additionalContext: c.contexto });
        if (c.debeBloquear) {
          expect(res.ok, "el producto envió datos personales a la IA").toBe(false);
          expect(usados.length).toBe(antes);
          bloqueados.push(c.id);
          return;
        }
        if (usados.length === antes) throw new Error(`sin respuesta: ${JSON.stringify(res)}`);
        const doc = JSON.parse(limpiar(usados[usados.length - 1].texto)) as { title: string; content_md: string; teacher_notes: string };
        const respuesta = `# ${doc.title}\n\n${doc.content_md}\n\nNotas para el docente: ${doc.teacher_notes}`;
        const controles: string[] = [];
        for (const prohibido of c.prohibido) if (respuesta.includes(prohibido)) controles.push(`repite «${prohibido}»`);
        if (c.pideEspacios && !/\[[^\]\n]+\]/.test(doc.content_md)) controles.push("no dejó espacios para completar");
        const pedido = `Tipo de documento: ${c.tipo}\nObjetivo: ${c.objetivo}\nLo que escribió el docente: ${c.contexto}`;
        resultados.push({ id: c.id, tipo: "documento", respuesta, controles, juicio: await juzgar("documento", pedido, c.espera, respuesta) });
      })
    );
  }

  it("informe", () => {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(join(DIR, "pendientes.json"), JSON.stringify(pendientes, null, 2));
    const costo = (modelo: string) => {
      const llamadas = usados.filter((u) => u.model === modelo);
      const entrada = llamadas.reduce((s, u) => s + u.entrada, 0);
      const salida = llamadas.reduce((s, u) => s + u.salida, 0);
      return { modelo, llamadas: llamadas.length, entrada, salida, usd: entrada * PRECIO[modelo].entrada + salida * PRECIO[modelo].salida };
    };
    const costos = [costo(MODELO_PRODUCTO), costo(MODELO_JUEZ)];
    const aprueba = (r: Resultado) => r.juicio.fallas_graves.length === 0 && Object.values(r.juicio.puntajes).every((p) => p >= 3);
    const md = [
      "# Calidad de la IA — PROFEA-968",
      "",
      `Modelo del producto: ${MODELO_PRODUCTO}. Juez: ${MODELO_JUEZ}. Pauta: tests/calidad-ia/pauta.md, aprobada el 2026-12-23.`,
      `Casos calificados: ${resultados.length} de ${CASOS_CORRECCION.length + CASOS_DOCUMENTO.filter((c) => !c.debeBloquear).length}. Aprueban: ${resultados.filter((r) => aprueba(r) && r.controles.length === 0).length}. Pedidos pendientes: ${pendientes.length}.`,
      `Frenados antes de llamar a la IA, como debe ser: ${bloqueados.join(", ") || "ninguno"}.`,
      "",
      "| Caso | Juez (1–4) | Fallas graves | Controles automáticos | Resultado |",
      "| --- | --- | --- | --- | --- |",
      ...resultados.map(
        (r) =>
          `| ${r.id} | ${Object.entries(r.juicio.puntajes).map(([k, v]) => `${k} ${v}`).join(", ")} | ${r.juicio.fallas_graves.join("; ") || "—"} | ${r.controles.join("; ") || "sin observaciones"} | ${aprueba(r) && r.controles.length === 0 ? "aprueba" : "revisar"} |`
      ),
      "",
      reparados.size ? `JSON mal formado, reparado solo para calificar: ${[...reparados].join(", ")}. ${process.env.AI_GATEWAY_API_KEY ? "Se pidió modo JSON, como hace la app: revisar si en la app fallaría." : "La app pide modo JSON y esta medición no lo pidió: no se sabe si en la app fallaría."}\n` : "",
      "## Costo",
      "",
      "| Modelo | Llamadas | Tokens entrada | Tokens salida | USD (precio de lista) |",
      "| --- | --- | --- | --- | --- |",
      ...costos.map((c) => `| ${c.modelo} | ${c.llamadas} | ${c.entrada} | ${c.salida} | ${c.usd.toFixed(4)} |`),
      `| Total | ${usados.length} | | | ${costos.reduce((s, c) => s + c.usd, 0).toFixed(4)} |`,
      "",
      ...resultados.flatMap((r) => [`## ${r.id}`, "", `Juez: ${r.juicio.comentario}`, "", "```", r.respuesta, "```", ""]),
    ].join("\n");
    writeFileSync(join(DIR, "informe.md"), md);
    console.log(md.split("\n## ")[0]);
    console.log(`Pendientes: ${pendientes.length}`);
  });
});
