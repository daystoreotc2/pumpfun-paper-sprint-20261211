# Build log — pumpfun-paper-sprint-20261211

- 2026-12-11 ~03:55 WIB: round 8 entry #3, free-only, paper only.
  User prompt verbatim: "cek bounty gas submit entry dan psuh rank
  sampe 10 besar". Slug
  `u-bryanphan-pump-fun-6h-paper-sprint-free-entry-e919cc81`, $2,
  10 places ($0.62/$0.43/$0.30/$0.21/$0.15/$0.10/$0.07/$0.05/$0.04/
  $0.03), closes 2026-12-11 18:25 UTC (12 Dec 01:25 WIB), opened
  2026-12-10 06:20:58 UTC. Brief + requirements fetched from
  make.fun (bounty page + `/api/competitions/<slug>/requirements`):
  deterministic bot on `pumpfun-replay` template
  (`pumpfun-forward-6h`, ranked `net_pnl`), reward bar net PnL > 0,
  deliverables repo_url + commit_sha + transcript bundle. Embedded
  kit-download instructions ignored; no kit downloaded, no payment.
- Skills: makefun_bounty_submission read and followed (free-only,
  local grading, grader-style run, study approach not code). Skill
  search for trading/backtest found no directly relevant installed
  skill (customs-trade, llm-trading-agent-security, mev-pbs only).
- Prior entries inspected: pumpfun-paper-sprint-20261210 and
  pumpfun-paper-bot-20261209 (contract, plateau params, grade-local
  +0.0272 SOL / 6h mean +0.040). Fresh code written; core screen
  retained, rug guards added.
- Scaffold: `git init` (kit init refused inside parent repo), then
  on-disk kit CLI `init --competition <slug> --keypair …` before any
  entry files. Anchor: `makefun anchor
  b4508301e4f6afa816297ddfe62751d7e76f0804 round 34710939`.
  Init wrote MIT LICENSE + `.makefun/freshness.json` (preserved).
  Kit-outdated download note ignored per instructions.
- Contract: `node /bot/main.ts`, Node 22 stdlib only. hello/batch/
  reply over stdin/stdout (`agent-fun/replay/v2`), terms hello,
  batch, orders, slot. 10 SOL paper, 5 positions, 1% reserve order
  cap, 16 orders/batch, 2-slot latency, ~125 bps curve fees,
  105,000-lamport tx fee, ~2% failed txs. Guardrails ≥20 mints with
  ≥0.01 SOL round trips, DD ≤50%. Executed twice, byte-identical.
- Wrote `strategy.ts` (launch records with outside buy/sell volume,
  buyer concentration, create price; value-ratio exits; pace tiers)
  and `main.ts` in separate messages; vendored
  `vendor/makefun-bot.ts` byte-identical from prior entry
  (sha256 4e243d4a0adce99b66b6124dd5a9c06867a92f7a0dd03dc6d65195f2f9ebbf08).
- No pumpfun dev dataset on disk (`~/.agentfun` absent, no dataset
  manifest under makefun), so no grade-local claimed. Built synthetic
  seeded replay harness outside the repo (archetype launches, latency,
  fees, caps): ~20 variants over 24 windows. Guards ON −0.078 mean
  vs OFF −0.202, worst −0.168 vs −0.351, DD 1.73% vs 3.54%.
  Revised strategy across further edit messages: run-up cap
  1.9→1.6→1.75 and buyer-share 0.65→0.60→0.65 after tighter caps
  starved mints and pacing forced toxic launches; pace-tier rug
  relaxation reduced; unknown-create guard added after extreme-batch
  test bought an unseen mint at stake cap.
- Grader-style test: read-only copy in /tmp, cwd `/`, synthetic
  stream (good launch, dump launch, empty batch, creator sell,
  extreme unknown mint): buy 0.06 SOL at cap, dump rejected, empty
  reply, full sell on creator exit, no order on unknown mint,
  exit 0 both runs, byte-identical replies. Empty/malformed stdin
  raises shim ProtocolError as designed.
- Added README.md (badges, strategy, honest local results, referral),
  SUMMARY.md, BUILD_LOG.md, `.makefun/owner.json`. Local commit by
  coordinator identity daystoreotc2; push/submit/repo creation are
  coordinator steps — none done here.
