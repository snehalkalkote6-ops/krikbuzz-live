import { getInitials, getTeamTone } from '../lib/uiHelpers.js';
import './TeamLogo.css';

function TeamLogo({ name, size = 'md', decorative = true }) {
  const initials = getInitials(name);
  const tone = getTeamTone(name);

  return (
    <span
      className={`team-logo team-logo--${size} team-logo--${tone}`}
      aria-hidden={decorative ? 'true' : undefined}
      aria-label={!decorative ? name : undefined}
    >
      {initials}
    </span>
  );
}

export default TeamLogo;
