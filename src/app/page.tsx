import { ArrowRight, ChartScatter, FileStack, HardDrive, ScanSearch } from "lucide-react";
import Link from "next/link";
import { PassageExcerpt } from "@/components/passage";
import { PipelineWalkthrough } from "@/components/pipeline-walkthrough";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import "./education.css";

export default function Home() {
  return <>
    <SiteHeader />
    <main id="main">
      <section className="landing-hero">
        <div className="education-shell">
          <div className="hero-copy">
            <h1>Knowledge, <span>retrieved.</span></h1>
            <p>Explore how AI transforms documents into searchable knowledge. Experiment with embeddings, semantic search, and retrieval-augmented generation — entirely on your machine.</p>
            <div className="hero-actions">
              <Button asChild variant="primary"><Link href="/studio">Open Studio <ArrowRight size={16} /></Link></Button>
              <Button asChild><Link href="/learn">Learn how RAG works</Link></Button>
            </div>
          </div>
          <PipelineWalkthrough />
        </div>
      </section>

      <div className="education-shell">
        <section className="landing-section intro-section">
          <h2>What is retrieval-augmented generation?</h2>
          <p>RAG searches a collection of documents for passages relevant to a question. A language model receives those passages alongside the question and can use them as evidence in its response.</p>
        </section>
        <section className="landing-section" aria-labelledby="inspect-mechanics">
          <div className="section-lede"><h2 id="inspect-mechanics">Inspect every step</h2>
            <p>Change one setting at a time and see how it affects the evidence the model receives.</p></div>
          <div className="feature-preview">
            <article><FileStack size={21} /><h3>Preview chunks</h3>
              <p>Change size and overlap, then read the passages before building the index.</p>
              <div className="feature-code technical"><span>chunk_size</span><strong>160</strong><span>overlap</span><strong>20</strong></div>
            </article>
            <article><ChartScatter size={21} /><h3>Explore embeddings</h3>
              <p>Compare document and question vectors on a shared, interactive PCA plot.</p>
              <div className="feature-code technical"><span>index</span><strong>Original vectors</strong><span>plot</span><strong>Two dimensions</strong></div>
            </article>
            <article><ScanSearch size={21} /><h3>Read retrieved sources</h3>
              <p>Trace the response to the exact chunks the model received.</p>
              <div className="feature-excerpt"><strong>Leave policy.md</strong><PassageExcerpt ordinal={1}
                text="Full-time Northstar Labs employees receive 23 paid annual leave days per calendar year." /></div>
            </article>
          </div>
        </section>
        <section className="landing-section comparison-section">
          <div className="section-lede"><h2>Same question. Different evidence.</h2>
            <p>Ask the same local model twice and inspect the prompt and response from each run.</p></div>
          <div className="landing-comparison">
            <div className="comparison-question"><span className="technical">QUESTION</span><p>How much paid leave do Northstar Labs employees receive?</p></div>
            <article><h3>With RAG</h3><p>The prompt includes a passage from the company’s leave policy. The model can cite that passage as evidence.</p></article>
            <article><h3>Without RAG</h3><p>The prompt contains the question alone. The model has to rely on what it learned during training.</p></article>
          </div>
        </section>
        <section className="landing-section local-section">
          <span className="local-icon"><HardDrive size={25} /></span>
          <div><h2>Runs on your Mac</h2><p>Ollama computes embeddings and streams answers locally. Studio keeps extracted text and its index on disk. After downloading the dependencies and model weights, you can run the playground offline.</p></div>
        </section>
        <section className="landing-final"><h2>Ask your first question.</h2>
          <p>Load the sample library or bring a document of your own.</p>
          <Button asChild variant="primary"><Link href="/studio">Open Studio <ArrowRight size={16} /></Link></Button>
        </section>
      </div>
    </main>
    <SiteFooter />
  </>;
}
