import { Zap } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import DemoBadge from '../components/DemoBadge.jsx';
import LivePill from '../components/LivePill.jsx';
import LoadingSkeleton from '../components/LoadingSkeleton.jsx';
import TeamLogo from '../components/TeamLogo.jsx';
import { buildInningsCard, matchStatusText } from '../lib/scorecard.js';
import { formatDeliveryChip, getThisOverBalls } from './matchHelpers.js';
import './Scoreboard.css';

function Scoreboard({ match, balls, status, error, reload }) {
  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const score = latestBall?.score || match?.score || null;
  const inningsNumber = match?.innings?.number ?? latestBall?.innings ?? 1;
  const oversPerInnings = match?.oversPerInnings ?? 20;
  const battingTeam = match?.innings?.battingTeam || match?.teamA || '';
  const bowlingTeam = match?.innings?.bowlingTeam || match?.teamB || '';
  const thisOverBalls = getThisOverBalls(balls);

  const inningsCard = useMemo(
    () => buildInningsCard(balls, inningsNumber, oversPerInnings),
    [balls, inningsNumber, oversPerInnings]
  );

  const statusLine = useMemo(
    () => matchStatusText(match, balls),
    [match, balls]
  );

  const overSummary = useMemo(() => {
    if (!latestBall) {
      return null;
    }
    const overBalls = balls.filter(
      (b) =>
        (b.innings ?? 1) === (latestBall.innings ?? 1) &&
        b.over === latestBall.over
    );
    const runs = overBalls.reduce(
      (sum, b) => sum + (b.totalRuns ?? (b.runsBatter ?? 0) + (b.extraRuns ?? 0)),
      0
    );
    const legal = overBalls.filter((b) => b.isLegal).length;
    const runWord = runs === 1 ? 'run' : 'runs';
    if (legal >= 6) {
      return `Over ${latestBall.over} complete: ${runs} ${runWord}`;
    }
    const left = Math.max(0, 6 - legal);
    const ballWord = left === 1 ? 'ball' : 'balls';
    return `Over ${latestBall.over}: ${runs} ${runWord}, ${left} ${ballWord} left`;
  }, [balls, latestBall]);

  if (status === 'loading') {
    return (
      <section className="scoreboard" aria-label="Scoreboard loading">
        <LoadingSkeleton lines={4} label="Loading scoreboard..." />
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

  const { striker, nonStriker } = inningsCard.atCrease;
  const bowler = inningsCard.currentBowler;

  return (
    <section className="scoreboard" aria-labelledby="scoreboard-heading">
      <div className="scoreboard__header-badges">
        {match?.status === 'LIVE' && <LivePill />}
        {(match?.isSimulated ?? true) && (
          <DemoBadge label="Simulated demo match" />
        )}
      </div>

      <div className="scoreboard__top">
        <div className="scoreboard__teams-col">
          <div className="scoreboard__batting-row">
            <TeamLogo name={battingTeam} size="md" />
            <div>
              <p className="scoreboard__innings">
                Innings {inningsNumber} &middot; vs {bowlingTeam}
              </p>
              <h2 id="scoreboard-heading" className="scoreboard__team">
                {battingTeam}
              </h2>
            </div>
          </div>

          <div className="scoreboard__bowling-pill">
            <TeamLogo name={bowlingTeam} size="sm" />
            <span className="scoreboard__bowling-name">
              Fielding: {bowlingTeam}
            </span>
          </div>
        </div>

        {score ? (
          <div className="scoreboard__score-block">
            <p className="scoreboard__score">
              {score.runs}/{score.wickets}
            </p>
            <p className="scoreboard__meta">
              {score.overs} / {oversPerInnings} overs &middot; RR {score.runRate}
            </p>
          </div>
        ) : (
          <p className="scoreboard__empty">No balls bowled yet</p>
        )}
      </div>

      {score && (
        <p className="scoreboard__status-line">
          <span className="scoreboard__status-label">Match status:</span>{' '}
          {statusLine}
        </p>
      )}

      {balls.length > 0 && (
        <div className="scoreboard__crease" aria-label="At the crease">
          <p className="scoreboard__crease-row">
            <span className="scoreboard__crease-label scoreboard__crease-label--strike">
              <Zap size={14} aria-hidden="true" />
              <span>On strike:</span>
            </span>
            <span className="scoreboard__crease-val">
              {striker
                ? `${striker.name} ${striker.runs} (${striker.ballsFaced})`
                : 'New batter coming in'}
            </span>
          </p>
          <p className="scoreboard__crease-row">
            <span className="scoreboard__crease-label">Other end:</span>
            <span className="scoreboard__crease-val">
              {nonStriker
                ? `${nonStriker.name} ${nonStriker.runs} (${nonStriker.ballsFaced})`
                : 'New batter coming in'}
            </span>
          </p>
          <p className="scoreboard__crease-row">
            <span className="scoreboard__crease-label">Bowling:</span>
            <span className="scoreboard__crease-val">
              {bowler ? `${bowler.name} ${bowler.figures}` : 'Waiting for bowler'}
            </span>
          </p>
        </div>
      )}

      <div className="scoreboard__over">
        <div className="scoreboard__over-row">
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
        {overSummary && (
          <p className="scoreboard__over-status">{overSummary}</p>
        )}
      </div>
    </section>
  );
}

export default Scoreboard;
