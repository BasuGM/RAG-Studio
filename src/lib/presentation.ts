export function validCitationParts(text: string, sourceIds: ReadonlySet<string>) {
  const parts = text.split(/(\[S\d+\])/g);
  return parts.filter(Boolean).map((part) => {
    const id = /^\[(S\d+)\]$/.exec(part)?.[1];
    return { text: part, citation: id && sourceIds.has(id) ? id : undefined };
  });
}

export const numberLabel = (number: number) => new Intl.NumberFormat("en-US").format(number);
export const timeLabel = (ms: number) => ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
export const bytesLabel = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
};
