import React, { useEffect, useState } from 'react';

/**
 * Component that fetches and lists past credibility check results.
 */
export default function HistoryList({ onSelectResult, refreshTrigger }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch('/api/history');
      if (!response.ok) {
        throw new Error(`Failed to load history (${response.status})`);
      }
      const data = await response.json();
      setHistory(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('History fetch error:', err);
      setError('Unable to fetch recent history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [refreshTrigger]);

  const getScoreBadgeClass = (score) => {
    if (score >= 67) return 'badge-green';
    if (score <= 33) return 'badge-red';
    return 'badge-yellow';
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' });
    } catch (e) {
      return dateStr;
    }
  };

  return (
    <div className="card" style={{ marginTop: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h3 className="card-title" style={{ fontSize: '1.1rem', margin: 0 }}>
          Recent Analysis History
        </h3>
        <button
          onClick={fetchHistory}
          style={{ background: 'none', border: 'none', color: 'var(--orange-accent)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: '600' }}
        >
          ↻ Refresh
        </button>
      </div>

      {loading ? (
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Loading recent records...</p>
      ) : error ? (
        <p style={{ color: 'var(--red-warning)', fontSize: '0.85rem' }}>{error}</p>
      ) : history.length === 0 ? (
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No past credibility checks found.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {history.map((item) => (
            <div
              key={item.id}
              className="history-item"
              onClick={() => onSelectResult && onSelectResult(item)}
              style={{ cursor: onSelectResult ? 'pointer' : 'default' }}
            >
              <div style={{ flex: 1, minWidth: 0, paddingRight: '12px' }}>
                <div className="history-headline" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {item.headline || 'Untitled Article'}
                </div>
                <div className="history-meta">
                  {formatDate(item.created_at)}
                </div>
              </div>

              <span className={`history-badge ${getScoreBadgeClass(item.credibility_score)}`}>
                Score: {item.credibility_score}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
