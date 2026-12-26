import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DemoBadge from '../components/DemoBadge.jsx';
import EngagementLoop from '../features/matchpulse/EngagementLoop.jsx';
import { getMatches } from '../lib/api.js';
import './HomePage.css';

function HomePage() {
  const [matchesState, setMatchesState] = useState({
    status: 'loading',
    match: null,
    error: '',
  });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    document.title = 'Krikbuzz Live - Your Time-Aware Cricket Companion';
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    getMatches({ signal: controller.signal })
      .then((data) => {
        const firstMatch =
          Array.isArray(data?.matches) && data.matches.length > 0
            ? data.matches[0]
            : null;
        setMatchesState({
          status: 'ready',
          match: firstMatch,
          error: '',
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') {
          return;
        }
        setMatchesState({
          status: 'error',
          match: null,
          error: err?.message || 'Unable to load live matches.',
        });
      });

    return () => controller.abort();
  }, [reloadKey]);

  const liveMatch = matchesState.match;

  return (
    <div className="home-page">
      <section className="hero" aria-labelledby="hero-heading">
        <p className="hero__eyebrow">Powered by MatchPulse</p>
        <h1 id="hero-heading" className="hero__title">
          Catch up on the cricket you missed, in the time you have.
        </h1>
        <p className="hero__subtitle">
          Krikbuzz Live is a time-aware companion that turns missed match
          action into clear, quick recaps.
        </p>
      </section>

      <section className="live-now" aria-labelledby="live-now-heading">
        <div className="live-now__header">
          <h2 id="live-now-heading" className="live-now__heading">
            Live now
          </h2>
        </div>

        <div className="live-now__card">
          {matchesState.status === 'loading' && (
            <p className="live-now__status">Loading live match...</p>
          )}

          {matchesState.status === 'error' && (
            <div className="live-now__error-box">
              <p className="live-now__error" role="alert">
                {matchesState.error}
              </p>
              <button
                type="button"
                className="live-now__retry"
                onClick={() => {
                  setMatchesState({ status: 'loading', match: null, error: '' });
                  setReloadKey((k) => k + 1);
                }}
              >
                Retry
              </button>
            </div>
          )}

          {matchesState.status === 'ready' && !liveMatch && (
            <p className="live-now__status">No matches available right now.</p>
          )}

          {matchesState.status === 'ready' && liveMatch && (
            <>
              <div className="live-now__top">
                <h3 className="live-now__title">{liveMatch.title}</h3>
                {liveMatch.isSimulated && (
                  <DemoBadge label="Simulated demo match" />
                )}
              </div>

              <p className="live-now__teams">
                {liveMatch.teamA} vs {liveMatch.teamB}
              </p>

              <p className="live-now__score">
                {liveMatch.score
                  ? `${liveMatch.innings?.battingTeam || liveMatch.teamA}: ${liveMatch.score.runs}/${liveMatch.score.wickets} (${liveMatch.score.overs} overs)`
                  : 'No balls bowled yet'}
              </p>

              <Link
                className="live-now__cta"
                to={`/match/${liveMatch.id}`}
              >
                Open Match Centre
              </Link>
            </>
          )}
        </div>
      </section>

      <EngagementLoop />
    </div>
  );
}

export default HomePage;
