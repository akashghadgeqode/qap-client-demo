# Brief: map one product flow from the CURRENT code (research only, no edits)

Goal: we are building guided client journeys (a demo that runs the real app UI against a fake backend). You map ONE flow
precisely from the current code so we can design journey steps and fake backend answers that match today's behaviour.

Sources (READ ONLY — never edit, commit, checkout, switch branches, stash, or run anything that writes):
- Frontend, current dev (e76a151, 14 Dec 2026): `C:\Users\admin\Desktop\qap-client-demo\app-src` (a clean copy of
  qap-frontend origin/dev; app in apps/web/src, shared code in packages/core and packages/ui).
- Backend, current staging (16d40cb, 16 Dec 2026): read with `git -C C:\Users\admin\Desktop\qap-backend show origin/staging:<path>`
  and `git -C ... ls-tree -r --name-only origin/staging` / `git grep <pattern> origin/staging`. The working folder may be on another
  branch — always read origin/staging. Never call any server or database.
- Old recorded screens (outdated, 30 Nov; useful only to see shapes): `C:\Users\admin\Desktop\qap-states\states\<area>.json`
  and the existing demo journeys in `C:\Users\admin\Desktop\qap-client-demo\src\journeys\`.

Deliver a report (markdown, written to the file named in your task, and a short summary as your final answer):
1. **Client-visible flow, step by step** (investor side only, desktop): each screen/dialog/banner the client sees, in order,
   what they click/type, and what decides the next screen. Include entry points (where the flow starts in the app).
2. **Timeline** — cut-offs and scheduled jobs with exact times (IST) and days (trading days, T-1, holidays/Muhurat), and
   which request stages/statuses change at each time. Name the backend constants/files.
3. **Backend endpoints** the frontend calls in this flow: method + path, request body, response shape (fields that matter),
   and the error/edge answers (status codes, error codes, messages) — with file references.
4. **States & outcomes**: every request status/stage and banner/notice variant the client can see (e.g. pending, accepted,
   rejected with/without shortfall, cancelled, done), with the exact user-facing wording from the frontend where possible.
5. **What changed vs the old recorded screens** (qap-states 30 Nov): timings, wording ("capital" -> "account value"),
   new/removed steps — so we know which old states are stale.
6. **Proposed journey**: a list of 5–10 guided steps for a client/investor demo (happy path first), each with: title,
   one-line plain-English "why", the screen, and 1–4 "what if the backend…" outcomes worth showing. Mark which steps are
   things the client does vs things that happen later (scheduled checks, Qode team actions).
Be precise and cite file paths (and backend function names). Do not guess: if something is unclear, say so.
