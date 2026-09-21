import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { saveResult, getRecentResults } from './db.js';
import { analyzeArticle } from './geminiService.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8080;

// Middleware
app.use(cors());
app.use(express.json({ limit: '2mb' }));

/**
 * POST /api/analyze
 * Body: { articleText: string }
 * Performs credibility analysis via Gemini API and persists the result to SQLite.
 */
app.post('/api/analyze', async (req, res) => {
  try {
    const { articleText } = req.body;

    if (!articleText || typeof articleText !== 'string' || articleText.trim().length === 0) {
      return res.status(400).json({ error: 'Please provide valid article text to analyze.' });
    }

    const analysisResult = await analyzeArticle(articleText.trim());

    if (analysisResult.error) {
      return res.status(500).json({ error: analysisResult.error });
    }

    const savedRecord = await saveResult(analysisResult);
    return res.status(200).json(savedRecord);
  } catch (error) {
    console.error('Server error in /api/analyze:', error);
    return res.status(500).json({ error: 'Internal server error processing article.' });
  }
});

/**
 * GET /api/history
 * Returns the 10 most recent analysis results stored in the database.
 */
app.get('/api/history', async (req, res) => {
  try {
    const history = await getRecentResults(10);
    return res.status(200).json(history);
  } catch (error) {
    console.error('Server error in /api/history:', error);
    return res.status(500).json({ error: 'Failed to fetch history results.' });
  }
});

// Start Express Server
app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});

export default app;
