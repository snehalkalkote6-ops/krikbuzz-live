import { useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth.js';
import { getLeaderboard } from '../lib/api.js';
import { formatAccuracyPercent } from './matchHelpers.js';
import './Leaderboard.css';

function Leaderboard({ matchId, streamLeaderboard }) {
  const { user } = useAuth();
  const [reloadTick, setReloadTick] = useState(0);
  const [state, setState] = useState({
    status: 'loading',
    rows: [],
    error: '',
  });

  useEffect(() => {
    const controller = new AbortController();

    getLeaderboard(matchId, { signal: controller.signal })
      .then((data) => {
        setState({
          status: 'ready',
          rows: Array.isArray(data?.leaderboard) ? data.leaderboard : [],
          error: '',
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') {
          return;
        }
        setState((prev) => ({
          status: 'error',
          rows: prev.rows,
          error: err?.message || 'Unable to load leaderboard.',
        }));
      });

    return () => controller.abort();
  }, [matchId, reloadTick]);

  const rows =
    Array.isArray(streamLeaderboard) && streamLeaderboard.length > 0
      ? streamLeaderboard
      : state.rows;

  return (
    <section className="leaderboard" aria-labelledby="leaderboard-heading">
      <h2 id="leaderboard-heading" className="leaderboard__heading">
        Leaderboard
      </h2>

      {state.status === 'loading' && rows.length === 0 && (
        <p className="leaderboard__muted">Loading leaderboard...</p>
      )}

      {state.status === 'error' && rows.length === 0 && (
        <div className="leaderboard__error-box">
          <p className="leaderboard__error" role="alert">
            {state.error}
          </p>
          <button
            type="button"
            className="leaderboard__retry"
            onClick={() => {
              setState((prev) => ({ ...prev, status: 'loading', error: '' }));
              setReloadTick((t) => t + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}

      {state.status === 'ready' && rows.length === 0 && (
        <p className="leaderboard__muted">No scored predictions yet</p>
      )}

      {rows.length > 0 && (
        <div className="leaderboard__scroll">
          <table className="leaderboard__table">
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Name</th>
                <th scope="col">Points</th>
                <th scope="col">Accuracy</th>
                <th scope="col">Scored</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isYou = Boolean(user && row.userId === user.id);
                return (
                  <tr
                    key={row.userId}
                    className={isYou ? 'leaderboard__row--you' : ''}
                  >
                    <td>{row.rank}</td>
                    <td>
                      {row.name}
                      {isYou && (
                        <span className="leaderboard__you"> (You)</span>
                      )}
                    </td>
                    <td>{row.points}</td>
                    <td>{formatAccuracyPercent(row.accuracy)}</td>
                    <td>{row.scored}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default Leaderboard;
