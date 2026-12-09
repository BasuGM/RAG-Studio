import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CHUNK_LIMIT, LIBRARY_TEXT_LIMIT, defaultChunks, type Chunk, type ChunkSettings,
  type Document, type DocumentDetail, type IndexEntry, type Knowledge } from "@/lib/contracts";
import { chunkDocument } from "./chunks";
import { StudioError } from "./errors";

type Index = { revision: number; digest: string; settings: ChunkSettings; entries: IndexEntry[] };
export type Snapshot = {
  version: 1;
  revision: number;
  settings: ChunkSettings;
  documents: Document[];
  index?: Index;
};
const empty = (): Snapshot => ({ version: 1, revision: 0, settings: defaultChunks, documents: [] });
const DOCUMENT_LIMIT = 100;
const sameSettings = (a: ChunkSettings, b: ChunkSettings) => a.size === b.size && a.overlap === b.overlap;

export class Library {
  private current?: Snapshot;
  private writing: Promise<unknown> = Promise.resolve();
  private preview?: { revision: number; documents: Map<string, Chunk[]> };

  constructor(readonly directory: string) {}

  async read(): Promise<Snapshot> {
    if (this.current) return this.current;
    try {
      const data: Snapshot = JSON.parse(await readFile(join(this.directory, "knowledge.json"), "utf8"));
      if (data.version !== 1 || !Array.isArray(data.documents) || !data.settings) {
        throw new Error("Unknown knowledge base format");
      }
      this.current ??= data;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        console.error(error);
        throw new StudioError("The local knowledge file could not be read. Check or back it up before starting a fresh library.", 500);
      }
      this.current ??= empty();
    }
    return this.current;
  }

  private mutate(change: (snapshot: Snapshot) => Snapshot) {
    const write = this.writing.then(async () => {
      const previous = await this.read();
      const next = change(previous);
      if (previous === next) return previous;
      await mkdir(this.directory, { recursive: true });
      const temp = join(this.directory, `.${randomUUID()}.tmp`);
      try {
        await writeFile(temp, JSON.stringify(next), { encoding: "utf8", mode: 0o600, flag: "wx", flush: true });
        await rename(temp, join(this.directory, "knowledge.json"));
        this.current = next;
      } finally {
        await rm(temp, { force: true }).catch(console.error);
      }
      return next;
    });
    this.writing = write.catch(() => undefined);
    return write;
  }

  add(documents: Document[]) {
    return this.mutate((snapshot) => {
      const ids = new Set(snapshot.documents.map(({ id }) => id));
      const additions = documents.filter(({ id }) => !ids.has(id));
      if (!additions.length) return snapshot;
      const next = snapshot.documents.concat(additions);
      if (next.length > DOCUMENT_LIMIT) throw new StudioError("This library holds up to 100 documents.", 413);
      if (next.reduce((sum, document) => sum + document.textBytes, 0) > LIBRARY_TEXT_LIMIT) {
        throw new StudioError("The library holds up to 2 MiB of extracted text. Remove a document and try again.", 413);
      }
      return { ...snapshot, documents: next, revision: snapshot.revision + 1 };
    });
  }

  configure(settings: ChunkSettings) {
    return this.mutate((snapshot) => sameSettings(snapshot.settings, settings) ? snapshot
      : { ...snapshot, settings, revision: snapshot.revision + 1 });
  }

  remove(id: string) {
    return this.mutate((snapshot) => {
      const documents = snapshot.documents.filter((document) => document.id !== id);
      if (documents.length === snapshot.documents.length) throw new StudioError("Document was removed or does not exist.", 404);
      return {
        ...snapshot, documents, revision: snapshot.revision + 1,
        index: snapshot.index && {
          ...snapshot.index, entries: snapshot.index.entries.filter((entry) => entry.documentId !== id),
        },
      };
    });
  }

  reset() {
    return this.mutate((snapshot) => ({ ...empty(), revision: snapshot.revision + 1 }));
  }

  saveIndex(index: Index, signal: AbortSignal) {
    return this.mutate((snapshot) => {
      signal.throwIfAborted();
      if (snapshot.revision !== index.revision) throw new StudioError("Documents or chunk settings changed. Rebuild again.", 409);
      return { ...snapshot, index };
    });
  }

  previewChunks(snapshot: Snapshot, document: Document) {
    if (this.preview?.revision !== snapshot.revision) this.preview = { revision: snapshot.revision, documents: new Map() };
    const chunks = this.preview.documents.get(document.id) ?? chunkDocument(document, snapshot.settings);
    this.preview.documents.set(document.id, chunks);
    return chunks;
  }

  describe(snapshot: Snapshot): Knowledge {
    const index = readyIndex(snapshot);
    return {
      documents: snapshot.documents.map((document) => ({
        id: document.id, name: document.name, bytes: document.bytes, chunks: this.previewChunks(snapshot, document).length,
      })),
      settings: snapshot.settings, revision: snapshot.revision,
      status: snapshot.documents.length === 0 ? "empty" : index ? "ready" : "stale",
      indexedDocuments: new Set(index?.entries.map(({ documentId }) => documentId)).size,
      indexedChunks: index?.entries.length ?? 0,
      dimensions: index?.entries[0]?.embedding.length ?? 0,
      embeddingDigest: index?.digest,
    };
  }

  detail(snapshot: Snapshot, id: string): DocumentDetail {
    const document = snapshot.documents.find((doc) => doc.id === id);
    if (!document) throw new StudioError("Document was removed or does not exist.", 404);
    return { ...document, preview: this.previewChunks(snapshot, document).slice(0, CHUNK_LIMIT) };
  }
}

export function readyIndex(snapshot: Snapshot) {
  return snapshot.index?.revision === snapshot.revision ? snapshot.index : undefined;
}

const runtime = globalThis as typeof globalThis & { ragStudioLibrary?: Library };
export const library = runtime.ragStudioLibrary ??= new Library(
  process.env.RAG_STUDIO_DATA_DIR ?? join(process.cwd(), ".rag-studio"),
);
