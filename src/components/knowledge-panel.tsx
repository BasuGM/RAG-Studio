"use client";

import { LibraryBig, ChevronRight, Database, FileText, FolderOpen, LoaderCircle, RefreshCw, Trash2, Upload } from "lucide-react";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CHUNK_LIMIT } from "@/lib/contracts";
import { bytesLabel, numberLabel } from "@/lib/presentation";
import { Button } from "./ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { type StudioState, useDocument } from "./use-studio";

export function KnowledgePanel({ studio }: { studio: StudioState }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const { knowledge, status, draft, setDraft, busy, changed, progress, health } = studio;
  const disabled = !knowledge || !!busy || studio.run.phase === "running";
  const mutationsDisabled = disabled || changed;
  const documents = knowledge?.documents ?? [];
  const chunks = documents.reduce((sum, doc) => sum + doc.chunks, 0);
  return (
    <aside className="knowledge-panel" aria-labelledby="knowledge-title">
      <div className="panel-heading"><FolderOpen size={17} /><h2 id="knowledge-title">Knowledge base</h2></div>
      <div className="knowledge-body">
        <input ref={fileInput} type="file" hidden multiple accept=".pdf,.txt,.md,.markdown" aria-label="Upload documents"
          onChange={(event) => {
            if (event.target.files?.length) void studio.upload(Array.from(event.target.files));
            event.target.value = "";
          }} />
        <button className="drop-zone" type="button" data-dragging={dragging} disabled={mutationsDisabled}
          onClick={() => fileInput.current?.click()}
          onDragOver={(event) => { event.preventDefault(); if (!mutationsDisabled) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (!mutationsDisabled && event.dataTransfer.files.length) void studio.upload(Array.from(event.dataTransfer.files));
          }}>
          {busy === "upload" ? <LoaderCircle className="spin" size={18} /> : <Upload size={18} />}
          <strong>{busy === "upload" ? "Reading files…" : "Upload documents"}</strong>
          <span>Drop files here · PDF, TXT, Markdown</span>
        </button>
        <Button onClick={() => void studio.importSamples()} disabled={mutationsDisabled} className="sample-button">
          {busy === "samples" ? <LoaderCircle className="spin" size={15} /> : <LibraryBig size={15} />}
          Load sample library
        </Button>

        <div className="index-block">
          <div className="sidebar-label"><h3><Database size={14} /> Vector index</h3>
            <span className="index-status" data-state={status}><span className="status-dot" />
              {busy === "build" ? "Building" : changed || status === "stale" ? "Stale" : status === "ready" ? "Ready" : "Empty"}
            </span>
          </div>
          {progress && <div className="build-progress" role="status">
            <progress max={progress.total} value={progress.completed} />
            <span>{progress.completed} / {progress.total} chunks</span>
          </div>}
          <Button className="sample-button" variant={status === "stale" && health?.embeddingDigest ? "primary" : "outline"}
            onClick={() => void studio.build()}
            disabled={disabled || changed || !documents.length || !health?.embeddingDigest || chunks > CHUNK_LIMIT}>
            {busy === "build" ? <LoaderCircle className="spin" size={15} /> : <RefreshCw size={15} />}
            {busy === "build" ? "Building index…" : status === "ready" ? "Rebuild index" : "Build index"}
          </Button>
          <p>{chunks > CHUNK_LIMIT ? "Reduce the preview to 1,000 chunks or fewer."
            : changed ? "Updating chunk preview…"
              : studio.modelChanged ? "The embedding model changed. Rebuild to use it."
                : status === "stale" ? "Build to search the current chunks."
                  : status === "ready" ? `${numberLabel(knowledge?.indexedChunks ?? 0)} indexed chunks`
                    : "Add a document to get started."}</p>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-label"><h3>Documents</h3><span className="mono">{documents.length}</span></div>
          {documents.length === 0 ? <p className="sidebar-empty">Your library is empty.</p> :
            <ul className="document-list">
              {documents.map((document) => <li key={document.id}>
                <button className="document-button" onClick={() => studio.setPreview({ id: document.id })}>
                  <FileText size={15} />
                  <span><strong>{document.name}</strong>
                    <small>{bytesLabel(document.bytes)} · {numberLabel(document.chunks)}{document.chunks > CHUNK_LIMIT ? "+" : ""} chunks</small>
                  </span>
                  <ChevronRight size={13} className="document-arrow" />
                </button>
                <ConfirmAction label={`Delete ${document.name}`} title="Delete this document?"
                  description={`${document.name} and its stored vectors will be removed from this library.`}
                  action={() => void studio.remove(document.id)} disabled={mutationsDisabled} icon><Trash2 size={14} /></ConfirmAction>
              </li>)}
            </ul>}
        </div>

        <div className="sidebar-section">
          <div className="sidebar-label"><h3>Chunking</h3><span className="mono">tokens</span></div>
          <Range label="Chunk size" value={draft.size} min={64} max={224} disabled={disabled}
            onChange={(size) => setDraft({ size, overlap: Math.min(draft.overlap, Math.floor(size / 2)) })} />
          <Range label="Chunk overlap" value={draft.overlap} min={0} max={Math.floor(draft.size / 2)} disabled={disabled}
            onChange={(overlap) => setDraft({ ...draft, overlap })} />
        </div>

        <div className="sidebar-section">
          <div className="sidebar-label"><h3>Retrieval &amp; generation</h3></div>
          <Range label="Top K" value={studio.settings.topK} min={1} max={5} disabled={disabled}
            onChange={(topK) => studio.changeSettings({ topK })} />
          <Range label="Temperature" value={studio.settings.temperature} min={0} max={1} step={0.1} disabled={disabled}
            onChange={(temperature) => studio.changeSettings({ temperature })} />
          <Range label="Context window" value={studio.settings.context} min={1024} max={4096} step={128} disabled={disabled}
            onChange={(context) => studio.changeSettings({ context })} />
          <Range label="Maximum output" value={studio.settings.output} min={64} max={512} step={16} disabled={disabled}
            onChange={(output) => studio.changeSettings({ output })} />
        </div>

      </div>
    </aside>
  );
}

