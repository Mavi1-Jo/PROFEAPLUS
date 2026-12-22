/** Separa las tablas Markdown (filas con "|" y línea de guiones) del resto del texto. */
export type MarkdownBlock =
  | { type: "text"; text: string }
  | { type: "table"; header: string[]; rows: string[][] };

const isRow = (line: string) => line.trim().startsWith("|");
const isSeparator = (line: string) => /^\|[\s:|-]*-[\s:|-]*$/.test(line.trim());
const cells = (line: string) =>
  line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

export function splitMarkdownTables(content: string): MarkdownBlock[] {
  const lines = content.split("\n");
  const blocks: MarkdownBlock[] = [];
  let text: string[] = [];

  const flush = () => {
    if (text.some((l) => l.trim())) blocks.push({ type: "text", text: text.join("\n") });
    text = [];
  };

  for (let i = 0; i < lines.length; i++) {
    if (isRow(lines[i]) && i + 1 < lines.length && isSeparator(lines[i + 1])) {
      flush();
      const header = cells(lines[i]);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && isRow(lines[i]); i++) rows.push(cells(lines[i]));
      i--;
      blocks.push({ type: "table", header, rows });
    } else {
      text.push(lines[i]);
    }
  }
  flush();
  return blocks;
}
