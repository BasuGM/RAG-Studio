import { z } from "zod";

export const EMBEDDING_MODEL = "all-minilm";
export const CHAT_MODEL = "qwen2.5:1.5b";
export const FILE_LIMIT = 5 * 1024 ** 2;
export const DOCUMENT_TEXT_LIMIT = 1024 ** 2;
export const LIBRARY_TEXT_LIMIT = 2 * 1024 ** 2;
export const CHUNK_LIMIT = 1000;

export const chunkSettingsSchema = z.object({
  size: z.number().int().min(64).max(224),
  overlap: z.number().int().min(0),
}).refine(({ size, overlap }) => overlap <= Math.floor(size / 2), {
  path: ["overlap"],
  message: "Overlap must be at most half the chunk size.",
});
export type ChunkSettings = z.infer<typeof chunkSettingsSchema>;
export const defaultChunks: ChunkSettings = { size: 160, overlap: 20 };

export const querySettingsSchema = z.object({
  topK: z.number().int().min(1).max(5),
  temperature: z.number().min(0).max(1),
  context: z.number().int().min(1024).max(4096),
  output: z.number().int().min(64).max(512),
  rag: z.boolean(),
});
export type QuerySettings = z.infer<typeof querySettingsSchema>;
export const defaultQuery: QuerySettings = {
  topK: 3, temperature: 0.2, context: 2048, output: 256, rag: true,
};
export const querySchema = z.object({
  question: z.string().trim().min(1, "Enter a question.").max(16_384, "Shorten your question."),
  settings: querySettingsSchema,
});

export type PageText = { page?: number; text: string };
export type Document = {
  id: string;
  name: string;
  bytes: number;
  textBytes: number;
  pages: PageText[];
};
export type Chunk = {
  id: string;
  documentId: string;
  documentName: string;
  ordinal: number;
  page?: number;
  text: string;
  tokens: number;
};
export type IndexEntry = Chunk & { embedding: number[] };
export type DocumentSummary = Pick<Document, "id" | "name" | "bytes"> & { chunks: number };
export type DocumentDetail = Document & { preview: Chunk[] };
export type Knowledge = {
  documents: DocumentSummary[];
  settings: ChunkSettings;
  revision: number;
  status: "empty" | "stale" | "ready";
  indexedDocuments: number;
  indexedChunks: number;
  dimensions: number;
  embeddingDigest?: string;
};
export type Health = { connected: boolean; embeddingDigest?: string; chat: boolean };

export type Coordinates = { x: number; y: number };
export type Point = Coordinates & { id: string; documentId: string; documentName: string; ordinal: number };
export type Projection = { points: Point[]; variance: number | null };
export type Source = Chunk & { rank: number; score: number; sourceId: string };
export type Variant = "rag" | "baseline";
export type ChatRequest = {
  model: string;
  messages: { role: "system" | "user"; content: string }[];
  options: { temperature: number; num_ctx: number; num_predict: number };
  stream: true;
};
export type Budget = { estimatedPrompt: number; reservedOutput: number; context: number };
export type GenerationMetrics = {
  elapsedMs: number;
  promptTokens?: number;
  outputTokens?: number;
  tokensPerSecond?: number;
};
export type QueryMetrics = {
  indexedDocuments: number;
  indexedChunks: number;
  dimensions: number;
  embeddingMs?: number;
  retrievalMs?: number;
};
export type QueryEvent =
  | { type: "retrieval"; sources: Source[]; queryPoint: Coordinates | null; metrics: QueryMetrics }
  | { type: "prompt"; variant: Variant; request: ChatRequest; budget: Budget }
  | { type: "delta"; variant: Variant; text: string }
  | { type: "generation"; variant: Variant; metrics: GenerationMetrics }
  | { type: "done"; elapsedMs: number }
  | { type: "error"; message: string };
export type BuildEvent =
  | { type: "progress"; completed: number; total: number }
  | { type: "done"; knowledge: Knowledge }
  | { type: "error"; message: string };
