import { useEffect, useMemo, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
import DemoBadge from '../components/DemoBadge.jsx';
import { getLeaderboard, getMyPredictions } from '../lib/api.js';
import { earnedCards } from '../lib/rewards.js';
import { parseTabParam } from '../lib/uiHelpers.js';
import AdminPanel from '../match/AdminPanel.jsx';
import Announcer from '../match/Announcer.jsx';
import AskPanel from '../match/AskPanel.jsx';
import BallFeed from '../match/BallFeed.jsx';
import CatchUp from '../match/CatchUp.jsx';
import ChatPanel from '../match/ChatPanel.jsx';
import ConnectionBadge from '../match/ConnectionBadge.jsx';
import InviteButton from '../match/InviteButton.jsx';
import Leaderboard from '../match/Leaderboard.jsx';
import OversPanel from '../match/OversPanel.jsx';
import PredictionPanel from '../match/PredictionPanel.jsx';
import RewardsPanel from '../match/RewardsPanel.jsx';
import Scoreboard from '../match/Scoreboard.jsx';
import ScorecardPanel from '../match/ScorecardPanel.jsx';
import { useMatchStream } from '../match/useMatchStream.js';
import { useMediaQuery } from '../match/useMediaQuery.js';
import './MatchPage.css';

const TOUR_STORAGE_KEY = 'krikbuzz.tourSeen';

const EMPTY_PREDICTIONS_STATE = {
  status: 'ready',
  predictions: [],
  error: '',
};

function hasSeenTour() {
  try {
    return window.localStorage.getItem(TOUR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markTourSeen() {
  try {
    window.localStorage.setItem(TOUR_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

function MatchPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { user, token } = useAuth();

  const rawTabParam = searchParams.get('tab');
  const queryTab = parseTabParam(rawTabParam);

  const isDesktop = useMediaQuery('(min-width: 960px)');
  const [activeTab, setActiveTab] = useState(() => queryTab || 'feed');
  const [tourOpen, setTourOpen] = useState(() => !hasSeenTour());
  const [inviteDismissed, setInviteDismissed] = useState(false);
  const [predictionsReloadTick, setPredictionsReloadTick] = useState(0);
  const [predictionsState, setPredictionsState] = useState({
    status: 'loading',
    predictions: [],
    error: '',
  });
  const [fallbackLeaderboard, setFallbackLeaderboard] = useState([]);
  const tabRefs = useRef({});
  const panelRefs = useRef({});

  const isInvited = searchParams.get('invite') === '1';
  const showInviteBanner = isInvited && !user && !inviteDismissed;

  const {
    match,
    balls,
    connection,
    lastSeq,
    chat,
    leaderboard,
    lastOverScored,
    lastSeenBefore,
    status,
    error,
    reload,
  } = useMatchStream(id);

  useEffect(() => {
    document.title = 'Krikbuzz Live - Match Centre';
  }, []);

  // Sync deep-linked ?tab=... across mobile tab selection and desktop scroll + focus
  useEffect(() => {
    if (!queryTab) {
      return undefined;
    }

    const timer = setTimeout(() => {
      if (!isDesktop) {
        setActiveTab(queryTab);
        return;
      }

      const container = panelRefs.current[queryTab];
      if (!container) {
        return;
      }
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      container.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'start',
      });
      const heading = container.querySelector('h2, h3');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [queryTab, isDesktop]);

  useEffect(() => {
    if (!token) {
      return undefined;
    }

    const controller = new AbortController();

    getMyPredictions(id, { token, signal: controller.signal })
      .then((data) => {
        setPredictionsState({
          status: 'ready',
          predictions: Array.isArray(data?.predictions)
            ? data.predictions
            : [],
          error: '',
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') {
          return;
        }
        setPredictionsState((prev) => ({
          status: 'error',
          predictions: prev.predictions,
          error: err?.message || 'Unable to load your predictions.',
        }));
      });

    return () => controller.abort();
  }, [id, token, lastOverScored, predictionsReloadTick]);

  useEffect(() => {
    if (!token) {
      return undefined;
    }

    const controller = new AbortController();

    getLeaderboard(id, { signal: controller.signal })
      .then((data) => {
        if (Array.isArray(data?.leaderboard)) {
          setFallbackLeaderboard(data.leaderboard);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [id, token, lastOverScored]);

  const effectivePredictionsState = token
    ? predictionsState
    : EMPTY_PREDICTIONS_STATE;
  const effectiveLeaderboard =
    Array.isArray(leaderboard) && leaderboard.length > 0
      ? leaderboard
      : fallbackLeaderboard;
  const rewardCardCount = useMemo(
    () => earnedCards(effectivePredictionsState.predictions).length,
    [effectivePredictionsState.predictions]
  );

  const tabs = useMemo(
    () => [
      { id: 'feed', label: 'Ball-by-Ball' },
      { id: 'overs', label: 'Overs' },
      { id: 'scorecard', label: 'Scorecard' },
      { id: 'matchpulse', label: 'MatchPulse' },
      { id: 'predict', label: 'Predict' },
      {
        id: 'rewards',
        label: user ? `Rewards (${rewardCardCount})` : 'Rewards',
      },
      { id: 'board', label: 'Leaderboard' },
      { id: 'chat', label: 'Fan Chat' },
      { id: 'ask', label: 'Ask AI' },
    ],
    [user, rewardCardCount]
  );

  function retryPredictions() {
    setPredictionsState((prev) => ({
      ...prev,
      status: 'loading',
      error: '',
    }));
    setPredictionsReloadTick((t) => t + 1);
  }

  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;

  function dismissTour() {
    markTourSeen();
    setTourOpen(false);
  }

  function handleTabKeyDown(event, index) {
    let nextIndex = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextTab = tabs[nextIndex];
      setActiveTab(nextTab.id);
      tabRefs.current[nextTab.id]?.focus();
    }
  }

  function renderPanelById(tabId) {
    switch (tabId) {
      case 'feed':
        return <BallFeed balls={balls} status={status} />;
      case 'overs':
        return <OversPanel balls={balls} match={match} status={status} />;
      case 'scorecard':
        return <ScorecardPanel balls={balls} match={match} status={status} />;
      case 'matchpulse':
        return (
          <CatchUp
            matchId={id}
            balls={balls}
            lastSeq={lastSeq}
            lastSeenBefore={lastSeenBefore}
          />
        );
      case 'predict':
        return (
          <PredictionPanel
            matchId={id}
            latestBall={latestBall}
            lastOverScored={lastOverScored}
          />
        );
      case 'rewards':
        return (
          <RewardsPanel
            predictionsState={effectivePredictionsState}
            onRetry={retryPredictions}
            leaderboardRows={effectiveLeaderboard}
          />
        );
      case 'board':
        return <Leaderboard matchId={id} streamLeaderboard={leaderboard} />;
      case 'chat':
        return <ChatPanel matchId={id} streamChat={chat} />;
      case 'ask':
        return <AskPanel matchId={id} />;
      default:
        return null;
    }
  }

  return (
    <div className="match-page">
      <header className="match-page__header">
        <div className="match-page__title-row">
          <h1 className="match-page__title">
            {match?.title ||
              (status === 'notfound' ? 'Match not found' : 'Match Centre')}
          </h1>
          <div className="match-page__badges">
            <ConnectionBadge connection={connection} />
            {(match?.isSimulated ?? true) && (
              <DemoBadge label="Simulated demo match" />
            )}
            <InviteButton matchId={id} title={match?.title} />
            <button
              type="button"
              className="match-page__help-btn"
              aria-label="How to use this page"
              aria-expanded={tourOpen}
              onClick={() => setTourOpen((prev) => !prev)}
            >
              <HelpCircle size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {showInviteBanner && (
        <div className="match-page__banner" role="region" aria-label="Match invite">
          <div className="match-page__banner-copy">
            <p className="match-page__banner-text">
              You&apos;ve been invited to watch together! Sign up to predict
              and chat.
            </p>
            <div className="match-page__banner-links">
              <Link
                className="match-page__banner-cta"
                to="/signup"
                state={{ from: location.pathname }}
              >
                Sign up
              </Link>
              <Link
                className="match-page__banner-link"
                to="/login"
                state={{ from: location.pathname }}
              >
                Login
              </Link>
            </div>
          </div>
          <button
            type="button"
            className="match-page__banner-dismiss"
            aria-label="Dismiss invite banner"
            onClick={() => setInviteDismissed(true)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {tourOpen && (
        <section className="match-page__tour" aria-labelledby="quick-tour-heading">
          <div className="match-page__tour-top">
            <h2 id="quick-tour-heading" className="match-page__tour-title">
              Quick tour
            </h2>
            <button
              type="button"
              className="match-page__tour-close"
              onClick={dismissTour}
            >
              Got it
            </button>
          </div>
          <ul className="match-page__tour-list">
            <li>
              <strong>Scoreboard:</strong> Live score, crease batters, and this
              over&apos;s chips stay pinned at the top.
            </li>
            <li>
              <strong>Predict:</strong> Pick 0-5, 6-10, or 11+ runs for the next
              over before its first ball is bowled.
            </li>
            <li>
              <strong>Fan Chat:</strong> Share reactions and cricket emojis with
              other fans watching this match.
            </li>
            <li>
              <strong>Ask AI:</strong> Type or speak a question to get answers
              checked against stored ball data.
            </li>
          </ul>
        </section>
      )}

      <Announcer balls={balls} />

      {isDesktop ? (
        <div className="match-page__grid">
          <div className="match-page__col">
            <Scoreboard
              match={match}
              balls={balls}
              status={status}
              error={error}
              reload={reload}
            />
            <div
              ref={(el) => {
                panelRefs.current.feed = el;
              }}
            >
              <BallFeed balls={balls} status={status} />
            </div>
            <div
              ref={(el) => {
                panelRefs.current.overs = el;
              }}
            >
              <OversPanel balls={balls} match={match} status={status} />
            </div>
            <div
              ref={(el) => {
                panelRefs.current.scorecard = el;
              }}
            >
              <ScorecardPanel balls={balls} match={match} status={status} />
            </div>
            <div
              ref={(el) => {
                panelRefs.current.matchpulse = el;
              }}
            >
              <CatchUp
                matchId={id}
                balls={balls}
                lastSeq={lastSeq}
                lastSeenBefore={lastSeenBefore}
              />
            </div>
          </div>

          <div className="match-page__col">
            <div
              ref={(el) => {
                panelRefs.current.predict = el;
              }}
            >
              <PredictionPanel
                matchId={id}
                latestBall={latestBall}
                lastOverScored={lastOverScored}
              />
            </div>
            <div
              ref={(el) => {
                panelRefs.current.rewards = el;
              }}
            >
              <RewardsPanel
                predictionsState={effectivePredictionsState}
                onRetry={retryPredictions}
                leaderboardRows={effectiveLeaderboard}
              />
            </div>
            <div
              ref={(el) => {
                panelRefs.current.board = el;
              }}
            >
              <Leaderboard matchId={id} streamLeaderboard={leaderboard} />
            </div>
            <div
              ref={(el) => {
                panelRefs.current.chat = el;
              }}
            >
              <ChatPanel matchId={id} streamChat={chat} />
            </div>
            <div
              ref={(el) => {
                panelRefs.current.ask = el;
              }}
            >
              <AskPanel matchId={id} />
            </div>
            <AdminPanel matchId={id} />
          </div>
        </div>
      ) : (
        <div className="match-page__mobile">
          <Scoreboard
            match={match}
            balls={balls}
            status={status}
            error={error}
            reload={reload}
          />

          <div
            className="match-tabs"
            role="tablist"
            aria-label="Match centre sections"
          >
            {tabs.map((tab, index) => {
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  className={`match-tabs__tab ${
                    selected ? 'is-selected' : ''
                  }`}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`panel-${activeTab}`}
            aria-labelledby={`tab-${activeTab}`}
            className="match-page__tabpanel"
          >
            {renderPanelById(activeTab)}
          </div>

          <AdminPanel matchId={id} />
        </div>
      )}

      <p className="match-page__seq">Last ball #{lastSeq}</p>
    </div>
  );
}

export default MatchPage;
