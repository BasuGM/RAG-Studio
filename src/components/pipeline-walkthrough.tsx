"use client";

import { ArrowRight, Braces, FileText, Layers3, Radar, Sparkles } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

const stages = [
  {
    id: "document", name: "Document", icon: FileText,
    title: "Start with a source document",
    body: "Studio extracts readable text and keeps the file name and PDF page number so you can trace an answer back to its source.",
    label: "leave-policy.md",
    sample: "# Northstar Labs leave policy\n\nFull-time employees receive 23 paid annual leave days per calendar year, separate from public holidays and sick leave.",
  },
  {
    id: "chunk", name: "Chunk", icon: Layers3,
    title: "Split text into searchable passages",
    body: "Chunk size controls how much text stays together. Overlap repeats a little of the preceding chunk to preserve context near the boundary.",
    label: "Chunk preview",
    sample: "chunk_size: 160 tokens\noverlap: 20 tokens\n\nPreview the boundaries, then build the index.",
  },
  {
    id: "embed", name: "Embed", icon: Braces,
    title: "Encode each passage as a vector",
    body: "The local embedding model maps text to numbers. Passages with related meanings tend to point in similar directions.",
    label: "Embedding request",
    sample: '{\n  "model": "all-minilm",\n  "input": ["Full-time employees receive …"]\n}',
  },
  {
    id: "retrieve", name: "Retrieve", icon: Radar,
    title: "Rank the passages for your question",
    body: "Studio embeds the question with the same model, ranks passages by cosine similarity, then fits candidates into the context window.",
    label: "Question",
    sample: "How much paid leave do we receive?\n\nCompare the question vector with each chunk using cosine similarity.",
  },
  {
    id: "generate", name: "Generate", icon: Sparkles,
    title: "Give the model evidence to work with",
    body: "The prompt supplies the question, selected passages, and instructions for citing them. Studio streams the answer and shows every message it sent.",
    label: "Prompt excerpt",
    sample: "Reference passage [S1]\nFull-time employees receive 23 paid annual leave days …\n\nQuestion: How much paid leave do we receive?",
  },
];

export function PipelineWalkthrough({ defaultStage = "retrieve" }: { defaultStage?: string }) {
  return <Tabs defaultValue={defaultStage} className="walkthrough">
    <div className="walkthrough-title"><span className="walkthrough-mark"><Radar size={15} /></span>
      <h2>Retrieval pipeline</h2></div>
    <TabsList aria-label="RAG pipeline stages" className="stage-list">
      {stages.map(({ id, name, icon: Icon }, index) => <TabsTrigger key={id} value={id} className="stage-trigger">
        <Icon size={17} /> <span>{name}</span>
        {index < stages.length - 1 && <ArrowRight className="stage-arrow" size={13} aria-hidden="true" />}
      </TabsTrigger>)}
    </TabsList>
    {stages.map((stage) => <TabsContent key={stage.id} value={stage.id} className="stage-content">
      <div className="stage-story"><h3>{stage.title}</h3><p>{stage.body}</p></div>
      <div className="stage-sample">
        <span className="technical">{stage.label}</span><pre><code>{stage.sample}</code></pre>
      </div>
    </TabsContent>)}
  </Tabs>;
}
