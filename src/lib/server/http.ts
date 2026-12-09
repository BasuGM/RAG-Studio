import type { ZodType } from "zod";
import { StudioError, publicMessage } from "./errors";

const noCache = { "Cache-Control": "no-store" };

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: noCache });
}

export async function endpoint(task: () => Promise<Response>) {
  try { return await task(); }
  catch (error) { return json({ error: publicMessage(error) }, error instanceof StudioError ? error.status : 500); }
}

export function localRequest(request: Request) {
  const host = request.headers.get("host") ?? new URL(request.url).host;
  const origin = request.headers.get("origin");
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/i.test(host) || (origin && origin !== `http://${host}`)) {
    throw new StudioError("This action is available from the local Studio only.", 403);
  }
}

export async function readBody(request: Request, limit: number) {
  const claimed = Number(request.headers.get("content-length") ?? 0);
  if (claimed > limit) throw new StudioError("This upload exceeds the allowed size.", 413);
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) throw new StudioError("This upload exceeds the allowed size.", 413);
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  return new Uint8Array(Buffer.concat(chunks, length));
}

export async function input<T>(request: Request, schema: ZodType<T>): Promise<T> {
  localRequest(request);
  const bytes = await readBody(request, 80_000);
  let value: unknown;
  try { value = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new StudioError("Send a valid JSON request."); }
  const result = schema.safeParse(value);
  if (!result.success) throw new StudioError(result.error.issues[0].message);
  return result.data;
}

export function stream<T>(request: Request, run: (send: (event: T) => void, signal: AbortSignal) => Promise<void>) {
  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal]);
  const encoder = new TextEncoder();
  return new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      function send(event: T | { type: "error"; message: string }) {
        if (!signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }
      void run(send, signal).catch((error: unknown) => {
        if (signal.aborted) return;
        const message = error instanceof Error && error.name === "TimeoutError"
          ? "Ollama took too long to respond. Check it is running and try again."
          : publicMessage(error);
        send({ type: "error", message });
      }).finally(() => {
        if (!abort.signal.aborted) controller.close();
      });
    },
    cancel() { abort.abort(); },
  }), { headers: { ...noCache, "Content-Type": "application/x-ndjson; charset=utf-8", "X-Accel-Buffering": "no" } });
}
