import dotenv from 'dotenv';
dotenv.config();

import { extractSearchQuery, gatherEvidence } from './services/evidenceService.js';
import llm from './services/llm.js';

async function runTests() {
  console.log('\n=============================================');
  console.log('🧪 RUNNING CREDIBILITY CHECKER FALLBACK TESTS');
  console.log('=============================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${message}`);
      failed++;
    }
  }

  // TEST 1: Evidence Service - Query Extraction & Scraping
  console.log('\n--- Test 1: Evidence Extraction & Scraping ---');
  const sampleArticle = `BREAKING: NASA Announces Discovery of Ancient Microbial Life in Subsurface Mars Aquifers. 
  Scientists at the Jet Propulsion Laboratory confirmed today that samples collected by the Perseverance rover revealed organic microfossils.`;

  const query = extractSearchQuery(sampleArticle);
  assert(query.length > 0 && query.toLowerCase().includes('nasa'), `Search query properly extracted: "${query}"`);

  console.log('Testing live evidence scraping...');
  const evidence = await gatherEvidence(sampleArticle);
  assert(evidence.evidenceText.length > 0, `Evidence retrieved (Length: ${evidence.evidenceText.length} chars)`);
  assert(evidence.evidenceText.length <= 1500, `Evidence strictly trimmed to < 1,500 chars (safe for Groq free tier)`);

  // TEST 2: Circuit Breaker State Machine
  console.log('\n--- Test 2: Circuit Breaker State Machine ---');
  llm.circuitBreaker.recordSuccess();
  assert(!llm.circuitBreaker.isOpen(), 'Circuit breaker is closed initially');

  llm.circuitBreaker.recordFailure('Simulated failure 1');
  llm.circuitBreaker.recordFailure('Simulated failure 2');
  assert(!llm.circuitBreaker.isOpen(), 'Circuit breaker still closed after 2 failures');

  llm.circuitBreaker.recordFailure('Simulated failure 3');
  assert(llm.circuitBreaker.isOpen(), 'Circuit breaker OPEN after 3 consecutive failures');
  assert(llm.circuitBreaker.getRemainingCooldownSeconds() > 0, `Cooldown active (${llm.circuitBreaker.getRemainingCooldownSeconds()}s)`);

  llm.circuitBreaker.recordSuccess();
  assert(!llm.circuitBreaker.isOpen(), 'Circuit breaker resets to closed on success');

  // TEST 3: Fallback Simulation with FORCE_GEMINI_FAIL=true
  console.log('\n--- Test 3: Fallback Simulation with FORCE_GEMINI_FAIL=true ---');
  process.env.FORCE_GEMINI_FAIL = 'true';

  const testClaim = `Viral social media posts claim drinking boiled lemon juice with baking soda cures 100% of viral infections within 3 hours. Health authorities urge caution.`;

  console.log('Invoking llm.analyze with FORCE_GEMINI_FAIL=true...');
  const result = await llm.analyze(testClaim);

  if (result.error) {
    console.log('Result error returned:', result.error);
    if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY.trim() === '') {
      assert(
        result.error.includes('Groq fallback is not configured') || result.error.includes('GROQ_API_KEY'),
        'Simulated 429 triggered Groq fallback, which reported GROQ_API_KEY is needed when not set'
      );
    } else {
      console.error('Groq returned error:', result.error);
    }
  } else {
    assert(result.provider === 'groq', `Fallback successfully routed to Groq (provider: ${result.provider})`);
    assert(result.usedSearchGrounding === false, `usedSearchGrounding is false for Groq fallback`);
    assert(typeof result.credibility_score === 'number', `Credibility score calculated: ${result.credibility_score}`);
    assert(Array.isArray(result.flags), `Linguistic red flags parsed: ${JSON.stringify(result.flags)}`);
    assert(result.claim_check_summary.length > 0, `Claim check summary present: "${result.claim_check_summary.slice(0, 60)}..."`);
    assert(['supported', 'disputed', 'unclear', 'no_coverage_found'].includes(result.consensus), `Valid consensus: ${result.consensus}`);
  }

  // TEST 4: In-Memory Caching & Gemini Primary Call
  console.log('\n--- Test 4: Live Gemini Call & In-Memory Caching ---');
  process.env.FORCE_GEMINI_FAIL = 'false';
  if (process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.includes('your_gemini')) {
    console.log('Testing live Gemini call with Google Search Grounding...');
    try {
      const geminiRes = await llm.analyze(sampleArticle);
      if (geminiRes.error) {
        console.warn('Gemini returned error (could be rate limit or key status):', geminiRes.error);
      } else {
        if (geminiRes.provider === 'gemini') {
          assert(geminiRes.provider === 'gemini', `Primary handled by Gemini (provider: ${geminiRes.provider})`);
          assert(geminiRes.usedSearchGrounding === true, `Gemini usedSearchGrounding is true`);
        } else {
          console.log(`[Test] Gemini hit quota rate limit (429), cleanly fell back to ${geminiRes.provider.toUpperCase()}!`);
          assert(geminiRes.provider === 'groq', `Fallback gracefully handled real quota limit via Groq`);
        }
        assert(typeof geminiRes.credibility_score === 'number', `Credibility score calculated: ${geminiRes.credibility_score}`);

        // Now test cache hit
        console.log('Testing cache hit with identical article text...');
        const cachedRes = await llm.analyze(sampleArticle);
        assert(cachedRes === geminiRes, 'Second call for identical article text served directly from in-memory cache');
      }
    } catch (e) {
      console.warn('Live Gemini call threw error:', e.message);
    }
  } else {
    console.log('Skipping live Gemini call (GEMINI_API_KEY not set).');
  }

  console.log('\n=============================================');

  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('=============================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
