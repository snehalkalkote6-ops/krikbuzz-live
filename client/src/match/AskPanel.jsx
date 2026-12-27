import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Mic, MicOff } from 'lucide-react';
import { useAuth } from '../auth/useAuth.js';
import { askMatch } from '../lib/api.js';
import './AskPanel.css';

const SUGGESTIONS = [
  'What is the current score?',
  'Show the latest ball update.',
  'What is the current run rate?',
  'Summarize the stored match information.',
  'Who is the top scorer?',
];

const SOURCE_LABELS = {
  rules: 'From match data',
  ai: 'AI, checked against match data',
  refusal: 'Not enough data',
};

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function stopSpeechSynthesis() {
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

function AskPanel({ matchId }) {
  const { token } = useAuth();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState([]);

  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [readAloud, setReadAloud] = useState(false);

  const recognitionRef = useRef(null);
  const abortRef = useRef(null);
  const readAloudRef = useRef(false);
  const threadRef = useRef(null);
  const nextIdRef = useRef(1);

  const speechSupported = Boolean(getSpeechRecognitionCtor());

  useEffect(() => {
    readAloudRef.current = readAloud;
    if (!readAloud) {
      stopSpeechSynthesis();
    }
  }, [readAloud]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      recognitionRef.current?.abort();
      stopSpeechSynthesis();
    };
  }, []);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages.length, loading]);

  const submitQuestion = useCallback(
    async (rawQuestion) => {
      const trimmed = String(rawQuestion || '').trim();
      if (trimmed.length < 3) {
        setError('Please enter at least 3 characters.');
        return;
      }

      stopSpeechSynthesis();
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const userMsgId = `u-${nextIdRef.current}`;
      nextIdRef.current += 1;

      setError('');
      setQuestion('');
      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', text: trimmed },
      ]);
      setLoading(true);

      try {
        const data = await askMatch(
          matchId,
          { question: trimmed },
          { token, signal: controller.signal }
        );

        const botMsgId = `a-${nextIdRef.current}`;
        nextIdRef.current += 1;

        setMessages((prev) => [
          ...prev,
          {
            id: botMsgId,
            role: 'assistant',
            text: data?.answer || 'No answer available.',
            source: data?.source || 'rules',
          },
        ]);

        if (
          readAloudRef.current &&
          data?.answer &&
          typeof window !== 'undefined' &&
          window.speechSynthesis &&
          typeof window.SpeechSynthesisUtterance === 'function'
        ) {
          const utterance = new window.SpeechSynthesisUtterance(data.answer);
          utterance.lang = 'en-IN';
          window.speechSynthesis.speak(utterance);
        }
      } catch (err) {
        if (err?.name === 'AbortError') {
          return;
        }
        if (err?.status === 429) {
          const wait = err.retryAfterSeconds || 30;
          setError(`Slow down - try again in ${wait} seconds`);
        } else {
          setError(err?.message || 'Unable to answer right now.');
        }
      } finally {
        setLoading(false);
      }
    },
    [matchId, token]
  );

  function handleFormSubmit(event) {
    event.preventDefault();
    submitQuestion(question);
  }

  function handleSuggestionClick(suggestion) {
    submitQuestion(suggestion);
  }

  function handleToggleMic() {
    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    setVoiceError('');
    const recognition = new SpeechCtor();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
      setListening(false);
      if (transcript) {
        submitQuestion(transcript);
      }
    };

    recognition.onerror = (event) => {
      setListening(false);
      const code = event?.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setVoiceError('Microphone permission was denied.');
      } else if (code === 'no-speech') {
        setVoiceError('No speech was detected. Please try again.');
      } else if (code === 'network') {
        setVoiceError('Network error during voice recognition.');
      } else {
        setVoiceError('Voice recognition failed. Please try again.');
      }
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
      setVoiceError('Could not start voice recognition.');
    }
  }

  return (
    <section className="ask" aria-labelledby="ask-heading">
      <div className="ask__header">
        <h2 id="ask-heading" className="ask__heading">
          Ask AI
        </h2>
        <p className="ask__disclaimer">
          Answers come from this match&apos;s stored data. I can&apos;t predict
          results.
        </p>
      </div>

      <div
        ref={threadRef}
        className="ask__thread"
        aria-label="Ask conversation history"
      >
        {messages.length === 0 && !loading && (
          <p className="ask__muted">
            Pick a suggested question below or ask your own about the stored
            match stats.
          </p>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`ask__msg ask__msg--${msg.role}`}
          >
            {msg.role === 'assistant' && (
              <span className="ask__avatar" aria-hidden="true">
                <Bot size={16} />
              </span>
            )}
            <div className="ask__bubble-wrap">
              <div className={`ask__bubble ask__bubble--${msg.role}`}>
                <p className="ask__answer">{msg.text}</p>
              </div>
              {msg.role === 'assistant' && msg.source && (
                <span className="ask__source">
                  {SOURCE_LABELS[msg.source] || 'Match answer'}
                </span>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="ask__msg ask__msg--assistant" role="status">
            <span className="ask__avatar" aria-hidden="true">
              <Bot size={16} />
            </span>
            <div className="ask__bubble ask__bubble--assistant">
              <p className="ask__thinking">Thinking...</p>
            </div>
          </div>
        )}
      </div>

      <div className="ask__suggestions" aria-label="Suggested questions">
        {SUGGESTIONS.map((item) => (
          <button
            key={item}
            type="button"
            className="ask__chip"
            onClick={() => handleSuggestionClick(item)}
            disabled={loading}
          >
            {item}
          </button>
        ))}
      </div>

      <form className="ask__form" onSubmit={handleFormSubmit}>
        <label className="ask__label" htmlFor="ask-question-input">
          Ask about this match
        </label>

        <div className="ask__input-row">
          <input
            id="ask-question-input"
            className="ask__input"
            type="text"
            maxLength={300}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. What is the run rate?"
          />

          {speechSupported && (
            <button
              type="button"
              className={`ask__mic ${listening ? 'is-listening' : ''}`}
              aria-pressed={listening}
              aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
              onClick={handleToggleMic}
            >
              {listening ? (
                <MicOff size={18} aria-hidden="true" />
              ) : (
                <Mic size={18} aria-hidden="true" />
              )}
            </button>
          )}

          <button type="submit" className="ask__submit" disabled={loading}>
            {loading ? 'Asking...' : 'Ask'}
          </button>
        </div>

        <div className="ask__voice-row">
          <label className="ask__toggle">
            <input
              type="checkbox"
              checked={readAloud}
              onChange={(e) => setReadAloud(e.target.checked)}
            />
            <span>Read answers aloud</span>
          </label>

          {listening && (
            <span className="ask__listening" role="status">
              Listening...
            </span>
          )}

          {!speechSupported && (
            <span className="ask__voice-note">
              Voice works in Chrome and Edge
            </span>
          )}
        </div>
      </form>

      {voiceError && (
        <p className="ask__error" role="alert">
          {voiceError}
        </p>
      )}

      {error && (
        <p className="ask__error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export default AskPanel;
