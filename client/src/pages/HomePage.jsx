import { useEffect, useState } from 'react';
import {
  Activity,
  Calendar,
  Clock,
  ListOrdered,
  MessageSquare,
  Mic,
  Radio,
  Share2,
  Target,
  Trophy,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import BackdropArt from '../components/BackdropArt.jsx';
import EmptyState from '../components/EmptyState.jsx';
import LoadingSkeleton from '../components/LoadingSkeleton.jsx';
import MatchCard from '../components/MatchCard.jsx';
import EngagementLoop from '../features/matchpulse/EngagementLoop.jsx';
import { getMatches } from '../lib/api.js';
import { filterMatches } from '../lib/uiHelpers.js';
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
    matches: [],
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
        const list = Array.isArray(data?.matches) ? data.matches : [];
        setMatchesState({
          status: 'ready',
          matches: list,
          error: '',
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') {
          return;
        }
        setMatchesState({
          status: 'error',
          matches: [],
          error: err?.message || 'Unable to load matches.',
        });
      });

    return () => controller.abort();
  }, [reloadKey]);

  const liveMatches = filterMatches(matchesState.matches, { status: 'LIVE' });
  const upcomingMatches = filterMatches(matchesState.matches, {
    status: 'SCHEDULED',
  });
  const completedMatches = filterMatches(matchesState.matches, {
    status: 'COMPLETED',
  });

  return (
    <div className="home-page">
      <section className="hero" aria-labelledby="hero-heading">
        <BackdropArt />
        <div className="hero__content">
          <p className="hero__eyebrow">Powered by MatchPulse</p>
          <h1 id="hero-heading" className="hero__title">
            Every Ball. Every Moment. Every Match.
          </h1>
          <p className="hero__subtitle">
            Your ultimate destination for live cricket action.
          </p>
          <div className="hero__actions">
            <Link className="hero__btn hero__btn--primary" to="/matches">
              Explore Matches
            </Link>
            <Link
              className="hero__btn hero__btn--secondary"
              to="/match/demo?tab=ask"
            >
              Ask AI
            </Link>
          </div>
        </div>
      </section>

      <section className="home-section" aria-labelledby="live-matches-heading">
        <h2 id="live-matches-heading" className="home-section__heading">
          Live matches
        </h2>

        {matchesState.status === 'loading' && (
          <LoadingSkeleton lines={3} label="Loading live matches..." />
        )}

        {matchesState.status === 'error' && (
          <div className="home-error-box">
            <p className="home-error" role="alert">
              {matchesState.error}
            </p>
            <button
              type="button"
              className="home-retry"
              onClick={() => {
                setMatchesState({
                  status: 'loading',
                  matches: [],
                  error: '',
                });
                setReloadKey((k) => k + 1);
              }}
            >
              Retry
            </button>
          </div>
        )}

        {matchesState.status === 'ready' && liveMatches.length === 0 && (
          <EmptyState
            icon={Radio}
            title="No live matches"
            text="No live matches right now. Stay tuned for the next big game!"
          />
        )}

        {matchesState.status === 'ready' && liveMatches.length > 0 && (
          <div className="matches-grid">
            {liveMatches.map((match) => (
              <MatchCard key={match.id} match={match} />
            ))}
          </div>
        )}
      </section>

      {matchesState.status === 'ready' &&
        upcomingMatches.length === 0 &&
        completedMatches.length === 0 && (
          <section
            className="home-section"
            aria-labelledby="other-matches-heading"
          >
            <h2 id="other-matches-heading" className="home-section__heading">
              Upcoming and recently completed
            </h2>
            <EmptyState
              icon={Calendar}
              text="No upcoming or completed matches yet. This demo runs one always-live simulated match."
            />
          </section>
        )}

      {matchesState.status === 'ready' && upcomingMatches.length > 0 && (
        <section
          className="home-section"
          aria-labelledby="upcoming-matches-heading"
        >
          <h2 id="upcoming-matches-heading" className="home-section__heading">
            Upcoming matches
          </h2>
          <div className="matches-grid">
            {upcomingMatches.map((match) => (
              <MatchCard key={match.id} match={match} />
            ))}
          </div>
        </section>
      )}

      {matchesState.status === 'ready' && completedMatches.length > 0 && (
        <section
          className="home-section"
          aria-labelledby="completed-matches-heading"
        >
          <h2 id="completed-matches-heading" className="home-section__heading">
            Recently completed
          </h2>
          <div className="matches-grid">
            {completedMatches.map((match) => (
              <MatchCard key={match.id} match={match} />
            ))}
          </div>
        </section>
      )}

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

      <EngagementLoop />
    </div>
  );
}

export default HomePage;
