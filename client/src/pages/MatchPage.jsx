import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import DemoBadge from '../components/DemoBadge.jsx';
import AdminPanel from '../match/AdminPanel.jsx';
import Announcer from '../match/Announcer.jsx';
import AskPanel from '../match/AskPanel.jsx';
import BallFeed from '../match/BallFeed.jsx';
import CatchUp from '../match/CatchUp.jsx';
import ChatPanel from '../match/ChatPanel.jsx';
import ConnectionBadge from '../match/ConnectionBadge.jsx';
import Leaderboard from '../match/Leaderboard.jsx';
import PredictionPanel from '../match/PredictionPanel.jsx';
import Scoreboard from '../match/Scoreboard.jsx';
import { useMatchStream } from '../match/useMatchStream.js';
import { useMediaQuery } from '../match/useMediaQuery.js';
import './MatchPage.css';

const TABS = [
  { id: 'feed', label: 'Live feed' },
  { id: 'matchpulse', label: 'MatchPulse' },
  { id: 'predict', label: 'Predict' },
  { id: 'board', label: 'Board' },
  { id: 'chat', label: 'Chat' },
  { id: 'ask', label: 'Ask' },
];

function MatchPage() {
  const { id } = useParams();
  const isDesktop = useMediaQuery('(min-width: 960px)');
  const [activeTab, setActiveTab] = useState('feed');
  const tabRefs = useRef({});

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

  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;

  function handleTabKeyDown(event, index) {
    let nextIndex = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = TABS.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextTab = TABS[nextIndex];
      setActiveTab(nextTab.id);
      tabRefs.current[nextTab.id]?.focus();
    }
  }

  function renderPanelById(tabId) {
    switch (tabId) {
      case 'feed':
        return <BallFeed balls={balls} status={status} />;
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
          </div>
        </div>
      </header>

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
            <BallFeed balls={balls} status={status} />
            <CatchUp
              matchId={id}
              balls={balls}
              lastSeq={lastSeq}
              lastSeenBefore={lastSeenBefore}
            />
          </div>

          <div className="match-page__col">
            <PredictionPanel
              matchId={id}
              latestBall={latestBall}
              lastOverScored={lastOverScored}
            />
            <Leaderboard matchId={id} streamLeaderboard={leaderboard} />
            <ChatPanel matchId={id} streamChat={chat} />
            <AskPanel matchId={id} />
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
            {TABS.map((tab, index) => {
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
