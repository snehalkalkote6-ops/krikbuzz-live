import { useEffect, useRef } from 'react';
import { Award, Sparkles, Sticker, Ticket } from 'lucide-react';
import './ScratchCard.css';

const KIND_LABELS = {
  badge: 'Badge',
  title: 'Title',
  sticker: 'Sticker',
  'sample-code': 'Sample code',
};

function RewardKindIcon({ kind }) {
  switch (kind) {
    case 'badge':
      return <Award size={14} aria-hidden="true" />;
    case 'sticker':
      return <Sticker size={14} aria-hidden="true" />;
    case 'sample-code':
      return <Ticket size={14} aria-hidden="true" />;
    default:
      return <Sparkles size={14} aria-hidden="true" />;
  }
}

function paintMetallicOverlay(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  const { width, height } = canvas;
  ctx.globalCompositeOperation = 'source-over';
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#9fb3c8');
  grad.addColorStop(0.5, '#d9e2ec');
  grad.addColorStop(1, '#829ab1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#102a43';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Scratch here', width / 2, height / 2);
}

function measureClearedShare(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return 0;
  }
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let cleared = 0;
  const totalPixels = data.length / 4;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 128) {
      cleared += 1;
    }
  }
  return totalPixels > 0 ? cleared / totalPixels : 0;
}

function ScratchCard({ card, revealed, onReveal }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const moveCountRef = useRef(0);

  useEffect(() => {
    if (revealed || !canvasRef.current) {
      return;
    }
    paintMetallicOverlay(canvasRef.current);
  }, [revealed, card.key]);

  function scratchAt(event) {
    const canvas = canvasRef.current;
    if (!canvas || revealed) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();

    moveCountRef.current += 1;
    if (moveCountRef.current % 10 === 0) {
      if (measureClearedShare(canvas) >= 0.55) {
        drawingRef.current = false;
        onReveal(card);
      }
    }
  }

  function handlePointerDown(event) {
    if (revealed) {
      return;
    }
    drawingRef.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    scratchAt(event);
  }

  function handlePointerMove(event) {
    if (!drawingRef.current || revealed) {
      return;
    }
    scratchAt(event);
  }

  function handlePointerUp() {
    drawingRef.current = false;
  }

  const { reward } = card;

  return (
    <article
      className={`scratch-card ${revealed ? 'scratch-card--revealed' : ''}`}
      aria-label={`Innings ${card.innings} over ${card.over} reward card`}
    >
      <div className="scratch-card__meta">
        <span className="scratch-card__over">
          Innings {card.innings} &middot; Over {card.over}
        </span>
        <span className="scratch-card__kind">
          <RewardKindIcon kind={reward.kind} />
          <span>{KIND_LABELS[reward.kind] || 'Reward'}</span>
        </span>
      </div>

      <div className="scratch-card__stage">
        <div
          className="scratch-card__reward"
          aria-hidden={!revealed}
        >
          <p className="scratch-card__title">{reward.title}</p>
          <p className="scratch-card__desc">{reward.description}</p>
          {reward.code && (
            <p className="scratch-card__code">{reward.code}</p>
          )}
        </div>

        {!revealed && (
          <canvas
            ref={canvasRef}
            width={320}
            height={130}
            className="scratch-card__canvas"
            aria-label={`Scratch overlay for innings ${card.innings} over ${card.over}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
        )}
      </div>

      <div className="scratch-card__footer">
        <p className="scratch-card__disclaimer">
          Sample reward - no cash value, no sponsors.
        </p>

        {!revealed && (
          <button
            type="button"
            className="scratch-card__reveal-btn"
            onClick={() => onReveal(card)}
          >
            Reveal reward
          </button>
        )}
      </div>
    </article>
  );
}

export default ScratchCard;
