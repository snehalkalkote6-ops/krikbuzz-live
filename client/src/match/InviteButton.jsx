import { useRef, useState } from 'react';
import { Check, Copy, Share2, X } from 'lucide-react';
import { buildInviteLinks } from '../lib/invite.js';
import './InviteButton.css';

function fallbackCopyText(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(area);
  return ok;
}

function InviteButton({ matchId, title }) {
  const dialogRef = useRef(null);
  const pressedOutsideRef = useRef(false);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const origin =
    typeof window !== 'undefined' ? window.location.origin : '';
  const links = buildInviteLinks({ origin, matchId, title });
  const canWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  function openDialog() {
    setCopied(false);
    setStatusMessage('');
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  function isPointerOutside(event, dialog) {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  }

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(links.url);
      } else {
        fallbackCopyText(links.url);
      }
      setCopied(true);
      setStatusMessage('Link copied');
    } catch {
      try {
        fallbackCopyText(links.url);
        setCopied(true);
        setStatusMessage('Link copied');
      } catch {
        setStatusMessage('Could not copy automatically. Please copy the link above.');
      }
    }
  }

  async function handleShare() {
    if (!canWebShare) {
      return;
    }
    try {
      await navigator.share({
        title: title || 'Krikbuzz Live',
        text: `Watch ${title || 'this match'} live on Krikbuzz Live`,
        url: links.url,
      });
    } catch {
      // User cancelled share sheet
    }
  }

  return (
    <>
      <button
        type="button"
        className="invite-btn"
        onClick={openDialog}
      >
        <Share2 size={16} aria-hidden="true" />
        <span>Invite friends</span>
      </button>

      <dialog
        ref={dialogRef}
        className="invite-dialog"
        aria-labelledby="invite-dialog-title"
        onPointerDown={(e) => {
          pressedOutsideRef.current = isPointerOutside(e, e.currentTarget);
        }}
        onPointerUp={(e) => {
          if (
            pressedOutsideRef.current &&
            isPointerOutside(e, e.currentTarget)
          ) {
            closeDialog();
          }
        }}
      >
        <div className="invite-dialog__content">
          <div className="invite-dialog__top">
            <h2 id="invite-dialog-title" className="invite-dialog__title">
              Watch together
            </h2>
            <button
              type="button"
              className="invite-dialog__close"
              aria-label="Close invite dialog"
              onClick={closeDialog}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <p className="invite-dialog__desc">
            Send this link to friends. Everyone who opens it sees the same live
            score and joins the same live chat.
          </p>

          <p className="invite-dialog__url">{links.url}</p>

          <div className="invite-dialog__actions">
            {canWebShare && (
              <button
                type="button"
                className="invite-dialog__btn invite-dialog__btn--primary"
                onClick={handleShare}
              >
                <Share2 size={16} aria-hidden="true" />
                <span>Share</span>
              </button>
            )}

            <button
              type="button"
              className="invite-dialog__btn invite-dialog__btn--primary"
              onClick={handleCopy}
              autoFocus={!canWebShare}
            >
              {copied ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
              <span>{copied ? 'Copied' : 'Copy link'}</span>
            </button>

            <a
              className="invite-dialog__btn"
              href={links.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
            >
              WhatsApp
            </a>
            <a
              className="invite-dialog__btn"
              href={links.telegram}
              target="_blank"
              rel="noopener noreferrer"
            >
              Telegram
            </a>
            <a
              className="invite-dialog__btn"
              href={links.email}
              target="_blank"
              rel="noopener noreferrer"
            >
              Email
            </a>
          </div>

          <p className="invite-dialog__status" aria-live="polite">
            {statusMessage}
          </p>

          <p className="invite-dialog__note">
            Private rooms and voice calls are planned. For voice, start a
            WhatsApp or Meet call with your friends and keep this page open.
          </p>
        </div>
      </dialog>
    </>
  );
}

export default InviteButton;
