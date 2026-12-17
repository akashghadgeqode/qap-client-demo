# Task C progress

(no entries yet — the agent appends here)
# Task C — Margin monitor journey (id `margin`, prefix `mm/`)

## 2026-12-17 (start) — research done, nothing written yet
Done: read build-brief.md, flow-margin.md, app MarginAlerts.tsx, RestartModal.tsx, marginAlert.tsx, marginMock.ts, hooks (useCheckSegments / useMarginRefresh / useMarginRestart), backend banner.py, engine.py, reduction.py, restart.py, routers/margin_monitor.py, deploy_check engine+service (origin/staging).
Verified: NOT verified (no files yet).
Decisions:
- Serve real API answers (GET /algos/qye_plus/checksegments, POST /margin/refresh, GET /restart, POST /restart/check, POST /restart), no ?mockMonitor.
- QYE+ levels: ideal cash 20 / non-cash 50 / holdings 80; alert 15/30; warning 12/25; stop 10/15; min 4.5 Cr. Account value 20 Cr, holdings 16 Cr, non-cash 8.6 Cr.
- Dates: Stop day Thu 17 Dec 2026, deadline 5:30 PM, go-live Fri 18 Dec; fee date 31 Dec (last restart day 31 Dec 2:00 PM); shut restart Tue 22 Dec -> live 23 Dec (after 2 PM -> 24 Dec).
- Warning: cash 2.3 Cr (11.5%), rows cash short 1.7 Cr, collateral short 1.4 Cr, amount 3.1 Cr, reduce_to 11.5 Cr. Stop: cash 1.9 Cr, reduce_to 9.5 Cr; below-min: cash 0.8 Cr -> 4 Cr.
- Backend Refresh never moves warning->running (only the next tick does), so "cleared" = screen after next tick (green dot, no banner).
- apiAfterWrite must NOT be used for restart (POST /restart/check is a non-GET and would flip answers early).
- Sandbox: sandboxFrom = warning step; client tasks = Refresh (call) + Reduce (route). Restart steps can't be reached from Warning in sandbox -> `later`.
Next: write tools/margin-gen.cjs, then src/journeys/margin.ts, then pull-states / build / check.
## 2026-12-17 (2) — Journey written and checked (resumed in a new session)
Done: wrote src/journeys/margin.ts (9 steps; sandboxFrom "warning", client tasks Refresh call + Reduce route, later steps marked). Fixed margin-gen.cjs bell click (aria-label "Notifications, N unread" → clickSel).
Verified: pull-states OK, build, `check.cjs margin` → all ok (port 5230). Looked at warning and restart-ok screenshots (figures/times right). Sandbox NOT click-tested.

## 2026-12-17 (3) - screenshot review of all 25 margin shots (looked at each png)
Done: reviewed every shot in scratchpad shots-mm. All consistent: Warning 11:20 AM cash 1.7 Cr + collateral 1.4 Cr = 3.1 Cr (bell says Rs 3,10,00,000), reduce to 11.5 Cr = 2.3 Cr / 20%; stops-below 2 Cr / 3 Cr (10% / 15%); Refresh short 11:40 AM 2.35 Cr / 11.75 Cr; Stop 1:05 PM cash 1.9 Cr, shortfall 2.1 Cr, reduce to 9.5 Cr; below-min cash 0.8 Cr -> 4 Cr < 4.5 Cr; restart 18 Dec; shut restart Tue 22 Dec -> 23 Dec, after 2 PM -> 24 Dec; fee date 31 Dec, 2:00 PM; 5:30 PM wording right. No login/blank/error screens.
Fixed: tools/margin-gen.cjs "resumed" now opens the bell (bell: true) so "Trading resumed" is actually visible (the step text says you are told). Rebuilt, check.cjs margin all ok.
Not fixed (noted): (1) "ok" shot shows only the green dot; the "Checked 10:42 AM" hover tooltip described in the step is not shown. (2) Portfolio cards show "₹20,00,00,000...." (app truncates at 1280 px). (3) Red dot stays on reduced/restarting banners (RMS level still STOP; matches code, may look odd). (4) The warning banner body still says "all open positions closed" (app's own text; Stopped overrides it). (5) restart-short modal shows cash 2.9 Cr (1 Cr added) while the banner behind still shows the 1:05 PM figure 1.9 Cr; plausible (client funded 1 Cr) but not explained.
