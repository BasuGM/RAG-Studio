import { endpoint, json, localRequest } from "@/lib/server/http";
import { health } from "@/lib/server/ollama";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return endpoint(async () => {
    localRequest(request);
    return json(await health());
  });
}
