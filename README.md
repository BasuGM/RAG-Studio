# RAG Studio

![Next.js 16](https://img.shields.io/badge/Next.js-16-111827?logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)
![Ollama local](https://img.shields.io/badge/Ollama-local-000000?logo=ollama&logoColor=white)
[![Qwen2.5 1.5B for generation](https://img.shields.io/badge/Qwen2.5-1.5B-6950EF?logo=qwen&logoColor=white)](https://ollama.com/library/qwen2.5:1.5b)
[![all-minilm for embeddings](https://img.shields.io/badge/all--minilm-embeddings-0369A1?logo=huggingface&logoColor=white)](https://ollama.com/library/all-minilm)

**Knowledge, retrieved.** RAG Studio is a local playground for retrieval-augmented generation. It lets you follow a question from the documents it searches to the evidence the model sees.

- **Build a library** from PDFs, TXT files, Markdown, or the included fictional company documents.
- **Explore embeddings** on a zoomable scatter plot. Select a point to read its chunk or see where a retrieved passage lands.
- **Compare two answers** from the same local model. Give one answer retrieved passages and inspect what changes when the other receives just the question.

![RAG Studio after a local run. Six documents and 12 indexed chunks appear on the left. The center plots the question and document embeddings. The Leave policy is highlighted in Sources, and the two answers appear side by side.](docs/images/hero.png)

In this run, Qwen2.5 cites the leave policy for the **23-day** entitlement. The same model answers **12 days** without the policy in its prompt. Select **S1** in the grounded answer to inspect the supplied passage.

## Quick start

Use Node.js 22.13+ and [Ollama for Mac](https://ollama.com/download/mac). Open Ollama, or run `ollama serve` in a separate terminal if the server is stopped.

```sh
ollama pull all-minilm
ollama pull qwen2.5:1.5b
npm ci
npm run dev
```

Open [Studio](http://127.0.0.1:3000/studio), choose **Load sample library**, then select **Build index**. Ask **How many paid leave days do Northstar Labs employees receive?**

`all-minilm` embeds the passages and the question. `qwen2.5:1.5b` generates both answers. Initial setup needs an internet connection. After the dependencies and models are downloaded, Studio can run offline.

## Screens

### Landing page

![RAG Studio landing page with the Knowledge, retrieved headline and Retrieve selected in the interactive pipeline walkthrough.](docs/images/home.png)

Select **Document**, **Chunk**, **Embed**, **Retrieve**, or **Generate** to see what happens at each step. The walkthrough uses a leave-policy example from the sample library.

### Chunk preview

![Leave policy chunk preview displaying the first 160 estimated tokens and the passage about annual leave.](docs/images/chunks.png)

Open a document in the **Knowledge base** to switch between the full text and its chunk preview. Adjust size or overlap to change the passage boundaries, then rebuild the index to search the revised chunks. Studio shows PDF page numbers when available.

### Prompt and metrics

| Prompt | Metrics |
| --- | --- |
| ![Prompt inspector showing the local model request, system instructions, retrieved passages, and a 2,048-token context budget.](docs/images/prompt.png) | ![Metrics inspector showing index size, embedding dimensions, measured timing, and token usage for both answers.](docs/images/metrics.png) |

**Prompt** shows the exact Ollama request for each answer, including the messages, model settings, and estimated context budget. **Metrics** shows timing for embedding, retrieval, and generation, with actual token counts and throughput when Ollama reports them.

### Guided experiments

![Learn page showing the Private knowledge, Semantic search, and Chunk size experiments with their documents, questions, and settings.](docs/images/learn.png)

Each experiment gives you documents, a question, starting settings, and something to inspect. **Open in Studio** takes you to the workspace, where **Apply experiment** loads that setup.

## Retrieval in one diagram

```mermaid
flowchart TD
    accTitle: How RAG Studio answers a question
    accDescr: Documents become embedded chunks in a local index. The question is embedded and compared with those chunks. Ollama streams an answer with the selected passages and then a baseline answer without them.
    documents["PDF, TXT, or Markdown"] --> chunks["Extract text and create overlapping chunks"]
    chunks --> embed["Embed chunks with all-minilm"]
    embed --> index["Local JSON index"]
    question["Question"] --> vector["Embed question with all-minilm"]
    index --> rank["Rank by cosine similarity"]
    vector --> rank
    rank --> budget["Fit Top K passages into the context budget"]
    budget --> grounded["Question with selected passages"]
    question --> baseline["Question only"]
    grounded --> model["Qwen2.5 1.5B via Ollama"]
    baseline --> model
    model --> answers["Stream both answers in sequence"]
```

The scatter plot uses PCA to project document and question embeddings into two dimensions. Cosine ranking uses the original 384-dimensional vectors. Changing Top K or generation settings takes effect on the next query. **Stop generation** cancels the request to Ollama and keeps any text received so far.

<details>
<summary>What stays on this computer</summary>

- **Knowledge base.** An atomic JSON snapshot under `.rag-studio/` holds extracted document text, settings, and vectors. Set `RAG_STUDIO_DATA_DIR` to override the location. Use one Studio server per data directory.
- **Preferences.** The browser stores the theme and generation settings separately from the index.
- **Inference.** The server connects to `http://localhost:11434` by default. Set `OLLAMA_BASE_URL` to use another loopback port. Run `OLLAMA_NO_CLOUD=1 ollama serve` to disable cloud features in the Ollama CLI server.

</details>

## Places

| Route | What you can do |
| --- | --- |
| [`/`](http://127.0.0.1:3000/) | Walk through the five stages of retrieval-augmented generation. |
| [`/studio`](http://127.0.0.1:3000/studio) | Load documents, build the index, explore embeddings, and compare answers. |
| [`/learn`](http://127.0.0.1:3000/learn) | Read about RAG concepts and open guided experiments. |

## Experiments

| Experiment | What to try |
| --- | --- |
| Private knowledge | Ask about paid leave and trace the answer to the policy. |
| Semantic search | Ask about working from another city and inspect the temporary relocation passage. |
| Chunk size | Compare 64-token and 224-token chunks for an API-failure question. |
| Top K | Retrieve one passage, then five, for the same authentication question. Compare the prompts. |
| RAG comparison | Ask about transportation allowances, which the sample documents leave unanswered. Check whether the model acknowledges the missing evidence. |

## Developer notes

<details>
<summary>Commands and verification</summary>

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Run `npm start` after `npm run build` to serve the production build. Playwright starts the production app and a deterministic mock Ollama on ports 3180 and 3181 using an isolated data directory. Set `RAG_TEST_PORT` to move both ports.

For a real inference smoke test, build the sample library with Ollama running and ask the leave question. Check that **Leave policy.md** appears in Sources and that both answers stream. Restart Studio with the same data directory to verify the index persists.

</details>

<details>
<summary>Architecture and assets</summary>

- **Routes.** Next.js App Router serves the pages. Node route handlers process documents and stream query events to the browser. [Query route](src/app/api/query/route.ts)
- **Pipeline.** TypeScript handles extraction, chunking, cosine ranking, prompt construction, and the Ollama connection. Rebuilds can reuse compatible embeddings, and a failed rebuild preserves the previous committed index. [Pipeline](src/lib/server/pipeline.ts) · [Knowledge base storage](src/lib/server/knowledge.ts)
- **Tokenizers.** The bundled tokenizer files carry the Apache 2.0 license. Ollama manages model weights separately. [MiniLM assets](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/main) · [Qwen assets](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct/tree/main) · [Tokenizer license](assets/tokenizers/LICENSE)

</details>

## Known limitations

- Uploads are limited to 5 MiB per file, 200 pages per PDF, 1 MiB of extracted text per document, and 2 MiB of extracted text across the library. The library can hold 100 documents and the index can hold 1,000 chunks.
- PDFs need an extractable text layer. Run OCR separately for scans. TXT and Markdown should use UTF-8.
- The defaults target an Apple Silicon Mac with 8 GB RAM. A cold model load can make the first response slower.
- Context totals shown before generation are estimates. A citation links to a passage supplied to the model. Read that passage to verify the claim.
