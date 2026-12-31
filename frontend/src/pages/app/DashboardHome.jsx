import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { battlesApi, savedApi } from '../../services/api';
import { StudioIcon } from '../../components/ArenaStudio';
import { Card } from '../../components/common/Card';
import { Skeleton } from '../../components/common/Skeleton';

export const DashboardHome = () => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [recentBattles, setRecentBattles] = useState([]);
  const [totalBattles, setTotalBattles] = useState(0);
  const [savedAnswers, setSavedAnswers] = useState([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [recentError, setRecentError] = useState('');
  const [recentAttempt, setRecentAttempt] = useState(0);
  const [savedLoading, setSavedLoading] = useState(true);
  const [savedError, setSavedError] = useState('');

  useEffect(() => {
    let active = true;
    setRecentLoading(true);
    setRecentError('');
    battlesApi.history(1, 4).then((battles) => {
      if (!active) return;
      setRecentBattles(battles.items || []);
      setTotalBattles(battles.total || 0);
    }).catch((error) => {
      if (active) setRecentError(error.message || 'Could not load recent battles.');
    }).finally(() => { if (active) setRecentLoading(false); });
    return () => { active = false; };
  }, [recentAttempt]);

  useEffect(() => {
    let active = true;
    savedApi.list().then((saved) => {
      if (active) setSavedAnswers(saved.slice(0, 3));
    }).catch((error) => {
      if (active) setSavedError(error.message || 'Could not load saved answers.');
    }).finally(() => { if (active) setSavedLoading(false); });
    return () => { active = false; };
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
            <Link to="/app/history" className="text-link-sm">View all{!recentLoading && !recentError ? ` (${totalBattles})` : ''} →</Link>
          </div>

          <div className="battles-clean-list">
            {recentLoading ? <div className="recent-loading" role="status" aria-label="Loading recent battles">
              {[0, 1, 2].map((item) => <div key={item} className="recent-skeleton-row"><Skeleton width="28%" height="12px" /><Skeleton width="72%" height="18px" /><Skeleton width="90%" height="12px" /></div>)}
              <span className="studio-sr-only">Loading recent battles…</span>
            </div> : recentError ? <div className="recent-error" role="alert">
              <strong>Recent battles could not load</strong><p>{recentError}</p>
              <button type="button" onClick={() => setRecentAttempt((attempt) => attempt + 1)}>Try again</button>
            </div> : recentBattles.length === 0 ? (
              <Card className="empty-panel recent-empty">
                <span className="recent-empty-icon"><StudioIcon name="arena" size={22} /></span>
                <h4>Your first debate starts here</h4>
                <p>Ask a question, compare two models, and return here to review the result.</p>
                <Link to="/app/arena" className="studio-primary">Start your first debate <StudioIcon name="arrow" size={15} /></Link>
              </Card>
            ) : (
              recentBattles.map((b) => (
                <div key={b.id} className="battle-clean-row">
                  <div className="battle-info-main">
                    <div className="battle-tag-date">
                      <span className="clean-topic-badge">{b.topic || 'General'}</span>
                      <span className="clean-date-text">
                        {new Date(b.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                    <h4 className="battle-row-title">
                      <Link to={`/app/arena/${b.id}`}>{b.title}</Link>
                    </h4>
                    {b.summary && <p className="battle-row-summary">{b.summary}</p>}
                  </div>

                  <div className="battle-row-side">
                    {b.consensusScore != null && (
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
            <Link to="/app/saved" className="text-link-sm">All Records{!savedLoading && !savedError ? ` (${savedAnswers.length})` : ''} →</Link>
          </div>

          <div className="saved-clean-list">
            {savedLoading ? <p className="text-muted" role="status">Loading saved answers…</p> : savedError ? <p className="auth-alert error-alert" role="alert">{savedError}</p> : savedAnswers.length === 0 ? (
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
