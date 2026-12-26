import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useAuth } from '../auth/useAuth.js';
import { askMatch } from '../lib/api.js';
import './AskPanel.css';

const SUGGESTIONS = [
  'Who is the top scorer?',
  'What is the current score?',
  'Who is the best bowler?',
  'How many sixes so far?',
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
  const [answerData, setAnswerData] = useState(null);

  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [readAloud, setReadAloud] = useState(false);

  const recognitionRef = useRef(null);
  const abortRef = useRef(null);
  const readAloudRef = useRef(false);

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

      setError('');
      setLoading(true);

      try {
        const data = await askMatch(
          matchId,
          { question: trimmed },
          { token, signal: controller.signal }
        );
        setAnswerData(data);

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
    setQuestion(suggestion);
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
        setQuestion(transcript);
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
      <h2 id="ask-heading" className="ask__heading">
        Ask
      </h2>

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

      {loading && <p className="ask__muted">Checking match data...</p>}

      {!loading && answerData && (
        <div className="ask__answer-card">
          <span className="ask__source">
            {SOURCE_LABELS[answerData.source] || 'Match answer'}
          </span>
          <p className="ask__answer">{answerData.answer}</p>
        </div>
      )}
    </section>
  );
}

export default AskPanel;
