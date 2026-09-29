declare module "pdf-parse/lib/pdf-parse.js" {
  import type pdfParse from "pdf-parse";
  type PdfParseFnType = (
    dataBuffer: Buffer | Uint8Array,
    options?: pdfParse.Options
  ) => Promise<pdfParse.Result>;
  const pdfParseFn: PdfParseFnType & { default?: PdfParseFnType };
  export default pdfParseFn;
}
