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
    claim_check_summary = 'No summary available.',
    provider = 'gemini',
    usedSearchGrounding = true,
    fallbackReason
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

  // Presentational helpers (design only — no logic changes)
  const consensusIcon = consensus_label === 'low_red_flags' ? '✅' : consensus_label === 'multiple_red_flags' ? '🚩' : '⚠️';
  const scoreHex = credibility_score >= 67 ? '#22c55e' : credibility_score <= 33 ? '#ef4444' : '#f59e0b';
  const filledSegments = Math.round(credibility_score / 10);

  const isGroq = provider === 'groq';

  return (
    <div className="card" style={{ padding: '28px' }}>
      <style>{`
        .ux-reset-btn { transition: all 0.2s ease; }
        .ux-reset-btn:hover { transform: translateY(-2px); box-shadow: 0 6px 16px rgba(0,0,0,0.14); }
        .provider-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 0.75rem;
          font-weight: 600;
          padding: 4px 10px;
          border-radius: 999px;
          margin-bottom: 12px;
        }
      `}</style>

      {/* Header: Provider badge + consensus verdict + headline */}
      <div style={{ textAlign: 'center', marginBottom: '26px' }}>
        <div>
          {isGroq ? (
            <span className="provider-pill" style={{
              background: 'rgba(241, 90, 63, 0.12)',
              color: '#c2410c',
              border: '1px solid rgba(241, 90, 63, 0.3)'
            }} title={fallbackReason || 'Gemini rate-limited or unavailable'}>
              ⚡ Groq Fallback (Web Evidence Grounded)
            </span>
          ) : (
            <span className="provider-pill" style={{
              background: 'rgba(31, 42, 68, 0.08)',
              color: 'var(--navy-primary)',
              border: '1px solid rgba(31, 42, 68, 0.2)'
            }}>
              🛡️ Gemini Primary (Google Search Grounded)
            </span>
          )}
        </div>

        <span className={`consensus-badge ${badgeClass}`} style={{
          display: 'inline-flex', alignItems: 'center', gap: '6px',
          padding: '7px 16px', borderRadius: '999px', fontSize: '0.85rem', fontWeight: 700
        }}>
          {consensusIcon} {formattedConsensus}
        </span>
        <h2 className="card-title" style={{ fontSize: '1.35rem', marginTop: '12px', lineHeight: 1.35 }}>
          {headline}
        </h2>
      </div>

      {/* Score ring */}
      <div className="score-section" style={{ margin: '6px 0 26px' }}>
        <div style={{
          position: 'relative', width: '152px', height: '152px', margin: '0 auto 14px',
          borderRadius: '50%', padding: '9px',
          background: `conic-gradient(${scoreHex} ${credibility_score * 3.6}deg, rgba(128,128,128,0.15) 0deg)`,
          boxShadow: `0 10px 30px ${scoreHex}2e`
        }}>
          <div className={`score-circle ${scoreClass}`} style={{
            width: '100%', height: '100%', borderRadius: '50%',
            background: 'var(--card-bg, #ffffff)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'
          }}>
            <span className="score-number" style={{ fontSize: '2.6rem', fontWeight: 800, lineHeight: 1, color: scoreHex }}>
              {credibility_score}
            </span>
            <span className="score-label" style={{
              fontSize: '0.68rem', letterSpacing: '0.14em', textTransform: 'uppercase',
              color: 'var(--text-muted)', marginTop: '4px'
            }}>
              / 100
            </span>
          </div>
        </div>
        <p style={{
          fontWeight: '700', fontSize: '0.95rem', color: scoreHex,
          textTransform: 'uppercase', letterSpacing: '0.05em', margin: 0
        }}>
          {scoreColorLabel}
        </p>

        {/* Segmented credibility meter */}
        <div style={{ display: 'flex', gap: '4px', maxWidth: '240px', margin: '14px auto 0' }}>
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} style={{
              flex: 1, height: '6px', borderRadius: '3px',
              background: i < filledSegments ? scoreHex : 'rgba(128,128,128,0.15)'
            }} />
          ))}
        </div>
        <div style={{
          display: 'flex', justifyContent: 'space-between', maxWidth: '240px',
          margin: '6px auto 0', fontSize: '0.7rem', color: 'var(--text-muted)',
          textTransform: 'uppercase', letterSpacing: '0.06em'
        }}>
          <span>Red flags</span>
          <span>Credible</span>
        </div>
      </div>

      {/* Highlighted Claim Check Summary */}
      <div className="summary-box" style={{
        borderRadius: '12px', padding: '18px', marginBottom: '24px',
        borderLeft: `4px solid ${scoreHex}`
      }}>
        <div className="summary-title" style={{
          display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem',
          textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700,
          marginBottom: '8px', color: 'var(--navy-primary)'
        }}>
          {isGroq ? '⚡ Corroborating Web Evidence Summary (Groq Fallback)' : '🌐 Live Google Search Grounding Summary'}
        </div>
        <div className="summary-text" style={{ fontSize: '0.92rem', lineHeight: 1.65 }}>
          {claim_check_summary}
        </div>
      </div>


      {/* Flagged Patterns */}
      <div style={{
        marginBottom: '24px', background: 'rgba(128,128,128,0.05)', borderRadius: '12px',
        padding: '18px', border: '1px solid rgba(128,128,128,0.12)'
      }}>
        <h4 style={{
          fontSize: '0.78rem', color: 'var(--navy-primary)', margin: '0 0 12px',
          textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 700
        }}>
          🔎 Identified Linguistic Patterns ({flags.length})
        </h4>
        {flags.length > 0 ? (
          <div className="flags-container" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {flags.map((flag, idx) => (
              <span key={idx} className="flag-tag" style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '6px 12px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 600,
                background: 'rgba(239,68,68,0.08)', color: '#b91c1c',
                border: '1px solid rgba(239,68,68,0.25)'
              }}>
                ⚠️ {flag}
              </span>
            ))}
          </div>
        ) : (
          <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', margin: 0 }}>
            ✅ No prominent linguistic red flags detected in article text.
          </p>
        )}
      </div>

      <button
        className="btn-secondary ux-reset-btn"
        onClick={onReset}
        style={{ width: '100%', padding: '13px', borderRadius: '12px', fontWeight: 700, fontSize: '0.95rem', cursor: 'pointer' }}
      >
        ← Analyze Another Article
      </button>

      <div className="disclaimer-banner" style={{
        marginTop: '16px', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)',
        background: 'rgba(128,128,128,0.07)', borderRadius: '10px', padding: '10px 14px'
      }}>
        ⚖️ This is a signal, not a verdict.
      </div>
    </div>
  );
}
