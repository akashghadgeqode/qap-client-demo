<!-- Mapped from frontend dev e76a151 (14 Dec 2026) and backend staging 16d40cb (16 Dec 2026), read-only, on 17 Dec 2026. Re-check against newer code before relying on it. -->

# Flow: Reduce allocation / Withdraw (investor, desktop)

Sources read (read only):
- Frontend: `C:\Users\admin\Desktop\qap-client-demo\app-src` (SNAPSHOT.json: origin/dev e76a151, 14 Dec 2026). Paths below are relative to that folder.
- Frontend c202d44 (margin banner change) read in the qap-frontend repo with `git show`. It is the same commit time as e76a151 and its code is already in app-src (`MarginAlerts.tsx` `reduce`).
- Backend: `qap-backend` origin/staging 16d40cb. Paths below are backend paths at that commit.

---

## 1. What the client sees, step by step

### Who can see it
- `apps/web/src/lib/rollout.ts`: `TOP_UP_WITHDRAW_STAFF_ONLY = true`. Only staff (`profile.is_admin`) get the Withdraw entry. A non-staff user who opens `/my-algos/:id/reduce` is sent back to `/my-algos` (`ReduceAllocationPage.tsx` l.30). The backend routes are not restricted. **For the demo, the fake profile must be `is_admin: true`, or the flag must be off.**
- Under "View as" (`useViewOnly`), the page can be walked through, but Place request is disabled with tooltip `VIEW_ONLY_TITLE`.

### Entry points (where the flow starts)
1. **My Algos → Subscribed → Manage → Withdraw** (`components/ManageAlgoPopup.tsx` l.94 `onWithdraw` → closes the popup, goes to `/my-algos/{algo.id}/reduce`). The popup locks Top up and Withdraw while the margin monitor holds the algo: `lockedReason` for stopped, shut, restarting and reduced, from `GET /algos/{id}/checksegments`.
2. **Margin banner "Reduce Allocation"** on My Algos and the Marketplace (`components/MarginAlerts.tsx` `MarginAlerts.reduce`, c202d44). Staff go straight to `/my-algos/{id}/reduce`. Anyone else still gets the page's `onReduce`, which opens Manage. The banner's "Or reduce allocation to X" figure is **not** passed to the page: the page always starts empty.
3. **Pending requests tab → Change** on a placed withdrawal (`packages/ui/src/domain/tables.tsx` `RequestsTable`, `onChangeWithdrawal`) → `/my-algos/{algo}/reduce?change={id}`. The page fills in from `request.withdrawal`, and saving sends `PUT /requests/{id}`.
4. **Declined banner "Place again"** at the top of My Algos (`features/withdrawal/WithdrawalBanners.tsx`) → `/my-algos/{algo}/reduce?replaces={id}`. The page fills in from the declined request, and placing sends `POST /algos/{id}/withdrawal` with `replaces`.
5. Developer and demo only: `?withdrawMock=1..10` loads samples from `samples.ts` and calls no backend. Not a client path.

### The page `/my-algos/:algoId/reduce` (`features/withdrawal/ReduceAllocationPage.tsx`)
It is one page. Steps unlock in order (`derive.ts`: `order`, `vis`, `blockAt`), and a stepper sits at the top. A lock line shows under the last open step: "🔒 Complete step N above to see the next step." or "Fix the issue in step N above…". The header has a breadcrumb "My Algos / {algo} / Reduce Allocation", "✕ Exit without changes" (back to /my-algos), and a help bar (WhatsApp, Request a call back).

0. **Loading**: "Fetching your balances from your broker…" while `GET /algos/{id}/withdrawal` runs. On error: "We couldn't fetch your balances." with a **Try again** button. The backend sends 503 `data_unavailable` (`DATA_ERROR` "Unable to fetch your account or broker values…"). The page shows its own sentence, not the backend's.
1. **Step 1, "Your balances and withdrawal options"** (`steps/BalancesStep.tsx`):
   - A "Your account now" table, "Fetched from your broker at {taken_at}", with a ↻ refresh button. The refresh calls GET again, which takes a new snapshot, and clears the agreement tick.
   - The account value. When `day_pnl ≠ 0`, a sub-line reads "rms value ± today's P&L".
   - Rows Holdings, Collateral margin and Cash, each with Required / Available / Shortfall (`rows[].gap`).
   - A box "Available to withdraw without changing your account value: Excess cash `excess_funds`". It may add lines from `covered_by_extra` and `uncovered`.
   - A static "If you want to… / What to do" table: excess cash and selling holdings need no request; withdrawing holdings or going over the excess does.
   - Two option cards: **Withdraw cash or holdings** (`path=specific`) and **Set a new account value** (`path=target`).
