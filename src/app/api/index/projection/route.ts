import { endpoint, json, localRequest } from "@/lib/server/http";
import { library, readyIndex } from "@/lib/server/knowledge";
import { fitProjection } from "@/lib/server/vectors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return endpoint(async () => {
    localRequest(request);
    const index = readyIndex(await library.read());
    return json(index ? fitProjection(index.entries).projection : { points: [], variance: null });
  });
}
