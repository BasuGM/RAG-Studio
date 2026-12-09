export async function* readLines<T>(stream: ReadableStream<Uint8Array>): AsyncGenerator<T> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      let end = pending.indexOf("\n");
      while (end >= 0) {
        const line = pending.slice(0, end).trim();
        pending = pending.slice(end + 1);
        if (line) yield JSON.parse(line) as T;
        end = pending.indexOf("\n");
      }
    }
    const line = (pending + decoder.decode()).trim();
    if (line) yield JSON.parse(line) as T;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
