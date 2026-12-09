import { chunkSettingsSchema } from "@/lib/contracts";
import { endpoint, input, json, localRequest } from "@/lib/server/http";
import { library } from "@/lib/server/knowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return endpoint(async () => {
    localRequest(request);
    return json(library.describe(await library.read()));
  });
}

export function PATCH(request: Request) {
  return endpoint(async () => {
    const settings = await input(request, chunkSettingsSchema);
    return json(library.describe(await library.configure(settings)));
  });
}

export function DELETE(request: Request) {
  return endpoint(async () => {
    localRequest(request);
    return json(library.describe(await library.reset()));
  });
}
