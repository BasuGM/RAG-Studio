import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["pdf-parse", "@huggingface/tokenizers"],
  outputFileTracingIncludes: { "/api/**": ["./assets/tokenizers/**/*"] },
  devIndicators: false,
};

export default config;
