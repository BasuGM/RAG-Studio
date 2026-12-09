import { defaultChunks, defaultQuery, type ChunkSettings, type QuerySettings } from "./contracts";

export const sampleNames = {
  handbook: "Employee handbook",
  leave: "Leave policy",
  remote: "Remote work policy",
  product: "Product documentation",
  architecture: "Engineering architecture",
  security: "Security guidelines",
} as const;
export type SampleId = keyof typeof sampleNames;
type Experiment = {
  id: string;
  title: string;
  description: string;
  question: string;
  documents: SampleId[];
  chunks: ChunkSettings;
  settings: QuerySettings;
  observe: string;
};

export const experiments: Experiment[] = [
  {
    id: "private-knowledge", title: "Private knowledge",
    description: "Give the model information that exists only in the fictional Northstar Labs handbook.",
    question: "How many paid leave days do Northstar Labs employees receive?",
    documents: ["handbook", "leave"], chunks: defaultChunks, settings: defaultQuery,
    observe: "Find the leave entitlement in Sources and compare it with what the baseline says. Check which part of the exact prompt contains the number.",
  },
  {
    id: "semantic-search", title: "Semantic search",
    description: "Ask a question that uses different words from the policy.",
    question: "Can I do my job from another city for a few weeks?",
    documents: ["remote", "handbook"], chunks: defaultChunks, settings: defaultQuery,
    observe: "Look for the passage about temporary relocation. Compare its wording with your question and inspect the original cosine score.",
  },
  {
    id: "chunk-size", title: "Chunk size",
    description: "Compare the amount of context in small and large chunks.",
    question: "What happens when an API request fails?",
    documents: ["product", "architecture"], chunks: { size: 64, overlap: 12 }, settings: defaultQuery,
    observe: "Run with size 64, then preview size 224 with the same overlap. Rebuild and rerun. Check which error and retry details appear together.",
  },
  {
    id: "top-k", title: "Top K",
    description: "See how many passages reach the model as you increase Top K.",
    question: "How does authentication work?",
    documents: ["product", "architecture", "security"], chunks: defaultChunks, settings: { ...defaultQuery, topK: 1 },
    observe: "Try Top K 1 and 5 with the same index. Use Prompt to see how the extra chunks affect input length and whether they add useful details.",
  },
  {
    id: "rag-comparison", title: "RAG comparison",
    description: "Test what happens when the knowledge base has no answer.",
    question: "Does Northstar Labs provide transportation allowances?",
    documents: ["handbook", "leave", "remote"], chunks: defaultChunks, settings: defaultQuery,
    observe: "Check whether the grounded answer acknowledges missing evidence. Read the linked passages before trusting either answer.",
  },
];

export const suggestedQuestions = [
  "How many paid leave days do employees receive?",
  "What is the company's remote work policy?",
  "How does authentication work?",
  "What happens when an API request fails?",
  "What is the password rotation policy?",
  "Does the company provide transportation allowances?",
];