function Range({ label, value, min, max, step = 1, disabled, onChange }:
  { label: string; value: number; min: number; max: number; step?: number; disabled: boolean; onChange: (value: number) => void }) {
  return <label className="range-field">
    <span>{label}<output>{numberLabel(value)}</output></span>
    <input aria-label={label} type="range" min={min} max={max} step={step} value={value} disabled={disabled}
      style={{ "--range-fill": `${100 * (value - min) / (max - min)}%` } as CSSProperties}
      onChange={(event) => onChange(event.target.valueAsNumber)} />
  </label>;
}

export function ConfirmAction({ label, title, description, action, disabled, icon, children }:
  { label: string; title: string; description: string; action: () => void; disabled: boolean; icon?: boolean; children?: ReactNode }) {
  return <Dialog>
    <DialogTrigger asChild>
      <Button variant={icon ? "ghost" : "danger"} size={icon ? "icon" : "small"} title={label}
        aria-label={label} disabled={disabled} className={icon ? "delete-button" : undefined}>
        {children ?? label}
      </Button>
    </DialogTrigger>
    <DialogContent>
      <DialogTitle className="dialog-title">{title}</DialogTitle>
      <DialogDescription className="dialog-description">{description}</DialogDescription>
      <div className="dialog-actions">
        <DialogClose asChild><Button>Cancel</Button></DialogClose>
        <DialogClose asChild><Button variant="danger" onClick={action}>{icon ? "Delete document" : label}</Button></DialogClose>
      </div>
    </DialogContent>
  </Dialog>;
}

export function DocumentPreview({ id, ordinal, onClose }: { id: string; ordinal?: number; onClose: () => void }) {
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="document-dialog">
      <PreviewContent id={id} ordinal={ordinal} />
    </DialogContent>
  </Dialog>;
}

function PreviewContent({ id, ordinal }: { id: string; ordinal?: number }) {
  const { detail, error } = useDocument(id);
  const [selected, setSelected] = useState(ordinal ?? 1);
  const chunk = detail?.preview.find((item) => item.ordinal === selected);
  return <>
    <DialogTitle className="dialog-title">{detail?.name ?? "Document preview"}</DialogTitle>
    <DialogDescription className="dialog-description">{detail
      ? `${bytesLabel(detail.bytes)} · ${numberLabel(detail.preview.length)} preview chunks · MiniLM-compatible token counts`
      : "Read the original text and inspect its chunks."}</DialogDescription>
    {error && <p className="notice notice-error" role="alert">{error}</p>}
    {!detail && !error && <p className="text-secondary" role="status">Loading document…</p>}
    {detail && <Tabs defaultValue={ordinal ? "chunks" : "text"}>
      <TabsList aria-label="Document preview"><TabsTrigger value="text">Document text</TabsTrigger><TabsTrigger value="chunks">Chunk preview</TabsTrigger></TabsList>
      <TabsContent value="text" className="preview-body">
        {detail.pages.map(({ page, text }, index) => <div key={index}>
          {page && <span className="mono preview-page">Page {page}</span>}
          <pre className="code preview-text">{text}</pre>
        </div>)}
      </TabsContent>
      <TabsContent value="chunks" className="preview-body">
        {chunk ? <>
          <label className="chunk-picker">Chunk
            <select value={selected} onChange={(event) => setSelected(Number(event.target.value))}>
              {detail.preview.map(({ id, ordinal, page }) => <option key={id} value={ordinal}>#{ordinal}{page ? ` · page ${page}` : ""}</option>)}
            </select>
          </label>
          <span className="mono preview-page">{chunk.tokens} estimated tokens{chunk.page ? ` · Page ${chunk.page}` : ""}</span>
          <pre className="code preview-text">{chunk.text}</pre>
        </> : <p className="text-secondary">No tokenizable chunks in this document.</p>}
      </TabsContent>
    </Tabs>}
  </>;
}
