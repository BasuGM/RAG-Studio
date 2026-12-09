export class StudioError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "StudioError";
  }
}

export function publicMessage(error: unknown) {
  if (error instanceof StudioError) return error.message;
  console.error(error);
  return "RAG Studio could not complete this operation. Check the local server logs and try again.";
}
