"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { defaultChunks, type BuildEvent, type ChunkSettings, type DocumentDetail, type Health, type Knowledge,
  type Projection, type QueryEvent, type Variant } from "@/lib/contracts";
import { errorText, jsonBody, requestEvents, requestJson } from "@/lib/client-api";
import { experiments, type SampleId } from "@/lib/experiments";
import { preferences } from "./preferences";

type ResponseState = {
  text: string;
  prompt?: Extract<QueryEvent, { type: "prompt" }>;
  generation?: Extract<QueryEvent, { type: "generation" }>;
};
const emptyRun = () => ({
  responses: { rag: { text: "" }, baseline: { text: "" } } as Record<Variant, ResponseState>,
  retrieval: undefined as Extract<QueryEvent, { type: "retrieval" }> | undefined,
  elapsedMs: undefined as number | undefined,
  active: undefined as Variant | undefined,
  phase: "idle" as "idle" | "running" | "done" | "cancelled" | "failed",
  comparing: true,
  error: undefined as string | undefined,
});
type Run = ReturnType<typeof emptyRun>;
type RunAction = QueryEvent | { type: "clear" | "cancel" } | { type: "start"; comparing: boolean };

function reduceRun(state: Run, event: RunAction): Run {
  switch (event.type) {
    case "clear": return emptyRun();
    case "start": return { ...emptyRun(), phase: "running", comparing: event.comparing };
    case "cancel": return { ...state, phase: "cancelled", active: undefined };
    case "retrieval": return { ...state, retrieval: event };
    case "done": return { ...state, phase: "done", active: undefined, elapsedMs: event.elapsedMs };
    case "error": return { ...state, phase: "failed", error: event.message, active: undefined };
    case "prompt": case "delta": case "generation": {
      const { variant } = event;
      const current = state.responses[variant];
      const response = event.type === "prompt" ? { ...current, prompt: event }
        : event.type === "generation" ? { ...current, generation: event }
          : { ...current, text: current.text + event.text };
      return { ...state, active: event.type === "generation" ? undefined : variant,
        responses: { ...state.responses, [variant]: response } };
    }
  }
}

