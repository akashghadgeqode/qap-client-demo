<!-- Mapped from frontend dev e76a151 (14 Dec 2026) and backend staging 16d40cb (16 Dec 2026), read-only, on 17 Dec 2026. Re-check against newer code before relying on it. -->

# Flow map: Margin monitor (client side)

Sources: frontend `qap-client-demo/app-src` (dev e76a151), backend `qap-backend` origin/staging (16d40cb). Read only.
FE = `apps/web/src` or `packages/*` in app-src. BE = files on origin/staging.

**Master switch:** `MARGIN_MONITOR_ENABLED` (BE `app/core/config.py:82`, default **False**). When it is off, every job returns `{"skipped":"off"}`, the restart and refresh routes return 404, `margin_guard` lets everything through, and `GET /checksegments` falls back to the old RMS shortfall push (`app/deploy_check/segments.py`, `stage.type` alert/warning/stopped, no `monitor` key). I could not tell from code whether staging or prod has it on. **The journey should assume it is on (`monitor: true`).**

---

## 1. What the client sees, step by step (investor, desktop)

### Entry points
- **My Algos** (`FE pages/MyAlgosPage.tsx:109`): `<MarginAlerts>` shows one banner per held algo at the top of the page. In the algo table, each name also gets a heartbeat dot (`MarginHeartbeat`) and a one-line note (`MarginNote`), lines 138.
- **Marketplace** (`FE pages/MarketplacePage.tsx:39`): the same `<MarginAlerts>` banners. There is no dot or note here.
- **Notification bell / email:** `margin_stopped` and `margin_shut` notices open `/my-algos?restart=<algo_id>` (`FE lib/notifications.ts:41`). That link opens the Restart popup straight away if the state is still stopped or shut (`MarginAlerts.tsx` `MonitorAlert` useEffect). Every other margin notice opens with the default "Open Qode" link (frontend_url).
- **Manage popup** (`FE components/ManageAlgoPopup.tsx:16,53`): while the state is stopped, shut, restarting or reduced, Top up, Reduce and Withdraw are disabled and show `lockedReason` text. Unsubscribe still works.

Data: every banner, dot and note comes from **`GET /algos/{id}/checksegments`** (`useCheckSegments`, `packages/core/src/hooks/index.tsx:1131`). It refetches on window focus (staleTime 0, so coming back from the Arrow tab refreshes it) and on every SSE live event: the BE calls `publish(user_id)` on each state change, and the FE stream invalidates `checkSegments` (`hooks/index.tsx:421`). There is no timed polling.

### Screens per backend `state` (FE `components/MarginAlerts.tsx` `MonitorBanner`; banner body `packages/ui/src/domain/marginAlert.tsx`, `marginMonitor.tsx`)

