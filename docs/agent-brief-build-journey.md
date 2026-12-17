# Brief: build ONE guided journey from the current code (qap-client-demo)

Project: `C:\Users\admin\Desktop\qap-client-demo` — a static guide that runs the REAL Qode app (React, snapshot of qap-frontend
origin/dev e76a151 in `app-src/`) inside an iframe against a fake backend. Read `README.md` and `src/journeys/types.ts` first.
Tooling comes from `../qap-frontend/node_modules` (vite, esbuild).

Decisions already made by the user (do not ask again):
- Backend flags are ON (staging default): `TOPUP_EOD_ENABLED` (end-of-day top-up) and `MARGIN_MONITOR_ENABLED`.
- Show Top up / Withdraw / Reduce to clients (the build already forces `TOP_UP_WITHDRAW_STAFF_ONLY = false`; profiles are `is_admin:false`).
- Wording "account value"; all times from the backend (2:00 PM cut-off, data 3:50, RMS 4:00, check 4:10 PM, 5:30 PM deadline …).
- Do NOT use the old 30 Nov qap-states recordings for these flows (stale). Build answers from the current code: the app's own
  samples/mocks (e.g. packages/core/src/hooks/marginMock.ts, ?mockTopup, features/withdrawal/samples.ts) and backend shapes
  (read backend with `git -C C:\Users\admin\Desktop\qap-backend show origin/staging:<path>` — read only).

## How journeys and states work
- A journey (`src/journeys/<x>.ts`) has steps; each step has `variants` (outcomes) pointing at a state key `"<prefix>/<key>"`.
  First variant = the usual (happy) path. `stops: true` on a variant = dead end in story mode. Use helper `v()` from `./helpers`.
- A state = `{ title, description, route, search, now (ISO, frozen clock), signedIn, holdTimers, localStorage, api, apiAfterWrite, steps, expectText }`.
  `api` keys are `"METHOD /path"` (query allowed, ":param" patterns allowed; values may use `$status/$body`, `$pending`, `$seq` — see
  `src/frame/fixtures.ts`). `steps` = clicks/typing the replay does to reach the screen (see `Play` in `src/frame/boot.ts`:
  click {text, within?}, type {label, value}, check {label}, clickSel {sel}, select, key, wait {ms}, freeze). `expectText` = words
  that must be on screen (the checker reports any missing). `apiAfterWrite` = answers that replace GETs after the first non-GET.
- Generated states: `tools/pull-states.cjs` maps prefix -> generator (`wd` -> tools/withdraw-gen.cjs, `tu` -> tools/topup-gen.cjs,
  `mm` -> tools/margin-gen.cjs). A generator exports `build(key, appBase, myAlgosBase) -> state | null`. Study withdraw-gen.cjs
  (it loads app samples with esbuild and builds the request lifecycle states) as the model. appBase = src/data/app-base.json
  (what the signed-in app asks for everywhere); myAlgosBase = old My Algos defaults (generic; override what you need).
- Sandbox (happy path only, no replay) merges every step's first-variant answers; checklist rules per step: `doneWhen`
  ({text:[..], route?} | {call} | {route:[..]}) for things the client does, `later: "short reason"` for things that happen later.
  Optional journey fields: `sandboxFrom`, `sandboxAfter`, `sandboxStart`, `sandboxOnCall` (see types.ts). Keep sandbox working
  for the client steps (verify the checklist ticks).
- Story stops `why` text: plain English, short, client/investor audience. Each step: title, why, ask ("When …, the backend…"), variants.

## Build & verify (required — never claim it works without this)
Parallel agents build at once: NEVER touch `dist/`, `src/data/states.json`, ports 5190/5191.
1. `cd C:/Users/admin/Desktop/qap-client-demo && STATES_OUT=<SCRATCH>/states-<name>.json node tools/pull-states.cjs`
   (prints PROBLEMS for missing keys — yours must be none; other journeys' problems from agents mid-edit can be ignored).
2. `STATES_JSON=<SCRATCH>/states-<name>.json node ../qap-frontend/node_modules/vite/bin/vite.js build --outDir <SCRATCH>/dist-<name> --emptyOutDir`
   (note: the frame now imports states via files emitted from STATES_JSON; frame.html loads src/frame/entry.ts).
3. Serve: `node tools/serve.cjs <SCRATCH>/dist-<name> <PORT>` in background; stop it at the end.
4. Story check of every step × outcome: `node tools/plan.cjs` then
   `DEMO_URL=http://127.0.0.1:<PORT> node tools/check.cjs <journeyId>` → must end with `all ok` (it reports failed replay steps,
   unanswered calls, page errors, missing expected words). Use `--shots <SCRATCH>/shots-<name>` and LOOK at several screenshots
   (Read tool on the png) to make sure screens show the right thing (right times, wording, figures) — not just "ok".
5. Sandbox: headless click-through of the happy path at `frame.html#j=<id>&s=<first>&c={}&free=1` (playwright-core from
   `%LOCALAPPDATA%/npm-cache/_npx/9833c18b2d85bc59/node_modules/playwright-core`, chrome-headless-shell under
   `%USERPROFILE%/AppData/Local/ms-playwright/chromium_headless_shell-1228`, see tools/check.cjs), collecting
   `{type:"qap-demo", reached|call|route}` messages; every client `doneWhen` must tick in order.

## Hard rules
- Edit ONLY the files listed in your task. If a shared file (types.ts, boot.ts, frame.tsx, main.tsx, pull-states.cjs, vite.config.ts,
  index.ts, catalog) needs a change, describe it precisely in your report instead.
- No git commands that change anything. Never call a real server or database. qap-backend is read-only.
- Times are IST and must match the backend constants. Figures must be internally consistent (shortfalls add up, dates line up with the frozen clock).

## Report (concise)
- Steps and outcomes built (step → variants → state keys), what's client vs later.
- Check result (paste the `all ok` line or failures), sandbox tick order, what you looked at in screenshots.
- Anything you could not make work, any shared change needed, any app bug noticed.
