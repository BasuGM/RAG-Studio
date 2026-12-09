import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";

const appPort = Number(process.env.RAG_TEST_PORT ?? 3180);
const mockPort = appPort + 1;
const data = await mkdtemp(join(tmpdir(), "rag-studio-e2e-"));
const messages = [];
let cancelled = 0;
let online = true;
let app;

function json(response, value, status = 200) {
  response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(value));
}

async function restart() {
  if (app && app.exitCode === null && app.signalCode === null) {
    const exited = once(app, "exit");
    app.kill();
    await exited;
  }
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)], {
    stdio: "inherit",
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", RAG_STUDIO_DATA_DIR: data, OLLAMA_BASE_URL: `http://127.0.0.1:${mockPort}` },
  });
  for (let attempt = 0; attempt < 70; attempt++) {
    try {
      const response = await fetch(`http://127.0.0.1:${appPort}/api/knowledge`);
      if (response.ok) return;
    } catch {
      // The Next.js child has not bound its port yet.
    }
    await setTimeout(100);
  }
  throw new Error("The test app did not become ready.");
}

function vector(text) {
  return [
    0.3 + (text.match(/leave|vacation/gi)?.length ?? 0),
    0.4 + (text.match(/remote|office/gi)?.length ?? 0),
    0.1 + (text.match(/auth|token|password/gi)?.length ?? 0),
    0.2 + (text.match(/request|retry|error/gi)?.length ?? 0),
  ];
}

const mock = createServer(async (request, response) => {
  try {
    switch (request.url) {
      case "/__test/restart":
        if (request.method !== "POST") return json(response, {}, 405);
        await restart();
        return json(response, {});
      case "/__test/online": online = true; return json(response, {});
      case "/__test/offline": online = false; return json(response, {});
      case "/__test/cancelled": return json(response, cancelled);
      case "/__test/calls":
        if (request.method === "DELETE") {
          messages.length = 0;
          cancelled = 0;
        }
        return json(response, messages);
      case "/api/tags":
        return json(response, online ? { models: [
          { name: "all-minilm:latest", digest: "mock-minilm" }, { name: "qwen2.5:1.5b", digest: "mock-qwen" },
        ] } : {}, online ? 200 : 503);
    }

    if (!online) return json(response, {}, 503);
    let body = "";
    for await (const bytes of request) body += bytes;
    const payload = JSON.parse(body);
    if (request.url === "/api/embed") return json(response, { embeddings: payload.input.map(vector) });
    if (request.url !== "/api/chat") return json(response, {}, 404);

    messages.push(payload);
    response.writeHead(200, { "Content-Type": "application/x-ndjson" });
    const grounded = payload.messages[1].content.startsWith("Reference passages");
    const slow = payload.messages[1].content.includes("Please stream slowly");
    const emit = (value) => response.write(JSON.stringify(value) + "\n");
    emit({ message: { content: grounded ? "The policy grants " : "The question needs " }, done: false });
    const timer = globalThis.setTimeout(() => {
      emit({ message: { content: grounded ? "23 days [S1]." : "company-specific information." }, done: false });
      emit({ done: true, prompt_eval_count: 113, eval_count: 8, eval_duration: 2e8 });
      response.end();
    }, slow ? 7000 : 65);
    response.on("close", () => {
      if (!response.writableFinished) cancelled++;
      globalThis.clearTimeout(timer);
    });
  } catch (error) {
    console.error(error);
    if (!response.headersSent) json(response, {}, 500);
    else response.end();
  }
});
mock.listen(mockPort, "127.0.0.1");
await once(mock, "listening");
await restart();

async function shutdown() {
  app?.kill();
  mock.close();
  await rm(data, { recursive: true, force: true });
  process.exit(0);
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
