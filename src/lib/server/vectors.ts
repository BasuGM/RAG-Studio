import { PCA } from "ml-pca";
import type { Coordinates, IndexEntry, Projection } from "@/lib/contracts";

export function cosine(a: number[], b: number[]): number | null {
  if (!a.length || a.length !== b.length) return null;
  let aa = 0;
  let bb = 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    aa += a[i] * a[i];
    bb += b[i] * b[i];
    dot += a[i] * b[i];
  }
  if (aa === 0 || bb === 0) return null;
  const score = dot / (Math.sqrt(aa) * Math.sqrt(bb));
  return Number.isFinite(score) ? Math.max(-1, Math.min(1, score)) : null;
}

export function rankEntries(query: number[], entries: IndexEntry[]) {
  return entries.flatMap((entry) => {
    const score = cosine(query, entry.embedding);
    return score === null ? [] : [{ entry, score }];
  }).sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id));
}

type Fitted = { projection: Projection; transform: (vector: number[]) => Coordinates | null };
const projectionCache = new WeakMap<IndexEntry[], Fitted>();

export function fitProjection(entries: IndexEntry[]): Fitted {
  const cached = projectionCache.get(entries);
  if (cached) return cached;
  const rows = entries.map(({ embedding }) => embedding);
  const hasVariation = rows.length > 1 && rows.some((row) => row.some((value, i) => value !== rows[0][i]));
  const pca = hasVariation ? new PCA(rows, { method: "SVD" }) : null;
  const components = Math.min(2, pca?.getExplainedVariance().length ?? 0);
  const xy = (values: number[]) => ({ x: values[0] ?? 0, y: values[1] ?? 0 });
  const projected = pca?.predict(rows, { nComponents: components }).to2DArray();
  const fit: Fitted = {
    projection: {
      points: entries.map(({ id, documentId, documentName, ordinal }, i) => ({
        id, documentId, documentName, ordinal, ...xy(projected?.[i] ?? []),
      })),
      variance: pca?.getExplainedVariance().slice(0, components).reduce((sum, value) => sum + value, 0) ?? null,
    },
    transform: (vector) => pca && vector.length === rows[0].length
      ? xy(pca.predict([vector], { nComponents: components }).to2DArray()[0]) : null,
  };
  projectionCache.set(entries, fit);
  return fit;
}
