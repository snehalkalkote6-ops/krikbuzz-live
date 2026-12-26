import { Loader2, Radio, RefreshCw, WifiOff } from 'lucide-react';
import './ConnectionBadge.css';

const STATUS_META = {
  live: { label: 'Live', Icon: Radio, tone: 'live' },
  connecting: { label: 'Connecting...', Icon: Loader2, tone: 'pending' },
  reconnecting: {
    label: 'Reconnecting...',
    Icon: RefreshCw,
    tone: 'pending',
  },
  offline: { label: 'Offline', Icon: WifiOff, tone: 'offline' },
};

function ConnectionBadge({ connection }) {
  const meta = STATUS_META[connection] || STATUS_META.offline;
  const StatusIcon = meta.Icon;

  return (
    <span
      className={`conn-badge conn-badge--${meta.tone}`}
      role="status"
      aria-live="polite"
    >
      <span className="conn-badge__dot" aria-hidden="true" />
      <StatusIcon size={14} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export default ConnectionBadge;
