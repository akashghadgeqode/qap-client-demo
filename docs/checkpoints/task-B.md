# Task B progress

(no entries yet — the agent appends here)
# Task B: Reduce allocation (withdraw) journey

## 2026-12-17 start: research done, nothing written yet
Done: read build-brief.md, flow-reduce.md, withdraw.ts, withdraw-gen.cjs, app-src withdrawal page/banners/requestTime/tables/MyAlgos/ManageAlgoPopup/MarginAlerts, backend staging 16d40cb (withdrawal_engine, withdrawal_requests, routers/capital, db/capital).
Decided:
- Generator loads samples.ts and rewrites "T16:30:00+05:30" -> "T16:10:00+05:30" and "Non-cash collateral" -> "Collateral margin" (backend ROW_TEXT).
- New wd/ keys: start-manage, start-banner (margin warning), start-locked (stopped -> Withdraw locked), req-placed, req-changed (PUT, $seq check), req-cancelled, req-placed-locked, req-confirmed, req-released, req-declined (banner), req-being-checked (RMS), replace-confirmed, replace-declined, replace-too-late, req-done.
- Requests built like backend _req (stage, cancellable_until, withdrawal.shown, amount = current-new). Pending list includes accepted+approved (OPEN_SQL).
- Errors use backend bodies (503 data_unavailable, 409 holdings_changed/snapshot_expired/open_request).
Verified: NOT verified (nothing built yet).
Next: write tools/withdraw-gen.cjs, then src/journeys/withdraw.ts (10 steps), pull-states to SCRATCH/states-b2.json, build to SCRATCH/dist-b2, serve on 5212, check.cjs withdraw, sandbox.

## 2026-12-17 generator changed
Done: rewrote tools/withdraw-gen.cjs (16:30->16:10, Collateral margin rename, OTHER keys for start/lifecycle/replace/done, backend-shaped requests and errors). Old REQS keys replaced by OTHER (req-declined-value dropped: value_fell rule removed 10 Dec).
Verified: NOT verified yet.
Next: write src/journeys/withdraw.ts with 10 steps, then pull-states.
## 2026-12-17 (2) — journey exists, check passes (resumed in a new session)
Done: withdraw.ts (10 steps) was already written. Fixed tools/withdraw-gen.cjs request(): samples without `schedule` (2,7,8,9) fall back to sample 4's schedule (it crashed pull-states).
Verified: pull-states OK (only old catalogue keys all-withdrawal/requests req-declined-value/-closed missing → task E), build, `check.cjs withdraw` → all ok on port 5230; looked at start-manage and req-confirmed screenshots. Sandbox NOT done.

## 2026-12-17 (3) - screenshot review of all 40 withdraw shots (looked at each png)
Done: reviewed every shot in scratchpad shots-wd. All 40 are sensible: no login/blank screens; errors only where the outcome is an error. Times right (2:00 PM change, 4:10 PM check, 5:30 PM re-place); wording "Collateral margin"/"account value" right; sums add up (cash 4 Cr - 1 Cr -> 15 Cr; target 18 Cr -> collateral 9 Cr; specificMin 50 L = 20 Cr - 19.5 Cr).
Fixed: tools/withdraw-gen.cjs myAlgosApi: My Algos table/portfolio showed Rs 25 L (patch keyed on a missing "Scheme QYE+") while Manage and the Reduce page say Rs 20 Cr. Now money fields x80 (same as margin-gen). Verified in rebuilt shots (shots-wm2); check.cjs withdraw all ok.
Not fixed (noted):
- Replace screens (replace-again, replace-passes) show check Tue 8 Dec / effective Wed 9 / withdraw Fri 11, while the declined request (req-declined, Pending/Closed rows) is Mon 7 Dec. The Done screen reads the live check's schedule (placed after 2 PM -> next day), not the request's stored dates; the app does that, so the generator cannot change it without faking the check. Docs say the re-placed request "keeps the same dates"; at most a one-line note in the step text.
- start-banner shows a cash-only warning (Rs 1 Cr short, reduce to Rs 15 Cr), not the margin journey's two-row Rs 3.1 Cr / Rs 11.5 Cr one. Self-consistent, different story day (7 Dec vs 17 Dec).
- targetMin uses a Rs 12 Cr current value, other target shots Rs 20 Cr (different sample).
- change-changed shows the same figures as place-ok (cash 1 Cr), so a "change" is not visible; cosmetic.
- Holdings table in the Reduce page is clipped sideways at 1280 px (app layout).
