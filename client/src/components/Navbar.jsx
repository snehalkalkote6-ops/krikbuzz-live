import { Activity } from 'lucide-react';
import { Link } from 'react-router-dom';
import './Navbar.css';

function Navbar() {
  return (
    <header className="site-header">
      <nav className="navbar" aria-label="Main">
        <Link className="navbar__brand" to="/">
          <span className="navbar__icon" aria-hidden="true">
            <Activity size={18} />
          </span>
          <span>Krikbuzz Live</span>
        </Link>

        <ul className="navbar__links">
          <li>
            <a className="navbar__link" href="/#matchpulse">
              MatchPulse
            </a>
          </li>
          <li>
            <a className="navbar__link" href="/#how-it-works">
              How it works
            </a>
          </li>
        </ul>
      </nav>
    </header>
  );
}

export default Navbar;