2a. **Specific → Step 2, "What do you want to withdraw?"** (`WhatStep.tsx`): cards for Cash only, Holdings only, and Cash and holdings.
   - **Step 3, Cash only** (`FundsStep.tsx`): an excess-cash ledger (cash available − required − kept aside = excess), a "Cash to withdraw" box, a quick button "Withdraw all excess cash (₹…)" and "No cash". Once the check answers, a note reads "Within your excess" (green) or "More than your excess" (amber). When `excess_funds < 1`, a note says there is no excess.
   - **Step 3, Holdings (or both)** (`HoldingsStep.tsx`): a holdings table (qty, pledged, price, haircut) with a quantity box per ISIN and a link "Select unpledged (n)". Value and collateral cut per row come from the check's `picked`. Entering more than is held is caught in the browser and not sent: "One of the quantities is more than you hold…", with the box outlined red. For "both", the cash block sits below.
2b. **Target → Step 2, "What should your new account value be?"** (`TargetStep.tsx`): shows the current value, the note "cannot go below ₹4.5 Cr" (`minimum`), a whole-rupee box, and chips at min, min×1.05 and min×1.1 (only those below the current value). Once the check says allowed, it shows "Your account value goes down by ₹…".
3. **Step 3/4, "Summary of changes to your account"** (`ImpactStep.tsx`). The check fires on its own about 0.9 s after typing stops (`source.ts useWithdrawalCheck`, debounce 900 ms). Its states:
   - Waiting: "Working out the effect with your latest balances…".
   - Answer: a card "Account value now → after", and a message whose tone is green (within excess), amber (reduction) or red (blocked).
     - The title is `kind_text`, or for target "Your account value will reduce to ₹X." / "This new account value cannot be placed."
     - Bullets: `reason` when blocked; "limited by the {limiting_text}"; the collateral cut; for target "You can withdraw up to ₹ cash and ₹ holdings".
     - Then a table: before/after balances (specific), or per-row Required/Available/Met-or-"Below ideal" at the target (target).
   - 422: the backend's message is shown at the input (e.g. "Cash entered is more than the cash in the account", "Enter cash or select holdings").
   - 404/409: "Your holdings changed since this page opened…" or "Today's prices on this page have expired…", with a **Reload balances** button.
   - Other errors: "We couldn't work this out…", with **Try again**.
4. **Last step**: `ConfirmStep.tsx`.
   - **Within-excess cash** (`kind=within_excess_cash`, `can_place=false`): titled "Withdraw from your broker account". A green "No request is needed" box with `kind_text` and **Back to My Algos**. Nothing is placed.
   - **Otherwise**: titled "Review and place your request". It shows:
     - summary rows;
     - a timeline from `schedule`: until 2:00 PM change or cancel, then the check at `check_at`, then `effective`, then `withdraw_from`. For within-excess holdings the last two are replaced by "After confirmation: holdings released";
     - a warning box "Your balances will be checked again at 4:10 PM" with MTM and pledged-price examples, and "If declined… place again until 5:30 PM";
     - an agreement checkbox with the full sentence `agreeText`, then **Place request** (or **Save changes** with `?change=`).
     - Hints: "Complete the steps above to continue" and "Tick the agreement to continue".
   - **Blocked** (`can_place=false` and not within excess): the step does not unlock. The summary is red and the lock line says "Fix the issue in step N above".
5. **Done screen** (same page, replaces the steps) shows the summary rows, the timeline and **Back to My Algos**. Its title depends on the request returned:
   - "Withdrawal request placed" / "Withdrawal request changed": "It will be checked at 4:10 PM on {day}… You can change or cancel it from My Algos until 2:00 PM on {day}."
   - "Withdrawal confirmed": a re-placed declined request is checked at once and passed.
   - "Withdrawal declined" (with the reason): a re-placed declined request is checked at once and failed.
