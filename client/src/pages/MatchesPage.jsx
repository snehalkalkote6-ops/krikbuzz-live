import { useEffect, useRef, useState } from 'react';
import { Calendar, CheckCircle2, Radio, Search } from 'lucide-react';
import EmptyState from '../components/EmptyState.jsx';
import LoadingSkeleton from '../components/LoadingSkeleton.jsx';
import MatchCard from '../components/MatchCard.jsx';
import { getMatches } from '../lib/api.js';
import { filterMatches } from '../lib/uiHelpers.js';
import './MatchesPage.css';

const MATCH_TABS = [
  {
    id: 'LIVE',
    label: 'Live',
    Icon: Radio,
    emptyTitle: 'No live matches',
    emptyText: 'No live matches right now. Stay tuned for the next big game!',
  },
  {
    id: 'SCHEDULED',
    label: 'Upcoming',
    Icon: Calendar,
    emptyTitle: 'No upcoming matches',
    emptyText:
      'No upcoming matches yet. This demo runs one always-live simulated match.',
  },
  {
    id: 'COMPLETED',
    label: 'Completed',
    Icon: CheckCircle2,
    emptyTitle: 'No completed matches',
    emptyText:
      'No completed matches yet. This demo runs one always-live simulated match.',
  },
];

function MatchesPage() {
  const [activeTab, setActiveTab] = useState('LIVE');
  const [query, setQuery] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [state, setState] = useState({
    status: 'loading',
    matches: [],
    error: '',
  });
  const tabRefs = useRef({});

  useEffect(() => {
    document.title = 'Krikbuzz Live - Matches';
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    getMatches({ signal: controller.signal })
      .then((data) => {
        setState({
          status: 'ready',
          matches: Array.isArray(data?.matches) ? data.matches : [],
          error: '',
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') {
          return;
        }
        setState({
          status: 'error',
          matches: [],
          error: err?.message || 'Unable to load matches.',
        });
      });

    return () => controller.abort();
  }, [reloadTick]);

  function handleTabKeyDown(event, index) {
    let nextIndex = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % MATCH_TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + MATCH_TABS.length) % MATCH_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = MATCH_TABS.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const target = MATCH_TABS[nextIndex];
      setActiveTab(target.id);
      tabRefs.current[target.id]?.focus();
    }
  }

  const currentTab = MATCH_TABS.find((t) => t.id === activeTab) || MATCH_TABS[0];
  const filtered = filterMatches(state.matches, {
    status: currentTab.id,
    query,
  });

  return (
    <section className="matches-page" aria-labelledby="matches-heading">
      <header className="matches-page__header">
        <h1 id="matches-heading" className="matches-page__title">
          Matches
        </h1>
        <p className="matches-page__subtitle">
          Browse live, upcoming, and completed matches from the match centre.
        </p>
      </header>

      <div className="matches-page__controls">
        <div
          className="matches-page__tablist"
          role="tablist"
          aria-label="Match status filter"
        >
          {MATCH_TABS.map((tab, index) => {
            const selected = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                type="button"
                role="tab"
                id={`matches-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`matches-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                className={`matches-page__tab ${selected ? 'is-selected' : ''}`}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="matches-page__search">
          <label className="matches-page__search-label" htmlFor="matches-search">
            Search matches
          </label>
          <div className="matches-page__search-wrap">
            <Search
              size={16}
              className="matches-page__search-icon"
              aria-hidden="true"
            />
            <input
              id="matches-search"
              type="search"
              className="matches-page__search-input"
              placeholder="Filter by team name or title..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div
        role="tabpanel"
        id={`matches-panel-${currentTab.id}`}
        aria-labelledby={`matches-tab-${currentTab.id}`}
        className="matches-page__panel"
      >
        {state.status === 'loading' && (
          <LoadingSkeleton lines={3} label="Loading matches..." />
        )}

        {state.status === 'error' && (
          <div className="matches-page__error-box">
            <p className="matches-page__error" role="alert">
              {state.error}
            </p>
            <button
              type="button"
              className="matches-page__btn"
              onClick={() => {
                setState({ status: 'loading', matches: [], error: '' });
                setReloadTick((t) => t + 1);
              }}
            >
              Retry
            </button>
          </div>
        )}

        {state.status === 'ready' && filtered.length === 0 && (
          <EmptyState
            icon={currentTab.Icon}
            title={
              query.trim()
                ? 'No matching fixtures'
                : currentTab.emptyTitle
            }
            text={
              query.trim()
                ? `No ${currentTab.label.toLowerCase()} matches matched "${query.trim()}".`
                : currentTab.emptyText
            }
            action={
              query.trim() ? (
                <button
                  type="button"
                  className="matches-page__btn"
                  onClick={() => setQuery('')}
                >
                  Clear search
                </button>
              ) : null
            }
          />
        )}

        {state.status === 'ready' && filtered.length > 0 && (
          <div className="matches-page__grid">
            {filtered.map((match) => (
              <MatchCard key={match.id} match={match} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default MatchesPage;
