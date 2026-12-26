import { useEffect, useRef, useState } from 'react';
import { buildAnnouncement } from './matchHelpers.js';
import './Announcer.css';

const ANNOUNCE_COOLDOWN_MS = 2000;

function Announcer({ balls }) {
  const [message, setMessage] = useState('');
  const lastSeenSeqRef = useRef(null);
  const lastAnnouncedAtRef = useRef(0);

  useEffect(() => {
    if (!Array.isArray(balls) || balls.length === 0) {
      return;
    }

    const latest = balls[balls.length - 1];

    // On initial mount/replay, baseline to current latest without reading history aloud
    if (lastSeenSeqRef.current === null) {
      lastSeenSeqRef.current = latest.seq;
      return;
    }

    if (latest.seq <= lastSeenSeqRef.current) {
      return;
    }

    lastSeenSeqRef.current = latest.seq;

    const text = buildAnnouncement(latest, balls);
    if (!text) {
      return;
    }

    const now = Date.now();
    if (now - lastAnnouncedAtRef.current < ANNOUNCE_COOLDOWN_MS) {
      return;
    }

    lastAnnouncedAtRef.current = now;
    const timer = setTimeout(() => {
      setMessage(text);
    }, 0);
    return () => clearTimeout(timer);
  }, [balls]);

  return (
    <div
      className="sr-announcer"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {message}
    </div>
  );
}

export default Announcer;