| # | state / heartbeat | What the client sees | Actions |
|---|---|---|---|
| 0 | `state: null` (not read yet) or heartbeat `NO_DATA` | Grey dot. Note: "Margin data not available". Tooltip: "Not checked yet" / "No data. Last checked h:mm". No banner. | none |
| 1 | `running` + `OK` | Green dot with tooltip "Checked 2:15 PM". No banner. | none |
| 2 | `running` + `ALERT` | Amber dot. Note under the name: "Margin getting low" (Option B is built). **No banner and no notification** (BE: ALERT changes only the heartbeat). | none |
| 3 | `warning` (RMS level WARNING) | Red **Warning banner**. Title: "Warning! Margin running low – immediate action required". Line: "Your algo is active but is at risk of being stopped…". Shortfall table with columns Shortfall in / Available / Required / Shortfall / Trading stops below, rows Cash and Collateral margin (`stage.stage_items`). Bullets like "Cash is low. Add at least ₹X in cash." / "Collateral margin is low. Add at least ₹X in collateral margin or cash." A box: "Or reduce the allocation to **₹reduce_to** or lower." "Last refreshed at" + **Refresh**. | **Go to Arrow** (new broker tab; margin refreshes on return), **Reduce Allocation**, **Refresh** (POST `/margin/refresh`), "contact the Qode team" link (`/help?category=Account & KYC`) |
| 4 | `stopped` (RMS level STOP) | Red **Stopped banner**. Title: "Algo stopped: Margin too low". Line: "All derivative positions have been squared off. Your holdings remain unaffected." Table without the "stops below" column, plus bullets. **Next steps** panel: (1) "Before 5:30 PM today — Restore margin and restart… resumes next trading session at the existing account value of ₹X". (2a) If reduce_to ≥ min_value: "Automatic reduction of allocation… to ₹reduce_to". (2b) If reduce_to < min_value: "Restart before the next billing date… you will be unsubscribed". | **Go to Arrow**, **Restart** (replaces Reduce Allocation), Refresh (a plain refetch) |
| 5 | Restart popup (`components/RestartModal.tsx`), from Restart on banner 4 or 7 or from the notice link | Sheet "Restart {algo}". Intro line plus "Requests must be submitted by 5:30 PM today" (or "2:00 PM on {date}" when shut). **Account value** input, default = value at shut, with "Permitted range: ₹min Cr to ₹max Cr". Button **Review margin requirement** → deploy-style margin rows (`ConfigureStep`) with "To restart at ₹X, add the following…". If ALLOWED: "Trading resumes on {go_live}" and button **Restart at ₹X**. If BLOCKED: "Fund the shortfall… then select Refresh margin". If the window is closed: "The restart window has closed… your relationship manager will contact you." | type value, Review, Refresh margin, Go to broker, Restart |
| 6 | `restarting` | Green banner. Title: "Restart request confirmed". Lines: "Trading on this strategy will resume on {go_live}." and "Account value on resumption: ₹restart_value." | Refresh only. Manage is locked: "…restart is being processed. Available again once trading resumes on {date}." |
| 7 | `shut` (5:30 PM, balances under the minimum) | Red plain banner. Title: "Trading halted until the next fee billing date, {fee_date}". Line: "Your current balances support less than the minimum investment of ₹4.5 Cr. Fund the shortfall and restart by 2:00 PM on {date}, or you will be unsubscribed…" | **Restart** → popup 5 (shut variant) |
| 8 | `reduced` (5:30 PM, balances at or above the minimum) | Green banner. Title: "Allocation reduced". Lines: "…reduced to the maximum value supported by your current balances. Trading resumes from the next trading session." and "Revised account value: ₹reduced_value." | Refresh. Manage is locked until go-live. |
| 9 | back to `running` (go_live reached and RMS confirmed) | Banner gone, green dot. Notice `margin_resumed`. | — |
| 10 | `closed` (quarter end, still shut) | The subscription is removed, so checksegments returns 404 and nothing is shown. Notice `margin_closed`: "you have been unsubscribed… You may subscribe again at any time." | — |

### Reduce Allocation (from banner 3)
`MarginAlerts.reduce` → `nav('/my-algos/{id}/reduce')` (`ReduceAllocationPage`, the withdrawal wizard). This only applies while `TOP_UP_WITHDRAW_STAFF_ONLY` is false or the user is staff. The flag is **true** today (`lib/rollout.ts:6`), so a non-staff investor gets the page's `onReduce` instead, which opens the Manage popup. In the warning state the BE does **not** guard reduce or withdrawal (`margin_guard` blocks only OWNED states). Placing a reduce does **not** clear the warning: the state moves only when RMS's level moves (`service._step`). If a Stop follows, an `accepted` withdrawal (placed, not yet confirmed) is **cancelled** by `capital_service.cancel_for_margin_stop`. A confirmed one is left open.

### Notifications / emails (BE `app/margin_monitor/notify.py`, copy in `app/notifications/messages.py:35-85`)
They go to every registered channel with `ignore_preferences=True` (in-app bell and email). Each one is deduped per account and event key.

