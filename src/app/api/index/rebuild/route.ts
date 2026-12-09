import type { BuildEvent } from "@/lib/contracts";
import { endpoint, localRequest, stream } from "@/lib/server/http";
import { rebuild } from "@/lib/server/pipeline";

export const runtime = "nodejs";

export function POST(request: Request) {
  return endpoint(async () => {
    localRequest(request);
    return stream<BuildEvent>(request, rebuild);
  });
}
