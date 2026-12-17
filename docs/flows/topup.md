<!-- Mapped from frontend dev e76a151 (14 Dec 2026) and backend staging 16d40cb (16 Dec 2026), read-only, on 17 Dec 2026. Re-check against newer code before relying on it. -->

# Flow map: Top up (investor, desktop)

Sources: frontend dev copy `C:\Users\admin\Desktop\qap-client-demo\app-src` (e76a151); backend `origin/staging` (16d40cb) of `C:\Users\admin\Desktop\qap-backend`.
The top-up code in staging was last changed in 64da7e7 (15 Dec): 2:00 PM cut-off, data read from 3:50 PM, handed to RMS at 4:00 PM, check at 4:10 PM.

There are **two modes**, chosen by the backend switch `TOPUP_EOD_ENABLED` (`app/core/config.py` `topup_eod_enabled`, default **False**; `.env.example` false). The frontend reads the mode from `GET /algos/deployment/start` → `topupEod`.
- **EOD mode (on)**: the request is `accepted`, then checked at 4:10 PM, then approved, disapproved or rejected. This is what the old states and the demo journey show, and what this report centres on.
- **Phase 1 (off)**: the request is `pending` and final at the click. It can be changed or cancelled until 2:00 PM on its processing day.
- I cannot tell which mode staging or prod runs. The value is env-only.

**Rollout gate (frontend):** `apps/web/src/lib/rollout.ts` `TOP_UP_WITHDRAW_STAFF_ONLY = true`. Manage only offers Top up when `profile.is_admin`. The demo must treat the investor as staff, or ignore this gate.

---

## 1. Client-visible flow, step by step

### Entry points
- **My Algos > Subscribed tab > "Manage"** on the algo row (`packages/ui/src/domain/tables.tsx` MyAlgosTable `onManage`). This opens the Manage popup (`apps/web/src/components/ManageAlgoPopup.tsx` → `packages/ui/src/domain/manage.tsx` `ManageAlgoModal`). The menu offers Top up / Withdraw / Unsubscribe; click **Top up**.
  - The Manage popup is also used from the Marketplace and the algo page (ManageAlgoPopup comment).
- **Pending requests tab > "Change"** on a phase-1 top-up before its cut-off. This opens Manage with `startOn="topup"` in edit mode.
- **Grey banner 3/4 > "Place a new top-up"**. This opens Manage on the top-up screen (`MyAlgosPage.tsx` `onNewTopUp`).
- Top up is **disabled** (with a reason as tooltip/subtitle) in these cases:
  - **Margin monitor holds the algo** (`lockedReason` in ManageAlgoPopup.tsx): "Not available while your algo is stopped. Restart it first." / "…is shut…" / "Not available while your restart is being processed. Available again once trading resumes on {date}." / "Not available while your allocation is being reduced…". The backend also refuses with 409 `margin_stopped` (`app/routers/margin_monitor.py` `margin_guard`, called in capital.py on check/place/change).
  - **An open request already exists** (one open top-up or withdrawal per algo). The Manage note reads, by case:
    - Phase-1 pending past cut-off: "Your top up of ₹X is being processed and can no longer be changed."
    - EOD: "Your top up of ₹X is {awaiting confirmation|disapproved|approved}. You can cancel it from the Pending requests tab; it can't be changed."
    - Withdrawal: its own note.
    - Note: `approved` counts as open until go-live, so no new top-up is possible until then.

### Popup "Top up account value" (`packages/ui/src/domain/topUp.tsx` `TopUpModal`/`TopUpFlow`)
The header shows the algo name and the allocated value. A 3-bar stepper runs Amount → Margin check → Confirm.

1. **Amount**: "How much do you want to add?"
   - ₹ input, with the amount in words below.
   - Box: "Current account value" (from `/manage` `current_value` = RMS value + day PnL in EOD mode, else `account_value`), "Top-up +₹X", "New account value".
   - Clock note "When it applies:"
     - EOD: "Top-up requests placed before {2:00 PM} are confirmed by the Qode team by {4:10 PM} the same day, and the revised account value applies from the next trading day. Requests placed after {2:00 PM} are confirmed by {4:10 PM} on the next trading day, and the revised account value applies from the following trading day."
     - Phase 1: "Top up before 2:00 PM and the new account value applies from the next trading day. Top up after 2:00 PM and it applies from the second trading day."
     - The times come from the backend. Before they load the text reads "the cut-off" / "the evening check" / "the deadline".
   - Buttons: Back (to the menu) and **Continue** (needs amount > 0; off in View-as).
