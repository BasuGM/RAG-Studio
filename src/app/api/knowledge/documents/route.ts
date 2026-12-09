import { FILE_LIMIT } from "@/lib/contracts";
import { parseDocument } from "@/lib/server/documents";
import { endpoint, json, localRequest, readBody } from "@/lib/server/http";
import { library } from "@/lib/server/knowledge";

export const runtime = "nodejs";

export function POST(request: Request) {
  return endpoint(async () => {
    localRequest(request);
    const name = new URL(request.url).searchParams.get("name") ?? "";
    const document = await parseDocument(name, await readBody(request, FILE_LIMIT));
    return json(library.describe(await library.add([document])), 201);
  });
}