6. **Place errors**, shown in a red alert above the button (`onPlace`):
   - snapshot_not_found / snapshot_expired / holdings_changed: reload text plus a **Reload balances** button.
   - `open_request`, `margin_stopped`, `disclaimer_required`, `not_changeable`, `cannot_replace`, `not_placeable`, `locked`: the backend's `message` when there is one, else the `PLACE_TEXT` fallback.
   - Anything else: "We couldn't place this request. Please try again."

### After placing: My Algos
- **Pending requests tab** (`RequestsTable`, `requestTime.ts withdrawalStatus`):
  - Request "Withdrawal". Details: "−₹{withdrawn_capital ?? amount}" and "New account value ₹…", or "Holdings within the excess" with the picked list.
  - Status chip by `stage`:
    - `placed`: "Placed · Checked at 4:10 PM on 7 Dec · Change until 2:00 PM";
    - `placed` + `needs_rms_at`: "Being checked · Being checked by our team";
    - `confirmed`: "Confirmed · Takes effect 8 Dec · withdraw from 10 Dec".
  - Actions while `withdrawalChangeable` (placed, not with RMS, before `changeable_until`): **Change** and **Cancel request**. Cancel opens `CancelRequestDialog` ("Cancel this withdrawal?" … "Keep it" / "Yes, cancel"), then a toast "Request cancelled". On 409 the toast shows the backend's message.
- **Declined banner** (`WithdrawalDeclinedBanners`): shown while `stage=declined` and before `schedule.replace_by`, and not already replaced. It reads "{algo}: your withdrawal was declined", then the reason, then "You can place it again until 5:30 PM today… It keeps the same dates.", with a **Place again** button.
- **Closed Capital Requests tab**: done (applied), released, declined (rejected) and cancelled withdrawals. Confirmed (approved) ones stay on Pending until they take effect.
- **Notifications**: the investor gets one only on confirmed, released and declined (`withdrawal_requests._notify`; texts in `app/notifications/messages.py`, marked "placeholder until Chirag's wording"). Placed, changed and cancelled email the team only (`service._tell_team`, `_alert`).

---

## 2. Timeline (IST)
Constants are in `app/capital/withdrawal_engine.py`: `CUTOFF=14:00`, `FETCH_AT=15:50`, `CHECK_AT=16:10`, `REPLACE_BY=17:30`, `SETTLEMENT_DAYS=2`, `MINIMUM=₹4.5 Cr`. `RMS_HANDOVER=16:00` is in `app/capital/withdrawal_requests.py`. The calendar is `app/rms/holidays.py` (`is_full_trading_day`: a weekday that is not an NSE holiday, or a 'full' special day; **a Muhurat session never counts**).

| When | What | Code |
|---|---|---|
| Any time | Page open (GET takes a price snapshot good for **today only**), checks, placing. | `withdrawal_screens.open_page`, `_snapshot_id` (a snapshot from another IST day → 409 `snapshot_expired`) |
| Placed before 14:00 on a full trading day | Check day = that day. Otherwise (after 14:00, weekend, holiday, Muhurat day) → next full trading day. | `eng.schedule(placed_at)` |
| Until 14:00 on check day | Investor may Change (PUT) or Cancel. After that → 409 `locked` "…it locked at 2:00 PM on its check day." | `_open_problem`, `db.update_open_withdrawal`, `routers/capital.py WITHDRAWAL_LOCKED` |
| Every 5 min 15:30–18:25 | Celery beat `capital-topup-eod` (`crontab(minute="*/5", hour="10-12")` UTC) → `topup_eod.tick` → `withdrawal_requests.step` per placed request. | `app/notifications/worker.py`, `app/capital/tasks.py` |
| From 15:50 | Data read on each tick (nothing written). If it is still unreadable at or after 16:00 → handed to RMS (`needs_rms_at` set, investor sees "Being checked by our team"). | `step`, `hand_to_rms` |
| 16:10 (first tick at or after) | `run_check`: fresh balances, withdrawal applied, each row tested against the **Alert** level at the new value (the current value for within-excess holdings). Fail → `rejected` (stage declined), reason "below the Alert level after the withdrawal: cash, …" or "the selected holdings are no longer held in that quantity" / "the cash to withdraw is more than the cash in the account". Pass → `approved` (confirmed), `withdrawn_capital` = live value − new value (floor 0). Within-excess holdings pass → `applied` (stage released). A read failure at 16:10 → RMS. | `run_check`, `eng.confirm_check` |
| 16:00–17:30 | RMS (staff) confirms or declines a handed-over request by hand (`decide_by_rms`, admin `POST /admin/withdrawals/{id}/decide`). A confirm uses the placing estimate as withdrawn capital. | `decide_by_rms` |
| Until 17:30 on check day | A declined request may be placed again (`replaces`). It keeps the old dates and is **checked at once** at placing. | `place`, `_replaceable`, `deadline()` |
| 17:30 | Still placed with no decision → declined: `NO_DATA_REASON` "the 4:10 PM data could not be read by 5:30 PM" or `NOT_DECIDED_REASON` (with RMS). Nothing confirmed after 17:30 (DB clock). | `step`, `decline_open` |
| Check day passed with no tick (server down) | Declined: `NO_CHECK_REASON`. | `step` |
| Effective = next full trading day after check day | New account value runs (RMS reduces positions; outside QAP). `capital.apply_due` (every 15 min) marks confirmed requests with `effective_date <= today` as `applied` (stage done). | `service.apply_due` → `withdrawal_requests.close_due` |
| withdraw_from = effective + 2 full trading days | Investor may take cash and holdings out at the broker. | `SETTLEMENT_DAYS` |

