# Task A progress

(no entries yet — the agent appends here)
## 2026-12-17 (1) — Generator written
Done: wrote tools/topup-gen.cjs (prefix tu/). States: amount, open-request, typed, below-min, margin-ok/-covered/-buffer/-short, confirm-ticked/-unticked, submitted, submitted-after, pending, cancelled, locked, late, approved, disapproved, rms, met, still-short, live, rejected-530, not-processed.
Decisions: the figures come from the backend engine (QYE+ ideal 20/50/80, Alert 15/30/60, buffer 0.5%). The clock is Thu 17 Dec 2026, 11:30 IST. RMS value 50,00,000, day PnL +40,000 (current 50,40,000), top-up 10,00,000. The 4:10 check value is 59,40,000 (PnL -60,000). Cash short → add Rs 3,88,000 (ideal). The table rows are at Alert, as the backend stores them.
The backend has no top-up minimum (only amount > 0), so "below minimum" = Rs 0 with Continue off.
Verified: NOT verified yet.
Next: sanity-check the numbers, rewrite src/journeys/topup.ts, pull-states, build, check, sandbox.
## 2026-12-17 (2) — Journey written, states pulled
Done: rewrote src/journeys/topup.ts (9 steps; 1-6 client doneWhen, 7-9 later). sandboxOnCall now points at tu/pending.
Verified: `STATES_OUT=<SCRATCH>/states-b1.json node tools/pull-states.cjs` → 642 states, no PROBLEMS.
Next: vite build to <SCRATCH>/dist-b1, serve on 5211, plan + check topup, screenshots, sandbox click-through.
## 2026-12-17 (3) — Verified (resumed in a new session)
Verified: pull-states (no tu problems), vite build, `check.cjs topup` → all ok on a fresh server (port 5230). Sandbox click-through NOT done yet.
Note: port 5211 may still hold a stale server from the dead agent (old build) — use another port.

## Visual review of Top up screenshots (24 shots, shots-topup), 17 Dec 2026
Done: looked at every png. No login/blank/error pages. Times (2:00 PM, 4:10 PM, 5:30 PM), "account value" wording and figures (50,00,000 allocated; 50,40,000 current; +10,00,000; 60,40,000 new; 59,40,000 check value; 3,88,000 then 1,88,000; 49,40,000 kept) are consistent with topup.ts and the backend maths in topup-gen.cjs (day PnL explains 50,40,000 vs 59,40,000/49,40,000).
Verified OK: open-amount, open-open, amount-typed, amount-belowMin, margin-ok/covered/buffer/short, submit-before/after, cancel-waiting/cancelled/locked/late, check-approved/short/noData, refresh-met/short, outcome-live/cancelled/notProcessed.
Unfixed minor issues (screenshot/state, no repo change made):
1. confirm-ticked and confirm-unticked PNGs are identical and cropped at the amber box: the checkbox and Confirm button are below the fold, so the ticked/unticked state is not visible. Fix: scroll the modal to bottom before the shot (tools/check.cjs), or the journey screens may be right but unproven.
2. margin-short PNG is cropped: Go to broker and Total top-up not visible (needs scroll). Add-cash 1,58,000 + collateral 2,20,000 shown.
3. refresh-met: algo row still says "Top up disapproved" under Subscribed while the green banner says approved (state keeps open=disapproved). Cosmetic inconsistency.
4. Banner 1 headline "add 3,88,000" vs table Cash shortfall 91,000 (Alert-level table vs cash_to_add to ideal). Matches real backend (documented in docs/flows/topup.md section 4); the still-short banner keeps the same table with 1,88,000.
5. outcome-live shows only the Manage menu (allocated 59,40,000), not a Closed row; acceptable but weak proof of "goes live".
No files edited, no rebuild done.
