"use client";

import { Activity, Braces, Copy, Crosshair, Layers3, ScanSearch } from "lucide-react";
import { useState } from "react";
import type { ChatRequest, Source, Variant } from "@/lib/contracts";
import { numberLabel, timeLabel } from "@/lib/presentation";
import { PassageExcerpt } from "./passage";
import { Button } from "./ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import type { StudioState } from "./use-studio";

export function Inspector({ studio, tab, setTab, onSource }:
  { studio: StudioState; tab: string; setTab: (tab: string) => void; onSource: (source: Source) => void }) {
  const { run } = studio;
  const sources = run.retrieval?.sources ?? [];
  return <aside className="inspector" aria-labelledby="inspector-title">
    <div className="panel-heading"><ScanSearch size={17} /><h2 id="inspector-title">Retrieval inspector</h2></div>
    <Tabs value={tab} onValueChange={setTab} className="inspector-tabs">
      <TabsList aria-label="Retrieval inspector">
        <TabsTrigger value="sources"><Layers3 size={13} /> Sources {sources.length > 0 && <sup>{sources.length}</sup>}</TabsTrigger>
        <TabsTrigger value="prompt"><Braces size={13} /> Prompt</TabsTrigger>
        <TabsTrigger value="metrics"><Activity size={13} /> Metrics</TabsTrigger>
      </TabsList>
      <TabsContent value="sources" className="inspector-content">
        {sources.length ? <>
          <p className="inspector-caption">Passages included in the prompt, ranked by cosine similarity.</p>
          <ol className="source-list">
            {sources.map((source) => <li key={source.id} className="source-item"
              data-selected={studio.selectedChunk === source.id}>
              <div className="source-meta"><span className="source-id">{source.sourceId}</span>
                <span>Rank {source.rank}</span><span className="source-score" title="Cosine similarity">{source.score.toFixed(4)}</span></div>
              <h3>{source.documentName}</h3>
              <PassageExcerpt {...source} />
              <Button size="small" variant="ghost" className="highlight-button" onClick={() => onSource(source)}>
                <Crosshair size={13} /> Highlight in explorer
              </Button>
            </li>)}
          </ol>
        </> : <InspectorEmpty icon={<Layers3 size={22} />} title={run.retrieval && run.comparing ? "No passages fit" : "No sources yet"}
          text={run.retrieval ? (run.comparing ? "Try a larger context window or shorter chunks."
            : "RAG is off for this response.") : "Ask a question with RAG enabled to see the passages retrieved for the answer."} />}
      </TabsContent>
      <TabsContent value="prompt" className="inspector-content"><PromptInspector run={run} /></TabsContent>
      <TabsContent value="metrics" className="inspector-content"><Metrics studio={studio} /></TabsContent>
    </Tabs>
  </aside>;
}

export function InspectorEmpty({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <div className="inspector-empty"><span className="empty-icon">{icon}</span><h3>{title}</h3><p>{text}</p></div>;
}

function PromptInspector({ run }: { run: StudioState["run"] }) {
  const [variant, setVariant] = useState<Variant>("rag");
  const [copy, setCopy] = useState<{ value: string; message: string }>();
  const actual = run.responses[variant].prompt ? variant : variant === "rag" ? "baseline" : "rag";
  const prompt = run.responses[actual].prompt;
  if (!prompt) return <InspectorEmpty icon={<Braces size={22} />} title="No prompt yet"
    text="The exact messages, model settings, and context budget appear after you submit a question." />;
  const serialized = JSON.stringify(prompt.request, null, 2);
  return <>
    <div className="prompt-controls">
      <select aria-label="Prompt variant" value={actual} onChange={(event) => setVariant(event.target.value as Variant)}>
        {run.responses.rag.prompt && <option value="rag">With RAG</option>}
        {run.responses.baseline.prompt && <option value="baseline">Without RAG</option>}
      </select>
      <Button size="small" onClick={async () => {
        try {
          await navigator.clipboard.writeText(serialized);
          setCopy({ value: serialized, message: "Copied." });
        } catch {
          setCopy({ value: serialized, message: "Clipboard unavailable. Select the payload to copy." });
        }
      }}><Copy size={13} /> Copy</Button>
    </div>
    {copy?.value === serialized && <p className="copy-status" role="status">{copy.message}</p>}
    <div className="prompt-budget">
      <strong>Context budget</strong>
      <span>{numberLabel(prompt.budget.estimatedPrompt)} estimated input + {numberLabel(prompt.budget.reservedOutput)} reserved</span>
      <progress value={prompt.budget.estimatedPrompt + prompt.budget.reservedOutput} max={prompt.budget.context} />
      <span>{numberLabel(prompt.budget.context)} token window</span>
    </div>
    <JsonRequest request={prompt.request} />
  </>;
}

function JsonRequest({ request }: { request: ChatRequest }) {
  return <pre className="code prompt-code" tabIndex={0} aria-label="Exact model request"><code>
    {JSON.stringify(request, null, 2).split("\n").map((line, i) => {
      const field = /^(\s*)("[^"]+")(: )(.*)$/.exec(line);
      return <span className="code-line" key={i}>{field ? <>
        {field[1]}<span className="code-key">{field[2]}</span>{field[3]}
        <span className={field[4].startsWith('"') ? "code-string" : "code-value"}>{field[4]}</span>
      </> : line}{"\n"}</span>;
    })}
  </code></pre>;
}

const valueOrDash = (value: number | undefined, format = numberLabel) => value === undefined ? "—" : format(value);

function Metrics({ studio }: { studio: StudioState }) {
  const { run, knowledge, status } = studio;
  const data = run.retrieval?.metrics;
  const indexed = status === "ready" ? knowledge : undefined;
  return <div className="metrics">
    <MetricGroup title="Index" rows={[
      ["Indexed documents", valueOrDash(data?.indexedDocuments ?? indexed?.indexedDocuments)],
      ["Indexed chunks", valueOrDash(data?.indexedChunks ?? indexed?.indexedChunks)],
      ["Embedding dimensions", valueOrDash(data?.dimensions || indexed?.dimensions)],
    ]} />
    <MetricGroup title="Execution" rows={[
      ["Query embedding", valueOrDash(data?.embeddingMs, timeLabel)],
      ["Retrieval and packing", valueOrDash(data?.retrievalMs, timeLabel)],
      ["Total execution", valueOrDash(run.elapsedMs, timeLabel)],
    ]} />
    {(["rag", "baseline"] as const).filter((variant) => run.responses[variant].prompt).map((variant) => {
      const metrics = run.responses[variant].generation?.metrics;
      return <MetricGroup key={variant} title={variant === "rag" ? "With RAG" : "Without RAG"} rows={[
        ["Generation time", valueOrDash(metrics?.elapsedMs, timeLabel)],
        ["Prompt tokens", valueOrDash(metrics?.promptTokens)],
        ["Output tokens", valueOrDash(metrics?.outputTokens)],
        ["Tokens / second", valueOrDash(metrics?.tokensPerSecond, (n) => n.toFixed(1))],
      ]} />;
    })}
  </div>;
}

function MetricGroup({ title, rows }: { title: string; rows: [string, string][] }) {
  return <section className="metric-group"><h3>{title}</h3><dl>
    {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl></section>;
}
