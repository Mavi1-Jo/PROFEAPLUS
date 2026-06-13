import { describe, it, expect } from "vitest";
import { markdownToDocxParagraphs } from "./document-export";

// Helper function to extract relevant information from the generated Paragraph object
// because docx internal representation is quite complex.
function extractParagraphInfo(p: any) {
  const info: any = {};

  if (p.properties && p.properties.root) {
    for (const prop of p.properties.root) {
      if (prop.rootKey === "w:pStyle" && prop.root && prop.root[0] && prop.root[0].root) {
        info.heading = prop.root[0].root.val.value;
      }
      if (prop.rootKey === "w:spacing" && prop.root && prop.root[0] && prop.root[0].root) {
        info.spacing = {
          before: prop.root[0].root.before?.value,
          after: prop.root[0].root.after?.value,
        };
      }
      if (prop.rootKey === "w:ind" && prop.root && prop.root[0] && prop.root[0].root) {
        info.indent = {
          left: prop.root[0].root.left?.value,
        };
      }
      if (prop.rootKey === "w:jc" && prop.root && prop.root[0] && prop.root[0].root) {
         info.alignment = prop.root[0].root.val.value;
      }
    }
  }

  const textRuns = p.root.filter((r: any) => r.rootKey === "w:r");
  if (textRuns.length > 0) {
     const tNode = textRuns[0].root.find((n: any) => n.rootKey === "w:t");
     if (tNode && tNode.root) {
        info.text = tNode.root.find((n: any) => typeof n === "string");
     }
  }

  return info;
}

describe("markdownToDocxParagraphs", () => {
  it("should format Heading 1 correctly", () => {
    const result = markdownToDocxParagraphs("# Heading 1 Test");
    expect(result.length).toBe(1);
    const info = extractParagraphInfo(result[0]);
    expect(info.heading).toBe("Heading1");
    expect(info.text).toBe("Heading 1 Test");
    expect(info.spacing).toEqual({ before: 300, after: 120 });
  });

  it("should format Heading 2 correctly", () => {
    const result = markdownToDocxParagraphs("## Heading 2 Test");
    expect(result.length).toBe(1);
    const info = extractParagraphInfo(result[0]);
    expect(info.heading).toBe("Heading2");
    expect(info.text).toBe("Heading 2 Test");
    expect(info.spacing).toEqual({ before: 280, after: 100 });
  });

  it("should format Heading 3 correctly", () => {
    const result = markdownToDocxParagraphs("### Heading 3 Test");
    expect(result.length).toBe(1);
    const info = extractParagraphInfo(result[0]);
    expect(info.heading).toBe("Heading3");
    expect(info.text).toBe("Heading 3 Test");
    expect(info.spacing).toEqual({ before: 200, after: 80 });
  });

  it("should format bullet lists correctly with '-'", () => {
    const result = markdownToDocxParagraphs("- Bullet item");
    expect(result.length).toBe(1);
    const info = extractParagraphInfo(result[0]);
    expect(info.text).toBe("•  Bullet item");
    expect(info.spacing).toEqual({ before: 40, after: 40 });
    expect(info.indent).toEqual({ left: 360 });
  });

  it("should format bullet lists correctly with '*'", () => {
    const result = markdownToDocxParagraphs("* Star bullet item");
    expect(result.length).toBe(1);
    const info = extractParagraphInfo(result[0]);
    expect(info.text).toBe("•  Star bullet item");
    expect(info.spacing).toEqual({ before: 40, after: 40 });
    expect(info.indent).toEqual({ left: 360 });
  });

  it("should format empty lines with spacing", () => {
    const result = markdownToDocxParagraphs("");
    expect(result.length).toBe(1);
    const info = extractParagraphInfo(result[0]);
    expect(info.spacing).toEqual({ before: 80, after: 80 });
    expect(info.text).toBeUndefined();
  });

  it("should format normal text paragraphs correctly", () => {
    const result = markdownToDocxParagraphs("This is a normal paragraph.");
    expect(result.length).toBe(1);
    const info = extractParagraphInfo(result[0]);
    expect(info.text).toBe("This is a normal paragraph.");
    expect(info.spacing).toEqual({ before: 80, after: 80 });
    expect(info.alignment).toBe("both"); // "both" is the internal representation for JUSTIFIED
  });

  it("should handle multiple lines with mixed content", () => {
    const markdown = [
      "# Title",
      "This is an intro.",
      "",
      "## Subtitle",
      "- Point 1",
      "- Point 2",
      "",
      "### Section",
      "End of document."
    ].join("\n");

    const result = markdownToDocxParagraphs(markdown);
    expect(result.length).toBe(9);

    const titleInfo = extractParagraphInfo(result[0]);
    expect(titleInfo.heading).toBe("Heading1");

    const introInfo = extractParagraphInfo(result[1]);
    expect(introInfo.alignment).toBe("both");

    const emptyInfo = extractParagraphInfo(result[2]);
    expect(emptyInfo.text).toBeUndefined();

    const subtitleInfo = extractParagraphInfo(result[3]);
    expect(subtitleInfo.heading).toBe("Heading2");

    const point1Info = extractParagraphInfo(result[4]);
    expect(point1Info.indent).toEqual({ left: 360 });

    const sectionInfo = extractParagraphInfo(result[7]);
    expect(sectionInfo.heading).toBe("Heading3");

    const endInfo = extractParagraphInfo(result[8]);
    expect(endInfo.text).toBe("End of document.");
  });

  it("should correctly handle trailing spaces", () => {
    const result = markdownToDocxParagraphs("## Heading with spaces   ");
    expect(result.length).toBe(1);
    const info = extractParagraphInfo(result[0]);
    expect(info.heading).toBe("Heading2");
    expect(info.text).toBe("Heading with spaces");
  });
});