2. **Margin check**: Continue calls `POST /algos/{id}/topup/check` (`ConfigureStep` in `packages/ui/src/domain/deploy.tsx` with `topUp`).
   - Intro: "Topping up ₹X takes your account value to ₹T. Here's what your broker account needs for the new total."
   - Rows: required / available / shortfall; "Refresh margin" button; "Fetched from your broker…".
   - Outcomes:
     - `ALLOWED`: Continue is on.
     - `BLOCKED`: red box "To top up ₹X, add it to your broker account as:" with a per-row breakdown, "Total top-up", **Go to broker** (Arrow) and Refresh margin. Continue stays off.
     - `MARGIN_UNAVAILABLE`: "Unable to fetch margin." with Refresh margin. A network failure is shown the same way.
     - `ACCOUNT_VALUE_UNAVAILABLE`: "Unable to fetch your current deployed amount." with Refresh margin.
3. **Confirm**: "Confirm top-up" / "Please review the details below before confirming."
   - Box: Algo, Current account value, Top-up, New account value, Applies from {date from backend}.
   - **EOD** shows four things:
     - **Timing line**, which depends on `checkDate === today`:
       - Today: "This request is placed before the 2:00 PM cut-off. It will be confirmed by the Qode team by 4:10 PM today, and the revised account value will apply from {date}."
       - Otherwise: "…placed after the 2:00 PM cut-off. It will be confirmed … by 4:10 PM on {check date}…".
       - Both end with "Ensure the additional cash and holdings are in your broker account, with stocks pledged as required, before the new account value applies."
     - **Amber box** "Your balances will be checked again before confirmation". It has two examples (MTM settlement; a fall in pledged holdings) and "If declined: the algo will continue on its current account value of ₹C. A new request may be placed by 5:30 PM, based on the updated balances."
     - **Checkbox** "I understand my balances will be checked again before confirmation, and the request will be declined if they no longer support the new account value."
     - **Confirm top-up** stays off until the box is ticked.
   - **Phase 1** shows: "As it is before/after 2:00 PM, the new account value will apply from {date}. Ensure … You can change or cancel this top up until {2:00 PM on 17 Dec}."
   - Clicking it shows "Confirming…" and calls `POST /algos/{id}/topup` (EOD body `{amount, agreed:true}`).
4. **Done**:
   - **EOD**: "Top-up request submitted".
     - Text: "Your top-up request has been received before/after the 2:00 PM cut-off. The Qode team will confirm it by 4:10 PM today/on {date}, and the revised account value will apply from {date}. If your balances no longer support the revised account value at the time of confirmation, the request will be declined and you will be notified."
     - Box: Top-up, New account value, Applies from.
   - **Phase 1**: "Top up placed", with "Change until".
   - Buttons: Close / **View in My Algos**. Both lead to `/my-algos?tab=pending` (Close only if something was submitted).
   - If placing fails with 409 `margin_check_failed`: the popup goes back to the Margin step with the note "Your margin changed since the last check. Please review it and try again."
   - Other errors appear as red text with the backend's message. 422 `disclaimer_required` reads "Tick the box above to continue."

### After placing: My Algos (`apps/web/src/pages/MyAlgosPage.tsx`)
- **Pending requests tab** (`RequestsTable` in `packages/ui/src/domain/tables.tsx`; label from `requestStatusLabel` in manage.tsx):
  - **Accepted (EOD)**: gold chip with a clock, "Awaiting confirmation". Sub-line "Confirmed by 4:10 PM on {check date}". Action **Cancel request**, only while `cancellable_until` (2:00 PM on the check date) is in the future.
  - **Disapproved**: red chip "Disapproved", sub-line "Add ₹X by 5:30 PM", plus "Below Alert: Cash, …". Actions: **Refresh** (recheck). There is no Cancel: the backend's `cancellable_until` is null once disapproved.
  - **Phase 1 pending**: chip "Placed", "Change until {2:00 PM on date}", with Change and Cancel request. Past the cut-off it reads "Being processed" with no actions.
  - **Approved**: does not appear here (the pending list = status pending/awaiting/confirmed per backend). It is on the Closed tab and in banner 2.
