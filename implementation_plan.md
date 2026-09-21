# Implementation Plan: Groq Automatic Fallback for Gemini

## Problem & Context
The Credibility Checker application relies on Google Gemini with Google Search Grounding to evaluate news claims. Under heavy traffic or rate limiting, Gemini returns transient HTTP 429 (Too Many Requests) or 503 (Service Unavailable) errors.

We need to implement a robust, resilient fallback architecture:
1. **Primary**: Gemini with Search Grounding.
2. **Fallback**: Groq (OpenAI-compatible) using evidence gathered via search/scraping.
3. **Resilience**: Exponential backoff with jitter on Gemini, circuit breaker (60s cooldown after consecutive failures), and in-memory caching.
4. **Consistency**: Identical JSON output schema and downstream scoring logic regardless of which provider responds.

---

## 🔍 Investigation: Groq Web Search Capabilities on Free Tier

Per the user's instructions:
> *"Before building step 1, check Groq's current docs to see whether any of their models offer built-in web search on our free tier. If yes, tell me and we can use it; if not, use our own scraping."*

### Findings:
1. **No Built-in Web Search on Standard Free-Tier Models**: Groq's standard free-tier chat models (such as `llama-3.3-70b-versatile` and `llama-3.1-8b-instant`) do **not** provide built-in server-side web search or grounding tools.
2. **Compound / Specialized Systems**: Groq's newer compound systems that support web search are either distinct systems, deprecated, or incur additional per-request search tool fees that are not part of standard free-tier model completions.
3. **Conclusion & Decision**: We will build our own lightweight evidence-gathering step using **Axios + Cheerio** to fetch search snippets (e.g. via DuckDuckGo HTML search / news snippets), compact and trim the evidence to under ~1,500 characters (~350 tokens) to safely respect Groq's ~6,000 TPM limit, and pass the evidence directly into the Groq prompt.

---

## User Review Required

> [!IMPORTANT]
> **New Dependencies**: We will install `groq-sdk`, `axios`, and `cheerio` in the `backend/` directory.
> **API Key**: Groq requires `GROQ_API_KEY` in `backend/.env`. If the key is not set, Groq fallback will be gracefully disabled with a logged warning, allowing Gemini to continue operating.
> **Git Protection**: We will create `.gitignore` at the project root and backend ensuring `.env` and `*.db` are never committed.

---

## Proposed Architecture & Component Flow

```mermaid
flowchart TD
    A[Client Request /api/analyze] --> B[In-Memory Cache Check]
    B -- Cache Hit --> C[Return Cached Result]
    B -- Cache Miss --> D[LLM Wrapper services/llm.js]
    D --> E{Circuit Breaker Open?}
    E -- Yes (Gemini Cooling Down) --> H[Gather Evidence & Call Groq]
    E -- No --> F[Attempt Gemini with Grounding]
    F -- Transient 429/503/Network Error --> G[Exponential Backoff Retry 1-2x]
    G -- Success --> I[Record Gemini Success & Update Cache]
    G -- All Retries Failed --> J[Increment Circuit Breaker Failures]
    J --> H
    F -- 400/401/403 Fatal Error --> K[Throw Fatal Error: Do Not Fallback]
    H --> L[Validate Schema & Parse JSON]
    L -- Success --> M[Record Groq Success & Update Cache]
    L -- Failed & Groq Error --> N[Return Friendly Error to Client]
    I --> O[Compute Scores & Save to DB]
    M --> O
    O --> P[Send Response with provider & usedSearchGrounding]
```

---

## Proposed Changes

### 1. Environment & Configuration
#### [NEW] [d:\credibility-checker\.gitignore](file:///d:/credibility-checker/.gitignore)
- Ensure `.env`, `node_modules`, `*.db`, `dist`, `logs` are ignored across the entire repository.

#### [MODIFY] [backend/.env.example](file:///d:/credibility-checker/backend/.env.example)
- Add:
  ```env
  GEMINI_API_KEY=your_gemini_api_key_here
  GROQ_API_KEY=your_groq_api_key_here
  GROQ_MODEL=llama-3.3-70b-versatile
  PORT=8080
  # Optional test flag to simulate Gemini 429 rate limit
  FORCE_GEMINI_FAIL=false
  ```

#### [MODIFY] [backend/package.json](file:///d:/credibility-checker/backend/package.json)
- Install `groq-sdk`, `axios`, `cheerio`.

---

### 2. Evidence Gathering Service
#### [NEW] [backend/services/evidenceService.js](file:///d:/credibility-checker/backend/services/evidenceService.js)
- Purpose: Retrieve relevant search snippets when falling back to Groq.
- Extracts search query from article (headline or main claim).
- Fetches top 3 search results/snippets via DuckDuckGo HTML endpoint using `axios` and `cheerio`.
- Trims and cleans evidence text (max ~1,500 characters) to avoid exceeding Groq free-tier TPM limits (6k TPM).

