/**
 * PROFE A+ — RFC 5545 iCalendar (.ics) Generator
 * Per Prompt Maestro v18 §169, GAP-P2-05
 *
 * Implements strict RFC 5545 compliance for universal calendar integration:
 * - Compatible with Google Calendar, Microsoft Outlook, Apple Calendar, Mozilla Thunderbird
 * - Handles all-day events (VALUE=DATE:YYYYMMDD) and timed events (YYYYMMDDTHHMMSSZ)
 * - Strict text escaping (backslashes, semicolons, commas, newlines)
 * - Generates valid VCALENDAR with X-WR-CALNAME, X-WR-TIMEZONE, and VEVENT blocks
 */

export interface CalendarEventInput {
  id: string;
  title: string;
  description?: string | null;
  category: "EVALUACION" | "PLANIFICACION" | "TAREA" | "EVENTO_ESCOLAR";
  startDate: string | Date;
  endDate?: string | Date | null;
  allDay?: boolean;
  location?: string | null;
  status?: string | null;
  url?: string | null;
}

/**
 * Escapes text strings for RFC 5545 properties (SUMMARY, DESCRIPTION, LOCATION).
 */
export function escapeIcsText(str?: string | null): string {
  if (!str) return "";
  return str
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Formats a Date object or ISO string into RFC 5545 UTC timestamp (YYYYMMDDTHHmmssZ).
 */
export function formatIcsDateTime(dateInput: string | Date): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) {
    return new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  }
  return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

/**
 * Formats a Date object or ISO string into RFC 5545 Date only (YYYYMMDD).
 */
export function formatIcsDate(dateInput: string | Date): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  }
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

/**
 * Generates an RFC 5545 compliant .ics string from an array of teacher events.
 */
export function generateIcsCalendar(
  events: CalendarEventInput[],
  calendarTitle = "Profe A+ — Calendario Docente"
): string {
  const dtstamp = formatIcsDateTime(new Date());

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Profe A+//Calendario Docente V1.0//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendarTitle)}`,
    "X-WR-TIMEZONE:America/Santiago",
  ];

  for (const ev of events) {
    const uid = `${ev.id}@profea.cl`;
    const summary = escapeIcsText(ev.title);
    const description = escapeIcsText(ev.description || "");
    const location = escapeIcsText(ev.location || "Colegio / Aula");

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${dtstamp}`);

    if (ev.allDay) {
      const dtstart = formatIcsDate(ev.startDate);
      // For all-day events, DTEND is exclusive so add 1 day if provided or next day
      const endDate = ev.endDate ? new Date(ev.endDate) : new Date(ev.startDate);
      endDate.setUTCDate(endDate.getUTCDate() + 1);
      const dtend = formatIcsDate(endDate);

      lines.push(`DTSTART;VALUE=DATE:${dtstart}`);
      lines.push(`DTEND;VALUE=DATE:${dtend}`);
    } else {
      lines.push(`DTSTART:${formatIcsDateTime(ev.startDate)}`);
      if (ev.endDate) {
        lines.push(`DTEND:${formatIcsDateTime(ev.endDate)}`);
      } else {
        // Default 1 hour duration
        const end = new Date(new Date(ev.startDate).getTime() + 60 * 60 * 1000);
        lines.push(`DTEND:${formatIcsDateTime(end)}`);
      }
    }

    lines.push(`SUMMARY:${summary}`);
    if (description) lines.push(`DESCRIPTION:${description}`);
    if (location) lines.push(`LOCATION:${location}`);
    lines.push(`CATEGORIES:${ev.category}`);
    lines.push("STATUS:CONFIRMED");

    if (ev.url) {
      lines.push(`URL:${ev.url}`);
    }

    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");

  return lines.join("\r\n");
}
