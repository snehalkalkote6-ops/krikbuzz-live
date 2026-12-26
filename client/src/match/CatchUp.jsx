import { useEffect, useState } from 'react';
import { getMatchBalls } from '../lib/api.js';
import {
  buildCatchUp,
  describeSummary,
  summarizeBalls,
} from '../lib/summaries.js';
import { formatTimeAgo } from './matchHelpers.js';
import './CatchUp.css';

const WINDOW_OPTIONS = [
  { seconds: 30, label: '30-second' },
  { seconds: 120, label: '2-minute' },
  { seconds: 300, label: '5-minute' },
];

function CatchUp({ matchId, balls, lastSeq, lastSeenBefore }) {
  const [windowSeconds, setWindowSeconds] = useState(120);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedBanner, setDismissedBanner] = useState(false);
  const [missedState, setMissedState] = useState({
    status: 'idle',
    summary: null,
    capped: false,
    error: '',
  });

  const hasMissedGap =
    lastSeenBefore !== null && lastSeq > lastSeenBefore && !dismissedBanner;

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (lastSeenBefore === null || lastSeq <= lastSeenBefore) {
      return undefined;
    }

    const controller = new AbortController();

    getMatchBalls(matchId, {
      since: lastSeenBefore,
      limit: 500,
      signal: controller.signal,
    })
      .then((data) => {
        const fetched = Array.isArray(data?.balls) ? data.balls : [];
        setMissedState({
          status: 'ready',
          summary: summarizeBalls(fetched),
          capped: fetched.length >= 500,
          error: '',
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') {
          return;
        }
        setMissedState({
          status: 'error',
          summary: null,
          capped: false,
          error: err?.message || 'Unable to load missed balls.',
        });
      });

    return () => controller.abort();
  }, [matchId, lastSeenBefore, lastSeq]);

  const catchUp = buildCatchUp(balls, windowSeconds);
  const selectedOption = WINDOW_OPTIONS.find(
    (opt) => opt.seconds === windowSeconds
  );
  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;

  return (
    <section className="catchup" aria-labelledby="matchpulse-heading">
      <h2 id="matchpulse-heading" className="catchup__heading">
        MatchPulse Catch-up
      </h2>

      {hasMissedGap && (
        <div className="catchup__banner" role="region" aria-label="What changed since your last visit">
          <div className="catchup__banner-top">
            <h3 className="catchup__banner-title">
              What changed since your last visit
            </h3>
            <button
              type="button"
              className="catchup__dismiss"
              onClick={() => setDismissedBanner(true)}
            >
              Dismiss
            </button>
          </div>

          {missedState.status === 'error' && (
            <p className="catchup__error" role="alert">
              {missedState.error}
            </p>
          )}

          {missedState.status === 'idle' && (
            <p className="catchup__muted">Checking what you missed...</p>
          )}

          {missedState.status === 'ready' && missedState.summary && (
            <>
              <p className="catchup__text">
                {describeSummary(missedState.summary)}
              </p>
              {missedState.capped && (
                <p className="catchup__muted">
                  Summary capped at the first 500 balls since ball #
                  {lastSeenBefore}.
                </p>
              )}
            </>
          )}
        </div>
      )}

      <div
        className="catchup__buttons"
        role="group"
        aria-label="Catch-up duration"
      >
        {WINDOW_OPTIONS.map((option) => {
          const pressed = option.seconds === windowSeconds;
          return (
            <button
              key={option.seconds}
              type="button"
              className={`catchup__btn ${pressed ? 'is-selected' : ''}`}
              aria-pressed={pressed}
              onClick={() => {
                setWindowSeconds(option.seconds);
                setNowMs(Date.now());
              }}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {!catchUp || catchUp.count === 0 ? (
        <p className="catchup__muted">
          {latestBall
            ? `No balls in the ${selectedOption?.label} window. Last ball was ${formatTimeAgo(latestBall.createdAt, nowMs)}.`
            : 'No balls bowled yet.'}
        </p>
      ) : (
        <div className="catchup__result">
          <p className="catchup__text">{describeSummary(catchUp)}</p>

          {catchUp.keyMoments.length > 0 && (
            <div className="catchup__moments">
              <h3 className="catchup__moments-title">Key moments</h3>
              <ul className="catchup__moments-list">
                {catchUp.keyMoments.map((moment) => (
                  <li key={moment.seq}>
                    #{moment.seq}: {moment.text}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="catchup__footnote">
            Built from {catchUp.count} stored balls (#{catchUp.firstSeq} to #
            {catchUp.lastSeq}). No guesses.
          </p>
        </div>
      )}
    </section>
  );
}

export default CatchUp;