---

### 3. Unified LLM Service Wrapper
#### [NEW] [backend/services/llm.js](file:///d:/credibility-checker/backend/services/llm.js)
- Exposes single `analyze(articleText)` method.
- **In-Memory Cache**:
  - Keyed by `crypto.createHash('sha256').update(normalizedText).digest('hex')`.
  - Stores cached result with TTL (1 hour) and 100-item capacity limit.
- **Circuit Breaker**:
  - Tracks `consecutiveFailures` and `circuitOpenUntil`.
  - After 3 consecutive transient failures, skips Gemini for 60 seconds and goes directly to Groq.
  - Automatically resets upon a successful Gemini response.
- **Gemini Execution**:
  - Checks `FORCE_GEMINI_FAIL` test flag: if `true`, throws a simulated 429 error.
  - Retries up to 2 times on transient errors (429, 500, 502, 503, 504, network errors) with exponential backoff (1s, 2s + jitter) and respects `Retry-After`.
  - Bypasses fallback on fatal 400/401/403 errors.
- **Groq Execution**:
  - Gathers evidence using `evidenceService.js`.
  - Prompts `GROQ_MODEL` (default `llama-3.3-70b-versatile`) with `response_format: { type: "json_object" }` and `temperature: 0.1`.
  - Prompt requires model to ground analysis in the provided evidence.
- **Schema Validation & Consistency**:
  - Verifies presence of `headline`, `flags` (array), `claim_check_summary`, `consensus` (one of `supported`, `disputed`, `unclear`, `no_coverage_found`).
  - If malformed, retries once.
  - Calls `calculateScores(flags, consensus)` so downstream scoring and consensus labels are 100% identical.
  - Attaches `provider: "gemini" | "groq"` and `usedSearchGrounding: boolean` (`true` for Gemini, `false` for Groq).
- **Safe Logging**:
  - Logs `[LLM] Request completed by {provider} in {latency}ms (usedSearchGrounding: {bool})`.
  - On fallback: logs `[LLM] Falling back to Groq due to Gemini error (status: {code}, reason: {msg})`.
  - Never logs API keys or full article text.
- **Model Catalog Verification on Startup**:
  - Checks configured `GROQ_MODEL` against `GET https://api.groq.com/openai/v1/models`.
  - Logs a warning if the model is not found or key is missing.

---

### 4. Route & Controller Integration
#### [MODIFY] [backend/server.js](file:///d:/credibility-checker/backend/server.js)
- Replace direct `analyzeArticle` from `geminiService.js` with `llm.analyze(articleText)` from `services/llm.js`.
- Route handler remains completely agnostic of the underlying provider.
- Trigger Groq model catalog check on server startup.

#### [MODIFY] [backend/db.js](file:///d:/credibility-checker/backend/db.js)
- Extend `saveResult` to store `provider` and `usedSearchGrounding` if columns exist or via backward-compatible SQLite migration.

---

### 5. Frontend Visual Transparency
#### [MODIFY] [frontend/src/components/ResultsScreen.jsx](file:///d:/credibility-checker/frontend/src/components/ResultsScreen.jsx)
- Display a sleek provider badge in the results card:
  - `🛡️ Gemini Live Grounding` (when provider === 'gemini')
  - `⚡ Groq Fallback (Evidence Grounded)` (when provider === 'groq')
- Clarify whether native search grounding or gathered evidence was used.

---

### 6. Documentation & Testing Guide
#### [MODIFY] [walkthrough.md](file:///d:/credibility-checker/walkthrough.md)
- Document how the dual-provider fallback, circuit breaker, caching, and evidence scraping work.
- Add test instructions with `FORCE_GEMINI_FAIL=true`.

---

## Verification Plan

### Automated / Scripted Tests
1. **Unit / Integration Verification Script** (`backend/test-fallback.js`):
   - Test 1: Normal Gemini request (when API key provided) returns `provider: "gemini"` and `usedSearchGrounding: true`.
   - Test 2: Simulated 429 (`FORCE_GEMINI_FAIL=true`) triggers retry backoff and cleanly falls back to Groq (`provider: "groq"`).
   - Test 3: Cache test — identical second call returns immediately with identical payload without invoking external APIs.
   - Test 4: Schema test — verifies output contains all expected fields (`headline`, `flags`, `claim_check_summary`, `consensus`, `credibility_score`, `consensus_label`).
   - Test 5: Circuit breaker test — verifies that after 3 consecutive failures, Gemini is skipped for 60s.

### Manual Verification
1. Start backend with `FORCE_GEMINI_FAIL=false` and submit an article in the frontend to verify Gemini flow.
2. Set `FORCE_GEMINI_FAIL=true` in `backend/.env`, restart backend, and submit the article in the frontend to observe the Groq fallback badge and response.
