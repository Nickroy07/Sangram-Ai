import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { battlesApi, savedApi } from '../../services/api';
import { StudioIcon } from '../../components/ArenaStudio';
import { Card } from '../../components/common/Card';

export const DashboardHome = () => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [recentBattles, setRecentBattles] = useState([]);
  const [totalBattles, setTotalBattles] = useState(0);
  const [savedAnswers, setSavedAnswers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const loadData = async () => {
      try {
        const [battles, saved] = await Promise.all([
          battlesApi.history(1, 4),
          savedApi.list()
        ]);
        setRecentBattles(battles.items || []);
        setTotalBattles(battles.total || 0);
        setSavedAnswers(saved.slice(0, 3));
      } catch (e) {
        setLoadError(e.message);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const handleCopy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Synthesis copied.', 'success');
    } catch {
      showToast('Could not copy the synthesis.', 'error');
    }
  };

  return (
    <div className="dashboard-home-view">
      <header className="studio-dashboard-intro">
        <p className="studio-kicker"><span /> Your workspace</p>
        <h1>Welcome back, {user?.name?.trim().split(/\s+/)[0] || 'Explorer'}</h1>
        <p>Bring your next decision to the arena, or pick up an earlier debate.</p>
        <div className="studio-actions">
          <Link to="/app/arena" className="studio-primary">Start a debate <StudioIcon name="arrow" /></Link>
          <Link to="/app/war-room" className="studio-secondary">Open War Room</Link>
        </div>
      </header>

      {/* 3. Main Workspace: Recent Activity & Saved ADRs */}
      <div className="dashboard-split-grid mt-6">
        {/* Left Column: Recent debates */}
        <div className="dash-column">
          <div className="column-title-bar">
            <h3 className="column-title">Recent debates</h3>
            <Link to="/app/history" className="text-link-sm">View All ({totalBattles}) →</Link>
          </div>

          <div className="battles-clean-list">
            {loadError && <p className="auth-alert error-alert" role="alert">{loadError}</p>}
            {loading && <p className="text-muted">Loading account activity…</p>}
            {!loading && !loadError && recentBattles.length === 0 ? (
              <Card className="empty-panel text-center py-6">
                <p className="text-muted">No battles recorded yet.</p>
                <Link to="/app/arena" className="text-link-sm mt-3 inline-block">Start a debate →</Link>
              </Card>
            ) : (
              recentBattles.map((b) => (
                <div key={b.id} className="battle-clean-row">
                  <div className="battle-info-main">
                    <div className="battle-tag-date">
                      <span className="clean-topic-badge">{b.topic || 'Architecture'}</span>
                      <span className="clean-date-text">
                        {new Date(b.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                    <h4 className="battle-row-title">
                      <Link to={`/app/arena/${b.id}`}>{b.title}</Link>
                    </h4>
                    <p className="battle-row-summary">{b.summary}</p>
                  </div>

                  <div className="battle-row-side">
                    {b.consensusScore && (
                      <span className="consensus-pill">★ {b.consensusScore}%</span>
                    )}
                    <Link to={`/app/arena/${b.id}`} className="text-link-sm">Review →</Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Saved Consensus Answers */}
        <div className="dash-column">
          <div className="column-title-bar">
            <h3 className="column-title">Saved answers</h3>
            <Link to="/app/saved" className="text-link-sm">All Records ({savedAnswers.length}) →</Link>
          </div>

          <div className="saved-clean-list">
            {!loading && !loadError && savedAnswers.length === 0 ? (
              <Card className="empty-panel text-center py-6">
                <p className="text-muted">No saved answers yet. Save a synthesis from any completed debate.</p>
              </Card>
            ) : (
              savedAnswers.map((s) => (
                <div key={s.id} className="saved-clean-row">
                  <div className="saved-row-header">
                      <h4 className="saved-row-title">{s.question}</h4>
                    <button
                      type="button"
                      className="copy-mini-btn"
                      onClick={() => handleCopy(s.finalAnswer)}
                      title="Copy Verdict"
                    >
                      📋 Copy
                    </button>
                  </div>
                  <p className="saved-row-verdict">{s.finalAnswer}</p>
                  <div className="saved-row-footer">
                    <span className="models-mini-tag">
                      Models: {s.fighters?.join(', ')}
                    </span>
                    <Link to={`/app/arena/${s.battleId}`} className="text-link-xs">
                      Open Debate →
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
