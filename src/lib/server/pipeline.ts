import { CHUNK_LIMIT, type BuildEvent, type IndexEntry, type QueryEvent, type QuerySettings } from "@/lib/contracts";
import { StudioError } from "./errors";
import { library, readyIndex, type Library } from "./knowledge";
import { embeddings, generate, health } from "./ollama";
import { baselinePrompt, groundedPrompt } from "./prompts";
import { miniTokens } from "./tokenizers";
import { fitProjection, rankEntries } from "./vectors";

const runtime = globalThis as typeof globalThis & { ragStudioModelBusy?: boolean };
const BATCH_SIZE = 16;

async function exclusive<T>(task: () => Promise<T>) {
  if (runtime.ragStudioModelBusy) throw new StudioError("Ollama is already running a Studio operation. Wait for it to finish or stop generation.", 409);
  runtime.ragStudioModelBusy = true;
  try { return await task(); }
  finally { runtime.ragStudioModelBusy = false; }
}

export async function rebuild(send: (event: BuildEvent) => void, signal: AbortSignal, store: Library = library) {
  return exclusive(async () => {
    const snapshot = await store.read();
    if (!snapshot.documents.length) throw new StudioError("Add a document or load the sample library before building the index.");
    const chunks = [];
    for (const document of snapshot.documents) {
      chunks.push(...store.previewChunks(snapshot, document));
      if (chunks.length > CHUNK_LIMIT) {
        throw new StudioError("The index exceeds 1,000 chunks. Increase chunk size, reduce overlap, or remove a document.", 413);
      }
    }
    if (!chunks.length) throw new StudioError("The library contains no text that all-minilm can tokenize.");
    const connection = await health(signal);
    if (!connection.connected) throw new StudioError("Start Ollama before building the index.", 503);
    if (!connection.embeddingDigest) throw new StudioError("Install the embedding model with ollama pull all-minilm.", 503);

    const cached = new Map<string, number[]>();
    const previous = snapshot.index;
    if (previous?.digest === connection.embeddingDigest && previous.settings.size === snapshot.settings.size
      && previous.settings.overlap === snapshot.settings.overlap) {
      for (const entry of previous.entries) cached.set(entry.text, entry.embedding);
    }

    send({ type: "progress", completed: 0, total: chunks.length });
    const entries: IndexEntry[] = [];
    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
      signal.throwIfAborted();
      const batch = chunks.slice(i, i + BATCH_SIZE);
      const missing = [...new Set(batch.map(({ text }) => text).filter((text) => !cached.has(text)))];
      if (missing.length) {
        const vectors = await embeddings(missing, signal);
        missing.forEach((text, index) => cached.set(text, vectors[index]));
      }
      for (const chunk of batch) {
        entries.push({ ...chunk, embedding: cached.get(chunk.text)! });
      }
      send({ type: "progress", completed: entries.length, total: chunks.length });
    }
    const dimension = entries[0].embedding.length;
    if (entries.some(({ embedding }) => embedding.length !== dimension)
      || (await health(signal)).embeddingDigest !== connection.embeddingDigest) {
      throw new StudioError("The embedding model changed during indexing. Rebuild again.", 409);
    }
    const next = await store.saveIndex({
      revision: snapshot.revision, settings: snapshot.settings, digest: connection.embeddingDigest, entries,
    }, signal);
    send({ type: "done", knowledge: store.describe(next) });
  });
}

export async function query(question: string, settings: QuerySettings, send: (event: QueryEvent) => void,
  signal: AbortSignal, store: Library = library) {
  return exclusive(async () => {
    const start = performance.now();
    const plain = baselinePrompt(question, settings);
    const snapshot = await store.read();
    const connection = await health(signal);
    if (!connection.connected) throw new StudioError("Start Ollama to ask a question.", 503);
    if (!connection.chat) throw new StudioError("Install the chat model with ollama pull qwen2.5:1.5b.", 503);

    const index = readyIndex(snapshot);
    const entries = index?.entries ?? [];
    const counts = {
      indexedDocuments: new Set(entries.map(({ documentId }) => documentId)).size,
      indexedChunks: entries.length,
      dimensions: entries[0]?.embedding.length ?? 0,
    };

    if (settings.rag) {
      if (!snapshot.documents.length) throw new StudioError("Load documents and build the index, or switch RAG off for a baseline response.");
      if (!index || !entries.length || index.digest !== connection.embeddingDigest) {
        throw new StudioError("Build the current embedding index before using RAG.", 409);
      }
      groundedPrompt(question, settings, []);
      if (miniTokens(question) > 254) throw new StudioError("Shorten the question to fit the all-minilm embedding window.", 422);

      const embeddingStart = performance.now();
      const [vector] = await embeddings([question], signal);
      const embeddingMs = performance.now() - embeddingStart;
      if (vector.length !== counts.dimensions) throw new StudioError("Embedding dimensions changed. Rebuild the index.", 409);
      const retrievalStart = performance.now();
      const grounded = groundedPrompt(question, settings, rankEntries(vector, entries));
      const retrievalMs = performance.now() - retrievalStart;
      const queryPoint = fitProjection(entries).transform(vector);
      send({ type: "retrieval", sources: grounded.sources, queryPoint, metrics: { ...counts, embeddingMs, retrievalMs } });
      send({ type: "prompt", variant: "rag", request: grounded.request, budget: grounded.budget });
      const metrics = await generate(grounded.request, signal, (text) => send({ type: "delta", variant: "rag", text }));
      send({ type: "generation", variant: "rag", metrics });
    } else {
      send({ type: "retrieval", sources: [], queryPoint: null, metrics: counts });
    }

    signal.throwIfAborted();
    send({ type: "prompt", variant: "baseline", request: plain.request, budget: plain.budget });
    const metrics = await generate(plain.request, signal, (text) => send({ type: "delta", variant: "baseline", text }));
    send({ type: "generation", variant: "baseline", metrics });
    send({ type: "done", elapsedMs: performance.now() - start });
  });
}
