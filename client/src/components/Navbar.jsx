import { Activity } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
import { getInitials, parseTabParam } from '../lib/uiHelpers.js';
import './Navbar.css';

const DESKTOP_LINKS = [
  { key: 'home', label: 'Home', to: '/' },
  { key: 'matches', label: 'Matches', to: '/matches' },
  { key: 'match', label: 'Match Centre', to: '/match/demo' },
  { key: 'predict', label: 'Predictions', to: '/match/demo?tab=predict' },
  { key: 'chat', label: 'Fan Zone', to: '/match/demo?tab=chat' },
  { key: 'ask', label: 'Ask AI', to: '/match/demo?tab=ask' },
];

function getActiveNavKey(pathname, rawTab) {
  if (pathname === '/') {
    return 'home';
  }
  if (pathname === '/matches') {
    return 'matches';
  }
  if (pathname.startsWith('/match/')) {
    const tab = parseTabParam(rawTab);
    if (tab === 'predict' || tab === 'chat' || tab === 'ask') {
      return tab;
    }
    return 'match';
  }
  return null;
}

function Navbar() {
  const { user, status, logout } = useAuth();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const activeKey = getActiveNavKey(pathname, searchParams.get('tab'));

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
            {DESKTOP_LINKS.map((item) => {
              const isActive = item.key === activeKey;
              return (
                <li key={item.key}>
                  <Link
                    className={`navbar__link ${isActive ? 'is-active' : ''}`}
                    to={item.to}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="navbar__auth">
          {status === 'authenticated' && user ? (
            <>
              <span className="navbar__user-pill">
                <span className="navbar__avatar" aria-hidden="true">
                  {getInitials(user.name)}
                </span>
                <span className="navbar__user">{user.name}</span>
              </span>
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
