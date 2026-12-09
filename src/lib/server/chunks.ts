import { CHUNK_LIMIT, type Chunk, type ChunkSettings, type Document } from "@/lib/contracts";
import { miniTokens } from "./tokenizers";

type Span = { start: number; end: number; tokens: number };
const MAX_SPAN = 64;
const MAX_CHUNK_CHARS = 16_384;

function spans(text: string): Span[] {
  const pieces: Span[] = [];
  const counts = new Map<string, number>();
  function add(start: number, value: string) {
    let tokens = counts.get(value);
    if (tokens === undefined) {
      tokens = Math.max(1, miniTokens(value));
      if (counts.size < 4096) counts.set(value, tokens);
    }
    pieces.push({ start, end: start + value.length, tokens });
  }

  for (const match of text.matchAll(/\S+/gu)) {
    const word = match[0];
    if (word.length <= MAX_SPAN) {
      add(match.index, word);
      continue;
    }
    let offset = match.index;
    let piece = "";
    for (const character of word) {
      if (piece.length + character.length > MAX_SPAN) {
        add(offset, piece);
        offset += piece.length;
        piece = "";
      }
      piece += character;
    }
    if (piece) add(offset, piece);
  }
  return pieces;
}

export function chunkDocument(document: Document, settings: ChunkSettings, limit = CHUNK_LIMIT + 1): Chunk[] {
  const chunks: Chunk[] = [];
  for (const page of document.pages) {
    if (chunks.length >= limit) break;
    const pieces = spans(page.text);
    const textBetween = (start: number, end: number) =>
      page.text.slice(pieces[start].start, pieces[end - 1].end);

    for (let start = 0; start < pieces.length && chunks.length < limit;) {
      let count = pieces[start].tokens;
      let end = start + 1;
      while (end < pieces.length
        && count + pieces[end].tokens <= settings.size
        && pieces[end].end - pieces[start].start <= MAX_CHUNK_CHARS) {
        count += pieces[end++].tokens;
      }

      let text = textBetween(start, end);
      let tokens = miniTokens(text);
      while (tokens > settings.size && end > start + 1) {
        text = textBetween(start, --end);
        tokens = miniTokens(text);
      }
      if (tokens > 0) {
        const ordinal = chunks.length + 1;
        chunks.push({
          id: `${document.id}:${ordinal}`, documentId: document.id, documentName: document.name,
          ordinal, page: page.page, text, tokens,
        });
      }
      if (end === pieces.length) break;

      let next = end;
      let overlap = 0;
      while (next > start + 1 && overlap + pieces[next - 1].tokens <= settings.overlap) {
        overlap += pieces[--next].tokens;
      }
      start = next;
    }
  }
  return chunks;
}
