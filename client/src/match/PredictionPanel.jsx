import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
import {
  createPrediction,
  getMyPredictions,
  getPredictionWindow,
} from '../lib/api.js';
import { formatOverScoredNote, PREDICTION_BUCKETS } from './matchHelpers.js';
import './PredictionPanel.css';

function PredictionPanel({ matchId, latestBall, lastOverScored }) {
  const { user, token } = useAuth();
  const location = useLocation();

  const [windowTick, setWindowTick] = useState(0);
  const [mineTick, setMineTick] = useState(0);

  const [windowState, setWindowState] = useState({
    status: 'loading',
    open: null,
    error: '',
  });
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [lockedMessage, setLockedMessage] = useState('');

  const [myState, setMyState] = useState({
    status: 'loading',
    predictions: [],
    error: '',
  });

  const latestInnings = latestBall?.innings ?? null;
  const latestOver = latestBall?.over ?? null;

  useEffect(() => {
    const controller = new AbortController();

    const loadWindow = () => {
      getPredictionWindow(matchId, { signal: controller.signal })
        .then((data) => {
          setWindowState({
            status: 'ready',
            open: data?.open ?? null,
            error: '',
          });
        })
        .catch((err) => {
          if (err?.name === 'AbortError') {
            return;
          }
          setWindowState((prev) => ({
            status: 'error',
            open: prev.open,
            error: err?.message || 'Unable to load prediction window.',
          }));
        });
    };

    loadWindow();
    const interval = setInterval(loadWindow, 15_000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [matchId, latestInnings, latestOver, lastOverScored, windowTick]);

  useEffect(() => {
    if (!token) {
      return undefined;
    }
    const controller = new AbortController();

    getMyPredictions(matchId, { token, signal: controller.signal })
      .then((data) => {
        setMyState({
          status: 'ready',
          predictions: Array.isArray(data?.predictions)
            ? data.predictions.slice(0, 8)
            : [],
          error: '',
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') {
          return;
        }
        setMyState((prev) => ({
          status: 'error',
          predictions: prev.predictions,
          error: err?.message || 'Unable to load your predictions.',
        }));
      });

    return () => controller.abort();
  }, [matchId, token, lastOverScored, mineTick]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!windowState.open || !token) {
      return;
    }
    setSubmitError('');
    setLockedMessage('');
    setSubmitting(true);

    const targetOver = windowState.open.nextOver;
    const targetInnings = windowState.open.innings;

    try {
      await createPrediction(
        matchId,
        {
          innings: targetInnings,
          over: targetOver,
          bucket: selectedBucket,
        },
        { token }
      );
      setLockedMessage(`Locked in: ${selectedBucket} for over ${targetOver}`);
      setWindowTick((t) => t + 1);
      setMineTick((t) => t + 1);
    } catch (err) {
      if (err?.status === 409) {
        setSubmitError(
          'That over has already started, or you already predicted it'
        );
        setWindowTick((t) => t + 1);
      } else {
        setSubmitError(err?.message || 'Could not submit prediction.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const scoredNote = formatOverScoredNote(lastOverScored);

  return (
    <section className="predict" aria-labelledby="predict-heading">
      <h2 id="predict-heading" className="predict__heading">
        Predict
      </h2>

      {scoredNote && (
        <p className="predict__scored-note" role="status">
          {scoredNote}
        </p>
      )}

      {windowState.status === 'loading' && (
        <p className="predict__muted">Loading open over...</p>
      )}

      {windowState.status === 'error' && (
        <div className="predict__error-box">
          <p className="predict__error" role="alert">
            {windowState.error}
          </p>
          <button
            type="button"
            className="predict__retry"
            onClick={() => {
              setWindowState((prev) => ({
                ...prev,
                status: 'loading',
                error: '',
              }));
              setWindowTick((t) => t + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}

      {windowState.status === 'ready' && !user && (
        <p className="predict__auth-prompt">
          <Link to="/login" state={{ from: location.pathname }}>
            Login
          </Link>{' '}
          or{' '}
          <Link to="/signup" state={{ from: location.pathname }}>
            Sign up
          </Link>{' '}
          to predict the runs in the next over.
        </p>
      )}

      {windowState.status === 'ready' && user && !windowState.open && (
        <p className="predict__muted">
          No open overs available for prediction right now.
        </p>
      )}

      {windowState.status === 'ready' && user && windowState.open && (
        <form className="predict__form" onSubmit={handleSubmit}>
          <p className="predict__prompt">
            Predict the runs in over {windowState.open.nextOver} (innings{' '}
            {windowState.open.innings})
          </p>

          <div
            className="predict__buckets"
            role="group"
            aria-label="Run range bucket"
          >
            {PREDICTION_BUCKETS.map((bucket) => {
              const pressed = selectedBucket === bucket;
              return (
                <button
                  key={bucket}
                  type="button"
                  className={`predict__bucket-btn ${
                    pressed ? 'is-selected' : ''
                  }`}
                  aria-pressed={pressed}
                  onClick={() => setSelectedBucket(bucket)}
                >
                  {bucket}
                </button>
              );
            })}
          </div>

          {submitError && (
            <p className="predict__error" role="alert">
              {submitError}
            </p>
          )}

          {lockedMessage && (
            <p className="predict__success" role="status">
              {lockedMessage}
            </p>
          )}

          <button
            type="submit"
            className="predict__submit"
            disabled={submitting}
          >
            {submitting ? 'Submitting...' : 'Submit prediction'}
          </button>
        </form>
      )}

      <div className="predict__rules">
        <p>
          Predictions lock when the over starts. 10 points for the right
          bucket, 3 for the next one.
        </p>
        <p>For fun and skill only.</p>
      </div>

      {user && (
        <div className="predict__mine">
          <h3 className="predict__mine-heading">My predictions</h3>

          {myState.status === 'loading' && (
            <p className="predict__muted">Loading your predictions...</p>
          )}

          {myState.status === 'error' && (
            <p className="predict__error" role="alert">
              {myState.error}
            </p>
          )}

          {myState.status === 'ready' && myState.predictions.length === 0 && (
            <p className="predict__muted">
              You have not made any predictions for this match yet.
            </p>
          )}

          {myState.predictions.length > 0 && (
            <ul className="predict__mine-list">
              {myState.predictions.map((item) => (
                <li
                  key={`${item.innings}-${item.over}`}
                  className="predict__mine-item"
                >
                  <span>
                    Inn {item.innings}, Over {item.over}:{' '}
                    <strong>{item.bucket}</strong>
                  </span>
                  <span className="predict__mine-result">
                    {item.actualBucket
                      ? `Actual ${item.actualBucket}`
                      : 'Pending'}
                    {' · '}
                    {item.points !== null ? `${item.points} pts` : 'Pending'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export default PredictionPanel;
