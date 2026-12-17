# qap-client-demo — handover docs

Start here if you are an agent (or person) picking this project up. **Resuming work? Read [HANDOVER.md](HANDOVER.md) first.**
Read in this order:

| File | What it covers |
|---|---|
| [01-rules.md](01-rules.md) | **Hard rules**: what you may and may not do (git, backend, browser, people). Read first. |
| [02-architecture.md](02-architecture.md) | How the demo works: snapshot, frame, fake backend, states, journeys, guide page, build plugins. |
| [03-modes-and-checklist.md](03-modes-and-checklist.md) | Guided story vs Sandbox, the Sandbox task checklist, view-only story, every journey field. |
| [04-commands-build-publish.md](04-commands-build-publish.md) | Run, build, check, and publish to GitHub Pages (the `deploy` branch). |
| [05-journeys.md](05-journeys.md) | Every journey: steps, data source, sandbox start, known limits. |
| [06-status-and-open-work.md](06-status-and-open-work.md) | **Where things stand now**: work in progress, open questions, known issues, app bugs found. |
| [07-history.md](07-history.md) | What was decided and why (so you don't undo it). |
| [flows/](flows/) | The current product flows mapped from the code: [topup.md](flows/topup.md), [reduce.md](flows/reduce.md), [margin.md](flows/margin.md). |
| [agent-brief-build-journey.md](agent-brief-build-journey.md) | The brief given to agents that build one journey (reuse it). |
| [agent-brief-map-flow.md](agent-brief-map-flow.md) | The brief given to agents that map a product flow from the code (read-only). |

Quick facts:
- Live site: https://akashghadgeqode.github.io/qap-client-demo/ (GitHub Pages, branch `deploy`).
- Repo: https://github.com/akashghadgeqode/qap-client-demo (public). Source on `main`, built site on `deploy`.
- Local: `C:\Users\admin\Desktop\qap-client-demo`. Depends on `C:\Users\admin\Desktop\qap-frontend` (tools, node_modules, git history)
  and, for regenerating data, `C:\Users\admin\Desktop\qap-states` and `C:\Users\admin\Desktop\qap-backend` (read-only).
- Owner: Akash (akashghadgeqode). Audience: Qode clients and investors. Desktop screens only, shown at 1920×1080.
