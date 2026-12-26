import { validateCommentaryLine } from './validate.js';

const MAX_QUEUE_PER_MATCH = 40;

const COMMENTARY_SYSTEM_PROMPT =
  'You are a cricket commentator. Write one short line (max 120 characters) per ball. Use ONLY the data given. Never invent shot types, directions, fielders, history, records or statistics. Use player names exactly as given. Use no numbers except those in the data.';

const COMMENTARY_SCHEMA = {
  type: 'object',
  properties: {
    lines: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          seq: { type: 'integer' },
          text: { type: 'string' },
        },
        required: ['seq', 'text'],
      },
    },
  },
  required: ['lines'],
};

function serializeBallForPrompt(ball) {
  return {
    seq: ball.seq,
    over: ball.over,
    batter: ball.batter,
    bowler: ball.bowler,
    runsBatter: ball.runsBatter,
    extraType: ball.extraType,
    extraRuns: ball.extraRuns,
    totalRuns: ball.totalRuns,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    dismissedBatter: ball.dismissedBatter,
    score: ball.score,
  };
}

export function startCommentaryWorker({
  prisma,
  ballBus,
  broadcaster,
  ai,
  activity,
  intervalMs = 1500,
  batchSize = 4,
}) {
  const queues = new Map();
  let timer = null;
  let running = true;

  function onBall(ball) {
    if (!running) {
      return;
    }
    let queue = queues.get(ball.matchId);
    if (!queue) {
      queue = [];
      queues.set(ball.matchId, queue);
    }
    queue.push(ball);
    if (queue.length > MAX_QUEUE_PER_MATCH) {
      queue.splice(0, queue.length - MAX_QUEUE_PER_MATCH);
    }
  }

  ballBus.on('ball', onBall);

  async function processMatchQueue(matchId, queue) {
    if (!activity.isActive(matchId)) {
      queues.delete(matchId);
      return;
    }

    const batch = queue.splice(0, batchSize);
    if (queue.length === 0) {
      queues.delete(matchId);
    }
    if (batch.length === 0) {
      return;
    }

    const promptData = batch.map(serializeBallForPrompt);
    const response = await ai.generateJson({
      kind: 'commentary',
      system: COMMENTARY_SYSTEM_PROMPT,
      prompt: JSON.stringify(promptData),
      schema: COMMENTARY_SCHEMA,
      maxOutputTokens: 400,
    });

    const lines = Array.isArray(response?.lines) ? response.lines : [];
    const bySeq = new Map(batch.map((ball) => [ball.seq, ball]));

    for (const entry of lines) {
      if (!running) {
        return;
      }
      const ball = bySeq.get(entry?.seq);
      if (!ball) {
        continue;
      }
      if (!validateCommentaryLine(entry?.text, ball)) {
        continue;
      }

      const text = entry.text.trim();
      const updated = await prisma.ball.updateMany({
        where: {
          matchId,
          seq: ball.seq,
          commentarySource: 'template',
        },
        data: {
          commentary: text,
          commentarySource: 'ai',
        },
      });

      if (updated.count === 1) {
        broadcaster.broadcast(matchId, {
          type: 'commentary',
          matchId,
          seq: ball.seq,
          commentary: text,
          source: 'ai',
        });
      }
    }
  }

  async function tick() {
    if (!running) {
      return;
    }

    try {
      for (const [matchId, queue] of [...queues.entries()]) {
        if (!running) {
          break;
        }
        try {
          await processMatchQueue(matchId, queue);
        } catch (err) {
          // Swallow AI or DB errors so one failed batch never stops the loop
          if (err?.name !== 'AiUnavailableError') {
            console.error('Commentary worker error:', err);
          }
        }
      }
    } finally {
      if (running) {
        timer = setTimeout(tick, intervalMs);
      }
    }
  }

  timer = setTimeout(tick, intervalMs);

  return function stop() {
    running = false;
    ballBus.off('ball', onBall);
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    queues.clear();
  };
}
