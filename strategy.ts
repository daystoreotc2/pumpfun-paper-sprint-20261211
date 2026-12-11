// Pump.fun 6h paper sprint bot (agent-fun/replay/v2).
//
// Paper only: 10 SOL of replay capital, hello/batch lines in, reply
// orders out, ranked by net PnL after curve + transaction fees, with a
// reward bar of net PnL > 0 and guardrails of >=0.01 SOL round trips
// on >=20 distinct mints and <=50% drawdown. No wallet, no network,
// no clock, no randomness: slot arithmetic only, so the grader's two
// executions reply byte for byte identically.
//
// Idea: the only repeatable edge in a fresh-launch tape is the first
// few slots. A curve that already holds several SOL of real reserve,
// whose creator did not bundle a large create-slot buy and has not
// sold, and where a small band of distinct outside buyers (not zero,
// not a crowd) arrived immediately, drifts up a few percent often
// enough to clear ~125 bps of curve fees plus two tx fees. This round
// adds three rug guards on top of that screen, each aimed at a launch
// shape that looks rich but is already being exited into:
//   * sell pressure: outside sells already a large share of buys;
//   * concentration: one outside wallet is most of the buy volume
//     (a single actor who can dump the whole opening bid);
//   * run-up: price already far above the create price, so a 2-slot
//     latency fill chases the top of the opening spike.
// Exits bank the whole position at a small gain (a remainder leg pays
// a second tx fee to leave near breakeven), stop hard, and leave on
// creator sell, a quiet tape, or a short hold clock. Mint pacing
// relaxes the screen in tiers only when the bought-mint count falls
// behind the pace that clears the 20-mint guardrail with margin, so a
// quiet sampled window still qualifies without diluting a busy one.

import type { Batch, BotState, OrderInput } from './vendor/makefun-bot.ts';

export interface Params {
  reserveFloorSol: number;
  devBuyCapSol: number;
  minBuyers: number;
  maxBuyers: number;
  maxAgeSlots: number;
  stakeCapSol: number;
  minBuySol: number;
  buySlippageBps: number;
  takeProfitAt: number; // liquidation value / cost, e.g. 1.05 = +5%
  hardStopAt: number;
  maxHoldSlots: number;
  staleSlots: number;
  sellSlippageBps: number;
  /** Outside sell volume / outside buy volume above this = exiting. */
  maxSellRatio: number;
  /** Largest single outside buyer share of outside buy volume. */
  maxBuyerShare: number;
  /** Price vs create price above this = chasing a spike. */
  maxRunup: number;
  paceTargetMints: number;
  windowSlots: number;
  lateStopShare: number;
  lateStopMints: number;
}

export const DEFAULT_PARAMS: Params = {
  // Plateau values carried from two prior rounds on this template
  // (dev-buy cap 1.5, buyers <=4, reserve floor 4-4.5, full exit +5%,
  // stop -15%, hold 6, stale 2, slippage 25% each beat neighbours on
  // overlapping 6h slices and across failed-tx seeds). Kept, not
  // re-peaked on one slice.
  reserveFloorSol: 4.5,
  devBuyCapSol: 1.5,
  minBuyers: 1,
  maxBuyers: 4,
  maxAgeSlots: 3,
  stakeCapSol: 0.4,
  minBuySol: 0.011,
  buySlippageBps: 2500,
  takeProfitAt: 1.05,
  hardStopAt: 0.85,
  maxHoldSlots: 6,
  staleSlots: 2,
  sellSlippageBps: 5000,
  maxSellRatio: 0.35,
  // Synthetic-replay sweep (seeded archetype windows): guards on beat
  // guards off by a wide margin; tighter caps helped until they
  // starved mint count and pacing forced worse launches later, so
  // these sit between the sim optimum and the no-starve point.
  maxBuyerShare: 0.65,
  maxRunup: 1.75,
  paceTargetMints: 30,
  windowSlots: 54000,
  lateStopShare: 0.97,
  lateStopMints: 22,
};

const sol = (x: number): bigint => BigInt(Math.round(x * 1e9));

interface Launch {
  createdSlot: number;
  creator: string;
  devCreateBuy: bigint;
  creatorSold: boolean;
  buyers: Map<string, bigint>; // outside buyer -> buy volume
  outsideBuy: bigint;
  outsideSell: bigint;
  lastTradeSlot: number;
  createPrice: number | null; // virtual quote / virtual token at create
}

interface Held {
  sinceSlot: number;
  peakRatio: number;
}