Example (sample data): placed Mon 7 Dec before 2 PM. Change until 2:00 PM 7 Dec, check 4:10 PM 7 Dec, re-place by 5:30 PM, effective Tue 8 Dec, withdraw from Thu 10 Dec.

Statuses: backend `status` → `stage` (`app/db/capital.py STAGES`, plus `stage_of`):

| Backend `status` | `stage` |
|---|---|
| accepted | placed |
| approved | confirmed |
| rejected | declined |
| cancelled | cancelled |
| applied | done, or released for `kind=within_excess_holdings` |

`GET /requests?status=pending` returns the open statuses (`OPEN_SQL`: accepted, approved and others).

---

## 3. Calls the page makes and answers the fake backend must give
- `GET /algos/{id}/withdrawal` → `page_json`: `snapshot_id, taken_at, account_value, rms_account_value, day_pnl, minimum, split{cash_pct,non_cash_pct,holdings_pct}, rows[{key,name,required,available,gap}] (cash,non_cash,holdings), extra_cash, covered_by_extra, excess_funds, uncovered, max_cash, holdings[{isin,name,qty,pledged_qty,free_qty,price,value,haircut_pct}]`. Errors: 503 `data_unavailable`, 404 not subscribed.
- `POST /algos/{id}/withdrawal/check` body `{snapshot_id, option:"specific", cash, quantities{isin:qty}}` or `{snapshot_id, option:"target", target}`.
  - Specific: `{option, kind, kind_text, can_place, reason, current, new_value, limiting, limiting_text, cash_out, holdings_out, non_cash_cut, picked[], left{}, schedule?}`. `schedule` is present only when `can_place`.
  - Target: `{option, allowed, can_place, reason, current, target, cash_out, holdings_out, non_cash_cut, rows[{key,name,required,available,short,surplus}], flags, schedule}`.
  - Errors: 422 `invalid_selection`, 404 `snapshot_not_found`, 409 `snapshot_expired` / `holdings_changed`, 503.
  - The same body within `margin_check_cooldown_seconds` (5 s per the frontend comment) gets a cached answer.
- `POST /algos/{id}/withdrawal` (201 request) body = check body + `agreed:true` (+ `replaces`). Errors:
  - 422 `disclaimer_required`;
  - 409 `open_request` "You already have an open request for this algo. Change or cancel it instead.";
  - 409 `margin_stopped` (`margin_guard`, message per state);
  - 409 `not_placeable` {message, result};
  - 409 `cannot_replace`;
  - the snapshot errors.
  - The request has `stage, check_date, changeable_until, cancellable_until, effective_date, withdraw_from, needs_rms_at, reject_reason, amount, withdrawn_capital, replaces, withdrawal{option,cash,quantities,target,kind,new_value,cash_out,holdings_out,shown{…,schedule}}`.
