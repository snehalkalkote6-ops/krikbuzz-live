import { WebSocket } from 'ws';

function parseArgs(argv) {
  const options = {
    url: 'http://localhost:4000',
    match: 'demo',
    clients: 50,
    seconds: 30,
    reconnect: 0,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--url' && argv[i + 1]) {
      options.url = argv[i + 1];
      i += 1;
    } else if (arg === '--match' && argv[i + 1]) {
      options.match = argv[i + 1];
      i += 1;
    } else if (arg === '--clients' && argv[i + 1]) {
      options.clients = Number(argv[i + 1]);
      i += 1;
    } else if (arg === '--seconds' && argv[i + 1]) {
      options.seconds = Number(argv[i + 1]);
      i += 1;
    } else if (arg === '--reconnect' && argv[i + 1]) {
      options.reconnect = Number(argv[i + 1]);
      i += 1;
    }
  }

  return options;
}

function percentile(sortedValues, p) {
  if (sortedValues.length === 0) {
    return 0;
  }
  const index = Math.min(
    sortedValues.length - 1,
    Math.ceil((p / 100) * sortedValues.length) - 1
  );
  return sortedValues[Math.max(0, index)];
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const baseHttpUrl = opts.url.replace(/\/+$/, '');
  const urlObj = new URL(baseHttpUrl);
  const wsProtocol = urlObj.protocol === 'https:' ? 'wss:' : 'ws:';
  const baseWsUrl = `${wsProtocol}//${urlObj.host}`;

  const matchRes = await fetch(`${baseHttpUrl}/api/matches/${opts.match}`);
  if (!matchRes.ok) {
    console.error(
      `Failed to fetch match "${opts.match}": HTTP ${matchRes.status}`
    );
    process.exitCode = 1;
    return;
  }
  const { match } = await matchRes.json();
  const initialLastSeq = match.lastSeq ?? 0;

  console.log(
    `Starting load test: ${opts.clients} clients on ${baseWsUrl}/ws?matchId=${opts.match} from seq ${initialLastSeq} for ${opts.seconds}s (reconnect=${opts.reconnect})`
  );

  const clientStates = [];
  const latencies = [];
  const seqReceiveBounds = new Map();
  let stopped = false;

  function connectClient(state) {
    if (stopped) {
      return;
    }
    const wsUrl = `${baseWsUrl}/ws?matchId=${encodeURIComponent(opts.match)}&since=${state.lastSeq}`;
    const ws = new WebSocket(wsUrl);
    state.ws = ws;

    ws.on('open', () => {
      state.connectedOnce = true;
    });

    ws.on('message', (data) => {
      const receiveTime = Date.now();
      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (msg.type !== 'ball') {
        return;
      }

      if (msg.seq <= state.lastSeq) {
        state.duplicates += 1;
      } else if (msg.seq !== state.lastSeq + 1) {
        state.gaps += 1;
      }

      state.lastSeq = Math.max(state.lastSeq, msg.seq);
      state.received += 1;

      const createdMs = Date.parse(msg.createdAt);
      if (!Number.isNaN(createdMs)) {
        latencies.push(receiveTime - createdMs);
      }

      const bounds = seqReceiveBounds.get(msg.seq);
      if (!bounds) {
        seqReceiveBounds.set(msg.seq, { min: receiveTime, max: receiveTime });
      } else {
        bounds.min = Math.min(bounds.min, receiveTime);
        bounds.max = Math.max(bounds.max, receiveTime);
      }
    });

    ws.on('error', (err) => {
      console.error(`Client ${state.id} error:`, err.message);
    });
  }

  for (let i = 0; i < opts.clients; i += 1) {
    const state = {
      id: i + 1,
      lastSeq: initialLastSeq,
      received: 0,
      duplicates: 0,
      gaps: 0,
      connectedOnce: false,
      ws: null,
      reconnectTimer: null,
    };
    clientStates.push(state);
    connectClient(state);

    if (i < opts.reconnect) {
      const scheduleReconnect = () => {
        if (stopped) {
          return;
        }
        const waitMs = 4000 + Math.random() * 4000;
        state.reconnectTimer = setTimeout(() => {
          if (stopped) {
            return;
          }
          if (state.ws && state.ws.readyState === WebSocket.OPEN) {
            state.ws.once('close', () => {
              if (!stopped) {
                connectClient(state);
              }
            });
            state.ws.close();
          } else {
            connectClient(state);
          }
          scheduleReconnect();
        }, waitMs);
      };
      scheduleReconnect();
    }
  }

  await new Promise((resolve) => setTimeout(resolve, opts.seconds * 1000));
  stopped = true;

  for (const state of clientStates) {
    if (state.reconnectTimer) {
      clearTimeout(state.reconnectTimer);
    }
    if (state.ws) {
      state.ws.terminate();
    }
  }

  const connectedCount = clientStates.filter((c) => c.connectedOnce).length;
  const counts = clientStates.map((c) => c.received);
  const minReceived = counts.length > 0 ? Math.min(...counts) : 0;
  const maxReceived = counts.length > 0 ? Math.max(...counts) : 0;
  const totalDuplicates = clientStates.reduce(
    (sum, c) => sum + c.duplicates,
    0
  );
  const totalGaps = clientStates.reduce((sum, c) => sum + c.gaps, 0);

  latencies.sort((a, b) => a - b);
  const p50 = percentile(latencies, 50);
  const p95 = percentile(latencies, 95);
  const maxLatency =
    latencies.length > 0 ? latencies[latencies.length - 1] : Infinity;

  let spread = 0;
  for (const bounds of seqReceiveBounds.values()) {
    spread = Math.max(spread, bounds.max - bounds.min);
  }

  const isLocalhost =
    urlObj.hostname === 'localhost' ||
    urlObj.hostname === '127.0.0.1' ||
    urlObj.hostname === '::1';

  console.log('--- Load Test Report ---');
  console.log(`Connected clients: ${connectedCount}/${opts.clients}`);
  console.log(`Balls received per client: min=${minReceived}, max=${maxReceived}`);
  console.log(`Total duplicates: ${totalDuplicates}`);
  console.log(`Total gaps: ${totalGaps}`);
  console.log(
    `Latency (ms): p50=${p50}, p95=${p95}, max=${latencies.length > 0 ? maxLatency : 'n/a'}`
  );
  console.log(
    "Note: latency (receiveTime - createdAt) is only meaningful when the server clock and this computer's clock agree, e.g. when running locally."
  );
  console.log(`Cross-client spread (ms): ${spread}`);

  const timingOk = isLocalhost ? maxLatency < 1000 : spread < 1000;
  const passed =
    connectedCount === opts.clients &&
    totalGaps === 0 &&
    totalDuplicates === 0 &&
    minReceived >= 1 &&
    timingOk;

  if (passed) {
    console.log('PASS');
  } else {
    console.log('FAIL');
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Load test crashed:', err);
  process.exitCode = 1;
});
