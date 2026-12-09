import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chunkSettingsSchema, defaultQuery, querySchema, type IndexEntry } from "@/lib/contracts";
import { validCitationParts } from "@/lib/presentation";
import { chunkDocument } from "@/lib/server/chunks";
import { makeDocument, parseDocument } from "@/lib/server/documents";
import { Library, readyIndex } from "@/lib/server/knowledge";
import { rebuild } from "@/lib/server/pipeline";
import { baselinePrompt, groundedPrompt } from "@/lib/server/prompts";
import { miniTokens } from "@/lib/server/tokenizers";
import { cosine, fitProjection, rankEntries } from "@/lib/server/vectors";

const passage = "The Northstar policy grants twenty three annual paid leave days.";
const chunk = (id: string, embedding: number[], text = passage): IndexEntry => ({
  id, documentId: "leave", documentName: "leave.md", ordinal: 1, text, tokens: miniTokens(text), embedding,
});

describe("chunking and documents", () => {
  it("validates the supported configuration and trims questions", () => {
    expect(chunkSettingsSchema.safeParse({ size: 64, overlap: 32 }).success).toBe(true);
    expect(chunkSettingsSchema.safeParse({ size: 64, overlap: 33 }).success).toBe(false);
    expect(chunkSettingsSchema.safeParse({ size: 225, overlap: 20 }).success).toBe(false);
    expect(querySchema.safeParse({ question: "  ", settings: defaultQuery }).success).toBe(false);
    expect(querySchema.safeParse({ question: "why?", settings: { ...defaultQuery, context: 4097 } }).success).toBe(false);
  });

  it("keeps original text, repeats the requested overlap, and preserves pages", () => {
    const words = Array.from({ length: 100 }, (_, i) => ["the", "path", "to", "our", "map"][i % 5]);
    const raw = words.join(" ");
    const document = makeDocument("map.pdf", [{ page: 1, text: raw }, { page: 3, text: "Another page." }], 113);
    const pieces = chunkDocument(document, { size: 64, overlap: 10 });
    expect(pieces.map(({ page }) => page)).toEqual([1, 1, 3]);
    expect(pieces[0].text).toBe(words.slice(0, 64).join(" "));
    expect(pieces[1].text).toBe(words.slice(54).join(" "));
    expect(pieces.every(({ text, tokens }) => miniTokens(text) === tokens && tokens <= 64)).toBe(true);
    expect(chunkDocument(document, { size: 64, overlap: 0 })[1].text).toBe(words.slice(64).join(" "));
  });

  it("makes progress with long unbroken text and retains all characters", () => {
    const text = "!".repeat(303);
    const doc = makeDocument("symbols.txt", [{ text }], 303);
    const pieces = chunkDocument(doc, { size: 64, overlap: 0 });
    expect(pieces.map((piece) => piece.text).join("")).toBe(text);
    expect(pieces.every(({ tokens }) => tokens <= 64)).toBe(true);
  });

  it("parses page text from a real PDF and rejects unreadable files", async () => {
    const file = pdf(["Alpha was on page one.", "Bravo was on page two."]);
    const parsed = await parseDocument("example.pdf", file);
    expect(parsed.pages).toEqual([
      { page: 1, text: "Alpha was on page one." }, { page: 2, text: "Bravo was on page two." },
    ]);
    await expect(parseDocument("scanned.pdf", pdf([""]))).rejects.toThrow(/no extractable text/);
    await expect(parseDocument("bad.txt", Buffer.from([0xff]))).rejects.toThrow(/UTF-8/);
    await expect(parseDocument("bad.zip", file)).rejects.toThrow(/Choose a PDF/);
  });
});

