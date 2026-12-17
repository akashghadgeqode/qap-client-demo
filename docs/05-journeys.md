# Journeys (sidebar order, `src/journeys/index.ts`)

| Journey (id) | File | Data | Sandbox tasks | Notes |
|---|---|---|---|---|
| Sign up (`signup`) | signup.ts | levers (own answers) | 7, all doable | any 6-digit code works |
| Log in (`login`) | login.ts | qap-states inv-auth | 5 | sandbox code login signs in (boot.ts adds the session) |
| Getting started checklist (`getting-started`) | gettingStarted.ts | qap-states inv-my-algos | none (hidden in Sandbox) | top bar fixed to "broker not connected" where the checklist says so |
| Connect your broker (`broker`) | broker.ts | qap-states inv-market / inv-account | 3 (+2 later) | sandboxStart/After: connect → top bar + profile show connected, iRage (Arrow) |
| Choose and deploy an algo (`deploy`) | deploy.ts | qap-states inv-market | 7 | only ₹10 Cr passes the margin check in sandbox |
| My algos & portfolio (`my-algos`) | myAlgos.ts | qap-states inv-my-algos / inv-portfolio | 5 (+2 later) | `sandboxFrom: "running"` |
| Top up (`topup`) | topup.ts + tools/topup-gen.cjs | **being rebuilt** from current code (`tu/`) | — | old version: qap-states inv-topup-eod (4:30 PM, stale) |
| Reduce allocation / Withdraw (`withdraw`) | withdraw.ts + tools/withdraw-gen.cjs | app samples (`wd/`), **being extended** | — | old version stops at placing; times said 4:30 PM |
| Margin monitor (`margin`) | margin.ts + tools/margin-gen.cjs | **new**, being built (`mm/`) | — | placeholder registered |
| Stop an algo (`unsubscribe`) | unsubscribe.ts | qap-states inv-my-algos | 5 (+1 later) | |
| Every screen (catalogue) | catalog.json (generated) | qap-states, all desktop states per area | — | Top up / Withdraw / Margin areas are stale (30 Nov) |

## Agreed steps for the three journeys being built (17 Dec 2026)
Decisions: backend flags `TOPUP_EOD_ENABLED` and `MARGIN_MONITOR_ENABLED` are **on** (staging default); show Top up / Withdraw /
Reduce to clients; "account value" wording; times from the backend. Details per flow: [flows/](flows/).

**Top up (9)**: 1 Manage → Top up (another request open) · 2 Amount (below minimum) · 3 Margin check (enough / cash covers a gap /
within buffer / short) · 4 Confirm + tick (not ticked) · 5 Submitted, "Confirmed by 4:10 PM on {date}" (after 2 PM → next trading
day) · 6 Cancel until 2:00 PM (cancelled / locked) · 7 *4:10 PM check* (approved / not approved "Add ₹X by 5:30 PM" / balances
unreadable → Qode team) · 8 Fix + Refresh or 15-min rechecks (met, green banner / still short) · 9 *Outcome* (live next trading day /
cancelled at 5:30 PM / could not be processed).

**Reduce allocation / Withdraw (12; step 9 was split into banner → check again and tick → placed again)**: 1 Start (Manage → Withdraw, or margin banner → Reduce Allocation) · 2 Balances (fetching /
can't fetch) · 3 Choose how (cash or holdings / new account value) · 4 Amount (within spare cash → no request / below ₹4.5 Cr /
too low for ideal mix) · 5 Check + tick (holdings changed / prices expired) · 6 Place (another request open / fails) · 7 Change or
cancel until 2:00 PM · 8 *4:10 PM check* (confirmed / released / declined with reason / Qode team) · 9 Declined → place again by
5:30 PM · 10 *Takes effect next trading day; withdraw 2 days later*.

**Margin monitor (9)**: 1 All clear (alert: amber dot) · 2 *Warning* (red banner, shortfall table, "reduce to ₹X", notice/email) ·
3 Add money in Arrow + Refresh (cleared / still short) · 4 Or Reduce Allocation (→ Reduce journey) · 5 *Stop* ("Next steps") ·
6 Restart same day before 5:30 PM (placed / not enough margin) · 7 *Restart confirmed, live next trading day* · 8 *5:30 PM, no
restart* (reduced if ≥ ₹4.5 Cr / shut until quarter end / team decides) · 9 Restart from shut by 2:00 PM, or unsubscribed at quarter end.

(*italic* = happens later; Guided story only.)
