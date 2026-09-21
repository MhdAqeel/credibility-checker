import React from 'react';

/**
 * Loading state component with animated spinner and status message.
 */
export default function LoadingScreen() {
  return (
    <div className="card">
      <div className="spinner-container">
        <div className="spinner" />
        <h3 style={{ color: 'var(--navy-primary)', fontSize: '1.2rem', fontWeight: '700' }}>
          Analyzing article...
        </h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '8px' }}>
          Evaluating linguistic red flags & searching live web coverage via Gemini API
        </p>
      </div>
    </div>
  );
}
