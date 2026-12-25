import { WebSocket, WebSocketServer } from 'ws';
import { toPublicBall } from '../serializers/ball.js';

const REPLAY_PAGE_SIZE = 500;
const MAX_BUFFERED_BYTES = 2 * 1024 * 1024;
const MAX_PENDING_TASKS = 1000;
const HEARTBEAT_INTERVAL_MS = 30_000;

function parseSinceParam(rawSince) {
  if (rawSince === null) {
    return { provided: false, value: 0 };
  }
  if (!/^\d+$/.test(rawSince)) {
    return { provided: true, invalid: true };
  }
  return { provided: true, value: Number(rawSince) };
}

function sendWithAck(ws, payload) {
  return new Promise((resolve, reject) => {
    ws.send(payload, (err) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

export function attachHub(httpServer, { prisma, ballBus, path = '/ws' }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const clientsByMatch = new Map();

  function removeClient(client) {
    const clients = clientsByMatch.get(client.matchId);
    if (!clients) {
      return;
    }
    clients.delete(client);
    if (clients.size === 0) {
      clientsByMatch.delete(client.matchId);
    }
  }

  function addClient(client) {
    let clients = clientsByMatch.get(client.matchId);
    if (!clients) {
      clients = new Set();
      clientsByMatch.set(client.matchId, clients);
    }
    clients.add(client);
  }

  function terminateClient(client) {
    removeClient(client);
    client.ws.terminate();
  }

  // Run all replay and live sends for one client strictly one at a time in order
  function enqueueTask(client, taskFn) {
    if (client.ws.readyState !== WebSocket.OPEN) {
      return;
    }

    if (
      client.ws.bufferedAmount > MAX_BUFFERED_BYTES ||
      client.pending > MAX_PENDING_TASKS
    ) {
      terminateClient(client);
      return;
    }

    client.pending += 1;
    client.chain = client.chain
      .then(async () => {
        if (client.ws.readyState !== WebSocket.OPEN) {
          return;
        }
        if (client.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
          terminateClient(client);
          return;
        }
        await taskFn();
      })
      .catch((err) => {
        console.error(
          `WebSocket task error (match ${client.matchId}):`,
          err
        );
      })
      .finally(() => {
        client.pending -= 1;
      });
  }

  async function replayMissingBalls(client) {
    while (client.ws.readyState === WebSocket.OPEN) {
      if (client.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
        terminateClient(client);
        return;
      }

      const page = await prisma.ball.findMany({
        where: {
          matchId: client.matchId,
          seq: { gt: client.lastSentSeq },
        },
        orderBy: { seq: 'asc' },
        take: REPLAY_PAGE_SIZE,
      });

      if (page.length === 0) {
        break;
      }

      for (let i = 0; i < page.length; i += 1) {
        if (client.ws.readyState !== WebSocket.OPEN) {
          return;
        }
        const ball = page[i];
        const json = JSON.stringify(toPublicBall(ball));
        if (i === page.length - 1) {
          await sendWithAck(client.ws, json);
        } else {
          client.ws.send(json);
        }
        client.lastSentSeq = ball.seq;
      }

      if (page.length < REPLAY_PAGE_SIZE) {
        break;
      }
    }
  }

  async function sendLiveOrCatchUp(client, publicBall, prebuiltJson) {
    if (client.ws.readyState !== WebSocket.OPEN) {
      return;
    }

    // Deduplicate against anything already sent during replay
    if (publicBall.seq <= client.lastSentSeq) {
      return;
    }

    if (publicBall.seq === client.lastSentSeq + 1) {
      client.ws.send(prebuiltJson);
      client.lastSentSeq = publicBall.seq;
      return;
    }

    // Fill any unexpected seq gap from the database before advancing lastSentSeq
    const missing = await prisma.ball.findMany({
      where: {
        matchId: client.matchId,
        seq: { gt: client.lastSentSeq, lte: publicBall.seq },
      },
      orderBy: { seq: 'asc' },
    });

    for (const row of missing) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        return;
      }
      client.ws.send(JSON.stringify(toPublicBall(row)));
      client.lastSentSeq = row.seq;
    }
  }

  function handleBall(publicBall) {
    const clients = clientsByMatch.get(publicBall.matchId);
    if (!clients || clients.size === 0) {
      return;
    }

    const prebuiltJson = JSON.stringify(publicBall);

    for (const client of [...clients]) {
      enqueueTask(client, () =>
        sendLiveOrCatchUp(client, publicBall, prebuiltJson)
      );
    }
  }

  ballBus.on('ball', handleBall);

  function handleUpgrade(request, socket, head) {
    let url;
    try {
      url = new URL(request.url, 'http://localhost');
    } catch {
      socket.destroy();
      return;
    }

    if (url.pathname !== path) {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request, url);
    });
  }

  httpServer.on('upgrade', handleUpgrade);

  wss.on('connection', async (ws, _request, url) => {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    // Incoming messages from clients are ignored on this server-to-client stream
    ws.on('message', () => {});

    const matchId = url.searchParams.get('matchId')?.trim();
    if (!matchId) {
      ws.close(1008, 'Missing matchId');
      return;
    }

    const since = parseSinceParam(url.searchParams.get('since'));
    if (since.invalid) {
      ws.close(1008, 'Invalid since');
      return;
    }

    const eventsAll = url.searchParams.get('events') === 'all';

    let match;
    try {
      match = await prisma.match.findUnique({
        where: { id: matchId },
        select: { id: true, lastSeq: true },
      });
    } catch (err) {
      console.error('WebSocket match lookup failed:', err);
      ws.close(1011, 'Server error');
      return;
    }

    if (!match) {
      ws.close(1008, 'Match not found');
      return;
    }

    if (ws.readyState !== WebSocket.OPEN) {
      return;
    }

    const client = {
      ws,
      matchId,
      eventsAll,
      lastSentSeq: 0,
      chain: Promise.resolve(),
      pending: 0,
    };

    // Subscribe BEFORE starting replay so live balls arriving during replay
    // queue behind the replay task and get deduplicated by seq with zero gaps.
    addClient(client);

    ws.on('close', () => removeClient(client));
    ws.on('error', () => removeClient(client));

    if (since.provided) {
      client.lastSentSeq = Math.min(since.value, match.lastSeq);
      enqueueTask(client, () => replayMissingBalls(client));
    } else {
      // Re-read lastSeq after registering so live balls emitted right as we
      // registered are either already in fresh.lastSeq or queued behind this task.
      enqueueTask(client, async () => {
        const fresh = await prisma.match.findUnique({
          where: { id: matchId },
          select: { lastSeq: true },
        });
        client.lastSentSeq = fresh ? fresh.lastSeq : match.lastSeq;
      });
    }
  });

  const heartbeatTimer = setInterval(() => {
    for (const clients of clientsByMatch.values()) {
      for (const client of [...clients]) {
        if (client.ws.isAlive === false) {
          terminateClient(client);
          continue;
        }
        client.ws.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      }
    }
  }, HEARTBEAT_INTERVAL_MS);

  function broadcast(matchId, message) {
    const clients = clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) {
      return;
    }

    const json = JSON.stringify(message);
    for (const client of [...clients]) {
      if (!client.eventsAll || client.ws.readyState !== WebSocket.OPEN) {
        continue;
      }
      client.ws.send(json);
    }
  }

  function clientCount(matchId) {
    return clientsByMatch.get(matchId)?.size ?? 0;
  }

  function close() {
    ballBus.off('ball', handleBall);
    clearInterval(heartbeatTimer);
    httpServer.off('upgrade', handleUpgrade);

    for (const clients of clientsByMatch.values()) {
      for (const client of [...clients]) {
        client.ws.terminate();
      }
    }
    clientsByMatch.clear();

    return new Promise((resolve) => {
      wss.close(() => resolve());
    });
  }

  return { broadcast, clientCount, close };
}
