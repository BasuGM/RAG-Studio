import type { SampleId } from "@/lib/experiments";
import { z } from "zod";
import { endpoint, input, json } from "@/lib/server/http";
import { library } from "@/lib/server/knowledge";
import { isSampleId, sampleDocument, sampleIds } from "@/lib/server/samples";

export const runtime = "nodejs";

const samples = z.object({
  ids: z.array(z.custom<SampleId>(isSampleId, "Choose a built-in sample document.")).min(1).max(sampleIds.length).optional(),
});

export function POST(request: Request) {
  return endpoint(async () => {
    const { ids = sampleIds } = await input(request, samples);
    return json(library.describe(await library.add([...new Set(ids)].map(sampleDocument))));
  });
}