| event | when | title / body (short) |
|---|---|---|
| `margin_warning` | first time warning on a trading day (`warning_notice` event, once per day) | "Margin shortfall: action required" / "…fund a shortfall of at least {₹amount}…" |
| `margin_stopped` (email template `margin_monitor_stopped`) | Stop | "Trading halted: insufficient margin" / "…derivative positions squared off. Fund the shortfall and restart by 5:30 PM today…". Button: Restart → /my-algos |
| `margin_restarted` | client restart placed | "Restart confirmed" / "…resume on {go_live}" |
| `margin_reduced` | 5:30 PM job, ≥ min | "Allocation reduced" / "…reduced to {value}…" |
| `margin_shut` | 5:30 PM job, < min | "Trading halted until the next fee billing date, {fee_cycle}" / "…restart by 2:00 PM on {last_restart_day}…". Button: Restart |
| `margin_resumed` | back to running | "Trading resumed" / "…resumed at an account value of {value}" |
| `margin_closed` | quarter end | "Unsubscribed from strategy" |

The team alerts (IR, RMS, tech) are not shown to the client.

---

## 2. Timeline (IST; BE constants)

Celery beat runs in UTC (`app/notifications/worker.py`).
- **Tick:** every 60 s (`margin-monitor-tick`, `expires: 55`). `service.tick` acts only when `holidays.is_prod_day` and **09:15 ≤ t < 15:30** (`engine.MARKET_OPEN/MARKET_CLOSE`). Prod day = weekday that is not a holiday, or a special day. **Muhurat counts as a prod day**, so the tick runs 09:15–15:30 even though the session is 14:20–15:30. Holidays come from `app/rms/holidays.py` (2026 seeded; 2027 is not added yet). There is a lock so two ticks cannot overlap (`mdb.tick_lock`).
- Each tick reads RMS `GET {RMS}/qap/marginMonitor` on the backup server (`read.fetch`, 20 s timeout) for all live subscribers. RMS decides the level. QAP cross-checks and alerts tech if its own level differs, but still acts on RMS's.
- **Warning amount** is re-stored at most every 30 min on a tick (`engine.WARNING_REFRESH`). **`reduce_to`** is cached 30 min (`reduction.KEEP_FOR`) and recomputed from live broker balances on a checksegments GET; the Refresh button forces it. Refresh throttle: `margin_check_cooldown_seconds` (5 s per comment). The same throttle applies to `/restart/check`.
- **Outage:** after `margin_monitor_stale_minutes` = 3 consecutive failed minutes there is one team alert, and the heartbeat clears to NO_DATA (`mdb.clear_levels`). A "back" alert follows when reads succeed again.
- **Stop day D, deadline 17:30** (`engine.STOP_DAY_DEADLINE`). The restart write is conditional on DB clock < deadline (`restart.place` passes `before=end`).
- **Evening job** `margin_monitor.evening`: every 5 min, 17:30–18:25 IST (`crontab(minute="*/5", hour="12")` UTC, every calendar day). `evening.reduce_due` takes stopped accounts past the deadline (or with stop_day < today), reads live balances and computes `engine.optimal_value` = min(cash/ideal_cash, (cash+noncash)/(ideal_cash+ideal_noncash), (cash+holdings)/(ideal_cash+ideal_holdings), shut_value), floored.
  - ≥ `min_value` → `reduced`, go_live = next full trading day.
  - < min → `shut`, `fee_cycle` = next quarter end after D (31 Mar / 30 Jun / 30 Sep / 31 Dec), `last_restart_day` = last full trading day ≤ fee_cycle.
  - If the read fails it retries every 5 min. **From 18:00** (`HAND_DECISION_FROM`) there is one alert and the team decides by hand (`POST /admin/margin/{u}/{a}/decide`).
- **Shut restart:** any day until **14:00 on last_restart_day** (`RESTART_CUTOFF`). go_live = next full trading day if placed before 14:00 on a full trading day, else the one after (`engine.restart_go_live`). A stopped-state restart's go_live = next full trading day after D.
- **Close job** `margin_monitor.close`: daily at **18:15** IST (12:45 UTC). Shut accounts with fee_cycle ≤ today are unsubscribed (reason `margin`, no cool-off) and become `closed`.
- **Way back:** a `restarting` or `reduced` account goes to `running` on the first tick where go_live ≤ today **and** RMS has confirmed (`POST /admin/margin/{u}/{a}/confirm`, Actions step `confirm_margin_way_back`, perm `margin.rms`). Until then RMS's level is shown but not acted on. If go_live has passed without a confirm, there is one `margin_way_back_unconfirmed` alert per day.

