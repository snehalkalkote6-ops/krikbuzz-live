import './DemoBadge.css';

function DemoBadge({ label = 'Demo preview - not live data' }) {
  return <span className="demo-badge">{label}</span>;
}

export default DemoBadge;
