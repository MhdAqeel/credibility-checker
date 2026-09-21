import React from 'react';

/**
 * ResultsScreen displays credibility score, consensus label, flag pills, claim check summary, and disclaimer.
 */
export default function ResultsScreen({ result, onReset }) {
  if (!result) return null;

  const {
    headline,
    credibility_score = 50,
    consensus_label = 'some_red_flags',
    flags = [],
    claim_check_summary = 'No summary available.'
  } = result;

  // Color logic based on score:
  // >= 67 green/positive, 34-66 yellow/neutral, <= 33 red/orange
  let scoreClass = 'score-yellow';
  let badgeClass = 'badge-yellow';
  let scoreColorLabel = 'Moderate Signal';

  if (credibility_score >= 67) {
    scoreClass = 'score-green';
    badgeClass = 'badge-green';
    scoreColorLabel = 'High Credibility';
  } else if (credibility_score <= 33) {
    scoreClass = 'score-red';
    badgeClass = 'badge-red';
    scoreColorLabel = 'High Red Flags';
  }

  // Format consensus label display text
  const consensusDisplayMap = {
    low_red_flags: 'Low Red Flags',
    some_red_flags: 'Some Red Flags',
    multiple_red_flags: 'Multiple Red Flags'
  };

  const formattedConsensus = consensusDisplayMap[consensus_label] || consensus_label.replace(/_/g, ' ');

  return (
    <div className="card">
      <div style={{ textAlign: 'center', marginBottom: '24px' }}>
        <span className={`consensus-badge ${badgeClass}`}>
          {formattedConsensus}
        </span>
        <h2 className="card-title" style={{ fontSize: '1.4rem', marginTop: '4px' }}>
          {headline}
        </h2>
      </div>

      <div className="score-section">
        <div className={`score-circle ${scoreClass}`}>
          <span className="score-number">{credibility_score}</span>
          <span className="score-label">Score</span>
        </div>
        <p style={{ fontWeight: '600', fontSize: '0.9rem', color: 'var(--navy-primary)' }}>
          {scoreColorLabel}
        </p>
      </div>

      {/* Highlighted Claim Check Summary */}
      <div className="summary-box">
        <div className="summary-title">Live Search & Web Grounding Summary</div>
        <div className="summary-text">{claim_check_summary}</div>
      </div>

      {/* Flagged Patterns */}
      <div style={{ marginBottom: '24px' }}>
        <h4 style={{ fontSize: '0.9rem', color: 'var(--navy-primary)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Identified Linguistic Patterns ({flags.length})
        </h4>
        {flags.length > 0 ? (
          <div className="flags-container">
            {flags.map((flag, idx) => (
              <span key={idx} className="flag-tag">
                ⚠️ {flag}
              </span>
            ))}
          </div>
        ) : (
          <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            No prominent linguistic red flags detected in article text.
          </p>
        )}
      </div>

      <button className="btn-secondary" onClick={onReset} style={{ width: '100%' }}>
        ← Analyze Another Article
      </button>

      <div className="disclaimer-banner">
        This is a signal, not a verdict.
      </div>
    </div>
  );
}
