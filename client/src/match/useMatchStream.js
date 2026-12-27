import { useCallback, useEffect, useState } from 'react';
import { getMatch } from '../lib/api.js';
import {
  applyCommentary,
  mergeBalls,
  nextReconnectDelay,
} from './ballStore.js';

function readLastSeen(matchId) {
  if (!matchId) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(`krikbuzz.lastSeen.${matchId}`);
    if (raw === null) {
      return null;
    }
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

function saveLastSeen(matchId, seq) {
  if (!matchId) {
    return;
  }
  try {
    window.localStorage.setItem(`krikbuzz.lastSeen.${matchId}`, String(seq));
  } catch {
    // Ignore storage errors
  }
}

function createInitialState(matchId, reloadCount) {
  return {
    matchId,
    reloadCount,
    match: null,
    balls: [],
    connection:
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? 'offline'
        : 'connecting',
    lastSeq: 0,
    chat: [],
    leaderboard: [],
    lastOverScored: null,
    lastSeenBefore: readLastSeen(matchId),
    status: 'loading',
    error: null,
  };
}

export function useMatchStream(matchId) {
  const [reloadCount, setReloadCount] = useState(0);
  const [state, setState] = useState(() =>
    createInitialState(matchId, 0)
  );

  const reload = useCallback(() => {
    setReloadCount((c) => c + 1);
  }, []);

  useEffect(() => {
    if (!matchId) {
      return undefined;
    }

    let disposed = false;
    const controller = new AbortController();
    let ws = null;
    let reconnectTimer = null;
    let attempt = 0;
    let hasConnectedOnce = false;
    let matchLoaded = false;
    let highestSeq = 0;
    let currentInningsNumber = null;
    let refetchInFlight = false;

    const storedBefore = readLastSeen(matchId);

    const updateState = (updater) => {
      setState((prev) => {
        const base =
          prev.matchId === matchId && prev.reloadCount === reloadCount
            ? prev
            : {
                ...createInitialState(matchId, reloadCount),
                lastSeenBefore: storedBefore,
              };
        return updater(base);
      });
    };

    function openSocket() {
      if (disposed || !matchLoaded) {
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        updateState((prev) => ({ ...prev, connection: 'offline' }));
        return;
      }

      updateState((prev) => ({
        ...prev,
        connection: hasConnectedOnce ? 'reconnecting' : 'connecting',
      }));

      const wsProtocol =
        window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProtocol}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${highestSeq}&events=all`;
      const socket = new WebSocket(wsUrl);
      ws = socket;

      socket.onopen = () => {
        if (disposed || ws !== socket) {
          socket.close();
          return;
        }
        hasConnectedOnce = true;
        attempt = 0;
        updateState((prev) => ({ ...prev, connection: 'live' }));
      };

      socket.onmessage = (event) => {
        if (disposed || ws !== socket) {
          return;
        }

        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'ball') {
          if (msg.seq > highestSeq) {
            highestSeq = msg.seq;
            saveLastSeen(matchId, highestSeq);
          }

          updateState((prev) => ({
            ...prev,
            lastSeq: Math.max(prev.lastSeq, msg.seq),
            balls: mergeBalls(prev.balls, [msg], 500),
            match: prev.match
              ? {
                  ...prev.match,
                  lastSeq: Math.max(prev.match.lastSeq ?? 0, msg.seq),
                  score: msg.score,
                }
              : prev.match,
          }));

          if (msg.innings !== currentInningsNumber && !refetchInFlight) {
            refetchInFlight = true;
            getMatch(matchId, { signal: controller.signal })
              .then((res) => {
                if (!disposed && res?.match) {
                  currentInningsNumber =
                    res.match.innings?.number ?? currentInningsNumber;
                  updateState((prev) => ({ ...prev, match: res.match }));
                }
              })
              .catch(() => {})
              .finally(() => {
                refetchInFlight = false;
              });
          }
          return;
        }

        if (msg.type === 'commentary') {
          updateState((prev) => ({
            ...prev,
            balls: applyCommentary(prev.balls, msg),
          }));
          return;
        }

        if (msg.type === 'chat' && msg.message) {
          updateState((prev) => {
            if (prev.chat.some((item) => item.id === msg.message.id)) {
              return prev;
            }
            const next = [...prev.chat, msg.message];
            return {
              ...prev,
              chat: next.length > 100 ? next.slice(next.length - 100) : next,
            };
          });
          return;
        }

        if (msg.type === 'leaderboard' && Array.isArray(msg.leaderboard)) {
          updateState((prev) => ({ ...prev, leaderboard: msg.leaderboard }));
          return;
        }

        if (msg.type === 'over_scored') {
          updateState((prev) => ({ ...prev, lastOverScored: msg }));
        }
      };

      socket.onerror = () => {
        // Reconnection is handled in onclose
      };

      socket.onclose = () => {
        if (disposed || ws !== socket) {
          return;
        }
        ws = null;

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          updateState((prev) => ({ ...prev, connection: 'offline' }));
          return;
        }

        updateState((prev) => ({ ...prev, connection: 'reconnecting' }));
        const delay = nextReconnectDelay(attempt);
        attempt += 1;
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          openSocket();
        }, delay);
      };
    }

    function reconnectNow() {
      if (disposed || !matchLoaded) {
        return;
      }
      if (
        ws &&
        (ws.readyState === WebSocket.OPEN ||
          ws.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      openSocket();
    }

    function onOnline() {
      reconnectNow();
    }

    function onOffline() {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      updateState((prev) => ({ ...prev, connection: 'offline' }));
    }

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') {
        reconnectNow();
      }
    }

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibilityChange);

    getMatch(matchId, { signal: controller.signal })
      .then((data) => {
        if (disposed) {
          return;
        }
        const loadedMatch = data.match;
        matchLoaded = true;
        currentInningsNumber = loadedMatch.innings?.number ?? null;
        highestSeq = Math.max(0, (loadedMatch.lastSeq ?? 0) - 300);

        updateState(() => ({
          ...createInitialState(matchId, reloadCount),
          lastSeenBefore: storedBefore,
          match: loadedMatch,
          lastSeq: loadedMatch.lastSeq ?? 0,
          status: 'ready',
        }));
        openSocket();
      })
      .catch((err) => {
        if (disposed || err?.name === 'AbortError') {
          return;
        }
        if (err?.status === 404) {
          updateState(() => ({
            ...createInitialState(matchId, reloadCount),
            lastSeenBefore: storedBefore,
            status: 'notfound',
            connection: 'offline',
          }));
        } else {
          updateState(() => ({
            ...createInitialState(matchId, reloadCount),
            lastSeenBefore: storedBefore,
            status: 'error',
            error: err?.message || 'Failed to load match',
          }));
        }
      });

    return () => {
      disposed = true;
      controller.abort();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        ws.close();
        ws = null;
      }
    };
  }, [matchId, reloadCount]);

  const active =
    state.matchId === matchId && state.reloadCount === reloadCount
      ? state
      : createInitialState(matchId, reloadCount);

  return {
    match: active.match,
    balls: active.balls,
    connection: active.connection,
    lastSeq: active.lastSeq,
    chat: active.chat,
    leaderboard: active.leaderboard,
    lastOverScored: active.lastOverScored,
    lastSeenBefore: active.lastSeenBefore,
    status: active.status,
    error: active.error,
    reload,
  };
}
