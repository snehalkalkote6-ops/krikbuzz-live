import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
import {
  earnedCards,
  exactStreak,
  loadRevealed,
  saveRevealed,
} from '../lib/rewards.js';
import { formatAccuracyPercent } from './matchHelpers.js';
import ScratchCard from './ScratchCard.jsx';
import './RewardsPanel.css';

function RewardsPanel({
  predictionsState,
  onRetry,
  leaderboardRows,
}) {
  const { user } = useAuth();
  const location = useLocation();
  const userId = user?.id ?? null;

  const [revealedState, setRevealedState] = useState(() => ({
    userId,
    keys: loadRevealed(userId),
  }));
  const [announcement, setAnnouncement] = useState('');

  const revealedKeys =
    revealedState.userId === userId ? revealedState.keys : loadRevealed(userId);

  const cards = useMemo(
    () => earnedCards(predictionsState.predictions),
    [predictionsState.predictions]
  );

  const unscratched = useMemo(
    () => cards.filter((card) => !revealedKeys.has(card.key)),
    [cards, revealedKeys]
  );

  const revealedList = useMemo(
    () => cards.filter((card) => revealedKeys.has(card.key)),
    [cards, revealedKeys]
  );

  const streak = useMemo(
    () => exactStreak(predictionsState.predictions),
    [predictionsState.predictions]
  );

  const profileRow = useMemo(() => {
    if (!user || !Array.isArray(leaderboardRows)) {
      return null;
    }
    return leaderboardRows.find((row) => row.userId === user.id) ?? null;
  }, [user, leaderboardRows]);

  function handleReveal(card) {
    if (!userId) {
      return;
    }
    setRevealedState((prev) => {
      const base = prev.userId === userId ? prev.keys : loadRevealed(userId);
      if (base.has(card.key)) {
        return prev;
      }
      const next = new Set(base);
      next.add(card.key);
      saveRevealed(userId, next);
      return { userId, keys: next };
    });
    setAnnouncement(`Reward revealed: ${card.reward.title}`);
  }

  return (
    <section className="rewards" aria-labelledby="rewards-heading">
      <h2 id="rewards-heading" className="rewards__heading">
        Rewards
      </h2>

      <p className="rewards__rule">
        You earn one scratch card for every exact-bucket prediction (10 points).
      </p>

      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {!user ? (
        <p className="rewards__auth-prompt">
          <Link to="/login" state={{ from: location.pathname }}>
            Login
          </Link>{' '}
          or{' '}
          <Link to="/signup" state={{ from: location.pathname }}>
            Sign up
          </Link>{' '}
          to earn and reveal sample scratch cards.
        </p>
      ) : (
        <>
          <div className="rewards__profile" aria-label="Your Fan Profile">
            <h3 className="rewards__profile-title">Your Fan Profile</h3>
            <dl className="rewards__stats">
              <div className="rewards__stat">
                <dt>Points</dt>
                <dd>{profileRow?.points ?? 0}</dd>
              </div>
              <div className="rewards__stat">
                <dt>Accuracy</dt>
                <dd>{formatAccuracyPercent(profileRow?.accuracy ?? 0)}</dd>
              </div>
              <div className="rewards__stat">
                <dt>Cards earned</dt>
                <dd>{cards.length}</dd>
              </div>
              <div className="rewards__stat">
                <dt>Exact streak</dt>
                <dd>{streak}</dd>
              </div>
            </dl>
          </div>

          {predictionsState.status === 'loading' && cards.length === 0 && (
            <p className="rewards__muted">Loading your reward cards...</p>
          )}

          {predictionsState.status === 'error' && cards.length === 0 && (
            <div className="rewards__error-box">
              <p className="rewards__error" role="alert">
                {predictionsState.error}
              </p>
              <button
                type="button"
                className="rewards__retry"
                onClick={onRetry}
              >
                Retry
              </button>
            </div>
          )}

          {predictionsState.status === 'ready' && cards.length === 0 && (
            <p className="rewards__muted">
              No scratch cards earned yet. Predict the next over to earn your
              first sample card!
            </p>
          )}

          {unscratched.length > 0 && (
            <div className="rewards__group">
              <h3 className="rewards__subheading">
                Ready to scratch ({unscratched.length})
              </h3>
              <div className="rewards__list">
                {unscratched.map((card) => (
                  <ScratchCard
                    key={card.key}
                    card={card}
                    revealed={false}
                    onReveal={handleReveal}
                  />
                ))}
              </div>
            </div>
          )}

          {revealedList.length > 0 && (
            <div className="rewards__group">
              <h3 className="rewards__subheading">
                Revealed rewards ({revealedList.length})
              </h3>
              <div className="rewards__list">
                {revealedList.map((card) => (
                  <ScratchCard
                    key={card.key}
                    card={card}
                    revealed
                    onReveal={handleReveal}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <p className="rewards__footer">
        Sample rewards are saved in this browser only. No cash value, no
        sponsors.
      </p>
    </section>
  );
}

export default RewardsPanel;
