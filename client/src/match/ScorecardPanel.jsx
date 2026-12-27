import { useMemo, useState } from 'react';
import { buildInningsCard } from '../lib/scorecard.js';
import './ScorecardPanel.css';

function ScorecardPanel({ balls, match, status }) {
  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const currentInnings = match?.innings?.number ?? latestBall?.innings ?? 1;
  const oversPerInnings = match?.oversPerInnings ?? 20;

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

  const card = useMemo(
    () => buildInningsCard(balls, selectedInnings, oversPerInnings),
    [balls, selectedInnings, oversPerInnings]
  );

  const battingTeam =
    selectedInnings === currentInnings
      ? match?.innings?.battingTeam || match?.teamA || 'Batting'
      : selectedInnings % 2 === 1
        ? match?.teamA || 'Innings 1'
        : match?.teamB || 'Innings 2';

  const onStrikeName =
    selectedInnings === currentInnings ? card.atCrease.striker?.name : null;

  return (
    <section className="scorecard-panel" aria-labelledby="scorecard-heading">
      <div className="scorecard-panel__header">
        <h2 id="scorecard-heading" className="scorecard-panel__heading">
          Scorecard
        </h2>

        {availableInnings.length > 1 && (
          <div
            className="scorecard-panel__innings"
            role="group"
            aria-label="Select innings scorecard"
          >
            {availableInnings.map((num) => (
              <button
                key={num}
                type="button"
                className={`scorecard-panel__innings-btn ${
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

      {status === 'loading' && card.batters.length === 0 && (
        <p className="scorecard-panel__muted">Loading scorecard...</p>
      )}

      {status !== 'loading' && card.batters.length === 0 && (
        <p className="scorecard-panel__muted">
          No batting or bowling figures recorded yet.
        </p>
      )}

      {card.batters.length > 0 && (
        <>
          <div
            className="scorecard-panel__table-wrap"
            tabIndex={0}
            role="region"
            aria-label={`${battingTeam} batting scorecard`}
          >
            <table className="scorecard-panel__table">
              <caption className="scorecard-panel__caption">
                Innings {selectedInnings} batting &mdash; {battingTeam}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Batter</th>
                  <th scope="col">R</th>
                  <th scope="col">B</th>
                  <th scope="col">4s</th>
                  <th scope="col">6s</th>
                  <th scope="col">SR</th>
                </tr>
              </thead>
              <tbody>
                {card.batters.map((batter) => {
                  const isStriker = batter.name === onStrikeName;
                  return (
                    <tr key={batter.name}>
                      <th scope="row" className="scorecard-panel__name-cell">
                        <span className="scorecard-panel__player">
                          {batter.name}
                          {isStriker ? '*' : ''}
                        </span>
                        <span className="scorecard-panel__dismissal">
                          {batter.out ? batter.howOut : 'not out'}
                        </span>
                      </th>
                      <td>{batter.runs}</td>
                      <td>{batter.ballsFaced}</td>
                      <td>{batter.fours}</td>
                      <td>{batter.sixes}</td>
                      <td>{batter.strikeRate}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="scorecard-panel__summary">
            <p className="scorecard-panel__extras">
              Extras {card.extras.total} (wd {card.extras.wides}, nb{' '}
              {card.extras.noBalls}, b {card.extras.byes}, lb{' '}
              {card.extras.legByes})
            </p>
            <p className="scorecard-panel__total">
              Total {card.total.runs}/{card.total.wickets} ({card.total.overs}{' '}
              overs, RR {card.total.runRate.toFixed(2)})
            </p>
          </div>

          <div
            className="scorecard-panel__table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Bowling scorecard"
          >
            <table className="scorecard-panel__table">
              <caption className="scorecard-panel__caption">Bowling</caption>
              <thead>
                <tr>
                  <th scope="col">Bowler</th>
                  <th scope="col">O</th>
                  <th scope="col">M</th>
                  <th scope="col">R</th>
                  <th scope="col">W</th>
                  <th scope="col">Eco</th>
                  <th scope="col">0s</th>
                </tr>
              </thead>
              <tbody>
                {card.bowlers.map((bowler) => (
                  <tr key={bowler.name}>
                    <th scope="row" className="scorecard-panel__name-cell">
                      <span className="scorecard-panel__player">
                        {bowler.name}
                      </span>
                    </th>
                    <td>{bowler.overs}</td>
                    <td>{bowler.maidens}</td>
                    <td>{bowler.runsConceded}</td>
                    <td>{bowler.wickets}</td>
                    <td>{bowler.economy.toFixed(2)}</td>
                    <td>{bowler.dots}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export default ScorecardPanel;