- **Cancel request** opens `CancelRequestDialog` (`packages/ui/src/domain/cancelRequest.tsx`): "Cancel this top up?" / "Your top up of ₹X for {algo} will be cancelled. Nothing changes in your account, and you can place a new top up later." with Keep it / Yes, cancel. A late cancel gets 409 `topup_locked`: "This top-up can no longer be cancelled: it locked at 2:00 PM on its check day."
- **Review banners** at the top of My Algos (`apps/web/src/components/TopupEod.tsx` `TopUpReviewBanners`, one per request). Full wording in §4.
- **Closed Capital Requests tab** (`?tab=closed`): approved and rejected top-ups, newest first, with no Action column.
- **Notifications**: topup_approved / topup_rejected / topup_not_processed link to `/my-algos?tab=closed`; the others link to the Pending tab (`apps/web/src/lib/notifications.ts`).

---

## 2. Timeline (IST)

Constants live in `app/capital/topup_eod_engine.py` unless stated otherwise.

| Time | What | Where |
|---|---|---|
| any time | Check + place. EOD: `request_cycle(now)` gives (check_date, go-live). The check date is today if today is a **full trading day** and the time is before **CUT_OFF 14:00**; otherwise `next_full_trading_day`. Go-live = next full trading day after the check date. Status `accepted`, `agreed_at` set. | `topup.py` `place`, engine `request_cycle` |
| 2:00 PM on check date | **Cancel locks** (`cancel_until(check_date)` = check_date 14:00). Every request carries `cancellable_until`. A request placed after 2:00 PM stays cancellable until 2:00 PM on its (next-day) check date. | engine `cancel_until`, `app/db/capital.py` `cancellable_until` |
| 2:00 PM (phase 1) | `TOPUP_CUTOFF_TIME` 14:00 (11:00 before 15 Dec). Change/cancel locks; the RMS checklist opens. | `config.py`, `topup.py` `timing` |
| 3:30–6:25 PM, every 5 min | Celery beat `capital.topup_eod_tick` (`crontab(minute="*/5", hour="10-12")` UTC) | `app/notifications/worker.py`, `topup_eod.tick` |
| 3:50 PM | `FETCH_AT`: prefetch reads the RMS value, day PnL, margin and holdings on each tick and writes nothing | `topup_eod.prefetch` |
| 4:00 PM | `RMS_HANDOVER`: if the read still fails, `hand_to_rms`: `needs_rms_at` set, team alerted. **Not visible to the client** (still "Awaiting confirmation"). | `topup_eod.py` |
| 4:10 PM | `EVENING_CHECK`. Check value = RMS value + day PnL + top-up. Rows are tested at **Alert** levels. → `approved` (approved_at) or `disapproved` (check_value, cash_to_add, evening_check). If the read fails at 4:10 it goes to RMS. Runs only on full trading days. | `run_evening_check` |
| 4:10–5:30 PM, every 15 min | `RECHECK_EVERY`: system recheck of disapproved requests at **ideal with buffer** on fresh values. The investor's Refresh does the same, any time. On a pass → `approved`. Each result is saved as `capital_requests.recheck` (0fd321d). The last tick to recheck is `LAST_RECHECK` 5:25. | `topup_eod.recheck`, `_step` |
| until 5:30 PM | RMS may decide a handed-over request (`POST /admin/topups/{id}/decide`) | `decide_by_rms` |
| 5:30 PM | `CLIENT_DEADLINE`. Disapproved → `rejected` (reason "not back at ideal by 5:30 PM" → banner 3). Accepted without a decision → `rejected` with a no-data / no-RMS-decision reason → banner 4. | `reject`, `reject_accepted` |
| next day+ | An accepted request whose check date passed with no check (server down) → rejected, `NO_CHECK_REASON` → banner 4 | `_step` |
| go-live day, every 15 min | `capital.apply_due` (900 s): approved → `applied` (closes the request; a new top-up is allowed again) | `topup.close_due` |
| 6 PM approval day | RMS checklist rows due (admin only) | `app/admin/topup_checklist.py` |

**Calendar** (`app/rms/holidays.py`):
- `is_full_trading_day` = a weekday that is not in `trading_holidays`, or a `special_trading_days` entry marked 'full'.
- **Muhurat never counts** for the cut-off, the check or go-live.
- T-1 open positions (cash with `CASH_FROM_T1_POSITIONS`) use the last full trading day, so Muhurat is skipped (e3cff8f).
- Phase 1 uses `app/capital/calendar.py` `is_trading_day` instead.