---

## 3. Backend states and endpoints that feed the client

State machine (`app/db/margin_monitor.py`): `running, warning, stopped, restarting, reduced, shut, closed`. `OWNED = stopped, restarting, reduced, shut` (RMS level not acted on). Logic is in `service._step`:
- running → warning on WARNING; warning → running on OK or ALERT (silent).
- running or warning → stopped on STOP (`service.stop`: shut_value = RMS account value + day PnL, open request cancelled, notices sent).
- stopped or shut → restarting (client), stopped → reduced or shut (17:30 job), restarting or reduced → running (go_live + RMS confirm), shut → closed (quarter end).
- A closed row whose subscription is live again → running.
- No data or a strategy mismatch → nothing changes, team alerted, level saved as null.

Thresholds (`engine.classify`, strictly below = breached, worse of the two rows). Account value = rms_account_value + day_pnl. Non-cash includes extra cash = max(0, cash − ideal_cash × value). Ideal and min come from the investor's effective rules (`user_deploy_rules.effective`). Alert, Warning and Stop are the algo's (`mdb.levels`). Seeded values (design spec §3), which admin can edit:

| | Ideal | Alert | Warning | Stop |
|---|---|---|---|---|
| QYE+ cash | 20% | 15% | 12% | 10% |
| QYE+ non-cash | 50% | 30% | 25% | 15% |
| QYE++ cash | 30% | 23% | 18% | 15% |
| QYE++ non-cash | 50% | 35% | 30% | 25% |

Minimum = `algos.min_capital` (₹4.5 Cr). Warning amount = `amount_to_ideal` (cash to bring both rows to ideal, no buffer, rounded up).

Client endpoints:

| endpoint | used by | answer / errors |
|---|---|---|
| `GET /algos/{id}/checksegments` (`routers/deploy_check.py:63`, `margin_monitor/banner.build`) | banners, dot, note, Manage lock | `{monitor:true, heartbeat OK/ALERT/WARNING/STOP/NO_DATA, state, warning{amount,as_of}, deadline, figures{account_value,cash_pct,non_cash_pct,ideal/warning/stop pcts}, checked_at, reduce_to, go_live, restart_value, reduced_value, fee_date, min_value, stage{type warning/stopped/alert/success, stage_items[{segment,rupees,available,required,stops_below}] (only warning/stopped), actions ADD_FUNDS/RESTART}}`. No row yet: state null, heartbeat NO_DATA. 404 if not subscribed. |
| `POST /algos/{id}/margin/refresh` | Warning banner Refresh | `{banner: <checksegments>}`. 409 `not_in_warning` (FE refetches), 503 `data_unavailable` (FE: "Couldn't read your margin, try again"), 404 when off. |
| `GET /algos/{id}/restart` | Restart popup | `{state, window_open, deadline, default_value, min_value, max_value}`. 409 `not_restartable`, 409 `rules_invalid`. |
| `POST /algos/{id}/restart/check` `{value}` | Review margin requirement | deploy-check result (`status` ALLOWED/BLOCKED/MARGIN_UNAVAILABLE…, rows) + `restart{value, go_live}`. 409 `restart_closed` / `value_out_of_range` / `not_restartable`. |
| `POST /algos/{id}/restart` `{value}` | Restart at ₹X | the account row (state `restarting`). 409 `margin_check_failed {result}` (FE shows the result as a check), `restart_closed`, `value_out_of_range`, `not_restartable`. |
| `margin_guard` on top-up check/place, `POST /requests`, withdrawal place/change (`routers/capital.py:108,136,148,341,358`) | Manage, Reduce page | 409 `margin_stopped` with a per-state message (`GUARD_MESSAGES`). |
| notifications list + SSE stream | bell | events above |

Admin side (context only): `GET /admin/margin`, `.../confirm`, `.../decide` (`routers/admin.py:1150+`), Actions step `confirm_margin_way_back`. The staff-only `routers/margin_playground.py` already simulates every step with the real maths (`banner.build`, `reduction.optimal_for`). **It is a good source for fake backend answers.**

---

