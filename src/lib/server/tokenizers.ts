import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Tokenizer } from "@huggingface/tokenizers";

const models = new Map<string, Tokenizer>();

function tokenCount(model: "minilm" | "qwen", text: string) {
  let tokenizer = models.get(model);
  if (!tokenizer) {
    const root = join(process.cwd(), "assets/tokenizers");
    const load = (name: string) => JSON.parse(readFileSync(join(root, `${model}-${name}.json`), "utf8"));
    tokenizer = new Tokenizer(load("tokenizer"), load("tokenizer_config"));
    models.set(model, tokenizer);
  }
  return tokenizer.encode(text, { add_special_tokens: false }).ids.length;
}

export const miniTokens = (text: string) => tokenCount("minilm", text);
export const qwenTokens = (text: string) => tokenCount("qwen", text);