---

## 3. Backend endpoints (frontend `packages/core/src/auth/backendApi.ts`; backend `app/routers/capital.py` unless stated)

| Call | Body | Answer | Errors |
|---|---|---|---|
| `GET /algos/deployment/start` (`app/routers/deploy_check.py`) | none | `{startDate, startRule, cutoff, topupEod, topupCutoff:"14:00", topupCheckAt:"16:10"\|null, topupDeadline:"17:30"\|null}` | none |
| `GET /algos/{id}/manage` | none | `account_value`, `current_value` (EOD: value + day_pnl), `day_pnl`, `open_request`, `actions` | 404 not subscribed |
| `POST /algos/{id}/topup/check` | `{amount}` | Deploy-check shape: `status` ALLOWED\|BLOCKED\|MARGIN_UNAVAILABLE\|ACCOUNT_VALUE_UNAVAILABLE, `rows`, `messages`, `actions`, `topup:{amount,currentValue,currentValueAsOf,total,effectiveDate,changeableUntil,checkDate,rmsValue,dayPnl}`. EOD: `changeableUntil` null, `checkDate` set. 5 s throttle (`MARGIN_CHECK_COOLDOWN_SECONDS`) returns the cached answer. | 404; 409 `rules_below_alert` ("Your account's own margin levels are below the evening check's Alert levels. Contact the Qode team."); 409 `margin_stopped` |
| `POST /algos/{id}/topup` | `{amount, agreed}` | 201 CapitalRequest. EOD: `status:"accepted"`, `check_date`, `effective_date` (go-live), `cancellable_until`. **No investor notice on accept** (team only). Phase 1: `pending` + `topup_placed` notice. | 422 `disclaimer_required`; 409 `margin_check_failed` + `result`; 409 `open_request` ("You already have an open request for this algo. Change or cancel it instead."); 409 `rules_below_alert`; 409 `margin_stopped` |
| `PUT /requests/{id}` (phase 1 only) | `{amount}` | CapitalRequest (`topup_changed` notice) | 422 `amount_required`; 409 `margin_check_failed`, `locked` ("…locked at its cut-off and is being processed."), `not_changeable` |
| `POST /requests/{id}/cancel` | none | CapitalRequest `cancelled` (notice `capital_request_cancelled`) | 409 `topup_locked`; 409 "already approved or rejected…" |
| `GET /requests?status=` | pending / approved / rejected / applied / cancelled | CapitalRequest[] with `check_date, check_value, cash_to_add, evening_check{rows,below,check_value,cash_to_add,at,…}, recheck{passed,cash_to_add,rows,at}, needs_rms_at, cancellable_until, rejected_at, reject_reason` | none |
| `POST /requests/{id}/recheck` | none | `{request, recheck:{passed, cash_to_add, rows, at}}`. Cached 5 s per request. | 409 `not_disapproved`, 409 `closed` ("The 5:30 PM deadline has passed…"), 503 `data_unavailable`, 404 |

The frontend wraps these in `useTopUp`, `useTopUpTimes`, `useRecheckTopUp` and `useCancelCapitalRequest` (`packages/core/src/hooks/index.tsx`). The frontend types do not declare `recheck`, and nothing on screen reads it yet.

---

## 4. States and outcomes the client sees

| Backend status | Pending/Closed row | Banner (`TopupEod.tsx`) | Notice (`app/notifications/messages.py`) |
|---|---|---|---|
| `accepted` | Pending: "Awaiting confirmation · Confirmed by 4:10 PM on {d}" + Cancel until 2 PM | none | none |
| `accepted` + `needs_rms_at` | same (invisible to the client) | none | none |
| `disapproved` | Pending: "Disapproved · Add ₹X by 5:30 PM", "Below Alert: …", Refresh | **Banner 1** | `topup_disapproved` |
| `approved` | Closed: "Approved · goes live {d}" | **Banner 2**, only if the check had a shortfall, until the go-live date | `topup_approved` |
| `rejected`, shortfall not met | Closed: "Rejected" | **Banner 3**, until the next weekday | `topup_rejected` |
| `rejected`, other reason | Closed: "Rejected" | **Banner 4**, until the next weekday | `topup_not_processed` |
| `cancelled` | not listed (neither tab shows cancelled top-ups) | none | `capital_request_cancelled` |
| `applied` | **Not listed anywhere**: Closed only keeps applied withdrawals (MyAlgosPage `closedRequests`), so an approved top-up drops off Closed on its go-live day. Probably a gap. | none | none (`capital.request_applied` is logged only) |

