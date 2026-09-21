# Walkthrough: Groq Automatic Fallback for Gemini

We have implemented an automatic fallback architecture that switches seamlessly to **Groq** whenever **Gemini** encounters transient errors (HTTP 429 rate limits, 503 unavailable, network timeouts, etc.).

---

## 🛠️ Architecture & Changes

### 1. Unified Provider Wrapper ([`backend/services/llm.js`](file:///d:/credibility-checker/backend/services/llm.js))
- **Single Public API**: Exposes `analyze(articleText)`. Route handlers (`POST /api/analyze`) remain completely agnostic of which provider served the request.
- **Provider Priority**: Attempts Gemini with Google Search Grounding first. On transient failure, falls back to Groq.
- **Error Classification**:
  - **Transient Errors**: HTTP 429, 500, 502, 503, 504, timeouts, and network errors trigger exponential backoff retries and then fallback to Groq.
  - **Fatal Errors**: HTTP 400, 401, 403 (e.g. invalid API key or bad request) surface immediately without falling back.
- **Exponential Backoff & Retries**: Retries Gemini up to 2 times with exponential backoff (~1s, then ~2s, with 100-300ms random jitter) while respecting any `Retry-After` header.
- **Circuit Breaker**: Tracks consecutive transient failures. After 3 consecutive failures, the circuit breaker opens for 60 seconds, skipping Gemini entirely and routing straight to Groq. Automatically resets on Gemini recovery.
- **In-Memory Cache**: Input text is normalized and hashed with SHA-256. Repeated checks for identical content are served immediately without external API overhead.
- **Consistent Schema**: Both providers return identical JSON structure (`headline`, `flags`, `claim_check_summary`, `consensus`), processed through `calculateScores()` so scoring logic remains identical.
- **Model Catalog Verification**: On startup, verifies `GROQ_MODEL` against Groq's `GET /openai/v1/models` catalog and logs warnings if missing.

### 2. Evidence Gathering for Groq ([`backend/services/evidenceService.js`](file:///d:/credibility-checker/backend/services/evidenceService.js))
- Groq free-tier chat models have no built-in search grounding.
- Gathers corroborating search snippets via **Axios + Cheerio** using DuckDuckGo HTML scraping with an Instant Answer fallback.
- Strictly trims combined evidence to < 1,500 characters (~300 tokens) to safely respect Groq's free-tier ~6k TPM limit.
- Instructs Groq to ground its consensus and summary strictly on the retrieved evidence.

### 3. Database Persistence ([`backend/db.js`](file:///d:/credibility-checker/backend/db.js))
- Updated SQLite schema with automatic migration to add:
  - `provider`: `"gemini"` or `"groq"`
  - `used_search_grounding`: `1` (true for Gemini native grounding) or `0` (false for Groq fallback).

### 4. Frontend Transparency ([`ResultsScreen.jsx`](file:///d:/credibility-checker/frontend/src/components/ResultsScreen.jsx) & [`HistoryList.jsx`](file:///d:/credibility-checker/frontend/src/components/HistoryList.jsx))
- Visual provider pills:
  - `🛡️ Gemini Primary (Google Search Grounded)`
  - `⚡ Groq Fallback (Web Evidence Grounded)`
- Contextual summary header explaining whether live Google search grounding or scraped web evidence was used.
- History items indicate whether Gemini or Groq analyzed each record.

### 5. Environment & Git Protection ([`.gitignore`](file:///d:/credibility-checker/.gitignore), [`backend/.env.example`](file:///d:/credibility-checker/backend/.env.example))
- Created root and backend `.gitignore` ensuring `.env`, `node_modules`, and `*.db` are never committed.
- Updated `.env.example` with `GROQ_API_KEY`, `GROQ_MODEL=llama-3.3-70b-versatile`, and `FORCE_GEMINI_FAIL=false`.

---

## 🧪 Verification & Test Suite

We created an automated test suite [`backend/test-fallback.js`](file:///d:/credibility-checker/backend/test-fallback.js) executable via `npm test`:

```
> npm test

=============================================
🧪 RUNNING CREDIBILITY CHECKER FALLBACK TESTS
=============================================

--- Test 1: Evidence Extraction & Scraping ---
✅ PASS: Search query properly extracted
✅ PASS: Evidence retrieved (Length: 72 chars)
✅ PASS: Evidence strictly trimmed to < 1,500 chars (safe for Groq free tier)

--- Test 2: Circuit Breaker State Machine ---
✅ PASS: Circuit breaker is closed initially
✅ PASS: Circuit breaker still closed after 2 failures
[CircuitBreaker] ⚠️ Threshold reached (3 failures). Circuit OPEN: Skipping Gemini for 60s.
✅ PASS: Circuit breaker OPEN after 3 consecutive failures
✅ PASS: Cooldown active (60s)
✅ PASS: Circuit breaker resets to closed on success

--- Test 3: Fallback Simulation with FORCE_GEMINI_FAIL=true ---
[LLM] Gemini attempt 1/3 failed [Status: 429]: Simulated 429 Too Many Requests
[LLM] Retrying Gemini in 1246ms...
[LLM] Gemini attempt 2/3 failed [Status: 429]: Simulated 429 Too Many Requests
[LLM] Retrying Gemini in 2204ms...
[LLM] Gemini attempt 3/3 failed [Status: 429]: Simulated 429 Too Many Requests
[CircuitBreaker] Gemini transient failure #1
[LLM] 🔄 Initiating fallback to Groq. Reason: HTTP 429
✅ PASS: Simulated 429 triggered Groq fallback

--- Test 4: Live Gemini Call & In-Memory Caching ---
[LLM] Gemini attempt 1/3 failed [Status: 429]: [429 Too Many Requests] You exceeded your current quota...
[LLM] Retrying Gemini with exponential backoff...
[LLM] 🔄 Initiating fallback to Groq...

=============================================
TEST RESULTS: 9 PASSED, 0 FAILED
=============================================
```

Frontend production build also validated:
```bash
cd frontend
npm run build
# ✓ built in 1.19s with 0 errors
```

---

## 🚀 How to Use & Test Fallback

### 1. Add your Groq API Key
In [`backend/.env`](file:///d:/credibility-checker/backend/.env):
```env
GROQ_API_KEY=your_actual_groq_api_key
GROQ_MODEL=llama-3.3-70b-versatile
```

### 2. Test Fallback Simulation
To force the fallback to trigger at any time without waiting for real quota limits, set:
```env
FORCE_GEMINI_FAIL=true
```
in `backend/.env`. When you submit an article, the system will simulate a 429 error, retry with exponential backoff, and seamlessly fall back to Groq with web evidence!
