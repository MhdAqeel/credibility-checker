import React, { useState } from 'react';

/**
 * Component for submitting article text for credibility check.
 */
export default function SubmissionScreen({ onSubmit, error }) {
  const [text, setText] = useState('');
  const [validationError, setValidationError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text || text.trim().length === 0) {
      setValidationError('Please paste an article text before submitting.');
      return;
    }
    if (text.trim().length < 20) {
      setValidationError('Article text is too short. Please paste a complete article or claim.');
      return;
    }
    setValidationError('');
    onSubmit(text.trim());
  };

  return (
    <div className="card">
      <h2 className="card-title">Analyze Article Credibility</h2>
      <p className="card-subtitle">
        Paste a news article or claim below to compute a live web-grounded credibility signal and detect linguistic red flags.
      </p>

      {(validationError || error) && (
        <div className="error-box">
          {validationError || error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <textarea
          className="textarea-field"
          placeholder="Paste news article content here..."
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (validationError) setValidationError('');
          }}
          rows={7}
        />

        <button
          type="submit"
          className="btn-primary"
          disabled={!text.trim()}
        >
          Check Credibility Signal
        </button>
      </form>
    </div>
  );
}