**Banner wording** (frontend):
- **Banner 1**, red, role=alert.
  - Eyebrow "Action required · {algo}". Title "Your top-up of ₹A has not been approved".
  - Lead: "Following market movements during the day, your balances at the 4:10 PM review no longer meet the margin requirement for the revised account value of ₹T. To proceed with this top-up, {add ₹X of cash to your broker account | meet the Collateral margin shortfall of ₹X | add ₹X to your broker account} by 5:30 PM today."
  - Aside: Refresh, "Add by 5:30 PM ₹X".
  - Review table "Margin check at revised account value ₹T", with "Balances fetched from your broker at {time}" and rows Required/Available/Shortfall ("Met").
  - Help line: "{Row} shortfall: this can be met by adding cash to the broker account. Once added, select Refresh to update your balances."
  - Foot: "If the shortfall is not met by 5:30 PM, this request will be cancelled and the algo will continue on its current account value of ₹C. You may place a new top-up request after that." Button **Go to Arrow**.
  - Refresh toasts:
    - Pass: "Approved. Goes live on {d}."
    - Short: "Still short: add ₹X by 5:30 PM, then Refresh."
    - Closed: "The 5:30 PM deadline has passed, so this top-up was rejected."
    - Not disapproved: "This top-up has changed. The list has been refreshed."
    - Failure: "Couldn't check your balances just now. Try again."
- **Banner 2**, green. "Shortfall met · {algo}" / "Your top-up of ₹A will be processed" / "Your balances now meet the margin requirement for the revised account value of ₹T. No further action is required. The revised account value will apply from {Fri 18 Dec}."
- **Banner 3**, grey. "Request cancelled · {algo}" / "Your top-up request of ₹A has been cancelled" / "The margin shortfall of ₹X was not met by 5:30 PM. The algo will continue on its current account value of ₹C. You may place a new top-up request at any time; requests placed before the 2:00 PM cut-off are reviewed the same day." Button **Place a new top-up**.
- **Banner 4**, grey. "Request not processed · {algo}" / "Your top-up request of ₹A could not be processed" / "The algo will continue on its current account value. You may place a new top-up request at any time." Button **Place a new top-up**.

Small mismatches (not blockers):
- Banner 1's "todo" uses `evening_check.below` (rows under **Alert**). The backend notice uses rows under the full **ideal** (`short_of_ideal`).
- The banner window "until next weekday" is worked out in the frontend and ignores holidays.
- Banner 2 shows only when the 4:10 check had rows below Alert. A clean approval at 4:10 shows no banner, only the Closed row and the notice.
- Code comments in the frontend still say 4:30 PM (topUpMock, tables.tsx, manage.tsx). The shown times come from the backend, so the screens are right. The `?mockTopup` times are still 16:30.

---

## 5. What changed vs the old recorded screens (qap-states, 30 Nov / 2 Dec files)

`inv-topup-eod.json` (24 states), `admin-topup-eod.json` (6 states).
- **Times**:
  - Check moved from 4:30 PM to **4:10 PM**. Every text with "4:30 PM" is stale: eod-amount, eod-confirm, eod-done, eod-pending-accepted, eod-pending-disapproved, eod-banner-disapproved, eod-closed, and admin approved/checklist.
  - The phase-1 cut-off moved from 11:00 to **2:00 PM** (eod-off-amount).
  - New: data read from 3:50 PM, RMS hand-over at 4:00 PM (was a retry until 5:15 PM).
- **Wording**: "capital" became **"account value"** (Current/New account value, revised account value). eod-amount, eod-amount-typed, eod-confirm and eod-done are stale.
- **Cancel**:
  - It used to be possible while accepted or disapproved. Now it is **only until 2:00 PM on the check date, and never once disapproved** (5a75e7e). eod-pending-disapproved (showed Refresh + Cancel) is stale.
  - **eod-banner-can-cancel** ("holdings short, can cancel") was removed. The backend no longer offers cancel, and the frontend has no `can_cancel` path.
  - eod-cancel-dialog ("Cancel request on the banner"): the banner has no Cancel now. Cancel exists only in the Pending tab.
