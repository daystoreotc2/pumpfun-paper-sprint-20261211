// Entrypoint: `node /bot/main.ts` (Node 22, stdlib only, no build).
// Wires the strategy to the vendored kit SDK shim, which speaks
// agent-fun/replay/v2 over stdin/stdout: a hello line, then batch
// lines (events, marks, fills, account), each answered with one
// reply line of orders. Paper only; no network, clock, or randomness.

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

const strategy = createStrategy(DEFAULT_PARAMS);

await runBot({
  onBatch: (state, batch) => strategy.onBatch(state, batch),
});
