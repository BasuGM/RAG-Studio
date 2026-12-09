import { readLines } from "./ndjson";

export function jsonBody(value: unknown): RequestInit {
  return { headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) };
}

async function requireOk(response: Response) {
  if (response.ok) return response;
  const result = await response.json().catch(() => null) as { error?: string } | null;
  throw new Error(result?.error ?? `The local server returned HTTP ${response.status}.`);
}

export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await requireOk(await fetch(url, { ...init, cache: "no-store" }));
  return response.json();
}

export async function* requestEvents<T>(url: string, init: RequestInit) {
  const response = await requireOk(await fetch(url, { ...init, cache: "no-store" }));
  if (!response.body) throw new Error("The local server did not return a stream.");
  yield* readLines<T>(response.body);
}

export const errorText = (error: unknown) => error instanceof Error ? error.message : "The request could not be completed.";
