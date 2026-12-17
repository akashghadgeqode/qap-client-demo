# Architecture

The demo runs the **real Qode app (React)** inside an iframe, against a **fake backend**, inside a guide page with a sidebar.

```
index.html  -> src/host/main.tsx      the guide page: sidebar (journeys, steps, why, what-if, tasks) + browser frame
frame.html  -> src/frame/entry.ts     fetches the states this screen needs, then:
               src/frame/boot.ts      fake backend, network kill-switch, storage, clock, view-only lock (runs before the app)
               src/frame/frame.tsx    mounts the real app's investor routes, replays clicks (story), reports to the host
               src/frame/fixtures.ts  answer table matching ("METHOD /path", $status/$body, $pending, $seq)
```

## The app code: a snapshot
- `npm run snapshot` (`tools/snapshot.cjs`) copies a committed ref of qap-frontend (default `origin/dev`) into `app-src/` with
  `git archive`, and links `app-src/**/node_modules` to qap-frontend's (junctions). `app-src/SNAPSHOT.json` records the commit.
  Current: **origin/dev e76a151 (14 Dec 2026)**. Run `git fetch` in qap-frontend first to get newer code.
- The guide never imports from the live qap-frontend folder (it may hold unfinished work on another branch).
- Safety: snapshot.cjs unlinks the junctions before deleting `app-src`, so deleting never reaches into qap-frontend.

## Screen data: "states"
- A **state** = everything one screen needs: `{ title, route, search, now (frozen clock), signedIn, holdTimers, localStorage,
  api (answers), apiAfterWrite, steps (clicks to reach it), expectText (words the checker expects) }`.
- `tools/pull-states.cjs` builds `src/data/states.json` (generated, git-ignored, ~114 MB) from every state a journey points at:
  - `"<area>/<id>"` → from `C:\Users\admin\Desktop\qap-states\states\<area>.json` (recorded 30 Nov 2026 — **stale for top up,
    withdraw, margin**; still used by the other journeys and the Every-screen catalogue). Sample people become Akash.
    `fixSteps` maps renamed buttons; `brokerMatchesChecklist` keeps the top bar consistent with the Getting started checklist.
  - Generated prefixes, built from the current app/backend code: `wd/` → `tools/withdraw-gen.cjs` (from the app's
    `features/withdrawal/samples.ts`), `tu/` → `tools/topup-gen.cjs`, `mm/` → `tools/margin-gen.cjs` (the last two are being
    written now — see 06). A generator exports `build(key, appBase, myAlgosBase) -> state | null`.
  - `src/data/app-base.json` = answers the signed-in app asks for everywhere (notifications, broker status, …).
  - Env hooks for parallel builds: `STATES_OUT=<file>` (pull-states output), `STATES_JSON=<file>` (build input).
  - `tools/prebuild.cjs` (run by `npm run build`) makes the snapshot and states.json when missing.
- **Split loading**: the build plugin `split-states` emits one file per state to `dist/states/<area>__<id>.json` (618 files).
  `src/frame/entry.ts` fetches only what the screen needs (story: the step's chosen state; sandbox: every step's first state
  plus states named in `sandboxAfter` / `sandboxStart` / `sandboxOnCall`), puts them on `window.__demoStates`, then imports
  the frame. App bundle went from 67 MB to 2.7 MB. A screen whose file can't load shows "This screen could not load…".

## Fake backend (boot.ts)
- Replaces `fetch`; answers from `window.__demoFixtures` (no added delay: `LATENCY_MS = 0`). Unanswered GET → 404 + console
  `[qap-demo] no answer for GET …`; unanswered non-GET → 200 `{}`.
- Blocks XHR, WebSocket, EventSource, sendBeacon, service workers, `window.open`; `confirm()` → yes, `alert()` silent.
- In-memory localStorage/sessionStorage per load; signed-in session `qode.session` when the state says so; frozen `Date`.
- **apiAfterWrite**: after the first non-GET (except read-only POSTs `/returns/indices`, `/activity/page`), GETs switch to it.
- **Sandbox extras** (only with `free=1`): merges every step's usual answers; a typed login code returns a signed-in Supabase
  session (`POST/GET /dummy/auth/v1/…`); `sandboxStart`, `sandboxAfter`, `sandboxOnCall` (see 03).
- Reports to the host via `postMessage({type:"qap-demo", …})`: `route`, `call` + `status`, `reached` (checklist text rules),
  `phase` (playing/ready).
- Env in the build is dummy (`VITE_SUPABASE_URL=http://localhost:0/dummy`, `VITE_API_URL=http://localhost:0`).

## Build plugins (vite.config.ts)
- `resolve-from-repo`: bare imports resolve inside app-src.
- `client-rollout`: forces `TOP_UP_WITHDRAW_STAFF_ONLY = false` in the app's `lib/rollout.ts` so clients see Top up / Withdraw.
- `fake-oauth`: makes the app's `signInWithOAuth` call `window.__qapDemoOAuth` (frame.tsx) — Continue with Google/Microsoft
  skip the provider page, store the session and open the app's real `/auth/callback`.
- `split-states`: see above. `sub-path`: makes FAQ pictures load under `/qap-client-demo/` and emits `.nojekyll`.
- `publicDir` = the app's `apps/web/public` (FAQ pictures, legal PDFs).

## Replay (frame.tsx, Guided story only)
- Plays a state's `steps`: click by visible text (waits for the button to be enabled; after 4 s clicks it even if disabled),
  type by label, check, select, wait, freeze (holds brief states like "Confirming…").
- Timings: start 150 ms, "settled" after 120 ms without DOM changes (max 2 s), expected words checked every 50 ms (max 8 s).
- Then posts `phase: ready` with failed steps, missing words and unanswered calls (used by tools/check.cjs).

## Guide page (main.tsx)
- Address `#j=<journey>&s=<step>&m=story|sandbox&c=<choices JSON>` holds the whole view (shareable links).
- The app is laid out at 1920×1080 and scaled to fit (ResizeObserver).
- Sections: Journeys (GUIDED, `src/journeys/index.ts`); Every screen (catalogue, `src/journeys/catalog.json`, generated by
  `tools/gen-catalog.cjs`) — currently shown in Guided story only (local change, not yet pushed; see 06).
