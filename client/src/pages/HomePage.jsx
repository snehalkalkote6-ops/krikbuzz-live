import { useEffect, useState } from 'react';
import {
  Activity,
  Clock,
  ListOrdered,
  MessageSquare,
  Mic,
  Share2,
  Target,
  Trophy,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import DemoBadge from '../components/DemoBadge.jsx';
import EngagementLoop from '../features/matchpulse/EngagementLoop.jsx';
import { getMatches } from '../lib/api.js';
import './HomePage.css';

const FEATURES = [
  {
    icon: Activity,
    title: 'Live scoreboard and scorecard',
    text: 'Follow the score, crease batters, bowler figures, and full batting and bowling tables.',
  },
  {
    icon: ListOrdered,
    title: 'Over by over',
    text: 'Inspect each over row by row with delivery chips, bowlers, and runs scored.',
  },
  {
    icon: Clock,
    title: 'MatchPulse catch-up',
    text: 'Recap the last 30 seconds, 2 minutes, or 5 minutes directly from stored balls.',
  },
  {
    icon: Target,
    title: 'Predict the next over',
    text: 'Pick 0-5, 6-10, or 11+ runs before an over starts to score points when it finishes.',
  },
  {
    icon: Trophy,
    title: 'Leaderboard',
    text: 'Compare your prediction points and accuracy against other fans watching the match.',
  },
  {
    icon: MessageSquare,
    title: 'Fan chat with emojis',
    text: 'Join the match conversation with quick reactions and an accessible emoji picker.',
  },
  {
    icon: Mic,
    title: 'Ask the match (type or speak)',
    text: 'Type or speak a match question and get answers checked against stored ball data.',
  },
  {
    icon: Share2,
    title: 'Invite friends',
    text: 'Copy or share a link so friends open the same live score and fan chat together.',
  },
];

const HOW_TO_PLAY = [
  'Open the match',
  'Predict the next over before it starts',
  'Chat and ask while you watch',
];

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

      <section
        id="features"
        className="features"
        aria-labelledby="features-heading"
      >
        <h2 id="features-heading" className="features__heading">
          What you can do
        </h2>

        <ul className="features__grid">
          {FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.title} className="features__card">
                <span className="features__icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <h3 className="features__title">{item.title}</h3>
                <p className="features__text">{item.text}</p>
              </li>
            );
          })}
        </ul>

        <div className="how-to-play" aria-labelledby="how-to-play-heading">
          <h3 id="how-to-play-heading" className="how-to-play__heading">
            How to play
          </h3>
          <ol className="how-to-play__list">
            {HOW_TO_PLAY.map((step, index) => (
              <li key={step} className="how-to-play__step">
                <span className="how-to-play__num" aria-hidden="true">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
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
