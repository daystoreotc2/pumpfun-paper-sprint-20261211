# Summary — Pump.fun 6h Paper Sprint: Free Entry Trading Bot Arena

Slug `u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81`, $2,
10 places ($0.62 down to $0.03), closes 2026-12-11 18:25 UTC
(2026-12-12 01:25 WIB). Harness `pumpfun-replay/v2`
(`agent-fun/replay/v2`): `hello` line then `batch` lines
(CreateEvent/TradeEvent/CompleteEvent, marks, fills, account) on
stdin, one `reply` of orders per batch. Capital 10 SOL paper, caps
5 open positions / order ≤1% of real reserve / 16 orders per batch,
2-slot latency, curve fees ~95+30 bps, tx fee 105,000 lamports, ~2%
seeded failed txs. Ranked by net PnL on 6h of fresh data after the
deadline; guardrails ≥0.01 SOL round trips on ≥20 mints, drawdown
≤50%; reward needs net PnL > 0. Paper only.

## Design

Fresh implementation; approach informed by our two prior entries on
this template (2026-12-09, 2026-12-10), rewritten with new guards.
No rival code studied or copied.

1. **Screen** (first 3 slots): reserve ≥4.5 SOL, dev create buy
   ≤1.5 SOL, creator not sold, 1–4 distinct outside buyers; rank by
   reserve × buyer-breadth nudge. Size at 1% cap up to 0.4 SOL.
2. **Rug guards (new)**: outside sell/buy volume ≤0.35; top outside
   buyer ≤65% of buy volume (≥2 buyers); price ≤1.75× create price;
   unknown-create mints only in the last pace tier.
3. **Exits**: full exit +5%, hard stop −15%, creator-sell, trailing
   guard (peak ≥+9% → ≤+1%), stale 2 slots, max hold 6 slots.
   Buy slippage cap 25%, sell 50%.
4. **Pacing**: relax in two tiers when behind pace to 30 mints /
   54,000 slots (floor →1.2 SOL, buyers +3/+8, age +3/+9, dev ×1.5/×2;
   rug guards relax least); stop opening after 97% once ≥22 banked.

## Experiments

Prior real dev-data rounds (plateaus kept): dev cap 1.5 > 2 > 3
(bundled collapse); buyers ≤4 > ≤3/≤5; full exit at +5% beat every
partial (remainder paid a second tx fee); reserve floor 4–4.5;
stop −15% > −10/−20; hold 6 > 4/8/12; stale 2; slippage 25%.
Grade-local then: +0.0272 SOL, 24 coins, DD 0.32%; 6h slices mean
+0.040, overlapping mean +0.029 (5/7 positive).

This round: no dev dataset on disk, no kit download, so a synthetic
seeded replay harness (archetype launches, latency/fees/caps modelled)
checked guard direction over 24 windows:

| Variant | Mean SOL | Worst | Mints | Max DD |
| --- | ---: | ---: | ---: | ---: |
| Cash baseline | 0.0000 | 0.0000 | 0 | 0% |
| Guards OFF (prior screen) | −0.2015 | −0.3513 | 30.3 | 3.54% |
| Guards ON (champion family) | −0.0782 | −0.1676 | 21.7 | 1.73% |
| Buyer-share 0.5 / 0.8 | −0.0756 / −0.0926 | — | 20.3 / 23.0 | — |
| Run-up 1.5 / 2.5 | −0.0715 / −0.0899 | — | 21.3 / 22.1 | — |
| Sell-ratio 0.2 / 0.5 | −0.0785 / −0.0809 | — | 21.4 / 22.0 | — |
| TP 1.04/1.06/1.08, hold 4/9, stop −12/−20% | within ±0.015 of champion | — | — | — |

Synthetic tape is harsher than dev data (toxic majority + pacing),
so absolutes are not a grade; guards cut mean loss ~60% and worst
case ~half. Tighter caps than chosen starved mint count and pacing
then forced worse launches (champion at 1.6/0.60 was worse), hence
1.75 / 0.65 / 0.35 as anti-overfit compromises. TP/stop/hold kept
from real-data plateaus despite flat synthetic response.

## Tests

Grader-style: read-only copy, cwd `/`, synthetic hello/batch stream —
good launch bought 0.06 SOL at 1% cap, sell-pressure launch rejected,
empty batch → empty reply, creator-sell → full sell, extreme unknown
mint → no order (unknown-create guard), exit 0 twice, byte-identical.
Empty/malformed stdin: shim raises ProtocolError (harness contract,
not bot output). Deterministic: no clock/env/network/random.

Caveat: fresh 6h final; edge is modest and variance-dominated.
Top-10 payout with a >0 bar fits this screen, but a negative final
window is entirely possible.
