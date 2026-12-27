import { useMemo, useState } from 'react';
import { groupOvers } from '../lib/scorecard.js';
import { formatDeliveryChip } from './matchHelpers.js';
import './OversPanel.css';

function OversPanel({ balls, match, status }) {
  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const currentInnings = match?.innings?.number ?? latestBall?.innings ?? 1;

  const availableInnings = useMemo(() => {
    const nums = new Set();
    for (const ball of balls) {
      nums.add(ball.innings ?? 1);
    }
    if (nums.size === 0) {
      nums.add(currentInnings);
    }
    return [...nums].sort((a, b) => a - b);
  }, [balls, currentInnings]);

  const [pickedInnings, setPickedInnings] = useState(null);
  const selectedInnings =
    pickedInnings !== null && availableInnings.includes(pickedInnings)
      ? pickedInnings
      : currentInnings;

  const overs = useMemo(
    () => groupOvers(balls, selectedInnings),
    [balls, selectedInnings]
  );

  return (
    <section className="overs-panel" aria-labelledby="overs-heading">
      <div className="overs-panel__header">
        <h2 id="overs-heading" className="overs-panel__heading">
          Over by over
        </h2>

        {availableInnings.length > 1 && (
          <div className="overs-panel__innings" role="group" aria-label="Select innings">
            {availableInnings.map((num) => (
              <button
                key={num}
                type="button"
                className={`overs-panel__innings-btn ${
                  num === selectedInnings ? 'is-selected' : ''
                }`}
                aria-pressed={num === selectedInnings}
                onClick={() => setPickedInnings(num)}
              >
                Innings {num}
              </button>
            ))}
          </div>
        )}
      </div>

      {status === 'loading' && overs.length === 0 && (
        <p className="overs-panel__muted">Loading overs...</p>
      )}

      {status !== 'loading' && overs.length === 0 && (
        <p className="overs-panel__muted">
          No overs bowled yet. Live overs will appear here as deliveries arrive.
        </p>
      )}

      {overs.length > 0 && (
        <ul className="overs-panel__list">
          {overs.map((ov) => (
            <li
              key={`${selectedInnings}-${ov.over}`}
              className={`overs-panel__row ${
                ov.isLive ? 'overs-panel__row--live' : ''
              }`}
            >
              <div className="overs-panel__left">
                <span className="overs-panel__ov">
                  Ov {ov.over}
                  {ov.isLive && (
                    <span className="overs-panel__live-tag">Live</span>
                  )}
                </span>
                <span className="overs-panel__score-after">
                  {ov.scoreAfter.runs}/{ov.scoreAfter.wickets}
                </span>
              </div>

              <div className="overs-panel__middle">
                <p className="overs-panel__bowlers">
                  {ov.bowlers.length > 0 ? ov.bowlers.join(', ') : 'Bowler'}
                </p>
                <ul className="overs-panel__chips">
                  {ov.balls.map((ball) => {
                    const chip = formatDeliveryChip(ball);
                    return (
                      <li
                        key={ball.seq}
                        className={`overs-panel__chip overs-panel__chip--${chip.kind}`}
                        aria-label={chip.ariaLabel}
                      >
                        {chip.label}
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="overs-panel__right">
                <span className="overs-panel__runs">
                  {ov.runs} {ov.runs === 1 ? 'run' : 'runs'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="overs-panel__note">Earlier overs appear as you watch.</p>
    </section>
  );
}

export default OversPanel;
