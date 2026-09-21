import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.join(__dirname, 'credibility.db');

let dbInstance = null;
let SQL = null;

// Initialize SQLite Database
async function initDb() {
  if (dbInstance) return dbInstance;
  SQL = await initSqlJs();
  if (fs.existsSync(dbPath)) {
    const filebuffer = fs.readFileSync(dbPath);
    dbInstance = new SQL.Database(filebuffer);
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS analysis_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      article_text TEXT NOT NULL,
      headline TEXT NOT NULL,
      credibility_score INTEGER NOT NULL,
      consensus_label TEXT NOT NULL,
      flags TEXT NOT NULL,
      claim_check_summary TEXT NOT NULL,
      provider TEXT DEFAULT 'gemini',
      used_search_grounding INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Migrate existing tables if columns are missing
  try {
    dbInstance.run("ALTER TABLE analysis_results ADD COLUMN provider TEXT DEFAULT 'gemini'");
  } catch (e) {
    // Column already exists
  }
  try {
    dbInstance.run("ALTER TABLE analysis_results ADD COLUMN used_search_grounding INTEGER DEFAULT 1");
  } catch (e) {
    // Column already exists
  }

  saveDbToFile();
  return dbInstance;
}

function saveDbToFile() {
  if (!dbInstance) return;
  try {
    const data = dbInstance.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  } catch (err) {
    console.error('Error saving SQLite database file:', err);
  }
}

// Synchronous wrapper ensuring db is initialized
let initPromise = initDb();

/**
 * Saves a new credibility analysis result into SQLite.
 * @param {Object} data - Analysis result data
 */
export async function saveResult(data) {
  await initPromise;
  const {
    articleText,
    headline,
    credibility_score,
    consensus_label,
    flags,
    claim_check_summary,
    provider = 'gemini',
    usedSearchGrounding = true
  } = data;

  const flagsString = Array.isArray(flags) ? JSON.stringify(flags) : (flags || '[]');
  const now = new Date().toISOString();

  dbInstance.run(
    `INSERT INTO analysis_results (
      article_text, headline, credibility_score, consensus_label, flags, claim_check_summary, provider, used_search_grounding, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      articleText || '',
      headline || 'Untitled Article',
      credibility_score ?? 50,
      consensus_label || 'some_red_flags',
      flagsString,
      claim_check_summary || 'No summary available.',
      provider || 'gemini',
      usedSearchGrounding ? 1 : 0,
      now
    ]
  );

  saveDbToFile();

  // Get inserted id
  const res = dbInstance.exec("SELECT last_insert_rowid() as id");
  const lastId = res[0]?.values[0][0] || Date.now();

  return {
    id: lastId,
    article_text: articleText,
    headline: headline || 'Untitled Article',
    credibility_score: credibility_score ?? 50,
    consensus_label: consensus_label || 'some_red_flags',
    flags: Array.isArray(flags) ? flags : JSON.parse(flagsString),
    claim_check_summary: claim_check_summary || 'No summary available.',
    provider: provider || 'gemini',
    usedSearchGrounding: Boolean(usedSearchGrounding),
    created_at: now
  };
}

/**
 * Retrieves recent analysis results from SQLite.
 * @param {number} limit - Maximum number of recent items to return (default 10)
 */
export async function getRecentResults(limit = 10) {
  await initPromise;
  const res = dbInstance.exec(`
    SELECT id, article_text, headline, credibility_score, consensus_label, flags, claim_check_summary, provider, used_search_grounding, created_at
    FROM analysis_results
    ORDER BY id DESC
    LIMIT ${parseInt(limit, 10) || 10}
  `);

  if (!res || res.length === 0 || !res[0].values) {
    return [];
  }

  const columns = res[0].columns;
  const rows = res[0].values;

  return rows.map(row => {
    const item = {};
    columns.forEach((col, idx) => {
      item[col] = row[idx];
    });

    let parsedFlags = [];
    try {
      parsedFlags = JSON.parse(item.flags);
    } catch (e) {
      parsedFlags = [];
    }

    return {
      ...item,
      flags: parsedFlags,
      provider: item.provider || 'gemini',
      usedSearchGrounding: item.used_search_grounding !== undefined ? Boolean(item.used_search_grounding) : true
    };
  });
}


export default {
  saveResult,
  getRecentResults
};
