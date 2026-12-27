import './LivePill.css';

function LivePill() {
  return (
    <span className="live-pill">
      <span className="live-pill__dot" aria-hidden="true" />
      <span>LIVE</span>
    </span>
  );
}

export default LivePill;
