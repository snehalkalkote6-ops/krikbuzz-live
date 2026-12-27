import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import DemoBadge from './DemoBadge.jsx';
import LivePill from './LivePill.jsx';
import TeamLogo from './TeamLogo.jsx';
import './MatchCard.css';

function MatchCard({ match, statusText = '', connectionBadge = null }) {
  const isLive = match.status === 'LIVE';

  return (
    <article className="match-card">
      <div className="match-card__top">
        <div className="match-card__badges">
          {isLive ? (
            <LivePill />
          ) : (
            <span className="match-card__status">{match.status}</span>
          )}
          {match.isSimulated && <DemoBadge label="Simulated demo match" />}
          {connectionBadge}
        </div>
        <h3 className="match-card__title">{match.title}</h3>
      </div>

      <div className="match-card__teams">
        <div className="match-card__team">
          <TeamLogo name={match.teamA} size="sm" />
          <span className="match-card__team-name">{match.teamA}</span>
        </div>
        <span className="match-card__vs" aria-hidden="true">
          vs
        </span>
        <div className="match-card__team">
          <TeamLogo name={match.teamB} size="sm" />
          <span className="match-card__team-name">{match.teamB}</span>
        </div>
      </div>

      {statusText && <p className="match-card__live-status">{statusText}</p>}

      <div className="match-card__bottom">
        <p className="match-card__score">
          {match.score ? (
            <>
              <strong>
                {match.innings?.battingTeam || match.teamA}{' '}
                {match.score.runs}/{match.score.wickets}
              </strong>{' '}
              <span className="match-card__meta">
                ({match.score.overs} ov &middot; RR {match.score.runRate})
              </span>
            </>
          ) : (
            <span className="match-card__meta">No balls bowled yet</span>
          )}
        </p>

        <Link className="match-card__cta" to={`/match/${match.id}`}>
          <span>View Match</span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

export default MatchCard;
