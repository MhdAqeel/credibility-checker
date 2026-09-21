import axios from 'axios';
import * as cheerio from 'cheerio';

/**
 * Extracts a concise search query from article text.
 * Picks the headline or key claim from the first 1-2 sentences.
 * @param {string} text 
 * @returns {string} Clean search query
 */
export function extractSearchQuery(text) {
  if (!text || typeof text !== 'string') return '';

  const clean = text.trim();
  // If text starts with a headline or line break
  const firstLine = clean.split(/\r?\n/)[0].trim();
  if (firstLine.length >= 15 && firstLine.length <= 150) {
    return firstLine.replace(/["'“”]/g, '').trim();
  }

  // Otherwise take the first sentence or first 120 chars
  const firstSentence = clean.split(/(?<=[.?!])\s+/)[0] || clean.slice(0, 120);
  return firstSentence
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/**
 * Gathers evidence for a news claim using DuckDuckGo search + scraping.
 * Trims evidence strictly to < 1,500 characters to respect Groq free-tier TPM limits (~6k TPM).
 * 
 * @param {string} articleText 
 * @returns {Promise<{ query: string, evidenceText: string, sourcesCount: number }>}
 */
export async function gatherEvidence(articleText) {
  const query = extractSearchQuery(articleText);
  if (!query) {
    return {
      query: '',
      evidenceText: 'No search query could be extracted from the article text.',
      sourcesCount: 0
    };
  }

  const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

  let snippets = [];

  // 1. Try DuckDuckGo HTML search
  try {
    const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const response = await axios.get(searchUrl, {
      headers: {
        'User-Agent': userAgent,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
      timeout: 5000
    });

    const $ = cheerio.load(response.data);
    $('.result__body').slice(0, 4).each((i, el) => {
      const title = $(el).find('.result__title').text().trim();
      const snippet = $(el).find('.result__snippet').text().trim();
      const url = $(el).find('.result__url').text().trim();
      if (snippet) {
        snippets.push({
          title: title || 'Web Source',
          snippet,
          url: url || ''
        });
      }
    });
  } catch (ddgError) {
    // Non-fatal search warning
    console.warn(`[EvidenceService] HTML search failed (${ddgError.message}), attempting Instant Answer API...`);
  }

  // 2. Fallback: DuckDuckGo Instant Answer API if HTML scraping returned no snippets
  if (snippets.length === 0) {
    try {
      const apiUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
      const apiRes = await axios.get(apiUrl, {
        headers: { 'User-Agent': userAgent },
        timeout: 4000
      });

      if (apiRes.data) {
        const abstract = apiRes.data.AbstractText || apiRes.data.Abstract || '';
        const heading = apiRes.data.Heading || query;
        if (abstract) {
          snippets.push({
            title: heading,
            snippet: abstract,
            url: apiRes.data.AbstractURL || ''
          });
        }

        // Related topics
        if (Array.isArray(apiRes.data.RelatedTopics)) {
          apiRes.data.RelatedTopics.slice(0, 3).forEach(topic => {
            if (topic.Text) {
              snippets.push({
                title: 'Related Coverage',
                snippet: topic.Text,
                url: topic.FirstURL || ''
              });
            }
          });
        }
      }
    } catch (apiError) {
      console.warn(`[EvidenceService] Instant Answer API also failed: ${apiError.message}`);
    }
  }

  // 3. Format and strictly trim evidence for token safety
  if (snippets.length === 0) {
    return {
      query,
      evidenceText: 'No live web coverage or corroborated sources found for this claim query.',
      sourcesCount: 0
    };
  }

  // Build compact evidence summary
  let combined = '';
  let count = 0;
  for (const s of snippets) {
    const entry = `• [${s.title}]: "${s.snippet.replace(/\s+/g, ' ')}"\n`;
    // Ensure we don't exceed 1,400 characters (approx ~300 tokens)
    if ((combined + entry).length > 1400) {
      break;
    }
    combined += entry;
    count++;
  }

  return {
    query,
    evidenceText: combined.trim(),
    sourcesCount: count
  };
}

export default {
  extractSearchQuery,
  gatherEvidence
};