## 4. Errors and edge cases worth knowing
- RMS outage: heartbeat goes NO_DATA (grey dot, "Margin data not available"). State is unchanged, so a warning banner stays.
- Client missing from RMS, or a strategy mismatch: null level and grey dot. One team alert per day.
- Stop arrives while a top-up or withdrawal is open: cancellable ones are cancelled with `cancelled_by=margin_stop` (an accepted or disapproved top-up, a pending top-up still inside changeable_until, a reduce awaiting_confirmation, an accepted withdrawal). Others are left and the team is told.
- Restart clicked after 17:30 (or after the 17:30 job moved the account): 409 `restart_closed`. FE: "The restart window closed before your request was received…".
- `window_open:false` on GET /restart: popup shows "restart window has closed… relationship manager will contact you".
- Value outside [min, shut_value]: the FE blocks it locally ("cannot exceed ₹X" / "must be at least ₹X"). The BE answers 409 `value_out_of_range`.
- Restart check MARGIN_UNAVAILABLE (broker read failed): actions REFRESH_MARGIN.
- 17:30 reduction cannot read balances: the account stays `stopped` (banner unchanged) until the team decides by hand after 18:00.
- ALERT never notifies. Warning notifies once per trading day even if the account leaves and re-enters warning.
- The dot stays red while restarting or reduced if RMS still reports STOP (the level is shown, not acted on).
- Rules invalid (`engine.InvalidLevels`): restart routes return 409 `rules_invalid`. On checksegments, `th=None`, so the figures and table are empty.

---

## 5. Old qap-states vs today (`qap-states/states/inv-margin.json`, notes, 30 Nov–3 Dec)
inv-margin was a **proposal** ("nothing built yet") with placeholder copy (`src/margin-preview/copy.ts`). How its open points stand now:
- Note 1/2 (copy pending; "all positions closed" vs "derivative positions squared off"): **resolved**. Chirag's copy (4 Dec) is in BE messages.py and FE. The Stopped banner line is overridden to "All derivative positions have been squared off. Your holdings remain unaffected." The base `MarginAlertBanner` still says "all open positions have been closed" when no override is given (old non-monitor path).
- Note 3/4 (go_live, restart_value, reduced_value, min_value missing from checksegments): **resolved**. All are in `banner._facts`, plus `reduce_to` and `fee_date`. The stopped banner's reduce_to and below-minimum branch are **new** steps that are not in the old states.
- Note 5 (no live event, poll every 60 s): **resolved**. `publish(user_id)` plus SSE invalidation, plus refetch on focus. No polling.
- Note 6 (withdrawals not blocked): **resolved**. Withdrawal place and change are guarded now. Manage disables Top up, Reduce and Withdraw with per-state text.
- Note 7 ("Add funds" button): there is **no** Add funds button. Buttons are Go to Arrow + Reduce Allocation (warning) or Restart (stopped/shut). There is no pledge flow in the app ("collateral margin or cash" wording only; FE type `PLEDGE_HOLDINGS` is never sent).
- Note 8 (Restart button on notices): **resolved**. `action_url`/`action_label: Restart` → `/my-algos?restart=<id>`.
- Note 10 (ALERT Option A vs B): **Option B built** (dot + "Margin getting low").
- New since: Reduce Allocation opens `/my-algos/{id}/reduce` directly (staff-gated by rollout flag). The warning banner has a "reduce to ₹X" box. The shut banner and Restart popup have a shut variant (2 PM deadline). `stage` for shut is `stopped` with no items.
- Likely stale states: `mm-monitor-off` (legacy only), `mm-closed` (now just no banner / 404), any state showing an "Add funds" button or a 60 s poll, `mm-manage-blocked` if it shows only Top up + Reduce off (Withdraw is off too now), and old placeholder text everywhere.
- `admin-margin.json` (proposal) used step name `confirm_margin_way_back`. **That is the name in the code.**
- Catalog `src/journeys/catalog.json` "all-inv-margin" (Every-screen) points at `inv-margin/mm-*` states, so it inherits the staleness above. The FE has its own sample states via `?mockMonitor=warning|stopped|stopped-belowmin|shut|restarting|reduced|alert|ok|nodata|closed` (`packages/core/src/hooks/marginMock.ts`), which match today's shapes.

