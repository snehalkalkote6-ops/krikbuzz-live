import { Activity, Bot, Home, MessageSquare, Target } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { parseTabParam } from '../lib/uiHelpers.js';
import './BottomNav.css';

const ITEMS = [
  { key: 'home', label: 'Home', to: '/', Icon: Home },
  { key: 'match', label: 'Matches', to: '/match/demo', Icon: Activity },
  {
    key: 'predict',
    label: 'Predictions',
    to: '/match/demo?tab=predict',
    Icon: Target,
  },
  {
    key: 'chat',
    label: 'Fan Zone',
    to: '/match/demo?tab=chat',
    Icon: MessageSquare,
  },
  { key: 'ask', label: 'Ask AI', to: '/match/demo?tab=ask', Icon: Bot },
];

function getActiveKey(pathname, rawTab) {
  if (pathname === '/') {
    return 'home';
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

function BottomNav() {
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const activeKey = getActiveKey(pathname, searchParams.get('tab'));

  return (
    <nav className="bottom-nav" aria-label="Mobile navigation">
      <ul className="bottom-nav__list">
        {ITEMS.map((item) => {
          const isActive = item.key === activeKey;
          const IconComponent = item.Icon;
          return (
            <li key={item.key} className="bottom-nav__item">
              <Link
                to={item.to}
                className={`bottom-nav__link ${isActive ? 'is-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <IconComponent size={18} aria-hidden="true" />
                <span className="bottom-nav__label">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default BottomNav;
