import { useState } from 'react';
import { useAuth } from '../auth/useAuth.js';
import { simulateBalls } from '../lib/api.js';
import './AdminPanel.css';

function AdminPanel({ matchId }) {
  const { user, token } = useAuth();
  const [count, setCount] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [resultMessage, setResultMessage] = useState('');
  const [error, setError] = useState('');

  if (user?.role !== 'ADMIN') {
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setResultMessage('');
    setSubmitting(true);

    try {
      const parsed = Number(count);
      const res = await simulateBalls(matchId, { balls: parsed }, { token });
      setResultMessage(
        `Simulated ${res.generated} balls (#${res.firstSeq} to #${res.lastSeq}).`
      );
    } catch (err) {
      setError(err?.message || 'Simulation failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="admin-panel" aria-labelledby="admin-heading">
      <h2 id="admin-heading" className="admin-panel__heading">
        Admin Simulator
      </h2>

      <form className="admin-panel__form" onSubmit={handleSubmit}>
        <label className="admin-panel__label" htmlFor="admin-balls-input">
          Balls to simulate (1-120)
        </label>
        <div className="admin-panel__row">
          <input
            id="admin-balls-input"
            className="admin-panel__input"
            type="number"
            min={1}
            max={120}
            required
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
          <button
            type="submit"
            className="admin-panel__btn"
            disabled={submitting}
          >
            {submitting ? 'Simulating...' : 'Simulate balls'}
          </button>
        </div>
      </form>

      {error && (
        <p className="admin-panel__error" role="alert">
          {error}
        </p>
      )}

      {resultMessage && (
        <p className="admin-panel__result" role="status">
          {resultMessage}
        </p>
      )}
    </section>
  );
}

export default AdminPanel;
