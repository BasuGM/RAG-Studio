"use client";

import { ArrowUp, Bot, CircleHelp, Database, FileStack, Layers3, PanelLeft, ScanSearch, Sparkles, Square, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import "@/app/studio.css";
import type { Source, Variant } from "@/lib/contracts";
import { suggestedQuestions } from "@/lib/experiments";
import { timeLabel, validCitationParts } from "@/lib/presentation";
import { Inspector } from "./inspector";
import { ConfirmAction, DocumentPreview, KnowledgePanel } from "./knowledge-panel";
import { SiteHeader } from "./site-header";
import { Button } from "./ui/button";
import { useStudio, type StudioState } from "./use-studio";

const EmbeddingExplorer = dynamic(() => import("./embedding-explorer").then((module) => module.EmbeddingExplorer), {
  loading: () => <div className="workspace-card explorer loading-explorer" role="status">Loading embedding explorer…</div>,
});

export function Studio({ experimentId }: { experimentId: string | null }) {
  const studio = useStudio(experimentId);
  const [inspectorTab, setInspectorTab] = useState("sources");
  const [view, setView] = useState("workspace");
  const [knowledgeHidden, setKnowledgeHidden] = useState(false);
  const working = !!studio.busy || studio.run.phase === "running";

  function showChart(source: Source) {
    studio.setSelectedChunk(source.id);
    setView("workspace");
    requestAnimationFrame(() => document.getElementById("explorer-title")?.scrollIntoView({ block: "nearest" }));
  }

  function showSource(source: Source) {
    setInspectorTab("sources");
    studio.setSelectedChunk(source.id);
    setView("inspector");
    requestAnimationFrame(() => document.getElementById("inspector-title")?.scrollIntoView({ block: "nearest" }));
  }

  return <>
    <SiteHeader studio health={studio.health} onRefresh={() => void studio.refreshHealth()} settings={
      <div className="settings-section">
        <h3>Knowledge base</h3>
        <p>Clear all local documents, chunks, and embeddings.</p>
        <ConfirmAction label="Reset knowledge base" title="Reset the knowledge base?"
          description="This removes every uploaded and sample document, along with the local index."
          action={() => void studio.reset()} disabled={working || !studio.knowledge?.documents.length} />
      </div>
    } />
    <main id="main" className="studio-shell">
      <div className="studio-title">
        <div><h1>Retrieval Studio</h1><p>Follow your documents from chunks to answers.</p></div>
        <Button asChild variant="ghost" className="studio-guide">
          <Link href="/learn"><CircleHelp size={16} /> Studio guide</Link>
        </Button>
      </div>

      {studio.health && (!studio.health.connected || !studio.health.chat || !studio.health.embeddingDigest) &&
        <div className="notice notice-warning studio-notice">
          {studio.health.connected ? <>
            <strong>Ollama models needed.</strong>{" "}
            Install {[!studio.health.embeddingDigest && "all-minilm", !studio.health.chat && "qwen2.5:1.5b"].filter(Boolean).join(" and ")} using the commands in Settings.
          </> : <><strong>Ollama is offline.</strong> Start the Ollama app or run <code>ollama serve</code>. You can still upload and inspect documents.</>}
          {" "}<button className="secondary-link" onClick={() => void studio.refreshHealth()}>Check again</button>
        </div>}
      {studio.error && <div className="notice notice-error studio-notice" role="alert">
        {studio.error} {!studio.knowledge && <button className="secondary-link" onClick={() => void studio.refreshLibrary()}>Retry</button>}
      </div>}
      {studio.experiment && <div className="notice experiment-notice">
        <div><strong>{studio.experiment.title}</strong><p>{studio.experiment.description}</p></div>
        <Button size="small" onClick={studio.applyExperiment} disabled={working || !studio.knowledge}>Apply experiment</Button>
        <Button size="icon" variant="ghost" aria-label="Dismiss experiment" onClick={studio.dismissExperiment}><X size={17} /></Button>
      </div>}

      <div className="workspace-nav" aria-label="Studio panels">
        <button aria-pressed={view === "workspace"} onClick={() => setView("workspace")}><Layers3 size={15} /> Workspace</button>
        <button aria-pressed={view === "knowledge"} onClick={() => setView("knowledge")}><FileStack size={15} /> Documents</button>
        <button aria-pressed={view === "inspector"} onClick={() => setView("inspector")}><ScanSearch size={15} /> Inspector</button>
      </div>
      <Button className="tablet-toggle" variant="ghost" size="small" aria-expanded={!knowledgeHidden}
        onClick={() => setKnowledgeHidden((hidden) => !hidden)}><PanelLeft size={15} />
        {knowledgeHidden ? "Show knowledge base" : "Hide knowledge base"}
      </Button>
      <div className="studio-grid" data-view={view} data-knowledge-hidden={knowledgeHidden}>
        <KnowledgePanel studio={studio} />
        <div className="workspace">
          <EmbeddingExplorer studio={studio} />
          <QuestionCard studio={studio} working={working} />
          <ResponseComparison studio={studio} onSource={showSource} />
        </div>
        <Inspector studio={studio} tab={inspectorTab} setTab={setInspectorTab} onSource={showChart} />
      </div>
      {studio.preview && <DocumentPreview key={`${studio.preview.id}:${studio.preview.ordinal}`}
        {...studio.preview} onClose={() => studio.setPreview(undefined)} />}
    </main>
  </>;
}

function QuestionCard({ studio, working }: { studio: StudioState; working: boolean }) {
  const { health, run, settings, status, changed, question } = studio;
  const running = run.phase === "running";
  const ready = !!health?.chat && (!settings.rag || (status === "ready" && !!health.embeddingDigest));
  const disabled = !ready || changed || working || !question.trim();
  return <section className="workspace-card question-card" aria-labelledby="question-title">
    <div className="card-heading">
      <div><h2 id="question-title"><Sparkles size={17} /> Ask a question</h2>
        <p>Compare answers with and without retrieved context.</p></div>
      <label className="rag-toggle"><input type="checkbox" role="switch" checked={settings.rag}
        disabled={working} onChange={(event) => studio.changeSettings({ rag: event.target.checked })} />
        <span className="switch-track" aria-hidden="true" /><span>RAG</span>
      </label>
    </div>
    <form className="question-form" onSubmit={(event) => { event.preventDefault(); if (!disabled) void studio.ask(); }}>
      <textarea aria-label="Question" rows={2} placeholder="What would you like to know?" maxLength={16384}
        value={question} onChange={(event) => studio.setQuestion(event.target.value)} disabled={running} />
      <div className="question-actions">
        <span className="question-hint">{!ready ? (health?.chat && settings.rag ? "Build a current index to use RAG." : "Connect the chat model to ask questions.") : settings.rag ? `Top ${settings.topK} chunks` : "Baseline only"}</span>
        {running ? <Button key="stop" type="button" onClick={(event) => { event.preventDefault(); studio.stop(); }}><Square size={13} fill="currentColor" /> Stop generation</Button>
          : <Button key="submit" type="submit" variant="primary" disabled={disabled}>Ask question <ArrowUp size={15} /></Button>}
      </div>
    </form>
    <details className="suggestions">
      <summary>Sample questions</summary>
      <div>{suggestedQuestions.map((text) => <button key={text} disabled={running} onClick={() => studio.setQuestion(text)}>{text}</button>)}</div>
    </details>
    {run.error && <p className="notice notice-error question-feedback" role="alert">{run.error}</p>}
    {run.phase === "cancelled" && <p className="notice question-feedback" role="status">Generation stopped. Partial output is kept below.</p>}
  </section>;
}

function ResponseComparison({ studio, onSource }: { studio: StudioState; onSource: (source: Source) => void }) {
  const { run } = studio;
  const compare = run.phase === "idle" ? studio.settings.rag : run.comparing;
  const sources = run.retrieval?.sources ?? [];
  const byId = new Map(sources.map((source) => [source.sourceId, source]));
  const variants: Variant[] = compare ? ["rag", "baseline"] : ["baseline"];
  return <section className="responses" aria-labelledby="responses-title">
    <div className="response-heading"><h2 id="responses-title">Responses</h2>
      <Button size="small" variant="ghost" onClick={studio.clear} disabled={run.phase === "idle" || run.phase === "running"}>Clear results</Button>
    </div>
    <div className="response-grid" data-comparing={compare}>
      {variants.map((variant) => {
        const response = run.responses[variant];
        const isRag = variant === "rag";
        const active = run.active === variant;
        const stats = response.generation?.metrics;
        return <article key={variant} className="response-card" data-variant={variant}>
          <div className="response-card-head">
            {isRag ? <Database size={15} /> : <Bot size={15} />}<h3>{isRag ? "With RAG" : "Without RAG"}</h3>
            {active && <span className="generation-dot" aria-label="Generating" />}
          </div>
          <div className="response-content">
            {response.text ? <p className="answer">
              {isRag ? validCitationParts(response.text, new Set(byId.keys())).map(({ text, citation }, index) =>
                citation ? <button className="citation" key={index} title="Inspect cited passage"
                  onClick={() => onSource(byId.get(citation)!)}>{text}</button> : text) : response.text}
            </p> : <p className="response-empty">{active ? "Generating…"
              : run.phase === "running" ? (isRag ? "Retrieving context…" : compare ? "Waiting for the grounded response…" : "Preparing the question…")
                : isRag ? "Receives passages retrieved from your knowledge base." : "Answers from the model’s existing knowledge."}</p>}
          </div>
          {stats && <div className="response-stats">{timeLabel(stats.elapsedMs)}
            {stats.promptTokens !== undefined && <> · {stats.promptTokens} in</>}
            {stats.outputTokens !== undefined && <> · {stats.outputTokens} out</>}
          </div>}
        </article>;
      })}
    </div>
    {sources.length > 0 && <p className="citation-note">Citation links identify supplied passages. Read the passages to verify claims.</p>}
  </section>;
}
