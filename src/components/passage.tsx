export function PassageExcerpt({ text, ordinal, page }:
  { text: string; ordinal: number; page?: number }) {
  return <>
    <div className="passage-meta technical">Chunk #{ordinal}{page ? ` · Page ${page}` : ""}</div>
    <p className="passage-text">{text}</p>
  </>;
}
