# Commands: run, build, check, publish

All commands from `C:\Users\admin\Desktop\qap-client-demo` (Git Bash). Nothing to install: tools come from `../qap-frontend/node_modules`.

## Update the app code and data
```
git -C ../qap-frontend fetch origin          # read-only
node tools/snapshot.cjs                      # app-src/ = qap-frontend origin/dev (prints the commit)
node tools/pull-states.cjs                   # src/data/states.json from the journeys' states (must print no PROBLEMS)
node tools/gen-catalog.cjs                   # only to regenerate the Every-screen catalogue from qap-states
```

## Build and serve locally
```
node ../qap-frontend/node_modules/vite/bin/vite.js build     # -> dist/   (npm run build also runs tools/prebuild.cjs)
node tools/serve.cjs dist 5191                               # http://localhost:5191  (press Ctrl+F5 after rebuilds)
```
- Port 5190 may be held by an old stray Vite dev server (pid 7192 at one point); use 5191. Don't use Vite's dev server (it can't
  load React from qap-frontend).
- The machine runs low on memory (VS Code ~13 GB); background servers sometimes get killed — just restart them.
- Parallel builds: `STATES_OUT=<f> node tools/pull-states.cjs` and `STATES_JSON=<f> vite build --outDir <dir> --emptyOutDir`.

## Check (headless Chromium, playwright-core from the npx cache)
```
node tools/plan.cjs                                          # every step × outcome -> tools/plan.json
DEMO_URL=http://127.0.0.1:5191 node tools/check.cjs <journeyId> [--shots <dir>]   # must end "all ok"
node tools/shot-host.cjs <dir> "<host hash>" …               # screenshots of the guide page
```
- All 9 guided journeys: loop over `signup login getting-started broker deploy my-algos topup withdraw unsubscribe` (~3 min).
- Catalogue areas: `all-inv-auth all-inv-market all-inv-my-algos all-inv-topup-eod all-withdrawal all-inv-margin
  all-inv-portfolio all-inv-reports all-inv-account all-inv-help` (~600 screens, slow).
- "all ok" only means no failed click / unanswered call / page error / missing expected word. Look at screenshots for content.
- Sandbox checklists: scripted click-throughs (examples were in the session scratchpad; write new ones like tools/check.cjs,
  open `frame.html#j=<id>&s=<first>&c={}&free=1`, collect `reached`/`call`/`route` messages).

## Publish to GitHub Pages (only when Akash says push)
```
git add <files> && git commit -m "<message, no Claude lines>" && git push origin main
export GIT_INDEX_FILE="$(pwd -W)/.git/deploy-index"; rm -f "$GIT_INDEX_FILE"
git --work-tree=dist add -A . && git --work-tree=dist rm -q --cached sw.js     # never publish the app's service worker
TREE=$(git write-tree)
C=$(git commit-tree $TREE -p origin/deploy -m "Built guide (from main $(git rev-parse --short HEAD), app origin/dev <sha>)")
unset GIT_INDEX_FILE; git push origin $C:refs/heads/deploy
```
- `deploy` holds only the built site (plus `.nojekyll`). Pages updates in 1–2 minutes; confirm by comparing
  `assets/index-*.js` in `dist/index.html` with `curl -s https://akashghadgeqode.github.io/qap-client-demo/`.
- Build first (and check) so `dist/` is current. Don't push `dist` from a build with someone else's half-done edits.
