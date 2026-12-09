import { endpoint, json, localRequest } from "@/lib/server/http";
import { library } from "@/lib/server/knowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export function GET(request: Request, { params }: Context) {
  return endpoint(async () => {
    localRequest(request);
    return json(library.detail(await library.read(), (await params).id));
  });
}

export function DELETE(request: Request, { params }: Context) {
  return endpoint(async () => {
    localRequest(request);
    return json(library.describe(await library.remove((await params).id)));
  });
}
