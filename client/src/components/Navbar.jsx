import { Activity } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
import ThemeToggle from './ThemeToggle.jsx';
import './Navbar.css';

function Navbar() {
  const { user, status, logout } = useAuth();

  return (
    <header className="site-header">
      <nav className="navbar" aria-label="Main">
        <div className="navbar__left">
          <Link className="navbar__brand" to="/">
            <span className="navbar__icon" aria-hidden="true">
              <Activity size={18} />
            </span>
            <span>Krikbuzz Live</span>
          </Link>

          <ul className="navbar__links">
            <li>
              <Link className="navbar__link" to="/match/demo">
                Match Centre
              </Link>
            </li>
            <li>
              <a className="navbar__link" href="/#how-it-works">
                How it works
              </a>
            </li>
          </ul>
        </div>

        <div className="navbar__auth">
          <ThemeToggle />
          {status === 'authenticated' && user ? (
            <>
              <span className="navbar__user">{user.name}</span>
              <button
                type="button"
                className="navbar__btn navbar__btn--ghost"
                onClick={logout}
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link className="navbar__btn navbar__btn--ghost" to="/login">
                Login
              </Link>
              <Link className="navbar__btn navbar__btn--primary" to="/signup">
                Sign up
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}

export default Navbar;
