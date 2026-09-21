import { GoogleGenerativeAI } from '@google/generative-ai';

/**
 * Computes credibility score and consensus label based on extracted flags and search consensus.
 * exact aggregation logic:
 * - style_score = min(flags.length * 25, 100)
 * - claim_score mapping: supported=10, unclear=40, no_coverage_found=65, disputed=90
 * - risk_score = round(0.4 * style_score + 0.6 * claim_score)
 * - credibility_score = 100 - risk_score
 * - consensus_label: risk_score <= 33 "low_red_flags", <= 66 "some_red_flags", else "multiple_red_flags"
 */
export function calculateScores(flags = [], consensus = 'unclear') {
  const safeFlags = Array.isArray(flags) ? flags : [];
  const style_score = Math.min(safeFlags.length * 25, 100);

  const claimScoreMap = {
    supported: 10,
    unclear: 40,
    no_coverage_found: 65,
    disputed: 90
  };

  const claim_score = claimScoreMap[consensus] ?? 40;
  const risk_score = Math.round(0.4 * style_score + 0.6 * claim_score);
  const credibility_score = 100 - risk_score;

  let consensus_label = 'multiple_red_flags';
  if (risk_score <= 33) {
    consensus_label = 'low_red_flags';
  } else if (risk_score <= 66) {
    consensus_label = 'some_red_flags';
  }

  return {
    style_score,
    claim_score,
    risk_score,
    credibility_score,
    consensus_label
  };
}

/**
 * Analyzes article text using Gemini API with google_search grounding.
 * @param {string} articleText - Raw news article text pasted by user.
 * @returns {Promise<Object>} Analysis result containing headline, flags, claim_check_summary, consensus, credibility_score, consensus_label.
 */
export async function analyzeArticle(articleText) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey.trim() === '' || apiKey === 'your_gemini_api_key_here') {
    return {
      error: 'Gemini API key is not configured. Please set GEMINI_API_KEY in backend/.env file.'
    };
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    
    const prompt = `Analyze this news article for credibility red flags. 
Article: "${articleText}"

Do two things:
1. Identify linguistic red flags (sensational language, missing citations, unnamed sources, emotional manipulation, clickbait phrasing). List each flag as a short label.
2. Search for related current coverage of the claims in this article. Summarize what other sources say in 1-2 sentences.

Return ONLY valid JSON in this exact format, no markdown, no extra text:
{
  "headline": "extracted or inferred headline",
  "flags": ["flag1", "flag2"],
  "claim_check_summary": "plain language summary of what live search found",
  "consensus": "supported" | "disputed" | "unclear" | "no_coverage_found"
}`;

    let result = null;
    let lastError = null;

    // 1. Try gemini-3.6-flash with Google Search grounding tool
    try {
      const groundedModel = genAI.getGenerativeModel({
        model: 'gemini-3.6-flash',
        tools: [{ googleSearch: {} }]
      });
      result = await groundedModel.generateContent(prompt);
    } catch (groundingError) {
      console.warn('Grounding tool request failed or rate limited, falling back to standard analysis:', groundingError.message);
      lastError = groundingError;
      
      // 2. Fallback: gemini-3.6-flash without grounding tool
      try {
        const standardModel = genAI.getGenerativeModel({ model: 'gemini-3.6-flash' });
        result = await standardModel.generateContent(prompt);
      } catch (standardError) {
        console.error('Standard model call also failed:', standardError.message);
        lastError = standardError;
      }
    }

    if (!result) {
      return {
        error: `Gemini API Error: ${lastError?.message || 'Failed to analyze article text with Gemini API.'}`
      };
    }

    const response = await result.response;
    const rawText = response.text();

    if (!rawText) {
      return {
        error: 'Received empty response from Gemini API.'
      };
    }

    // Strip markdown code fences if present (e.g., ```json ... ```)
    let cleanedText = rawText.trim();
    if (cleanedText.startsWith('```')) {
      cleanedText = cleanedText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    }

    let parsed;
    try {
      parsed = JSON.parse(cleanedText);
    } catch (parseError) {
      console.error('Failed to parse Gemini JSON output:', rawText);
      return {
        error: 'Failed to parse AI response into structured JSON. Please try again.',
        rawResponse: rawText
      };
    }

    const flags = Array.isArray(parsed.flags) ? parsed.flags : [];
    const consensus = ['supported', 'disputed', 'unclear', 'no_coverage_found'].includes(parsed.consensus)
      ? parsed.consensus
      : 'unclear';
    const headline = parsed.headline || 'Inferred Article Analysis';
    const claim_check_summary = parsed.claim_check_summary || 'No detailed live search summary available.';

    const scores = calculateScores(flags, consensus);

    return {
      headline,
      flags,
      claim_check_summary,
      consensus,
      ...scores,
      articleText
    };

  } catch (error) {
    console.error('Gemini API Error:', error);
    return {
      error: `Gemini API Error: ${error.message || 'An error occurred during credibility analysis.'}`
    };
  }
}

export default {
  analyzeArticle,
  calculateScores
};
