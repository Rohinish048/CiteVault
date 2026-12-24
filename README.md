# CiteVault — Verifiable AI Knowledge Base & RAG Platform

**CiteVault** is a full-stack Retrieval-Augmented Generation (RAG) document chat and knowledge management platform designed to answer strictly with proof. It combines hierarchical parent-child chunking, hybrid dense + sparse retrieval with Reciprocal Rank Fusion (RRF), Cohere cross-encoder reranking, and Groq-powered streaming synthesis (`openai/gpt-oss-120b`) with automatic Gemini Flash-Lite (`gemini-3.5-flash-lite`) fallback—backed by claim-level `[1]` citation badges, automated RAG Triad evaluation, and real-time pipeline telemetry.

> **Scope Note:** CiteVault is an AI-assisted document retrieval, synthesis, and study tool. Generated answers are grounded in uploaded workspace documents and abstain when supporting evidence is insufficient; they should still be verified against the original source drawer for high-stakes decisions.

---

## Live Preview & Screenshots

- **Interactive Demo:** [https://citevault-ai.vercel.app](https://citevault-ai.vercel.app)
- **Core Stack:** Next.js 16 (App Router) · React 19 · Prisma 7 · Neon PostgreSQL · Pinecone (1024-dim) · Cohere · Groq · Gemini Fallback

| Grounded Answer & Clickable Citations | Out-of-Scope Abstention (Hallucination Guard) |
| :---: | :---: |
| ![Grounded answer with clickable citations](./assets/grounded-citations.png) | ![Assistant abstaining on out-of-scope question](./assets/abstention-guard.png) |

| Real-Time SSE Streaming State | Multi-Point Grounded Synthesis |
| :---: | :---: |
| ![Live SSE streaming with retrieved sources](./assets/live-streaming.png) | ![Multi-point synthesis with inline badges](./assets/multi-point-synthesis.png) |

| AI Study Suite & Parent-Child Chunk Inspector | Key Takeaways, Action Items & Context Chunks |
| :---: | :---: |
| ![Document detail page with insights and chunks](./assets/document-insights-chunks.png) | ![Key takeaways and action items view](./assets/takeaways-and-actions.png) |

### Interactive Citation Verification Drawer

Clicking any inline `[1]` badge or grounded source pill opens the slide-over drawer showing the exact source file, page number, chunk ID, matched snippet, and expanded surrounding context.

![Interactive Citation Verification Drawer showing Chunk #10 and surrounding context](./assets/citation-drawer.png)

### Complex 4-Part Multi-Topic Synthesis & Partial Abstention

When given a dense multi-part question where only some themes exist in the retrieved chunks, CiteVault structures the comparison into a clean Markdown table, renders multi-line bullet points inside table cells, synthesizes what the document supports, and explicitly flags the missing theme instead of fabricating an answer.

| Part 1: Structured Table & Partial Abstention | Part 2: Clean Table Breaks & Cross-Theme Synthesis |
| :---: | :---: |
| ![4-part multi-topic question table with inline citation badges](./assets/multi-topic-table.png) | ![Cleanly formatted multi-line table cell and synthesis section](./assets/multi-topic-synthesis.png) |

| Part 3: Bottom Line & Grounded Source Pills |
| :---: |
| ![Final bottom line summary and 3 grounded source pills with scores](./assets/multi-topic-sources.png) |

---

## Repository Layout

```text
CiteVault/
├── web/                            # Next.js 16 App Router application (Vercel Root Directory)
│   ├── actions/                    # Server Actions
│   │   ├── chat/                   # Chat sessions, message history, regenerate & citation lookup
│   │   ├── documents/              # Ingestion, chunking, indexing & AI insights generation
│   │   ├── evaluation/             # RAG Triad benchmark execution & scoring
│   │   ├── observability/          # Pipeline latency & query telemetry
│   │   └── users.ts                # Clerk user-to-Postgres synchronization
│   ├── app/
│   │   ├── (auth)/                 # Clerk sign-in & sign-up routes
│   │   ├── api/chat/stream/        # SSE streaming endpoint for grounded RAG chat
│   │   ├── dashboard/
│   │   │   ├── chat/               # Interactive chat window & citation verification drawer
│   │   │   ├── documents/          # Library, chunk inspector, summary, takeaways & quiz tabs
│   │   │   ├── evaluation/         # RAG Triad benchmarks & quality logs
│   │   │   ├── favorites/          # Bookmarked documents
│   │   │   ├── search/             # Hybrid vector + keyword explorer
│   │   │   ├── trash/              # Soft-delete recovery
│   │   │   └── page.tsx            # Overview & usage dashboard
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── chat/                   # ChatWindow, MarkdownRenderer (citation badges), CitationDrawer
│   │   ├── dashboard/              # Sidebar, Header, MobileNav
│   │   ├── documents/              # Upload box, document cards, chunk & study suite panels
│   │   ├── evaluation/             # Metrics visualizer & benchmark views
│   │   ├── insights/               # Multi-document comparison workbench
│   │   └── ui/                     # Reusable UI primitives
│   ├── lib/
│   │   ├── ai/                     # Groq & Gemini fallback LLM client configuration
│   │   ├── prisma.ts               # Prisma 7 client (@prisma/adapter-pg)
│   │   ├── pinecone.ts             # Pinecone serverless index client
│   │   └── rag/                    # Modular RAG engine
│   │       ├── chunking/           # Hierarchical parent-child & recursive splitters
│   │       ├── embeddings/         # Batched Cohere embed-english-v3.0 embedder
│   │       ├── evaluation/         # Faithfulness, relevance & precision judges
│   │       ├── ingestion/          # Text cleaner & unpdf multi-page extractor
│   │       ├── observability/      # Latency & token telemetry logger
│   │       ├── pipeline/           # End-to-end RAG execution orchestrator
│   │       ├── reasoning/          # Query analyzer, multi-query expansion & synthesis
│   │       ├── reranking/          # Cohere rerank-v3.5 cross-encoder
│   │       ├── retrieval/          # Dense (Pinecone), sparse (Postgres) & RRF fusion
│   │       └── tools/              # Executive summaries, study guides, flashcards & quizzes
│   └── prisma/
│       └── schema.prisma           # Workspaces, Documents, Chunks, Chats, Evals, Logs
├── assets/                         # README screenshots
├── .gitignore                      # Root safety-net ignore rules
└── README.md
```

---

## System Architecture

```mermaid
flowchart TD
    subgraph Ingest ["Document Ingestion Pipeline"]
        Upload["Upload Document (PDF / MD / Text / CSV)"]
        Blob["Vercel Blob Storage"]
        Parse["unpdf Multi-Page Extraction"]
        Chunk["Hierarchical Parent-Child Chunking\n(Parent: ~1800 tokens • Child: ~500 tokens)"]
        Embed["Cohere embed-english-v3.0 (1024-dim)"]
        Pinecone[("Pinecone Vector Index\n(Dense Vectors)")]
        Postgres[("Neon PostgreSQL\n(Parent/Child Text + Full-Text Search)")]
    end

    subgraph Query ["Query & Grounded Synthesis Pipeline"]
        UserQ["User Question"]
        Analyze["Query Analyzer & Expander (Groq)\nIntent • Multi-Query Variations"]
        Dense["Dense Search\n(Pinecone Top-K)"]
        Sparse["Sparse Keyword Search\n(PostgreSQL FTS)"]
        RRF["Reciprocal Rank Fusion (RRF)"]
        Rerank["Cohere rerank-v3.5\nCross-Encoder Filter"]
        Abstain{"Relevant Chunks > 0?"}
        Refuse["Grounded Abstention\n('Couldn't find enough information')"]
        LLM["Groq openai/gpt-oss-120b\n(Gemini Flash-Lite Fallback)\nStreaming Synthesis (SSE)"]
        Render["MarkdownRenderer\nClickable [1] Badges + Citation Drawer"]
        Obs["Observability & RAG Triad Logs\n(Latency • Tokens • Groundedness)"]
    end

    Upload --> Blob --> Parse --> Chunk
    Chunk --> Embed --> Pinecone
    Chunk --> Postgres

    UserQ --> Analyze
    Analyze --> Dense
    Analyze --> Sparse
    Pinecone --> Dense
    Postgres --> Sparse
    Dense --> RRF
    Sparse --> RRF
    RRF --> Rerank --> Abstain
    Abstain -- "No" --> Refuse
    Abstain -- "Yes" --> LLM --> Render
    LLM --> Obs
```

---

## Key Capabilities

### 1. Grounded Chat & Claim-Level Citations
- **Inline Citation Parsing:** Responses tag claims with structured chunk references that `MarkdownRenderer` parses into clickable `[1]` badges across paragraphs, lists, bolded text, emphasis, and tables—while also safely normalizing `<br>` tags into clean line breaks inside Markdown table cells without raw HTML parsing.
- **Source Verification Drawer:** Clicking any `[1]` badge or grounded source pill (e.g., `sample doc.pdf 65%`) opens the **Citation Drawer** displaying the exact source document, page number, chunk ID (e.g., `Chunk #10`), matched text snippet, and expanded surrounding context.
- **Abstention & Partial Abstention by Design:** When Cohere `rerank-v3.5` filters candidate chunks down to zero, the assistant explicitly refuses to answer instead of fabricating claims. On multi-part questions where only a subset of themes is grounded in the retrieved chunks, it synthesizes the supported themes and clearly flags any missing topic.
- **SSE Streaming & Regenerate:** Live status indicators (*"Synthesizing grounded answer..."*) and token streaming over Server-Sent Events (`/api/chat/stream`), plus one-click response regeneration.

### 2. Two-Stage Hybrid Retrieval Pipeline
- **Hierarchical Parent-Child Indexing:** Small child chunks (~500 tokens) optimize semantic recall during vector search, while larger parent blocks (~1800 tokens) supply full surrounding context to the LLM.
- **Hybrid RRF Fusion:** Runs Pinecone dense vector search and PostgreSQL sparse full-text search in parallel, combining rankings with Reciprocal Rank Fusion.
- **Cross-Encoder Reranking:** `rerank-v3.5` rescores fused candidates (tuned with `scoreThreshold: 0.10` and `topN: 6`) to balance precision with multi-topic synthesis before context assembly.

### 3. Document Intelligence & Study Suite
- **Executive Summary & Overview:** Auto-generated high-level summaries and topic pills per uploaded document.
- **Key Takeaways & Action Items:** Structured, numbered takeaways paired with concrete follow-up actions.
- **Study Tools & Chunk Inspector:** Dedicated **Study Guide**, **Flashcards & Quiz**, and **Indexed RAG Vectors** panels with expandable parent context for every chunk.

### 4. Evaluation, Observability & Multi-Tenant Security
- **RAG Triad Benchmarks (`/dashboard/evaluation`):** Evaluates Faithfulness, Answer Relevance, and Context Precision across test queries.
- **Dual-Provider Resilience & Telemetry:** Primary inference runs on Groq (`openai/gpt-oss-120b`) with automated fallback to Gemini (`gemini-3.5-flash-lite`) during rate limits or outages, logging latency, token counts, and the active model.
- **Workspace Isolation:** Clerk authentication isolates user workspaces, documents, chat histories, favorites, and soft-deleted trash items.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router, Server Actions, SSE Route Handlers) |
| **Frontend UI** | React 19, TypeScript, Tailwind CSS v4, Lucide React |
| **Markdown & Citations** | `react-markdown`, `remark-gfm`, custom `MarkdownRenderer` badge & line-break parser |
| **Authentication** | Clerk (`@clerk/nextjs`) |
| **Database & ORM** | Neon PostgreSQL, Prisma 7 (`@prisma/adapter-pg`) |
| **Vector Database** | Pinecone Serverless (1024-dimension cosine index) |
| **File Storage** | Vercel Blob |
| **Embeddings & Reranking** | Cohere `embed-english-v3.0` (1024-dim) & `rerank-v3.5` |
| **LLM Inference** | Groq (`openai/gpt-oss-120b`) primary · Gemini (`gemini-3.5-flash-lite`) fallback |
| **Document Parsing** | `unpdf` |

---

## Getting Started (Local Development)

### Prerequisites
- Node.js 18.18+ (20+ recommended)
- Accounts & API keys for **Neon PostgreSQL**, **Clerk**, **Pinecone** (1024-dim, `cosine` metric), **Cohere**, **Groq**, **Gemini** (optional fallback), and **Vercel Blob**

### 1. Clone & Install

```bash
git clone https://github.com/Rohinish048/CiteVault.git
cd CiteVault/web
npm install
```

### 2. Configure Environment Variables

Create `web/.env.local` (and `web/.env` if running Prisma CLI commands directly):

```env
# Database (Neon PostgreSQL)
# Tip: Use the DIRECT URL (no -pooler) for local dev; use the POOLED URL (-pooler) on Vercel.
DATABASE_URL="postgresql://user:password@ep-your-project.region.aws.neon.tech/neondb?sslmode=verify-full&channel_binding=require&connect_timeout=30&pool_timeout=30"

# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard

# Vercel Blob Storage
BLOB_READ_WRITE_TOKEN=vercel_blob_rw_...
BLOB_STORE_ID=store_...

# AI, Embeddings & Reranking
GROQ_API_KEY=gsk_...
GEMINI_API_KEY=...
COHERE_API_KEY=...

# Vector Database (Pinecone — 1024 dimensions, cosine)
PINECONE_API_KEY=pcsk_...
PINECONE_INDEX_NAME=your-index-name
PINECONE_HOST=https://your-index-host.pinecone.io
```

### 3. Push Schema & Start Dev Server

```bash
npx prisma generate
npx prisma db push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Deploying to Vercel

1. Push your repository to GitHub (confirm `web/.env` and `web/.env.local` are excluded via `.gitignore`).
2. Import the repository in **Vercel** and set **Root Directory** to **`web`**.
3. Paste all environment variables in **Settings → Environment Variables**, using the **pooled** Neon connection string (`-pooler` in hostname) with `&connect_timeout=30&pool_timeout=30`.
4. Under **Settings → Functions**, set **Function Region** to match your Neon database region (e.g., **Singapore `sin1`** for `ap-southeast-1`) to minimize query latency and cold-start timeouts.
5. Click **Deploy**.

---

## Known Limits & Operational Notes

- **Free-Tier Cold Starts:** Neon's free tier auto-suspends idle computes; the very first request after inactivity can occasionally take a few extra seconds to wake the database. Setting `connect_timeout=30&pool_timeout=30` reduces startup timeout errors.
- **Local Network / VPN Restrictions:** Some local ISPs or VPNs intermittently drop outbound PostgreSQL traffic on port `5432`, causing `P1001` errors locally. Using the direct Neon URL locally (or testing off-VPN) resolves most cases, while Vercel communicates directly over cloud infrastructure.
- **Clerk Deprecation Warning:** In development, Clerk may log a deprecation notice for `createRouteMatcher` inside `proxy.ts`; route protection remains functional and does not block builds.

---

## License

This project is released under the **MIT License**. See the `LICENSE` file for details.