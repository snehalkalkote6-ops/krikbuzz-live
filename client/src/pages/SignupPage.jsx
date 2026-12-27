import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
import BackdropArt from '../components/BackdropArt.jsx';
import './SignupPage.css';

function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/match/demo';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Krikbuzz Live - Sign up';
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await signup({ email, password, name });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err?.status === 429) {
        const wait = err.retryAfterSeconds || 60;
        setError(
          `Too many attempts. Please wait ${wait} seconds and try again.`
        );
      } else if (Array.isArray(err?.details) && err.details.length > 0) {
        setError(err.details.map((d) => d.message).join('. '));
      } else {
        setError(err?.message || 'Unable to create account right now.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-page" aria-labelledby="signup-heading">
      <div className="auth-split">
        <div className="auth-art-panel">
          <BackdropArt />
          <div className="auth-art-panel__copy">
            <p className="auth-art-panel__eyebrow">Powered by MatchPulse</p>
            <h2 className="auth-art-panel__title">
              Play the One-Over Insight Challenge for fun and skill.
            </h2>
            <p className="auth-art-panel__text">
              Make skill-based predictions, earn Insight Points, and test your
              cricket intuition in real time.
            </p>
          </div>
        </div>

        <div className="auth-card">
          <h1 id="signup-heading" className="auth-card__title">
            Sign up
          </h1>
          <p className="auth-card__subtitle">
            Create a free fan account to predict overs and join chat.
          </p>

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="auth-form__field">
              <label className="auth-form__label" htmlFor="signup-name">
                Display name
              </label>
              <input
                id="signup-name"
                className="auth-form__input"
                type="text"
                autoComplete="name"
                required
                maxLength={50}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="auth-form__field">
              <label className="auth-form__label" htmlFor="signup-email">
                Email
              </label>
              <input
                id="signup-email"
                className="auth-form__input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="auth-form__field">
              <label className="auth-form__label" htmlFor="signup-password">
                Password
              </label>
              <div className="auth-password-wrap">
                <input
                  id="signup-password"
                  className="auth-form__input auth-password-wrap__input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={72}
                  aria-describedby="signup-password-hint"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? (
                    <EyeOff size={18} aria-hidden="true" />
                  ) : (
                    <Eye size={18} aria-hidden="true" />
                  )}
                </button>
              </div>
              <p id="signup-password-hint" className="auth-form__hint">
                At least 8 characters
              </p>
            </div>

            {error && (
              <p className="auth-form__error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="auth-form__submit"
              disabled={submitting}
            >
              {submitting ? 'Creating account...' : 'Sign up'}
            </button>
          </form>

          <p className="auth-card__footer">
            Already have an account?{' '}
            <Link to="/login" state={location.state}>
              Login
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

export default SignupPage;
