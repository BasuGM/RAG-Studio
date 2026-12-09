"use client";

import { ChartScatter, ExternalLink, LoaderCircle, Minus, Plus, Radar, RotateCcw } from "lucide-react";
import { useState } from "react";
import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import type { Point } from "@/lib/contracts";
import { numberLabel } from "@/lib/presentation";
import { Button } from "./ui/button";
import type { StudioState } from "./use-studio";

export function EmbeddingExplorer({ studio }: { studio: StudioState }) {
  const [zoom, setZoom] = useState(1);
  const { status, projection, knowledge, selectedChunk, busy, projectionError } = studio;
  const points = status === "ready" ? projection?.points ?? [] : [];
  const query = status === "ready" ? studio.run.retrieval?.queryPoint : null;
  const sources = studio.run.retrieval?.sources;
  const documentIds = Array.from(new Set(points.map(({ documentId }) => documentId)));
  const docColor = (id: string) => `var(--plot-${documentIds.indexOf(id) % 8})`;
  const range = Math.max(0.03, ...points.map(({ x, y }) => Math.max(Math.abs(x), Math.abs(y))),
    Math.abs(query?.x ?? 0), Math.abs(query?.y ?? 0)) * 1.22 / zoom;

  function inspect(point: Point) {
    studio.setSelectedChunk(point.id);
    studio.setPreview({ id: point.documentId, ordinal: point.ordinal });
  }

  return <section className="workspace-card explorer" aria-labelledby="explorer-title">
    <div className="card-heading">
      <div><h2 id="explorer-title"><ChartScatter size={17} /> Embedding explorer</h2>
        <p>A 2D PCA view of your document vectors.</p></div>
      <div className="explorer-tools">
        <span className="explorer-label mono">{points.length ? `${knowledge?.dimensions}D → 2D` : "PCA"}</span>
        {!!points.length && <div className="chart-zoom" role="group" aria-label="Chart zoom">
          <Button variant="ghost" size="icon" aria-label="Zoom out" title="Zoom out"
            disabled={zoom === 1} onClick={() => setZoom((value) => value - 0.5)}><Minus size={14} /></Button>
          <Button variant="ghost" size="icon" aria-label="Zoom in" title="Zoom in"
            disabled={zoom === 3} onClick={() => setZoom((value) => value + 0.5)}><Plus size={14} /></Button>
          <Button variant="ghost" size="icon" aria-label="Reset view" title="Reset view"
            disabled={zoom === 1 && !selectedChunk} onClick={() => { setZoom(1); studio.setSelectedChunk(undefined); }}><RotateCcw size={13} /></Button>
        </div>}
      </div>
    </div>
    <div className={points.length ? "plot plot-populated" : "plot plot-empty"}>
      {points.length > 0 ? <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <ScatterChart margin={{ top: 12, right: 22, bottom: 22, left: 1 }} accessibilityLayer>
          <CartesianGrid vertical horizontal stroke="var(--border)" strokeDasharray="3 4" />
          <XAxis type="number" dataKey="x" name="PC1" domain={[-range, range]} allowDataOverflow
            tickFormatter={(value: number) => value.toFixed(2)} stroke="var(--axis)" tickLine={false}
            label={{ value: "PC1", position: "insideBottom", offset: -13, fill: "var(--secondary)" }} />
          <YAxis type="number" dataKey="y" name="PC2" domain={[-range, range]} allowDataOverflow width={53}
            tickFormatter={(value: number) => value.toFixed(2)} stroke="var(--axis)" tickLine={false}
            label={{ value: "PC2", angle: -90, position: "insideLeft", offset: 6, fill: "var(--secondary)" }} />
          <ReferenceLine x={0} stroke="var(--axis)" strokeOpacity={0.35} />
          <ReferenceLine y={0} stroke="var(--axis)" strokeOpacity={0.35} />
          <Tooltip cursor={false} content={({ active, payload }) => {
            const data = payload?.[0]?.payload as Point | undefined;
            return active && data ? <div className="chart-tooltip">
              {data.documentName ? <><strong>{data.documentName}</strong><span>Chunk {data.ordinal}</span></> : <strong>Question embedding</strong>}
            </div> : null;
          }} />
          <Scatter name="Document chunks" data={points} isAnimationActive={false} shape={({ cx, cy, payload }) => {
            const point = payload as Point;
            const selected = point.id === selectedChunk;
            const retrieved = sources?.some(({ id }) => point.id === id);
            return <g onClick={() => inspect(point)} className="plot-point">
              <circle cx={cx} cy={cy} r={12} fill="transparent" />
              {(selected || retrieved) && <circle cx={cx} cy={cy} r={selected ? 10 : 8.5} fill="none"
                stroke={selected ? "var(--foreground)" : docColor(point.documentId)} strokeWidth={1.5} />}
              <circle cx={cx} cy={cy} r={retrieved ? 5.2 : 4.6} fill={docColor(point.documentId)} opacity={sources?.length && !retrieved && !selected ? .45 : .92} />
            </g>;
          }} />
          {query && <Scatter name="Question" data={[query]} isAnimationActive={false}
            shape={({ cx, cy }) => <g transform={`translate(${cx}, ${cy})`}>
              <path d="M0 -9 L9 0 L0 9 L-9 0Z" fill="var(--foreground)" stroke="var(--background)" strokeWidth={2} />
            </g>} />}
        </ScatterChart>
      </ResponsiveContainer> : <div className="plot-empty-content">
        <span className="empty-icon">{busy === "build" || (status === "ready" && !projectionError)
          ? <LoaderCircle size={24} className="spin" /> : <Radar size={24} strokeWidth={1.6} />}</span>
        <h3>{busy === "build" ? "Embedding documents" : status === "ready" ? (projectionError ? "Projection unavailable" : "Projecting embeddings")
          : status === "stale" ? "Build the vector index" : "No embeddings yet"}</h3>
        <p>{projectionError ? projectionError : busy === "build" || status === "ready" ? "Preparing the embedding view."
          : status === "stale" ? "Index the current chunks to plot their embeddings."
            : "Add documents or load the sample library to begin."}</p>
      </div>}
    </div>
    <div className="plot-footer">
      <span>{numberLabel(knowledge?.indexedDocuments ?? 0)} documents <i /> {numberLabel(points.length)} chunks
        {status === "ready" && projection?.variance != null && <> <i /> {(projection.variance * 100).toFixed(1)}% variance</>}</span>
      {query && <span className="plot-key"><span className="query-marker" /> Question</span>}
    </div>
    {points.length > 0 && <div className="plot-controls">
      <div className="plot-legend" aria-label="Document colors">
        {documentIds.map((id) => <span key={id}><i style={{ background: docColor(id) }} />
          {points.find(({ documentId }) => id === documentId)?.documentName}</span>)}
      </div>
      <div className="plot-select">
        <select aria-label="Choose a plotted chunk" value={selectedChunk ?? ""}
          onChange={(event) => studio.setSelectedChunk(event.target.value || undefined)}>
          <option value="">Choose a chunk</option>
          {points.map((point) => <option key={point.id} value={point.id}>{point.documentName} #{point.ordinal}</option>)}
        </select>
        <Button size="small" disabled={!selectedChunk} onClick={() => {
          const point = points.find(({ id }) => id === selectedChunk);
          if (point) inspect(point);
        }}><ExternalLink size={12} /> Inspect</Button>
      </div>
      <p className="projection-note">PCA approximates relationships in two dimensions. Retrieval uses the original vectors.</p>
    </div>}
  </section>;
}
