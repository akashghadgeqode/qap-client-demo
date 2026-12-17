# HANDOVER — pick up here (last updated 17 Dec 2026)

If you are a new agent/session: read `docs/01-rules.md` first, then this file. Everything else is in `docs/README.md`.

## Checkpoints
Latest progress is in `docs/checkpoints/log.md` (and `task-A/B/C.md` for the parallel builds). Read the newest entry
first; append one when you finish something or before you stop (format in `docs/checkpoints/README.md`).


## UPDATE (17 Dec, second account session) — read this first
- A, B, C are BUILT: topup.ts/topup-gen.cjs, withdraw.ts/withdraw-gen.cjs, margin.ts/margin-gen.cjs. `tools/check.cjs` → all ok for topup, withdraw, margin, signup, login, gettingStarted, broker (deploy, myAlgos, unsubscribe were still being re-checked).
- Still to do: D (finish re-check of all 10 journeys + screenshot review of every Top up / Reduce / Margin outcome), E (catalogue refresh, agent was running; files tools/gen-catalog.cjs, src/journeys/catalog.json), F (docs 05/06 + this file), sandbox click-through of the 3 new journeys (Akash: later), G publish only when told.
- How to rebuild/check: see docs/agent-brief-build-journey.md. Use ports 5230+ (5211 may hold a stale server from a dead agent). Scratch: C:\Users\admin\AppData\Local\Temp\claude\s\881567855857\scratchpad.

## Where things stand
- Live: `main` 6f848be / `deploy` 002ab46 (app origin/dev 28aa319). All 9 guided journeys pass.
- Local, uncommitted (see `git status`): docs/ + CLAUDE.md, Every screen re-enabled in Guided story (src/host/main.tsx),
  app snapshot updated to origin/dev **e76a151**, generator hooks (tools/pull-states.cjs, vite.config.ts), Margin journey
  placeholder (src/journeys/margin.ts, registered in index.ts).
- **In progress**: three journeys being built from the current code. Agreed steps: `docs/05-journeys.md`.
  Flow details: `docs/flows/topup.md`, `reduce.md`, `margin.md`. Brief: `docs/agent-brief-build-journey.md`.

## The remaining tasks (each can be given to a separate agent)
Give each agent: "Read and follow docs/agent-brief-build-journey.md" + its task below. Each uses its own build folder and port.

| # | Task | Files it may edit | Port | Done when |
|---|---|---|---|---|
| A | Build **Top up** (9 steps) | src/journeys/topup.ts, new tools/topup-gen.cjs (prefix `tu/`) | 5211 | `tools/check.cjs topup` → all ok; screenshots show 2:00/4:10/5:30 PM and "account value"; sandbox ticks; Pending row (sandboxOnCall) still works |
| B | Build **Reduce / Withdraw** (10 steps) | src/journeys/withdraw.ts, tools/withdraw-gen.cjs (prefix `wd/`) | 5212 | check all ok; times 4:10 PM (samples say 16:30 → rewrite to 16:10); request life after placing covered |
| C | Build **Margin monitor** (9 steps) | src/journeys/margin.ts, new tools/margin-gen.cjs (prefix `mm/`) | 5213 | check all ok; serve real API answers (/checksegments etc.), not ?mockMonitor; sandbox starts at Warning |
| D | **Integrate** (after A–C) | anything needed, carefully | 5191 | `node tools/pull-states.cjs` no PROBLEMS; build; check all 10 guided journeys on e76a151 (wording "account value", 2:00 PM cut-offs may break old expected words — fix); sandbox checklists still tick |
| E | **Catalogue** (optional) | tools/gen-catalog.cjs, catalog.json | — | stale Top up / Withdraw / Margin areas replaced by the new generated states; run the catalogue check (docs/04) |
| F | **Docs** | docs/05, docs/06, this file | — | updated with what A–E produced |
| G | **Publish** — only when Akash says "push" | — | — | steps in docs/04; no Claude attribution |

How to tell if A–C are already done: does `tools/topup-gen.cjs` / `tools/margin-gen.cjs` exist, do the journey files have the
agreed steps, and does `DEMO_URL=… node tools/check.cjs <id>` end "all ok"? If a file is half-written, finish it rather than restart.

## Open decisions for Akash
- Commit/push the docs now or with the journeys.
- App bugs found while mapping (list in docs/06) — report to the team?
