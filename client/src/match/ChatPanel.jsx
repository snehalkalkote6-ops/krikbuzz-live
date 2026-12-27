import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
import { getChatMessages, postChatMessage } from '../lib/api.js';
import EmojiPicker from './EmojiPicker.jsx';
import './ChatPanel.css';

const QUICK_REACTIONS = [
  { emoji: '🔥', label: 'Fire reaction' },
  { emoji: '👏', label: 'Clap reaction' },
  { emoji: '😮', label: 'Surprised reaction' },
  { emoji: '😂', label: 'Laugh reaction' },
  { emoji: '🏏', label: 'Cricket reaction' },
];

function formatMessageTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function ChatPanel({ matchId, streamChat }) {
  const { user, token } = useAuth();
  const location = useLocation();

  const [historyState, setHistoryState] = useState({
    status: 'loading',
    messages: [],
    error: '',
  });
  const [reloadKey, setReloadKey] = useState(0);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const logRef = useRef(null);
  const inputRef = useRef(null);
  const nearBottomRef = useRef(true);

  useEffect(() => {
    const controller = new AbortController();

    getChatMessages(matchId, { limit: 50, signal: controller.signal })
      .then((data) => {
        setHistoryState({
          status: 'ready',
          messages: Array.isArray(data?.messages) ? data.messages : [],
          error: '',
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') {
          return;
        }
        setHistoryState({
          status: 'error',
          messages: [],
          error: err?.message || 'Unable to load chat messages.',
        });
      });

    return () => controller.abort();
  }, [matchId, reloadKey]);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return undefined;
    }
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const messages = useMemo(() => {
    const byId = new Map();
    for (const msg of historyState.messages) {
      byId.set(msg.id, msg);
    }
    if (Array.isArray(streamChat)) {
      for (const msg of streamChat) {
        byId.set(msg.id, msg);
      }
    }
    return [...byId.values()];
  }, [historyState.messages, streamChat]);

  const handleLogScroll = useCallback(() => {
    const el = logRef.current;
    if (!el) {
      return;
    }
    nearBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }, []);

  useEffect(() => {
    const el = logRef.current;
    if (el && nearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  function insertEmoji(emoji) {
    const input = inputRef.current;
    const start = input?.selectionStart ?? text.length;
    const end = input?.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    if (next.length > 280) {
      input?.focus();
      return;
    }

    setText(next);
    const caret = start + emoji.length;
    window.requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(caret, caret);
      }
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!token || sending || cooldownSeconds > 0) {
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) {
      setFormError('Please enter a message.');
      return;
    }

    setFormError('');
    setSending(true);

    try {
      const data = await postChatMessage(matchId, { text: trimmed }, { token });
      setText('');
      if (data?.message) {
        setHistoryState((prev) => {
          if (prev.messages.some((m) => m.id === data.message.id)) {
            return prev;
          }
          return {
            ...prev,
            status: 'ready',
            messages: [...prev.messages, data.message],
          };
        });
      }
    } catch (err) {
      if (err?.status === 429) {
        const wait = err.retryAfterSeconds || 10;
        setCooldownSeconds(wait);
        setFormError(`Slow down - try again in ${wait} seconds`);
      } else if (err?.status === 422) {
        setFormError('Message blocked by moderation. Please keep chat friendly.');
      } else {
        setFormError(err?.message || 'Unable to send message.');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="chat" aria-labelledby="chat-heading">
      <h2 id="chat-heading" className="chat__heading">
        Fan Chat
      </h2>

      {historyState.status === 'loading' && messages.length === 0 && (
        <p className="chat__muted">Loading chat...</p>
      )}

      {historyState.status === 'error' && messages.length === 0 && (
        <div className="chat__error-box">
          <p className="chat__error" role="alert">
            {historyState.error}
          </p>
          <button
            type="button"
            className="chat__retry"
            onClick={() => {
              setHistoryState({ status: 'loading', messages: [], error: '' });
              setReloadKey((k) => k + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}

      <div
        ref={logRef}
        className="chat__log"
        role="log"
        aria-live="polite"
        aria-label="Match chat messages"
        onScroll={handleLogScroll}
      >
        {historyState.status === 'ready' && messages.length === 0 && (
          <p className="chat__muted">No messages yet. Say hello!</p>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className="chat__message">
            <div className="chat__message-top">
              <span className="chat__author">
                {msg.user?.name || 'Fan'}
              </span>
              <time className="chat__time" dateTime={msg.createdAt}>
                {formatMessageTime(msg.createdAt)}
              </time>
            </div>
            <p className="chat__text">{msg.text}</p>
          </div>
        ))}
      </div>

      {!user ? (
        <p className="chat__auth-prompt">
          <Link to="/login" state={{ from: location.pathname }}>
            Login
          </Link>{' '}
          to join the fan chat.
        </p>
      ) : (
        <form className="chat__form" onSubmit={handleSubmit}>
          <div className="chat__label-row">
            <label className="chat__label" htmlFor="chat-message-input">
              Send a message
            </label>
            <span className="chat__counter">{text.length}/280</span>
          </div>

          <input
            ref={inputRef}
            id="chat-message-input"
            className="chat__input"
            type="text"
            maxLength={280}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Share your thoughts on the match..."
          />

          <div className="chat__tools">
            <EmojiPicker
              onSelect={insertEmoji}
              disabled={sending || cooldownSeconds > 0}
            />
            <div className="chat__reactions" role="group" aria-label="Quick reactions">
              {QUICK_REACTIONS.map((item) => (
                <button
                  key={item.emoji}
                  type="button"
                  className="chat__react-btn"
                  aria-label={item.label}
                  disabled={sending || cooldownSeconds > 0}
                  onClick={() => insertEmoji(item.emoji)}
                >
                  {item.emoji}
                </button>
              ))}
            </div>
          </div>

          {(formError || cooldownSeconds > 0) && (
            <p className="chat__error" role="alert">
              {cooldownSeconds > 0
                ? `Slow down - try again in ${cooldownSeconds} seconds`
                : formError}
            </p>
          )}

          <button
            type="submit"
            className="chat__send"
            disabled={sending || cooldownSeconds > 0}
          >
            {sending ? 'Sending...' : 'Send'}
          </button>
        </form>
      )}
    </section>
  );
}

export default ChatPanel;
