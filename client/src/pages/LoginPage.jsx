import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
import BackdropArt from '../components/BackdropArt.jsx';
import './LoginPage.css';

function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/match/demo';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Krikbuzz Live - Login';
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await login({ email, password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err?.status === 429) {
        const wait = err.retryAfterSeconds || 60;
        setError(
          `Too many failed login attempts. Please wait ${wait} seconds and try again.`
        );
      } else {
        setError(err?.message || 'Unable to log in right now.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-page" aria-labelledby="login-heading">
      <div className="auth-split">
        <div className="auth-art-panel">
          <BackdropArt />
          <div className="auth-art-panel__copy">
            <p className="auth-art-panel__eyebrow">Krikbuzz Live</p>
            <h2 className="auth-art-panel__title">
              Catch every ball, call the next over, and join the stadium chat.
            </h2>
            <p className="auth-art-panel__text">
              Sign in with your fan account to unlock over predictions, fan
              chat, and sample scratch rewards.
            </p>
          </div>
        </div>

        <div className="auth-card">
          <h1 id="login-heading" className="auth-card__title">
            Login
          </h1>
          <p className="auth-card__subtitle">
            Sign in to make over predictions and join match chat.
          </p>

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="auth-form__field">
              <label className="auth-form__label" htmlFor="login-email">
                Email
              </label>
              <input
                id="login-email"
                className="auth-form__input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="auth-form__field">
              <label className="auth-form__label" htmlFor="login-password">
                Password
              </label>
              <div className="auth-password-wrap">
                <input
                  id="login-password"
                  className="auth-form__input auth-password-wrap__input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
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
              {submitting ? 'Logging in...' : 'Login'}
            </button>
          </form>

          <p className="auth-card__footer">
            Need an account?{' '}
            <Link to="/signup" state={location.state}>
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

export default LoginPage;
