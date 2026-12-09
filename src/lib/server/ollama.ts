import { CHAT_MODEL, EMBEDDING_MODEL, type ChatRequest, type GenerationMetrics, type Health } from "@/lib/contracts";
import { readLines } from "@/lib/ndjson";
import { StudioError } from "./errors";

const HEALTH_TIMEOUT = 2500;
const EMBED_TIMEOUT = 120_000;
const CHAT_TIMEOUT = 5 * 60_000;

function baseUrl() {
  const url = new URL(process.env.OLLAMA_BASE_URL ?? "http://localhost:11434");
  if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new StudioError("Set OLLAMA_BASE_URL to an HTTP loopback address such as http://localhost:11434.", 500);
  }
  return url;
}

async function ollama(path: string, signal: AbortSignal, payload?: object) {
  let response: Response;
  try {
    response = await fetch(new URL(path, baseUrl()), {
      method: payload ? "POST" : "GET",
      headers: payload ? { "Content-Type": "application/json" } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
      signal, cache: "no-store", redirect: "error",
    });
  } catch (error) {
    if (error instanceof StudioError) throw error;
    if (signal.aborted) throw signal.reason;
    throw new StudioError("Ollama is unavailable. Start Ollama on this Mac and try again.", 503);
  }
  if (!response.ok) {
    if (response.status === 404) throw new StudioError("A required Ollama model is missing. Open Settings for the pull commands.", 503);
    if (response.status === 400 && path === "/api/embed") {
      throw new StudioError("Ollama could not embed this input. Try a shorter question or a smaller chunk size.", 422);
    }
    throw new StudioError(`Ollama returned HTTP ${response.status}. Check the local server and try again.`, 502);
  }
  return response;
}

export async function health(parent?: AbortSignal): Promise<Health> {
  const timeout = AbortSignal.timeout(HEALTH_TIMEOUT);
  try {
    const result = await ollama("/api/tags", parent ? AbortSignal.any([parent, timeout]) : timeout);
    const { models } = await result.json() as { models?: { name: string; digest: string }[] };
    const embedding = models?.find(({ name }) => name === EMBEDDING_MODEL || name === `${EMBEDDING_MODEL}:latest`);
    return { connected: true, embeddingDigest: embedding?.digest, chat: !!models?.some(({ name }) => name === CHAT_MODEL) };
  } catch (error) {
    if (error instanceof StudioError && error.status === 500) throw error;
    parent?.throwIfAborted();
    return { connected: false, chat: false };
  }
}

export async function embeddings(input: string[], parent: AbortSignal) {
  const response = await ollama("/api/embed", AbortSignal.any([parent, AbortSignal.timeout(EMBED_TIMEOUT)]),
    { model: EMBEDDING_MODEL, input, truncate: false, keep_alive: "30s" });
  const { embeddings: vectors } = await response.json() as { embeddings?: number[][] };
  if (!Array.isArray(vectors) || vectors.length !== input.length
    || vectors.some((vector) => !Array.isArray(vector) || !vector.length || vector.length !== vectors[0]?.length
      || !vector.every(Number.isFinite) || vector.every((value) => value === 0))) {
    throw new StudioError("Ollama returned invalid embeddings. Check that all-minilm is installed and rebuild the index.", 502);
  }
  return vectors;
}

type ChatLine = {
  message?: { content?: string };
  done?: boolean;
  error?: string;
  prompt_eval_count?: number;
  eval_count?: number;
  eval_duration?: number;
};

export async function generate(request: ChatRequest, parent: AbortSignal, onText: (text: string) => void): Promise<GenerationMetrics> {
  const started = performance.now();
  const response = await ollama("/api/chat", AbortSignal.any([parent, AbortSignal.timeout(CHAT_TIMEOUT)]), request);
  if (!response.body) throw new StudioError("Ollama did not return a generation stream.", 502);
  for await (const line of readLines<ChatLine>(response.body)) {
    if (line.error) throw new StudioError("Ollama stopped generating. Check the local server and try again.", 502);
    if (line.message?.content) onText(line.message.content);
    if (line.done) {
      const { prompt_eval_count, eval_count, eval_duration } = line;
      return {
        elapsedMs: performance.now() - started,
        promptTokens: prompt_eval_count, outputTokens: eval_count,
        tokensPerSecond: eval_count !== undefined && eval_duration && eval_duration > 0
          ? eval_count / (eval_duration / 1e9) : undefined,
      };
    }
  }
  throw new StudioError("The Ollama stream ended early. You can retry this question.", 502);
}