---

## 6. Proposed guided journey (QYE++, Stop day = a Thursday; [C] = client does it, [L] = happens later / system / Qode team)

1. **All clear** [L]. *Why:* show the heartbeat that watches margin every minute in market hours. Screen: My Algos, green dot, tooltip "Checked 10:42 AM". What-ifs: RMS level ALERT → amber dot + "Margin getting low", no banner, no email. RMS unreachable for 3 min → grey dot "Margin data not available".
2. **Warning arrives** [L, tick at e.g. 11:05]. *Why:* a fall below the Warning level gets a red banner and one email per day. Screen: My Algos and Marketplace Warning banner (table, bullets, "reduce to ₹X"), plus bell `margin_warning`. What-ifs: only cash short (one row); cash and collateral both short (two rows); level recovers to OK/ALERT → banner disappears silently.
3. **Check again / fund in Arrow** [C]. *Why:* the client adds cash or collateral at the broker and confirms the effect. Screen: Go to Arrow (new tab), return (focus refetch), or press Refresh. What-ifs: Refresh → smaller shortfall and new time; 503 → "Couldn't read your margin, try again"; 409 not_in_warning (already cleared) → banner refetches and disappears; funded enough → back to running, no banner.
4. **Or reduce allocation** [C]. *Why:* the alternative to adding money, shrinking to what the balances support. Screen: Reduce Allocation → `/my-algos/{id}/reduce` (withdrawal wizard; reuse the reduce journey). What-ifs: the request is placed but the warning stays until RMS's level improves; a Stop hits before it is confirmed → the request is cancelled (named in the stop notice).
5. **Algo stopped** [L, tick, RMS STOP]. *Why:* below the Stop level RMS squares off derivatives and QAP records the account value. Screen: Stopped banner with Next steps ("Before 5:30 PM today", automatic reduction to ₹X), bell + email `margin_stopped` with a Restart button; Manage locked. What-ifs: reduce_to ≥ min → "Automatic reduction" step; reduce_to < min → "Restart before the next billing date"; an open top-up gets cancelled.
6. **Restart the same day** [C, before 17:30]. *Why:* fund the shortfall and resume at the old value from the next trading session. Screen: Restart popup → value (default = value at shut) → Review margin requirement → Restart at ₹X. What-ifs: BLOCKED (still short, rows show the shortfall); ALLOWED → "Trading resumes on {date}"; value above the max or below the min → inline error; clicked after 17:30 → `restart_closed` message.
7. **Restart confirmed** [L]. *Why:* the request is recorded; trading resumes once go-live comes and RMS confirms. Screen: green "Restart request confirmed… resume on Fri, Account value ₹X"; bell `margin_restarted`; Manage says "available again once trading resumes on {date}". What-ifs: RMS confirms and go-live arrives → `margin_resumed` and banner gone; RMS has not confirmed → stays restarting (dot may show red).
8. **Nobody restarted: 5:30 PM decision** [L, 17:30 job]. *Why:* the system resizes the account to what the balances support. What-ifs: ≥ ₹4.5 Cr → green "Allocation reduced, Revised account value ₹X" + `margin_reduced`, resumes next trading day; < min → red shut banner "Trading halted until the next fee billing date, 31 Dec" + `margin_shut`; the balance read fails → stays stopped and the team decides by hand after 18:00.
9. **Restart from shut** [C, any day until 14:00 on the last restart day]. *Why:* a shut account can still come back before the quarter end. Screen: Restart (shut variant, "by 2:00 PM on {date}"). What-ifs: placed before 14:00 on a trading day → live the next trading day; after 14:00 → the day after that; window closed → "relationship manager will contact you".
10. **Quarter end, still shut** [L, 18:15 close job]. *Why:* the consequence of doing nothing. Screen: the algo leaves My Algos; bell `margin_closed` ("you may subscribe again at any time").

Unclear or not verifiable from code: whether `MARGIN_MONITOR_ENABLED` is on in staging or prod; the email HTML templates (only the subject and body strings were read); the current admin-edited Alert/Warning/Stop levels (only the seeded values in the design spec).