- **Banners**: Chirag's 4 banners replace the old one. New: banner 1 layout (eyebrow, review table, Go to Arrow), **banner 2 shortfall met**, **banner 3 cancelled**, **banner 4 not processed**. No old states exist for 2/3/4.
- **cash_to_add** now brings rows to the full ideal (no buffer), so it equals the table's shortfall (e3cff8f). Recorded figures may differ.
- **Recheck** results are stored on the request (`recheck` field), but nothing on screen uses them yet.
- **Admin**: GET /admin/requests "dash" states depend on whether the fields were added. Not re-verified (out of scope, investor only).
- Still roughly valid in shape: eod-margin-checking / eod-margin-ok, eod-confirm-ticked, eod-submitting, eod-error-disclaimer, eod-recheck-* toasts (only the time text changes), eod-manage-accepted, eod-closed-empty.
- The demo journey `src/journeys/topup.ts` says "4:30 PM" in the summary and in the waiting/result steps, and has a `holdingsShort` "you can cancel" variant. All of these are stale.

---

## 6. Proposed journey (EOD mode)

Steps 1–5 are things the client does; steps 6–9 happen later.

1. **Open Top up** (client). Why: Manage on a running algo is where you add money. Screen: My Algos > Manage > Top up menu.
   - What if the backend says the algo is margin-stopped: Top up is greyed with a reason.
   - What if a request is already open: a note, and Top up is off.
2. **Enter the amount** (client). Why: you see the current, added and new account value and when it applies. Screen: Amount step with the 2:00 PM / 4:10 PM note.
   - What if placed after 2:00 PM: the note and the dates move one trading day.
3. **Margin check** (client). Why: the broker must already hold margin for the bigger account value. Screen: Margin step.
   - What if it passes: Continue is on.
   - What if it is short: "add as…", Go to broker.
   - What if margin cannot be fetched: "Unable to fetch margin" + Refresh.
   - What if the account value is unavailable.
4. **Confirm and agree** (client). Why: balances are checked again at 4:10 PM; tick to accept that. Screen: Confirm step with the amber box and checkbox.
   - What if before vs after the cut-off: the line says "today" or "{date}".
5. **Request submitted** (client). Why: it is received, not final yet. Screen: "Top-up request submitted".
   - What if margin moved since the check (409): back to Margin with the note.
   - What if an open request exists (409).
6. **Waiting / cancel window** (client, optional). Why: until 2:00 PM on the check day you can still cancel. Screen: Pending tab "Awaiting confirmation · Confirmed by 4:10 PM on {d}".
   - What if cancelled: dialog, then gone.
   - What if cancelled after 2 PM: 409 `topup_locked` toast; the Cancel button disappears.
7. **4:10 PM check** (later, scheduled). Why: Qode re-reads balances with the day's moves.
   - What if all rows are above Alert: approved (Closed tab "Approved · goes live {d}", notice).
   - What if a row is below Alert: disapproved, banner 1.
   - What if data cannot be read: goes to RMS (client still sees "Awaiting"), then RMS approves (notice, no figure) or rejects (banner 4).
8. **Fix the shortfall and Refresh** (client, only after a shortfall, until 5:30 PM). Why: add cash at the broker, then ask for a fresh check. Screen: banner 1 Refresh / Pending Refresh.
   - What if it passes: toast + banner 2 "Shortfall met".
   - What if still short: toast with the new ₹.
   - What if after 5:30: closed toast.
   - What if data is unavailable: "Couldn't check…".
   - The system also rechecks every 15 min.
9. **Outcome** (later). Why: the day closes with either the new value going live or the old value kept.
   - What if approved: banner 2 until go-live; next trading day the account value grows, the request becomes `applied` and leaves the lists.
   - What if not fixed by 5:30 PM: banner 3 "Request cancelled" + Place a new top-up.
   - What if rejected for another reason: banner 4 "could not be processed".

Unclear / to confirm:
- Whether `TOPUP_EOD_ENABLED` is on in any live environment.
- Whether staff-only gating stays for the demo.
- That `applied` top-ups vanish from the Closed tab (likely unintended).
- That a clean 4:10 approval shows no banner (only the notice and the Closed row).