- `PUT /requests/{id}` (change): the same body. Adds 409 `locked` and `not_changeable`; 404.
- `POST /requests/{id}/cancel`: 409 `locked`, 409 `not_cancellable` "This withdrawal is no longer open…".
- Kinds: `within_excess_cash` (no request), `within_excess_holdings` (request, released after check), `reduction`, `blocked` (reason `BELOW_MINIMUM` "The account value would fall below the ₹4.5 Cr minimum"). Target refusals: "Below the ₹4.5 Cr minimum", "Target must be below the current account value", "Blocked: … would be below ideal at the target". `NOTHING_TO_WITHDRAW` when the drop is under a paisa.

---

## 4. Error and edge cases worth noting
- **Margin monitor**: the Manage Withdraw entry is disabled with `lockedReason`. The banner's Reduce goes to the page, but placing gets 409 `margin_stopped`; GET and check are not guarded. In a stopped state the banner shows Restart instead of Reduce.
- **One open request per algo**: a top-up and a withdrawal together are refused (`db.open_request`, checked before anything is read).
- **Holdings outlined red**: a quantity above what is held is never sent. A holding sold since opening gives 409 `holdings_changed`, then Reload.
- **Page left open past midnight**: 409 `snapshot_expired`, then Reload.
- **Change after 2 PM, or while with RMS**: the Change and Cancel buttons are hidden (`withdrawalChangeable`). A late PUT gives 409 `locked`. The `?change=` page shows "This withdrawal request can no longer be changed. See your requests" when the request is no longer pending.
- **Re-place after 5:30 PM, or twice**: 409 `cannot_replace`. The banner disappears after `replace_by` or once a replacement exists.
- **Live account value below the new value at 4:10** is **not** a decline any more (the "value_fell" rule was removed 10 Dec). It is confirmed with withdrawn capital 0. `REASONS["value_fell"]` still exists in code but is unused.
- **Re-placed request whose immediate check cannot read data**: it stays placed. The next tick runs `run_check` again and, if that fails, hands it to RMS.

---

## 5. What changed vs old recordings (stale-state list)
`qap-states/states/withdrawal.json` (30 Nov) is largely stale:
- **GET shape changed**:
  - old `excess_cash, excess_holdings, kept, rows[].share/excess/covered_by_cash`, `minimum: 100000000` (₹10 Cr);
  - new `excess_funds, extra_cash, covered_by_extra, uncovered, rows[].gap, rms_account_value, day_pnl`, `minimum 45000000` (₹4.5 Cr flat).
- **Wording**: "Non-cash collateral" became "Collateral margin" (`ROW_TEXT`). "Acknowledgement" became the agreement checkbox (`agreed`, 422 `disclaimer_required`).
- **Cut-off was 3:30 PM, now 2:00 PM.** States `confirm-exactly-at-cutoff`, `api-timing-*`, `confirm-after-cutoff-weekday`, `confirm-friday-after-cutoff` and `confirm-weekend` use old times and logic. The logic is the same idea (next full trading day), but the times are wrong.
- **The check was 4:30 PM, now 4:10 PM** (Rahul, 10 Dec). The data read starts at 3:50 PM, RMS takes over at 4:00 PM, and re-place is allowed until 5:30 PM (was 5:15 PM for RMS).
- **Removed**: `api-check-drift-small/large`, `api-check-target-drift-large` (no drift step any more), `api-check-cannot-confirm*`, and the per-holding actions (`holdings-action-needed/transfer/sell/exclude`; selling now needs no request and there is just a quantity box).
- **New since then**: request lifecycle stages (placed, being checked by team, confirmed, released, declined, done, cancelled); Change (`?change=`); Cancel; the declined banner and Place again (`?replaces=`); the RMS hand-over; the 5:30 PM auto-decline; the margin-banner entry (c202d44); `margin_stopped` on place; and the staff-only gate (`page-non-admin-redirect` still valid).

The demo journey (`qap-client-demo/src/journeys/withdraw.ts` + `tools/withdraw-gen.cjs`) covers only the page (balances → how → enter → check → place). It has no lifecycle after placing.

Its samples come from `features/withdrawal/samples.ts`, which matches the current shapes but has **`check_at` 16:30 (stale; backend now 16:10)**. `changeable_until 14:00`, `replace_by 17:30`, `effective` and `withdraw_from` are correct. Fix by rewriting `check_at` to `T16:10:00+05:30` in the generator. The "Your balances will be checked again at …" box and the done line read it.

