"use client";

import ReactMarkdown, { type Components } from "react-markdown";
import { splitMarkdownTables } from "@/lib/text/markdown-tables";
import { cn } from "@/lib/utils";

// Los saltos de línea simples se respetan para no juntar el texto escrito a mano.
const components: Components = {
  h1: ({ children }) => <h1 className="text-xl font-bold">{children}</h1>,
  h2: ({ children }) => <h2 className="text-lg font-bold">{children}</h2>,
  h3: ({ children }) => <h3 className="text-base font-bold">{children}</h3>,
  h4: ({ children }) => <h4 className="font-bold">{children}</h4>,
  p: ({ children }) => <p className="whitespace-pre-line">{children}</p>,
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal space-y-1 pl-5">{children}</ol>,
  hr: () => <hr className="border-border" />,
};

const cellComponents: Components = { p: ({ children }) => <>{children}</> };

function Cell({ text }: { text: string }) {
  return <ReactMarkdown components={cellComponents}>{text}</ReactMarkdown>;
}

/** Muestra un documento en Markdown, tablas incluidas, sin los símbolos de marcado. */
export function DocumentMarkdown({ content, className }: { content: string; className?: string }) {
  const blocks = splitMarkdownTables(content.replace(/[ \t]+$/gm, ""));
  return (
    <div className={cn("space-y-3", className)}>
      {blocks.map((block, i) =>
        block.type === "text" ? (
          <ReactMarkdown key={i} components={components}>
            {block.text}
          </ReactMarkdown>
        ) : (
          <div key={i} className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  {block.header.map((h, c) => (
                    <th key={c} className="border border-border px-2 py-1 text-left font-semibold">
                      <Cell text={h} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((value, c) => (
                      <td key={c} className="border border-border px-2 py-1 align-top">
                        <Cell text={value} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ),
      )}
    </div>
  );
}
