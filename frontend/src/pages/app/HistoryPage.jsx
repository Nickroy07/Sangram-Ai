import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { battlesApi } from '../../services/api';
import { StudioIcon } from '../../components/ArenaStudio';
import styles from './HistoryPage.module.css';

const statuses = {
  All: 'All battles',
  pending: 'Pending',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed'
};

const modelNames = { oss120: 'GPT-OSS 120B', oss20: 'GPT-OSS 20B', qwen27: 'Qwen3.8 27B' };

function preview(text) {
  return text
    .replace(/^\s*(?:#{1,6}|>|[-+*])\s+/gm, '')
    .replace(/!?\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/(\*{1,3}|_{1,3}|~~|`+)(.+?)\1/g, '$2')
    .replace(/\s+/g, ' ')
    .trim();
}

function BattleCard({ battle }) {
  const { id, title, status, date, summary, consensusScore, models } = battle;
  return (
    <li>
      <Link className={styles.card} to={'/app/arena/' + encodeURIComponent(id)}
        aria-label={`Open battle: ${title || 'Untitled battle'}`}>
        <div className={styles.details}>
          <div className={styles.meta}>
            <span className={styles.status} data-status={status}>{statuses[status] || status}</span>
            <time dateTime={date}>{new Date(date).toLocaleDateString(undefined, { dateStyle: 'medium' })}</time>
            {consensusScore != null && <span>{consensusScore}% consensus</span>}
          </div>
          <h2>{title || 'Untitled battle'}</h2>
          {summary && <p>{preview(summary)}</p>}
        </div>
        <div className={styles.models}>
          {models?.map(model => modelNames[model] || model).join(' vs ') || battle.topic}
        </div>
        <span className={styles.open}>Open battle <StudioIcon name="arrow" size={16} /></span>
      </Link>
    </li>
  );
}

export const HistoryPage = () => {
  const [battles, setBattles] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const response = await battlesApi.history();
        setBattles(response.items || []);
      } catch (err) { setError(err.message); }
      finally { setLoading(false); }
    };
    fetchHistory();
  }, []);

  const query = search.trim().toLowerCase();
  const filtered = battles.filter(b => {
    if (selectedStatus !== 'All' && b.status !== selectedStatus) return false;
    const models = b.models || [];
    return !query || [b.title, b.topic, b.summary, ...models, ...models.map(id => modelNames[id])]
      .join(' ').toLowerCase().includes(query);
  });

  return (
    <div className={styles.history}>
      <div className={styles.header}>
        <div>
          <h1>Battle history</h1>
          <p>Revisit your questions, arguments and final answers.</p>
        </div>
        <Link to="/app/arena/new" className={styles.create}>
          <StudioIcon name="plus" /> New battle
        </Link>
      </div>

      <div className={styles.toolbar}>
        <label className={styles.search}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none">
            <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
          </svg>
          <input
            type="search"
            aria-label="Search battle history"
            placeholder="Search by topic, model or keyword"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </label>
        <div className={styles.filters} role="group" aria-label="Filter by status">
          {Object.entries(statuses).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={selectedStatus === id} onClick={() => setSelectedStatus(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? <p className={styles.message} role="status">Loading your battle history…</p>
        : error ? <p className={styles.message} role="alert">{error}</p>
        : filtered.length ? (
          <ul className={styles.list}>
            {filtered.map(battle => <BattleCard key={battle.id} battle={battle} />)}
          </ul>
        ) : (
          <div className={styles.message} role="status">
            {battles.length ? <>
              <p>No battles match these filters.</p>
              <button type="button" onClick={() => { setSearch(''); setSelectedStatus('All'); }}>Clear filters</button>
            </> : <p>Your first battle will appear here.</p>}
          </div>
        )}
    </div>
  );
};
