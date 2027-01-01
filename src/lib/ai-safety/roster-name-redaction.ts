/**
 * PROFEA-137 / PROFEA-144: un nombre de estudiante escrito a mano en un texto libre (nota, instrucción,
 * documento pegado) no debe llegar al proveedor de IA.
 *
 * Los contextos seguros sustituyen la identidad que el sistema conoce (columnas de nombre), pero no pueden
 * saber qué nombre tipeó el docente dentro de un texto. Este filtro se aplica en un solo punto, justo antes
 * del proveedor: compara el texto saliente con la nómina del propio docente y reemplaza cada nombre
 * completo (nombre + apellido, en cualquier orden, sin importar mayúsculas ni tildes) por "[estudiante]".
 *
 * Límites conocidos: solo nombre + apellido (un nombre de pila suelto no se toca, porque confundiría
 * palabras comunes); solo la nómina del docente que hace la solicitud.
 */

export const ROSTER_NAME_PLACEHOLDER = "[estudiante]";

export type RosterNameRow = { first_name?: string | null; last_name?: string | null };

const MIN_PART_LENGTH = 2;
const ACCENT_CLASSES: Record<string, string> = {
  a: "aáàäâ",
  e: "eéèëê",
  i: "iíìïî",
  o: "oóòöô",
  u: "uúùüû",
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Cada vocal acepta su versión con o sin tilde; el resto de los caracteres se compara literal. */
function accentInsensitivePattern(value: string): string {
  return Array.from(value.toLocaleLowerCase("es"))
    .map((ch) => {
      const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
      const cls = ACCENT_CLASSES[base];
      return cls ? `[${cls}]` : escapeRegex(ch);
    })
    .join("");
}

function tokens(value?: string | null): string[] {
  return (value ?? "")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= MIN_PART_LENGTH);
}

/** Variantes con nombre Y apellido: completo, primer nombre + primer apellido, primer nombre + último apellido. */
export function nameVariants(row: RosterNameRow): string[] {
  const given = tokens(row.first_name);
  const family = tokens(row.last_name);
  if (given.length === 0 || family.length === 0) return [];
  const givens = new Set<string>([given.join(" "), given[0]]);
  const families = new Set<string>([family.join(" "), family[0], family[family.length - 1]]);
  const out = new Set<string>();
  for (const g of givens) {
    for (const f of families) {
      out.add(`${g} ${f}`);
      out.add(`${f} ${g}`);
      out.add(`${f}, ${g}`);
    }
  }
  return [...out];
}

/** Más largos primero, para que "Juan Pablo Pérez Soto" gane a "Juan Pérez". */
export function buildRosterNameRedactor(rows: RosterNameRow[]): (text: string) => string {
  const variants = new Set<string>();
  for (const row of rows) for (const v of nameVariants(row)) variants.add(v);
  if (variants.size === 0) return (text) => text;

  const pattern = [...variants]
    .sort((a, b) => b.length - a.length)
    .map((v) => v.split(/\s+/).map(accentInsensitivePattern).join("\\s+"))
    .join("|");
  const regex = new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "giu");
  return (text) => (text ? text.replace(regex, ROSTER_NAME_PLACEHOLDER) : text);
}

type RosterLoader = (userId: string) => Promise<RosterNameRow[]>;

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { at: number; redact: (text: string) => string }>();

export function clearRosterRedactorCache(): void {
  cache.clear();
}

/**
 * Devuelve el filtro de la nómina del docente. Falla cerrado: si no se puede leer la nómina, lanza
 * en vez de dejar pasar el texto sin revisar.
 */
export async function getRosterNameRedactor(
  userId: string,
  loadRoster: RosterLoader,
  now: number = Date.now()
): Promise<(text: string) => string> {
  const hit = cache.get(userId);
  if (hit && now - hit.at < CACHE_TTL_MS) return hit.redact;
  const rows = await loadRoster(userId);
  const redact = buildRosterNameRedactor(rows);
  cache.set(userId, { at: now, redact });
  return redact;
}

export class RosterRedactionUnavailableError extends Error {
  constructor() {
    super("No pudimos verificar los datos de los estudiantes antes de usar IA. Inténtalo de nuevo.");
    this.name = "RosterRedactionUnavailableError";
  }
}
