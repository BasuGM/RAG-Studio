import { randomUUID } from "node:crypto";
import { DOCUMENT_TEXT_LIMIT, FILE_LIMIT, type Document, type PageText } from "@/lib/contracts";
import { StudioError } from "./errors";

const PAGE_LIMIT = 200;

export function normalizeText(text: string) {
  return text.replace(/\r\n?/g, "\n").replace(/[^\S\n]+/gu, " ").replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n").trim();
}

export function makeDocument(name: string, rawPages: PageText[], bytes: number, id: string = randomUUID()): Document {
  const pages = rawPages.map(({ page, text }) => ({ page, text: normalizeText(text) }))
    .filter(({ text }) => text.length > 0);
  const textBytes = pages.reduce((total, { text }) => total + Buffer.byteLength(text), 0);
  if (!textBytes) throw new StudioError("This document has no extractable text. Scanned PDFs require OCR before upload.");
  if (textBytes > DOCUMENT_TEXT_LIMIT) throw new StudioError("Extracted text exceeds 1 MiB. Split this document into smaller files.", 413);
  return { id, name, bytes, textBytes, pages };
}

export async function parseDocument(filename: string, bytes: Uint8Array) {
  const name = filename.split(/[\\/]/).at(-1)?.trim() ?? "";
  if (!/\.(pdf|txt|md|markdown)$/i.test(name) || name.length > 180) {
    throw new StudioError("Choose a PDF, TXT, or Markdown file with a name up to 180 characters.", 415);
  }
  if (bytes.length > FILE_LIMIT) throw new StudioError("Files must be 5 MiB or smaller.", 413);
  if (bytes.length === 0) throw new StudioError("This file is empty.");
  if (!/\.pdf$/i.test(name)) {
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new StudioError("Save this document as UTF-8 text and upload it again.");
    }
    if (text.includes("\0")) throw new StudioError("This file does not contain plain UTF-8 text.");
    return makeDocument(name, [{ text }], bytes.length);
  }

  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: bytes });
  try {
    const info = await parser.getInfo();
    if (info.total > PAGE_LIMIT) throw new StudioError("PDFs can contain up to 200 pages. Split this document first.", 413);
    const result = await parser.getText({ pageJoiner: "" });
    return makeDocument(name, result.pages.map(({ num, text }) => ({ page: num, text })), bytes.length);
  } catch (error) {
    if (error instanceof StudioError) throw error;
    throw new StudioError("Could not read this PDF. Check that it opens locally and is unlocked.");
  } finally {
    await parser.destroy();
  }
}
