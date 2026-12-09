import type { Metadata } from "next";
import { ArrowRight, FlaskConical } from "lucide-react";
import Link from "next/link";
import { PipelineWalkthrough } from "@/components/pipeline-walkthrough";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { experiments, sampleNames } from "@/lib/experiments";
import "../education.css";

export const metadata: Metadata = { title: "Learn" };

const topics = [
  { id: "what-is-rag", title: "What is RAG?", body: "Retrieval-augmented generation combines search with a language model. At question time, the application finds relevant document passages, adds them to the prompt, and asks the model to answer with their help." },
  { id: "external-knowledge", title: "External knowledge", body: "A model’s trained parameters cannot track every change in a company’s handbook or product. Retrieval gives the model a way to consult an up-to-date document collection at inference time." },
  { id: "chunking", title: "Chunking and overlap", body: "Small chunks isolate specific facts. Larger chunks can preserve explanations and conditions. Overlap repeats nearby text across boundaries, which can recover context at the cost of extra storage and duplicate passages." },
  { id: "embeddings", title: "Embeddings", body: "An embedding represents text as a long list of numbers. The same model converts passages and questions so their vectors can be compared. PCA compresses those vectors to two dimensions for display and can distort apparent distances." },
  { id: "cosine", title: "Cosine similarity", body: "Cosine similarity compares vector direction. A score near 1 means the vectors point in a similar direction. A score near 0 means they are roughly perpendicular. The score measures a geometric relationship and carries no probability of correctness." },
  { id: "top-k", title: "Retrieval and Top K", body: "Top K sets the maximum number of ranked passages to include. Increasing it can surface missing evidence and can also add repetitive or unrelated material. The context budget can leave room for fewer than K passages." },
  { id: "context-window", title: "Context and token budgets", body: "The context window has to hold the system instructions, question, source passages, and answer. Studio reserves the configured output tokens and tries to fit whole chunks into the remaining input budget." },
  { id: "citations", title: "Grounded generation and citations", body: "Studio assigns an ID to each supplied passage. The model can include that ID in an answer so a reader can find the corresponding evidence. Check that the passage actually supports the claim." },
  { id: "limitations", title: "Limitations and failure modes", body: "A useful passage may be missing, split across chunks, or ranked below the passages sent to the model. The model can also read the right passage and still answer incorrectly. Use Sources and Prompt to find where the evidence was lost." },
  { id: "fine-tuning", title: "RAG and fine-tuning", body: "RAG changes what a model sees for a particular request. Fine-tuning changes model weights through additional training and is often used to teach a behavior or format. A workflow can use both." },
];

export default function Learn() {
  return <>
    <SiteHeader />
    <main id="main" className="education-shell learn-layout">
      <aside className="learn-nav" aria-label="On this page">
        <h2>On this page</h2>
        <nav>
          {topics.map(({ id, title }) => <a key={id} href={`#${id}`}>{title}</a>)}
          <a href="#experiments">Guided experiments</a>
        </nav>
      </aside>
      <div className="learn-main">
        <header className="learn-title"><h1>Learn how RAG works</h1>
          <p>Follow a question from document chunks to the evidence in its answer.</p></header>
        <PipelineWalkthrough defaultStage="document" />
        <div className="learn-topics">
          {topics.map(({ id, title, body }) => <section id={id} key={id}>
            <h2>{title}</h2><p>{body}</p>
            {id === "cosine" && <div className="cosine-example">
              <code>cosine(a, b) = (a · b) / (‖a‖ × ‖b‖)</code>
              <span>Matching directions score 1. Perpendicular directions score 0.</span>
            </div>}
          </section>)}
        </div>
        <section id="experiments" className="learn-experiments">
          <h2>Guided experiments</h2>
          <p>Open an experiment in Studio and apply its sample documents, question, and starting settings.</p>
          {experiments.map((experiment) => <article key={experiment.id}>
            <h3><FlaskConical size={18} /> {experiment.title}</h3>
            <p>{experiment.description}</p>
            <dl>
              <div><dt>Sample documents</dt><dd>{experiment.documents.map((id) => sampleNames[id]).join(", ")}</dd></div>
              <div><dt>Question</dt><dd>{experiment.question}</dd></div>
              <div><dt>Settings</dt><dd>{experiment.chunks.size} token chunks · {experiment.chunks.overlap} overlap · Top K {experiment.settings.topK}</dd></div>
              <div><dt>What to observe</dt><dd>{experiment.observe}</dd></div>
            </dl>
            <Button asChild size="small"><Link href={`/studio?experiment=${experiment.id}`}>Open in Studio <ArrowRight size={14} /></Link></Button>
          </article>)}
        </section>
      </div>
    </main>
    <SiteFooter />
  </>;
}
