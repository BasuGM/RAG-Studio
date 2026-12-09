import { querySchema, type QueryEvent } from "@/lib/contracts";
import { endpoint, input, stream } from "@/lib/server/http";
import { query } from "@/lib/server/pipeline";

export const runtime = "nodejs";

export function POST(request: Request) {
  return endpoint(async () => {
    const { question, settings } = await input(request, querySchema);
    return stream<QueryEvent>(request, (send, signal) => query(question, settings, send, signal));
  });
}
