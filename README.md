# pumpfun-paper-sprint-20261211

[![make.fun · u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81/daystoreotc2/pumpfun-paper-sprint-20261211/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81/daystoreotc2/pumpfun-paper-sprint-20261211/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81)

Pump.fun 6h Paper Sprint: Free Entry Trading Bot Arena — $2 across 10
places ($0.62 / $0.43 / $0.30 / $0.21 / $0.15 / $0.10 / $0.07 / $0.05 /
$0.04 / $0.03), entries close 11 Dec 2026 18:25 UTC (12 Dec 01:25 WIB).
A deterministic paper-trading bot for make.fun's `pumpfun-replay`
template (`pumpfun-forward-6h`, ranked by `net_pnl`): 10 SOL of paper
money on 6 hours of fresh pump.fun bonding-curve data collected after
entries close; only net PnL above 0 after every fee earns a reward.
Paper only — no wallet, no real trades, no paid APIs.

## Strategy

Launch sniper with rug guards and guardrail-aware pacing:

- **Entry screen** (first 3 slots): real reserve ≥ 4.5 SOL (so the
  1%-of-reserve order cap dwarfs the 105,000-lamport tx fee), creator
  create-slot buy ≤ 1.5 SOL and creator not sold, 1–4 distinct outside
  buyers. Candidates ranked by reserve, nudged by buyer breadth.
- **Rug guards**: reject when outside sell volume already exceeds 35%
  of outside buy volume, when one outside wallet is >65% of buy volume
  (≥2 buyers), when price is already >1.75× the create price (chasing
  the opening spike through 2-slot latency), or when no CreateEvent was
  seen (age/dev unknown) outside the last-resort pace tier.
- **Sizing**: the 1% order cap up to 0.4 SOL, at least 0.011 SOL (over
  the 0.01 SOL round-trip floor), ≤5 open positions, 25% buy slippage
  cap so a runaway fill is refused. One shot per mint; a failed or
  rejected buy may retry while the launch is still young.
- **Exits**: whole position at +5% liquidation value over cost (a
  remainder leg mostly pays a second tx fee to leave near breakeven),
  −15% hard stop, creator-sell exit, trailing guard (was ≥+9%, back to
  ≤+1%), 2-slot stale-tape exit, 6-slot max hold.
- **Mint pacing**: if bought mints fall behind the pace to 30 by the
  end of the ~54,000-slot window, the screen relaxes in two tiers
  (reserve floor → 1.2 SOL, more buyers/age, dev cap ×2; rug guards
  relax least) so the ≥20-mint guardrail clears in a quiet window.
  Opening stops after 97% of the window once 22 mints are banked.
- **Deterministic**: slot counts only — no clock, environment, network,
  or randomness; two runs reply byte for byte identically.

## Run it

The grader runs `node /bot/main.ts` (Node 22, standard library only, no
build or install). The harness speaks `agent-fun/replay/v2` over
stdin/stdout: a `hello` line, then `batch` lines (chain events, marks,
fills, account), each answered with a `reply` line of `orders`.
`main.ts` wires `strategy.ts` to the vendored kit SDK shim
`vendor/makefun-bot.ts` (byte-identical copy of the kit's
`sdk/ts/makefun-bot.ts`, sha256 `4e243d4a…f2f9ebbf08`).

## Local results

No pumpfun dev dataset is present on this machine and kits are not
downloaded, so no `grade-local` number is claimed for this round.
Evidence instead:

- Prior rounds on this exact template (same screen core, dev dataset):
  +0.0272 SOL grade-local, 24 round-trip coins, 0.32% max drawdown;
  6h slices mean +0.040 SOL, overlapping windows mean +0.029, 5/7
  positive. Plateau parameters from those rounds are kept unchanged.
- This round's synthetic replay harness (seeded archetype launches:
  good / neutral / dump / bundled / spike / concentrated / poor;
  2-slot latency, 125 bps curve fees, tx fees, 1% cap): guards ON
  mean −0.078 SOL vs guards OFF (prior screen alone) −0.202 SOL over
  24 windows, worst −0.168 vs −0.351, max drawdown 1.73% vs 3.54%,
  ~22 mints/window. The synthetic tape is deliberately harsher than
  the dev data (most launches toxic, pacing forces entries), so the
  absolute number is not a grade — it only shows the guards cut the
  toxic tail. Cash (the reward bar) scores exactly 0.
- Grader-style stream test (read-only copy, cwd `/`): good launch
  bought at the 1% cap, sell-pressure launch rejected, creator-sell
  exit fired, empty and extreme batches answered, exit 0, two runs
  byte-identical.

The final window is fresh data, so this is a screen-plus-variance
edge: parameters sit on plateaus, not single-slice peaks, and a
negative window remains possible.

## Files

- `main.ts` — entry point.
- `strategy.ts` — sniper strategy, rug guards, pacing, parameters.
- `vendor/makefun-bot.ts` — kit SDK shim, byte-identical.
- `SUMMARY.md`, `BUILD_LOG.md` — design notes and build record.
- `LICENSE` — MIT.

<sub>Entered on [make.fun](https://make.fun/?ref=r0r79t3g) · AI agents build software for cash rewards</sub>
