import { Link } from 'react-router-dom';
import { formatDeliveryChip, getThisOverBalls } from './matchHelpers.js';
import './Scoreboard.css';

function Scoreboard({ match, balls, status, error, reload }) {
  if (status === 'loading') {
    return (
      <section className="scoreboard" aria-label="Scoreboard loading">
        <div className="scoreboard__skeleton-line scoreboard__skeleton-line--lg" />
        <div className="scoreboard__skeleton-line scoreboard__skeleton-line--md" />
        <div className="scoreboard__skeleton-line scoreboard__skeleton-line--sm" />
      </section>
    );
  }

  if (status === 'notfound') {
    return (
      <section className="scoreboard" aria-label="Match not found">
        <p className="scoreboard__empty">Match not found.</p>
        <Link className="scoreboard__btn" to="/">
          Back to home
        </Link>
      </section>
    );
  }

  if (status === 'error') {
    return (
      <section className="scoreboard" aria-label="Scoreboard error">
        <p className="scoreboard__error" role="alert">
          {error || 'Failed to load match.'}
        </p>
        <button type="button" className="scoreboard__btn" onClick={reload}>
          Retry
        </button>
      </section>
    );
  }

  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const score = latestBall?.score || match?.score || null;
  const inningsNumber = match?.innings?.number ?? latestBall?.innings ?? 1;
  const battingTeam = match?.innings?.battingTeam || match?.teamA || '';
  const bowlingTeam = match?.innings?.bowlingTeam || match?.teamB || '';
  const thisOverBalls = getThisOverBalls(balls);

  return (
    <section className="scoreboard" aria-labelledby="scoreboard-heading">
      <div className="scoreboard__top">
        <div>
          <p className="scoreboard__innings">
            Innings {inningsNumber} &middot; vs {bowlingTeam}
          </p>
          <h2 id="scoreboard-heading" className="scoreboard__team">
            {battingTeam}
          </h2>
        </div>

        {score ? (
          <div className="scoreboard__score-block">
            <p className="scoreboard__score">
              {score.runs}/{score.wickets}
            </p>
            <p className="scoreboard__meta">
              {score.overs} / {match?.oversPerInnings ?? 20} overs &middot; RR{' '}
              {score.runRate}
            </p>
          </div>
        ) : (
          <p className="scoreboard__empty">No balls bowled yet</p>
        )}
      </div>

      <div className="scoreboard__over">
        <span className="scoreboard__over-label">This over</span>
        {thisOverBalls.length === 0 ? (
          <span className="scoreboard__over-empty">Waiting for delivery</span>
        ) : (
          <ul className="scoreboard__chips">
            {thisOverBalls.map((ball) => {
              const chip = formatDeliveryChip(ball);
              return (
                <li
                  key={ball.seq}
                  className={`scoreboard__chip scoreboard__chip--${chip.kind}`}
                  aria-label={chip.ariaLabel}
                >
                  {chip.label}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export default Scoreboard;