describe("retrieval and generation", () => {
  it("ranks by original-vector cosine with deterministic ties and rejects invalid dimensions", () => {
    expect(cosine([1, 0], [1, 1])).toBeCloseTo(Math.SQRT1_2);
    expect(cosine([1, 0], [-1, 0])).toBe(-1);
    expect(cosine([], [])).toBeNull();
    expect(cosine([1], [1, 2])).toBeNull();
    expect(cosine([0, 0], [1, 2])).toBeNull();
    const ranked = rankEntries([1, 0], [chunk("z", [1, 0]), chunk("a", [1, 0]), chunk("n", [-1, 0]), chunk("x", [0, 0])]);
    expect(ranked.map(({ entry }) => entry.id)).toEqual(["a", "z", "n"]);
  });

  it("maps a query through the fitted document PCA and handles tiny datasets", () => {
    expect(fitProjection([]).projection).toEqual({ points: [], variance: null });
    expect(fitProjection([chunk("only", [1, 0])]).transform([1, 0])).toBeNull();
    expect(fitProjection([chunk("0", [1, 0]), chunk("1", [1, 0])]).projection.variance).toBeNull();
    const entries = [chunk("first", [1, 0]), chunk("second", [-1, 0])];
    const fitted = fitProjection(entries);
    expect(fitted.projection.variance).toBeCloseTo(1);
    expect(fitted.transform([1, 0])?.x).toBeCloseTo(fitted.projection.points[0].x);
    expect(fitProjection(entries)).toBe(fitted);
  });

  it("packs sources in rank order under the budget and constructs comparable requests", () => {
    const question = "How much leave do we receive?";
    const settings = { ...defaultQuery, context: 1024, output: 512, topK: 1 };
    const grounded = groundedPrompt(question, settings, [
      { entry: chunk("long", [1, 0], "word ".repeat(2000)), score: 1 },
      { entry: chunk("short", [1, 0]), score: 0.9 },
      { entry: chunk("extra", [0, 1], "Irrelevant"), score: 0 },
    ]);
    const baseline = baselinePrompt(question, settings);
    expect(grounded.sources).toMatchObject([{ id: "short", rank: 2, sourceId: "S1" }]);
    expect(grounded.budget.estimatedPrompt + grounded.budget.reservedOutput).toBeLessThanOrEqual(settings.context);
    expect(baseline.request.options).toEqual(grounded.request.options);
    expect(baseline.request.model).toEqual(grounded.request.model);
    expect(baseline.request.messages[1].content).toBe(question);
    expect(grounded.request.messages[1].content).toContain(`"id":"S1"`);
    expect(grounded.request.messages[1].content).toContain(question);
    expect(baseline.request.messages[1].content).not.toContain(passage);
    expect(() => baselinePrompt("word ".repeat(1024), settings)).toThrow(/context budget/);
  });

  it("links only the source identifiers actually included", () => {
    expect(validCitationParts("23 days [S1] [S2].", new Set(["S1"])).map((part) => part.citation))
      .toEqual([undefined, "S1", undefined, undefined, undefined]);
  });
});

const directories: string[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(directories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

it("retains the last committed index on failed rebuilds and reuses compatible embeddings", async () => {
  const directory = await mkdtemp(join(tmpdir(), "rag-studio-unit-"));
  directories.push(directory);
  const library = new Library(directory);
  const doc = makeDocument("test.txt", [{ text: passage }], 100);
  await library.add([doc]);
  let fail = false;
  let embeds = 0;
  vi.stubGlobal("fetch", async (url: URL, config: RequestInit) => {
    if (url.pathname === "/api/tags") return Response.json({ models: [{ name: "all-minilm:latest", digest: "v1" }] });
    embeds++;
    if (fail) return new Response(null, { status: 500 });
    const { input } = JSON.parse(String(config.body)) as { input: string[] };
    return Response.json({ embeddings: input.map(() => [1, 0]) });
  });
  const signal = new AbortController().signal;
  await rebuild(() => {}, signal, library);
  expect(embeds).toBe(1);
  await rebuild(() => {}, signal, library);
  expect(embeds).toBe(1);
  const fromDisk = new Library(directory);
  expect(readyIndex(await fromDisk.read())?.entries).toHaveLength(1);
  await fromDisk.configure({ size: 100, overlap: 5 });
  const before = await readFile(join(directory, "knowledge.json"), "utf8");
  fail = true;
  await expect(rebuild(() => {}, signal, fromDisk)).rejects.toThrow(/Ollama returned HTTP 500/);
  expect(await readFile(join(directory, "knowledge.json"), "utf8")).toBe(before);
  expect(readyIndex(await fromDisk.read())).toBeUndefined();
  await fromDisk.remove(doc.id);
  expect((await fromDisk.read()).index?.entries).toHaveLength(0);
});

function pdf(pageTexts: string[]) {
  const pageRefs = pageTexts.map((_, i) => `${4 + i * 2} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageRefs}] /Count ${pageTexts.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (const [i, text] of pageTexts.entries()) {
    const stream = `BT /F1 16 Tf 20 120 Td (${text}) Tj ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 180] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    );
  }
  let data = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = Buffer.byteLength(data);
    data += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  const xref = Buffer.byteLength(data);
  data += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join("")}`;
  data += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(data);
}