Also stale (comments only, not shown to the client): `WithdrawalBanners.tsx` and `ActionPopup.tsx` comments still say 4:30 PM. The UI uses the backend times.

---

## 6. Proposed guided journey: "Reduce allocation"
Happy path first. [Client] = the client clicks; [Later] = scheduled or Qode team.

1. **[Client] Where to start**: My Algos → Manage → Withdraw, or the margin banner's "Reduce Allocation".
   - Why: you can lower the money the algo runs on from the place you manage it, or straight from a margin warning.
   - Screen: My Algos (Manage popup / margin banner).
   - What if backend…
     - the margin monitor has stopped the algo (Withdraw locked, Restart shown);
     - an open top-up exists (placing later says "already an open request").
2. **[Client] Review balances**.
   - Why: see what the algo needs, what you have, and the excess cash you can simply take out at the broker.
   - Screen: Step 1.
   - What if backend…
     - balances are still loading;
     - the broker can't be read (Try again);
     - there is a shortfall (red Shortfall, "not covered by cash").
3. **[Client] Choose how**: "Withdraw cash or holdings" or "Set a new account value".
   - Why: two ways to say the same thing: what to take out, or what to keep running.
   - Screen: Step 1 cards → Step 2.
4. **[Client] Enter the amount** (happy path: cash beyond the excess → reduction).
   - Why: Qode works out the new account value from your latest balances as you type.
   - Screen: Step 3 + Summary.
   - What if backend…
     - cash is within the excess ("No request is needed");
     - holdings are within the excess (value unchanged, released after the check);
     - the value would go below ₹4.5 Cr (Blocked);
     - the target is below ideal on a row (Below ideal → cannot be placed).
5. **[Client] Check and agree**.
   - Why: you see when it is checked (4:10 PM), when it takes effect, and from when you can withdraw, and you agree to that.
   - Screen: last step (timeline, warning box, agreement).
   - What if backend…
     - holdings changed since opening (Reload);
     - today's prices expired (Reload);
     - the check can't run (Try again).
6. **[Client] Place request**.
   - Why: the request is placed and can still be changed until 2:00 PM on its check day.
   - Screen: Done screen "Withdrawal request placed".
   - What if backend…
     - another request is open (`open_request`);
     - the margin monitor holds the algo (`margin_stopped`);
     - placing fails.
7. **[Client] Change or cancel before 2:00 PM**.
   - Why: until the lock you are in control.
   - Screen: My Algos → Pending requests (Placed chip, Change, Cancel request → "Cancel this withdrawal?").
   - What if backend…
     - it is past 2:00 PM (buttons gone / `locked`);
     - the change is now blocked by new balances.
8. **[Later] 4:10 PM check**.
   - Why: balances are read again; if they still support it, it is confirmed.
   - Screen: Pending requests chip → "Confirmed · Takes effect … · withdraw from …", plus a notification.
   - What if backend…
     - it passes (Confirmed);
     - within-excess holdings pass (Released, Closed tab);
     - data can't be read (chip "Being checked by our team", RMS decides by 5:30 PM, which can confirm or decline).
9. **[Later] Declined → place again by 5:30 PM**.
   - Why: if the market moved against you, you can place it again on today's balances with the same dates.
   - Screen: declined banner → Place again → page with the note → Done screen (Confirmed or Declined at once).
   - What if backend…
     - the reason is below Alert (cash or collateral margin);
     - the holdings were sold;
     - it is after 5:30 PM (banner gone; declined by system).
10. **[Later] Takes effect, then withdraw**.
    - Why: next trading day the algo runs on the new value; 2 trading days later you can move cash and holdings out of your broker account.
    - Screen: Pending → Closed tab "Done · Took effect …".
    - What if backend…
      - holidays or a Muhurat day in between push the dates out (Muhurat never counts).

Unclear / not verified:
- The exact admin route path for the RMS decision was taken from a frontend comment (`ActionPopup.tsx`), not read in the backend router.
- The cooldown value (5 s) was taken from a frontend comment; I did not check the `margin_check_cooldown_seconds` setting.
- What RMS does to positions on the effective date is outside QAP and was not traced.
