import './BackdropArt.css';

function BackdropArt({ className = '' }) {
  return (
    <div className={`backdrop-art ${className}`.trim()} aria-hidden="true">
      <svg
        className="backdrop-art__svg"
        viewBox="0 0 800 360"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Night sky stars */}
        <circle cx="90" cy="48" r="1.5" fill="var(--color-text)" fillOpacity="0.45" />
        <circle cx="190" cy="28" r="1.2" fill="var(--color-text)" fillOpacity="0.35" />
        <circle cx="310" cy="54" r="1.5" fill="var(--color-highlight)" fillOpacity="0.45" />
        <circle cx="470" cy="36" r="1.3" fill="var(--color-text)" fillOpacity="0.4" />
        <circle cx="620" cy="60" r="1.6" fill="var(--color-primary)" fillOpacity="0.45" />
        <circle cx="710" cy="34" r="1.2" fill="var(--color-text)" fillOpacity="0.35" />

        {/* Left & right stadium floodlight towers */}
        <g stroke="var(--color-muted)" strokeOpacity="0.32" strokeWidth="2">
          <line x1="120" y1="88" x2="120" y2="210" />
          <line x1="680" y1="88" x2="680" y2="210" />
        </g>
        <rect
          x="96"
          y="70"
          width="48"
          height="18"
          rx="4"
          fill="var(--color-surface-2)"
          stroke="var(--color-primary)"
          strokeOpacity="0.45"
        />
        <rect
          x="656"
          y="70"
          width="48"
          height="18"
          rx="4"
          fill="var(--color-surface-2)"
          stroke="var(--color-primary)"
          strokeOpacity="0.45"
        />
        <circle cx="108" cy="79" r="3" fill="var(--color-highlight)" fillOpacity="0.7" />
        <circle cx="120" cy="79" r="3" fill="var(--color-highlight)" fillOpacity="0.7" />
        <circle cx="132" cy="79" r="3" fill="var(--color-highlight)" fillOpacity="0.7" />
        <circle cx="668" cy="79" r="3" fill="var(--color-highlight)" fillOpacity="0.7" />
        <circle cx="680" cy="79" r="3" fill="var(--color-highlight)" fillOpacity="0.7" />
        <circle cx="692" cy="79" r="3" fill="var(--color-highlight)" fillOpacity="0.7" />

        {/* Light beams */}
        <polygon
          points="100,88 140,88 330,270 80,270"
          fill="var(--color-primary)"
          fillOpacity="0.06"
        />
        <polygon
          points="660,88 700,88 720,270 470,270"
          fill="var(--color-primary)"
          fillOpacity="0.06"
        />

        {/* Curved stadium stands */}
        <path
          d="M-20 265 Q400 155 820 265 L820 360 L-20 360 Z"
          fill="var(--color-surface-2)"
          fillOpacity="0.55"
        />
        <path
          d="M-20 285 Q400 190 820 285"
          stroke="var(--color-primary)"
          strokeOpacity="0.28"
          strokeWidth="2"
        />
        <path
          d="M40 310 Q400 225 760 310"
          stroke="var(--color-highlight)"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />

        {/* Outfield & pitch strip */}
        <ellipse
          cx="400"
          cy="345"
          rx="360"
          ry="72"
          fill="var(--color-primary)"
          fillOpacity="0.12"
          stroke="var(--color-primary)"
          strokeOpacity="0.3"
        />
        <rect
          x="374"
          y="286"
          width="52"
          height="74"
          rx="4"
          fill="var(--color-surface)"
          stroke="var(--color-highlight)"
          strokeOpacity="0.35"
        />
        <line
          x1="382"
          y1="298"
          x2="418"
          y2="298"
          stroke="var(--color-text)"
          strokeOpacity="0.4"
          strokeWidth="1.5"
        />
        <line
          x1="382"
          y1="348"
          x2="418"
          y2="348"
          stroke="var(--color-text)"
          strokeOpacity="0.4"
          strokeWidth="1.5"
        />
      </svg>
      <div className="backdrop-art__scrim" />
    </div>
  );
}

export default BackdropArt;
