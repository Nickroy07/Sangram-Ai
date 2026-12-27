import { allPages, pageRows } from './libraryPages.js'
import { LibraryPages } from './LibraryPages.jsx'
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { battlesApi } from '../../services/api';
import { Button } from '../../components/common/Button';

export const HistoryPage = () => {
  const [battles, setBattles] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [requested, setRequested] = useState(1)
  useEffect(() => {
    let active = true
    allPages(battlesApi.history, () => active)
      .then(rows => { if(active) setBattles(rows) })
      .catch(err => { if(active) setError(err.message) })
      .finally(() => { if(active) setLoading(false) })
    return () => { active = false }
  }, []);

  const [removing, setRemoving] = useState(null);
  const remove = async (battle) => {
    if (removing || !window.confirm('Remove this debate and its replies? Saved answers stay available. Your daily allowance will not change.')) return;
    setRemoving(battle.id);
    try {
      await battlesApi.remove(battle.id);
      setBattles(rows => rows.filter(row => row.id !== battle.id));
    } catch (err) { setError(err.message); }
    finally { setRemoving(null); }
  };

  const statuses = [
    { id: 'All', label: 'All battles' },
    { id: 'pending', label: 'Pending' },
    { id: 'running', label: 'Running' },
    { id: 'completed', label: 'Completed' },
    { id: 'failed', label: 'Failed' }
  ];

  const result = pageRows(battles, search, requested, selectedStatus)
  const filtered = result.items
  useEffect(() => {
    if (requested !== result.page) setRequested(result.page)
  }, [requested, result.page])

  return (
    <div className="history-page-view">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Battle History & Logs</h1>
          <p className="page-sub">Review past multi-model dialectic sessions and synthesis records.</p>
        </div>
        <Link to="/app/arena">
          <Button variant="primary" icon="⚔">New Battle</Button>
        </Link>
      </div>

      {/* Filter and Search Bar */}
      <div className="filter-search-bar mt-6">
        <div className="search-box-wrap">
          <input
            type="text"
            className="clean-input"
            placeholder="Search battles by dilemma topic, model, or keyword..."
            value={search}
            aria-label="Search battle history"
            onChange={(e) => { setRequested(1); setSearch(e.target.value) }}
          />
        </div>
        <div className="tag-filter-pills">
          {statuses.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`tag-pill-btn ${selectedStatus === id ? 'active' : ''}`}
              onClick={() => { setRequested(1); setSelectedStatus(id) }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Clean History List */}
      {!loading && !error && <LibraryPages {...result} onPage={setRequested} />}
      <div className="history-clean-list mt-6">
        {loading ? <p className="text-muted">Loading your battle history…</p> : error ? <p className="auth-alert error-alert" role="alert">{error}</p> : filtered.length === 0 ? (
          <div className="empty-panel text-center py-8">
            <p className="text-muted">No battle logs match your search.</p>
          </div>
        ) : (
          filtered.map((b) => (
            <div key={b.id} className="history-row-item">
              <div className="history-row-main">
                <div className="history-meta-bar">
                  <span className="clean-topic-badge">{b.topic || 'General'}</span>
                  <span className="clean-date-text">
                    {new Date(b.date).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    })}
                  </span>
                  {b.consensusScore && (
                    <span className="consensus-pill">★ {b.consensusScore}% Consensus</span>
                  )}
                </div>

                <h3 className="history-item-title">
                  <Link to={`/app/arena/${b.id}`}>{b.title}</Link>
                </h3>
                <p className="history-item-summary">{b.summary}</p>
              </div>

              <div className="history-row-actions">
                {['completed','failed','cancelled'].includes(b.status) &&
                  <Button type="button" variant="outline" size="sm" disabled={!!removing}
                    onClick={() => remove(b)}>Remove from history</Button>}
                <Link to={`/app/arena/${b.id}`}>
                  <Button variant="outline" size="sm">
                    Open Battle →
                  </Button>
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
