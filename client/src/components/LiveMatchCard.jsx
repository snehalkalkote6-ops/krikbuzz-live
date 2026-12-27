import { useMemo } from 'react';
import { matchStatusText } from '../lib/scorecard.js';
import ConnectionBadge from '../match/ConnectionBadge.jsx';
import { useMatchStream } from '../match/useMatchStream.js';
import MatchCard from './MatchCard.jsx';

function LiveMatchCard({ initialMatch }) {
  const { match, balls, connection } = useMatchStream(initialMatch.id);
  const activeMatch = match || initialMatch;

  const statusText = useMemo(
    () => matchStatusText(activeMatch, balls),
    [activeMatch, balls]
  );

  return (
    <MatchCard
      match={activeMatch}
      statusText={activeMatch.score ? statusText : ''}
      connectionBadge={<ConnectionBadge connection={connection} />}
    />
  );
}

export default LiveMatchCard;