export function useStudio(initialExperiment: string | null) {
  const [knowledge, setKnowledge] = useState<Knowledge>();
  const [health, setHealth] = useState<Health>();
  const [draft, setDraft] = useState<ChunkSettings>(defaultChunks);
  const [plot, setPlot] = useState<{ knowledge: Knowledge; projection?: Projection; error?: string }>();
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<"upload" | "samples" | "configure" | "build" | "remove" | "reset">();
  const [progress, setProgress] = useState<{ completed: number; total: number }>();
  const [run, dispatch] = useReducer(reduceRun, undefined, emptyRun);
  const operation = useRef<AbortController | null>(null);
  const [preview, setPreview] = useState<{ id: string; ordinal?: number }>();
  const [selectedChunk, setSelectedChunk] = useState<string>();
  const [experimentId, setExperimentId] = useState(initialExperiment);
  const settings = preferences((state) => state.query);
  const changeSettings = preferences((state) => state.setQuery);
  const experiment = experiments.find(({ id }) => id === experimentId);
  const modelChanged = !!(knowledge?.embeddingDigest && health?.embeddingDigest
    && knowledge.embeddingDigest !== health.embeddingDigest);
  const currentPlot = plot?.knowledge === knowledge ? plot : undefined;
  const status = modelChanged ? "stale" : knowledge?.status;
  const changed = !!knowledge && (draft.size !== knowledge.settings.size || draft.overlap !== knowledge.settings.overlap);

  const refreshHealth = useCallback(async (signal?: AbortSignal) => {
    try {
      setHealth(await requestJson<Health>("/api/health", { signal }));
    } catch (error) {
      if (!signal?.aborted) {
        setHealth({ connected: false, chat: false });
        setError(errorText(error));
      }
    }
  }, []);

  const refreshLibrary = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await requestJson<Knowledge>("/api/knowledge", { signal });
      setKnowledge(data);
      setDraft(data.settings);
    } catch (error) {
      if (!signal?.aborted) setError(errorText(error));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      void refreshLibrary(controller.signal);
      void refreshHealth(controller.signal);
    });
    const timer = window.setInterval(() => void refreshHealth(controller.signal), 15_000);
    return () => {
      controller.abort();
      operation.current?.abort();
      window.clearInterval(timer);
    };
  }, [refreshHealth, refreshLibrary]);

  useEffect(() => {
    if (knowledge?.status !== "ready" || modelChanged) return;
    const controller = new AbortController();
    void requestJson<Projection>("/api/index/projection", { signal: controller.signal })
      .then((projection) => setPlot({ knowledge, projection }))
      .catch((error) => {
        if (!controller.signal.aborted) setPlot({ knowledge, error: errorText(error) });
      });
    return () => controller.abort();
  }, [knowledge, modelChanged]);

  const updateLibrary = useCallback(async (label: NonNullable<typeof busy>,
    task: (signal: AbortSignal) => Promise<Knowledge>) => {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(label);
    setError(undefined);
    try {
      const data = await task(controller.signal);
      setKnowledge(data);
      setDraft(data.settings);
      setSelectedChunk(undefined);
      dispatch({ type: "clear" });
    } catch (error) {
      if (!controller.signal.aborted) {
        setError(errorText(error));
        if (label === "configure" || label === "upload" || label === "samples") await refreshLibrary(controller.signal);
      }
    } finally {
      operation.current = null;
      setBusy(undefined);
      setProgress(undefined);
    }
  }, [refreshLibrary]);

  useEffect(() => {
    if (!changed || busy || run.phase === "running") return;
    const timer = window.setTimeout(() => {
      void updateLibrary("configure", (signal) => requestJson("/api/knowledge",
        { method: "PATCH", ...jsonBody(draft), signal }));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [changed, draft, busy, run.phase, updateLibrary]);

  const upload = (files: File[]) => updateLibrary("upload", async (signal) => {
    let result = knowledge!;
    for (const file of files) {
      result = await requestJson<Knowledge>(`/api/knowledge/documents?name=${encodeURIComponent(file.name)}`,
        { method: "POST", body: file, signal });
    }
    return result;
  });

  const importSamples = (ids?: SampleId[]) => updateLibrary("samples", (signal) =>
    requestJson("/api/knowledge/samples", { method: "POST", ...jsonBody({ ids }), signal }));

  const applyExperiment = () => {
    if (!experiment) return;
    void updateLibrary("samples", async (signal) => {
      await requestJson("/api/knowledge/samples", { method: "POST", ...jsonBody({ ids: experiment.documents }), signal });
      const result = await requestJson<Knowledge>("/api/knowledge",
        { method: "PATCH", ...jsonBody(experiment.chunks), signal });
      setQuestion(experiment.question);
      changeSettings(experiment.settings);
      setExperimentId(null);
      return result;
    });
  };

  const build = () => updateLibrary("build", async (signal) => {
    for await (const event of requestEvents<BuildEvent>("/api/index/rebuild", { method: "POST", signal })) {
      if (event.type === "progress") setProgress(event);
      if (event.type === "done") return event.knowledge;
      if (event.type === "error") throw new Error(event.message);
    }
    throw new Error("Indexing stopped before finishing. Try rebuilding.");
  });

  async function ask() {
    if (!question.trim() || operation.current || changed) return;
    const controller = new AbortController();
    operation.current = controller;
    setSelectedChunk(undefined);
    dispatch({ type: "start", comparing: settings.rag });
    try {
      let finished = false;
      for await (const event of requestEvents<QueryEvent>("/api/query", {
        method: "POST", ...jsonBody({ question, settings }), signal: controller.signal,
      })) {
        if (controller.signal.aborted) return;
        dispatch(event);
        if (event.type === "done" || event.type === "error") finished = true;
      }
      if (!finished && !controller.signal.aborted) dispatch({ type: "error", message: "The response stream ended early." });
    } catch (error) {
      if (!controller.signal.aborted) dispatch({ type: "error", message: errorText(error) });
    } finally {
      operation.current = null;
    }
  }

  function stop() {
    operation.current?.abort();
    dispatch({ type: "cancel" });
  }

  return {
    knowledge, health, status, modelChanged, draft, setDraft, changed, projection: currentPlot?.projection, projectionError: currentPlot?.error, busy, error, progress,
    refreshHealth, refreshLibrary, upload, importSamples, build, run, ask, stop, question, setQuestion, settings, changeSettings,
    clear: () => { dispatch({ type: "clear" }); setSelectedChunk(undefined); },
    remove: (id: string) => updateLibrary("remove", (signal) =>
      requestJson(`/api/knowledge/documents/${encodeURIComponent(id)}`, { method: "DELETE", signal })),
    reset: () => updateLibrary("reset", (signal) => requestJson("/api/knowledge", { method: "DELETE", signal })),
    preview, setPreview, selectedChunk, setSelectedChunk, experiment, applyExperiment,
    dismissExperiment: () => setExperimentId(null),
  };
}

export type StudioState = ReturnType<typeof useStudio>;

export function useDocument(id: string) {
  const [state, setState] = useState<{ detail?: DocumentDetail; error?: string }>({});
  useEffect(() => {
    const controller = new AbortController();
    void requestJson<DocumentDetail>(`/api/knowledge/documents/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then((detail) => setState({ detail }))
      .catch((error) => { if (!controller.signal.aborted) setState({ error: errorText(error) }); });
    return () => controller.abort();
  }, [id]);
  return state;
}
