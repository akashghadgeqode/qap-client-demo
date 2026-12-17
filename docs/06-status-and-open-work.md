# Status and open work (as of 17 Dec 2026)

## Live
- `main` 6f848be, `deploy` 002ab46 (built from main 6f848be, app origin/dev **28aa319**). All 9 guided journeys "all ok".
- Includes: sandbox first-screen + checklist, view-only story, fake Google/Microsoft sign-in, Top up Pending row, split state
  files (2.7 MB app), no fake latency, shorter replay pauses. Every screen hidden in the sidebar.

## Local, not committed / not pushed
1. `src/host/main.tsx`: **Every screen shown again in Guided story**. Catalogue: all-inv-auth, topup, margin, withdrawal areas checked ok; the other areas unchanged.
2. **App snapshot updated to origin/dev e76a151** (was 28aa319).
3. Hooks for generated data: `tools/pull-states.cjs` (prefixes `wd`/`tu`/`mm`, `STATES_OUT`; also renames the old "Capital to allocate" input to "Account value"), `vite.config.ts` (`STATES_JSON`).
4. **Built (17 Dec, second session):** Top up (`topup.ts`, `topup-gen.cjs`), Reduce/Withdraw (`withdraw.ts`, `withdraw-gen.cjs`), Margin monitor (`margin.ts`, `margin-gen.cjs`). Each passes `tools/check.cjs` "all ok"; screenshots reviewed.
5. Catalogue: Top up, Margin and Withdraw areas regenerated from the new states (`tools/gen-catalog.cjs`, `catalog.json`).
6. Re-checked on e76a151: signup, login, gettingStarted, broker, deploy (after the label fix), myAlgos, unsubscribe: all ok.

## Next steps
1. Sandbox click-through of Top up, Reduce and Margin (checklist ticks in order) — not done yet.
2. Final full rebuild into `dist/` (pull-states, build) and a last check of all 10 journeys + catalogue areas.
3. Commit and push only when Akash says so (see 04).

Known cosmetic items: Top up `refresh-met` row still reads "Top up disapproved" under the green banner; `outcome-live` shows only the Manage menu; check.cjs screenshots crop the Top up confirm checkbox.

## Open questions (not answered by Akash yet)
- The "why" texts are drafts (marked Draft in the UI).
- Phone stand-in 9876543210; Akash's name and email are public on the site and in the repo.
- Margin/top-up email templates and the current admin-edited Alert/Warning/Stop levels can't be read from code.

## App bugs noticed while mapping (for the Qode team, not the demo)
- Top up: an approved top-up disappears from the Closed tab on its go-live day (status `applied`; the Closed tab lists only
  applied withdrawals).
- Top up: an approval at 4:10 PM with no shortfall shows no banner (only a notice and the Closed row).
- Top up: Banner 1 names rows below the Alert level; the backend notice names rows below the ideal level.
- Top up: each recheck's rows are saved on the request but nothing on screen reads them; code comments / `?mockTopup` still say 4:30.
- Reduce: the margin banner's "Reduce Allocation" doesn't carry the "reduce to ₹X" figure into the page.
- Withdraw samples (`features/withdrawal/samples.ts`) have `check_at` 16:30; backend checks at 16:10.

## Known demo limits
- Deploy sandbox: only ₹10 Cr passes the margin check. Withdraw sandbox (old version): figures fixed at ₹1 crore.
- Every screen uses qap-states (30 Nov) — stale wording/times in some areas.
- GitHub warns about large files no longer (the 66 MB frame is gone since the split).
