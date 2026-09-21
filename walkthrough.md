# Walkthrough - AI-Powered Misinformation Credibility Checker

We have built a functional prototype for the **AI-Powered Misinformation Credibility Checker** application according to your exact tech stack and specification.

---

## 🛠️ Architecture & Accomplishments

### Backend (`backend/`)
1. **[server.js](file:///d:/credibility-checker/backend/server.js)**
   - Express server configured with CORS and JSON body parser.
   - `POST /api/analyze`: Validates text input, triggers Gemini API credibility analysis with Google Search grounding, persists output to SQLite, and returns structured result.
   - `GET /api/history`: Fetches last 10 records from SQLite database sorted chronologically.

2. **[db.js](file:///d:/credibility-checker/backend/db.js)**
   - SQLite database initialization (`credibility.db`).
   - Table `analysis_results`:
     `id` (PK AUTOINCREMENT), `article_text` (TEXT), `headline` (TEXT), `credibility_score` (INTEGER), `consensus_label` (TEXT), `flags` (TEXT stored as JSON string), `claim_check_summary` (TEXT), `created_at` (DATETIME DEFAULT CURRENT_TIMESTAMP).
   - Exports: `saveResult(data)` and `getRecentResults(limit = 10)`.

3. **[geminiService.js](file:///d:/credibility-checker/backend/geminiService.js)**
   - Integrates Google Gemini API (`@google/generative-ai` with `gemini-2.0-flash`).
   - Enables `google_search` grounding tool: `tools: [{ googleSearch: {} }]`.
   - Prompt requesting structured JSON output (fences stripped automatically).
   - Computes score aggregation logic:
     - `style_score = min(flags.length * 25, 100)`
     - `claim_score`: `supported` (10), `unclear` (40), `no_coverage_found` (65), `disputed` (90)
     - `risk_score = Math.round(0.4 * style_score + 0.6 * claim_score)`
     - `credibility_score = 100 - risk_score`
     - `consensus_label`: `risk_score <= 33` -> `"low_red_flags"`, `<= 66` -> `"some_red_flags"`, else -> `"multiple_red_flags"`
   - Full error handling around Gemini call & JSON parsing (never crashes server).

4. **[.env.example](file:///d:/credibility-checker/backend/.env.example) & [.env](file:///d:/credibility-checker/backend/.env)**
   - Configured with `GEMINI_API_KEY=` and `PORT=8080`.

---

### Frontend (`frontend/`)
1. **[SubmissionScreen.jsx](file:///d:/credibility-checker/frontend/src/components/SubmissionScreen.jsx)**
   - Article paste textarea card with validation and primary CTA button.
   - Navy (`#1F2A44`) and Orange-Red (`#F15A3F`) accent styling on light gray background.

2. **[LoadingScreen.jsx](file:///d:/credibility-checker/frontend/src/components/LoadingScreen.jsx)**
   - Centered card with animated spinner and status message: *"Analyzing article..."*.

3. **[ResultsScreen.jsx](file:///d:/credibility-checker/frontend/src/components/ResultsScreen.jsx)**
   - Circular score indicator showing `credibility_score` with color coding (Green `>= 67`, Yellow `34-66`, Red `<= 33`).
   - Consensus label badge (`low_red_flags`, `some_red_flags`, `multiple_red_flags`).
   - Flagged linguistic pattern tags.
   - Highlighted callout box for `claim_check_summary`.
   - Required disclaimer text: *"This is a signal, not a verdict."*

4. **[HistoryList.jsx](file:///d:/credibility-checker/frontend/src/components/HistoryList.jsx)**
   - Auto-fetches `/api/history` on mount.
   - Displays history items (headline, score badge, timestamp) below the submission/results area.

5. **[App.jsx](file:///d:/credibility-checker/frontend/src/App.jsx)**
   - State-driven view manager (`submission` -> `loading` -> `results`).

---

## 🧪 Verification Results

- **Database Test**: `saveResult` and `getRecentResults` verified with SQLite table schema.
- **Backend API Endpoints**:
  - `GET /api/history`: Verified returning HTTP 200 OK with recent entries array.
  - `POST /api/analyze`: Verified empty text validation (400 Bad Request) and missing API key error handling (500 Internal Server Error with friendly message).
- **Servers Running**:
  - Backend server running on `http://localhost:8080`
  - Frontend Vite dev server running on `http://localhost:3001`

---

## 🚀 How to Run

1. **Set your Gemini API Key**:
   In `backend/.env`, set your key:
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key
   ```

2. **Start Backend Server**:
   ```bash
   cd backend
   npm start
   ```

3. **Start Frontend App**:
   ```bash
   cd frontend
   npm run dev
   ```

4. Open `http://localhost:3001` in your browser!