export function createStrategy(params: Params = DEFAULT_PARAMS) {
  const launches = new Map<string, Launch>();
  const held = new Map<string, Held>();
  const attempted = new Set<string>();
  const bought = new Set<string>();
  let firstSlot: number | null = null;

  // Liquidation value net of ~125 bps curve fees, as ratio of cost.
  // Constant product: selling t tokens returns t*vq/(vt+t) quote.
  function valueRatio(state: BotState, mint: string): number | null {
    const pos = state.positions.get(mint);
    const curve = state.curves.get(mint);
    if (!pos || !curve || pos.cost_lamports === 0n) return null;
    if (curve.virtual_token_reserves <= 0n) return null;
    const t = pos.token_amount;
    const gross = (t * curve.virtual_quote_reserves) / (curve.virtual_token_reserves + t);
    const net = (gross * 9875n) / 10000n;
    return Number(net) / Number(pos.cost_lamports);
  }

  function pendingSides(state: BotState): Map<string, Set<string>> {
    const byMint = new Map<string, Set<string>>();
    for (const p of state.pending.values()) {
      let sides = byMint.get(p.order.mint);
      if (!sides) byMint.set(p.order.mint, (sides = new Set()));
      sides.add(p.order.side);
    }
    return byMint;
  }

  function paceTier(slot: number): number {
    if (firstSlot === null) return 0;
    const elapsed = Math.min(Math.max(slot - firstSlot, 0), params.windowSlots);
    const expected = (params.paceTargetMints * elapsed) / params.windowSlots;
    const behind = expected - bought.size;
    if (behind > 6) return 2;
    if (behind > 3) return 1;
    return 0;
  }

  // Tier 0 strict; tiers 1-2 trade launch quality for guardrail pace.
  // Rug guards relax last and least: a dumped launch is bad at any pace.
  function screen(tier: number) {
    if (tier === 2)
      return {
        floor: sol(Math.max(1.2, params.reserveFloorSol / 3.75)),
        devCap: sol(params.devBuyCapSol * 2),
        maxBuyers: params.maxBuyers + 8,
        maxAge: params.maxAgeSlots + 9,
        sellRatio: Math.min(0.8, params.maxSellRatio * 2),
        buyerShare: Math.min(0.9, params.maxBuyerShare + 0.25),
        runup: params.maxRunup * 1.4,
      };
    if (tier === 1)
      return {
        floor: sol(Math.max(2.0, params.reserveFloorSol / 2.25)),
        devCap: sol(params.devBuyCapSol * 1.5),
        maxBuyers: params.maxBuyers + 3,
        maxAge: params.maxAgeSlots + 3,
        sellRatio: Math.min(0.6, params.maxSellRatio * 1.5),
        buyerShare: Math.min(0.85, params.maxBuyerShare + 0.15),
        runup: params.maxRunup * 1.3,
      };
    return {
      floor: sol(params.reserveFloorSol),
      devCap: sol(params.devBuyCapSol),
      maxBuyers: params.maxBuyers,
      maxAge: params.maxAgeSlots,
      sellRatio: params.maxSellRatio,
      buyerShare: params.maxBuyerShare,
      runup: params.maxRunup,
    };
  }

  return {
    onBatch(state: BotState, batch: Batch): OrderInput[] {
      const slot = batch.slot;
      if (firstSlot === null) firstSlot = slot;
      const orders: OrderInput[] = [];
      const orderCap = state.hello.caps.max_orders_per_batch;

      for (const e of batch.events) {
        if (e.event === 'CreateEvent') {
          const vt = Number(e.virtual_token_reserves);
          launches.set(e.mint, {
            createdSlot: e.slot,
            creator: e.creator,
            devCreateBuy: 0n,
            creatorSold: false,
            buyers: new Map(),
            outsideBuy: 0n,
            outsideSell: 0n,
            lastTradeSlot: e.slot,
            createPrice: vt > 0 ? Number(e.virtual_quote_reserves) / vt : null,
          });
        } else if (e.event === 'TradeEvent') {
          let l = launches.get(e.mint);
          if (!l) {
            l = {
              createdSlot: e.slot,
              creator: e.creator,
              devCreateBuy: 0n,
              creatorSold: false,
              buyers: new Map(),
              outsideBuy: 0n,
              outsideSell: 0n,
              lastTradeSlot: e.slot,
              createPrice: null,
            };
            launches.set(e.mint, l);
          }
          l.lastTradeSlot = e.slot;
          const amt = BigInt(e.sol_amount || '0');
          if (e.is_buy) {
            if (e.user === l.creator) {
              if (e.slot === l.createdSlot) l.devCreateBuy += amt;
            } else if (e.slot - l.createdSlot <= params.maxAgeSlots + 9) {
              l.buyers.set(e.user, (l.buyers.get(e.user) ?? 0n) + amt);
              l.outsideBuy += amt;
            }
          } else if (e.user === l.creator) {
            l.creatorSold = true;
          } else if (e.slot - l.createdSlot <= params.maxAgeSlots + 9) {
            l.outsideSell += amt;
          }
        }
      }
      for (const f of batch.fills) {
        if (f.side !== 'buy') continue;
        if (f.status === 'filled') bought.add(f.mint);
        else attempted.delete(f.mint);
      }
      if (launches.size > 4000) {
        for (const [mint, l] of launches) {
          if (slot - l.createdSlot > 64 && !state.positions.has(mint)) launches.delete(mint);
        }
      }

      const pending = pendingSides(state);

      // Exits first: freeing a position slot beats a new entry.
      for (const [mint, pos] of state.positions) {
        let h = held.get(mint);
        if (!h) held.set(mint, (h = { sinceSlot: slot, peakRatio: 0 }));
        if (pending.get(mint)?.has('sell')) continue;
        const curve = state.curves.get(mint);
        if (curve?.complete) continue;
        const ratio = valueRatio(state, mint);
        if (ratio !== null && ratio > h.peakRatio) h.peakRatio = ratio;
        const launch = launches.get(mint);
        const age = slot - h.sinceSlot;
        const quiet = launch ? slot - launch.lastTradeSlot : 0;

        let exit = false;
        if (launch?.creatorSold) exit = true;
        else if (ratio !== null && ratio <= params.hardStopAt) exit = true;
        else if (ratio !== null && ratio >= params.takeProfitAt) exit = true;
        // Trailing guard: a position that was up >=9% and gave back
        // most of it leaves now instead of riding to the hard stop.
        else if (ratio !== null && h.peakRatio >= 1.09 && ratio <= 1.01) exit = true;
        else if (age >= params.maxHoldSlots) exit = true;
        else if (age >= 2 && quiet >= params.staleSlots) exit = true;

        if (exit && orders.length < orderCap && pos.token_amount > 0n) {
          orders.push({
            side: 'sell',
            mint,
            token_amount: pos.token_amount,
            max_slippage_bps: params.sellSlippageBps,
          });
        }
      }
      for (const mint of [...held.keys()]) {
        if (!state.positions.has(mint) && !pending.has(mint)) held.delete(mint);
      }

      // Entries.
      const elapsedShare = firstSlot === null ? 0 : (slot - firstSlot) / params.windowSlots;
      const lateAndBanked =
        elapsedShare >= params.lateStopShare && bought.size >= params.lateStopMints;
      if (!lateAndBanked) {
        const tier = paceTier(slot);
        const s = screen(tier);
        const candidates: { mint: string; score: number }[] = [];
        for (const [mint, l] of launches) {
          if (attempted.has(mint) || state.positions.has(mint) || pending.has(mint)) continue;
          const age = slot - l.createdSlot;
          if (age < 0 || age > s.maxAge) continue;
          if (l.creatorSold || l.devCreateBuy > s.devCap) continue;
          // No CreateEvent seen = age/dev/run-up unknown; only the
          // last-resort pace tier may touch such a mint.
          if (l.createPrice === null && tier < 2) continue;
          if (l.buyers.size < params.minBuyers || l.buyers.size > s.maxBuyers) continue;
          if (l.outsideBuy > 0n) {
            if (Number(l.outsideSell) / Number(l.outsideBuy) > s.sellRatio) continue;
            let top = 0n;
            for (const v of l.buyers.values()) if (v > top) top = v;
            // Concentration only bites with >=2 buyers: a lone buyer is
            // 100% by construction and the band already allows one.
            if (l.buyers.size >= 2 && Number(top) / Number(l.outsideBuy) > s.buyerShare)
              continue;
          }
          const curve = state.curves.get(mint);
          if (!curve || curve.complete) continue;
          if (curve.real_quote_reserves < s.floor) continue;
          if (l.createPrice !== null && curve.virtual_token_reserves > 0n) {
            const price =
              Number(curve.virtual_quote_reserves) / Number(curve.virtual_token_reserves);
            if (price / l.createPrice > s.runup) continue;
          }
          // Rank: reserve is both signal and stake (1% cap), nudged by
          // buyer diversity so equal-reserve launches prefer breadth.
          const score =
            Number(curve.real_quote_reserves) * (1 + 0.04 * Math.min(l.buyers.size, 4));
          candidates.push({ mint, score });
        }
        candidates.sort((a, b) =>
          a.score !== b.score ? b.score - a.score : a.mint < b.mint ? -1 : 1,
        );
        let committed = state.committedPositionCount();
        let freeCash = state.freeCashLamports();
        const txFee = state.txFeeLamports();
        for (const c of candidates) {
          if (orders.length >= orderCap) break;
          if (committed >= state.hello.caps.max_open_positions) break;
          const cap = state.maxBuyLamports(c.mint);
          const stake = cap < sol(params.stakeCapSol) ? cap : sol(params.stakeCapSol);
          if (stake < sol(params.minBuySol)) continue;
          if (stake + txFee > freeCash) continue;
          orders.push({
            side: 'buy',
            mint: c.mint,
            quote_lamports: stake,
            max_slippage_bps: params.buySlippageBps,
          });
          attempted.add(c.mint);
          committed += 1;
          freeCash -= stake + txFee;
        }
      }

      return orders.slice(0, orderCap);
    },
  };
}
