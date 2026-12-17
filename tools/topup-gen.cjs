// Top up screens (end-of-day mode, TOPUP_EOD_ENABLED on), built from today's code, not the old qap-states recordings:
// - the margin check is the backend's deploy check (qap-backend app/deploy_check/engine.py compute + service.py evaluate) on
//   T = RMS account value + day PnL + top-up, QYE+ ideal levels 20% cash / 50% collateral / 80% holdings, 0.5% buffer;
// - the 4:10 PM check and the rechecks are app/capital/topup_eod_engine.py (Alert levels 15% / 30% / 60%, cash_to_ideal);
// - the times are the backend's (topup_eod_engine: cut-off 2:00 PM, check 4:10 PM, deadline 5:30 PM) as GET /algos/deployment/start
//   sends them; dates follow request_cycle on the frozen clock (Thu 17 Dec 2026; Fri 18 and Mon 21 Dec are full trading days).
// Usage: tools/pull-states.cjs maps "tu/<key>" here: build(key, appBase, myAlgosBase) -> state | null.

const ALGO = "qye_plus";
const IDEAL = { cash: 0.2, nonCash: 0.5, holdings: 0.8 };
const ALERT = { holdings: 0.6, nonCash: 0.3, cash: 0.15 };
const BUFFER = 0.005;

const DAY = "2026-12-17", NEXT = "2026-12-18", AFTER = "2026-12-21";
const at = (d, hm) => `${d}T${hm}:00+05:30`;
const AMOUNT = 1000000; // the top-up typed: Rs 10,00,000
const RMS = 5000000; // RMS account value (start of day)
const PNL_AM = 40000; // day PnL during the day (the request)
const PNL_410 = -60000; // day PnL read at 4:10 PM
const CURRENT = RMS + PNL_AM; // 50,40,000: the popup's current account value
const CHECK_VALUE = RMS + PNL_410 + AMOUNT; // 59,40,000: the 4:10 PM check value

const ceil = (x) => Math.ceil(x - 1e-9);
const r2 = (x) => Math.round(x * 100) / 100;

/** The deploy check (engine.compute + service.evaluate) for amount D on C / NC / H. */
function deployCheck(D, C, NC, H, fetchedAt) {
  const keep = 1 - BUFFER;
  const rc = IDEAL.cash * D, rn = IDEAL.nonCash * D, rh = IDEAL.holdings * D;
  const extra = Math.max(0, C - rc);
  const cashOk = C >= rc * keep;
  const cashSf = cashOk ? 0 : rc - C;
  const ncGap = Math.max(0, rn - NC), hGap = Math.max(0, rh - H);
  const ncLeft = Math.max(0, ncGap - extra), hLeft = Math.max(0, hGap - extra);
  const ncOk = NC + extra >= rn * keep, hOk = H + extra >= rh * keep;
  const rows = {
    cash: { required: r2(rc), available: C, shortfall: ceil(cashSf), within: cashOk && C < rc },
    nonCash: { required: r2(rn), available: NC, shortfall: ceil(ncOk ? 0 : ncLeft), coveredByCash: r2(ncGap - ncLeft), within: ncOk && ncLeft > 0 },
    holdings: { required: r2(rh), available: H, shortfall: ceil(hOk ? 0 : hLeft), coveredByCash: r2(hGap - hLeft), within: hOk && hLeft > 0 },
  };
  const messages = [];
  if (rows.cash.shortfall > 0) messages.push({ code: "CASH_SHORTFALL", amount: rows.cash.shortfall });
  if (rows.nonCash.shortfall > 0) messages.push({ code: "NONCASH_SHORTFALL", amount: rows.nonCash.shortfall });
  if (rows.holdings.shortfall > 0) messages.push({ code: "HOLDINGS_SHORTFALL", amount: rows.holdings.shortfall });
  const codes = new Set(messages.map((m) => m.code));
  const actions = new Set();
  if (codes.has("CASH_SHORTFALL")) actions.add("ADD_FUNDS");
  if (codes.has("NONCASH_SHORTFALL") || codes.has("HOLDINGS_SHORTFALL")) { actions.add("PLEDGE_HOLDINGS"); actions.add("ADD_FUNDS"); }
  const notes = [];
  if (!messages.length && rows.nonCash.coveredByCash + rows.holdings.coveredByCash > 0) notes.push("CASH_COVERING_SHORTFALL");
  if (!messages.length && [rows.cash, rows.nonCash, rows.holdings].some((r) => r.within)) notes.push("WITHIN_BUFFER");
  for (const r of Object.values(rows)) delete r.within;
  return {
    status: messages.length ? "BLOCKED" : "ALLOWED", deployEnabled: !messages.length, strategy: "PLUS", deployment: D, fetchedAt,
    rows, messages, notes, actions: [...actions].sort(),
    rules: { cashPct: 20, nonCashPct: 50, holdingsPct: 80, bufferPct: 0.5, custom: false },
  };
}

/** POST /algos/qye_plus/topup/check (app/capital/topup.py check, EOD on). */
function topupCheck({ C, NC, H, now, checkDate = DAY, live = NEXT }) {
  const total = CURRENT + AMOUNT;
  return {
    ...deployCheck(total, C, NC, H, now),
    topup: { amount: AMOUNT, rmsValue: RMS, dayPnl: PNL_AM, currentValue: CURRENT, currentValueAsOf: null, total, checkDate, effectiveDate: live, changeableUntil: null },
  };
}

/** The 4:10 PM rows (topup_eod_engine._rows): levels h, n, c; extra cash = cash above its ideal. */
function eveningRows(T, snap, levels, factor) {
  const e = Math.max(0, snap.cash - IDEAL.cash * T);
  return [["Holdings", levels.holdings, snap.holdings, true], ["Collateral margin", levels.nonCash, snap.nonCash, true], ["Cash", levels.cash, snap.cash, false]]
    .map(([name, lvl, avail, cover]) => {
      const req = lvl * T, gap = Math.max(0, req - avail), cov = cover ? Math.min(e, gap) : 0, withCover = avail + (cover ? e : 0);
      return { name, level: r2(lvl * 100), required: r2(req), available: r2(avail), covered_by_cash: r2(cov), shortfall: r2(gap - cov), passes: withCover >= factor * req - 1e-6, share: r2((withCover / T) * 100) };
    });
}
const cashToIdeal = (T, s) => {
  const forCash = IDEAL.cash * T - s.cash;
  const gap = Math.max(0, IDEAL.holdings * T - s.holdings, IDEAL.nonCash * T - s.nonCash);
  return Math.max(0, forCash, gap > 0 ? IDEAL.cash * T + gap - s.cash : 0);
};
function eveningCheck(snap) {
  const rows = eveningRows(CHECK_VALUE, snap, ALERT, 1);
  const below = rows.filter((r) => !r.passes).map((r) => r.name);
  const cash = below.length ? ceil(cashToIdeal(CHECK_VALUE, snap)) : 0;
  return {
    check_value: CHECK_VALUE, rms_value: RMS, day_pnl: PNL_410, cash: snap.cash, non_cash: snap.nonCash, holdings: snap.holdings,
    rows, below, cash_to_add: cash, can_cancel: below.some((n) => n !== "Cash"), at: at(DAY, "16:10"),
  };
}
function recheck(snap, when) {
  const rows = eveningRows(CHECK_VALUE, snap, IDEAL, 1 - BUFFER);
  const passed = rows.every((r) => r.passes);
  return { passed, cash_to_add: passed ? 0 : ceil(cashToIdeal(CHECK_VALUE, snap)), rows, at: when };
}

// Broker balances: at the request (enough, cash covering a gap, within the buffer, short), and at 4:10 PM / later.
const BAL = {
  ok: { C: 1300000, NC: 3100000, H: 4900000 },
  covered: { C: 1500000, NC: 2900000, H: 4900000 },
  buffer: { C: 1202500, NC: 3100000, H: 4900000 },
  short: { C: 1050000, NC: 2800000, H: 4900000 },
};
const SNAP_OK = { holdings: 4900000, nonCash: 3100000, cash: 1200000 }; // 4:10 PM: every row above Alert
const SNAP_SHORT = { holdings: 4900000, nonCash: 3100000, cash: 800000 }; // 4:10 PM: MTM took cash below its Alert level
const SNAP_MET = { ...SNAP_SHORT, cash: 800000 + 388000 }; // the client added the Rs 3,88,000 asked
const SNAP_PART = { ...SNAP_SHORT, cash: 800000 + 200000 }; // the client added only Rs 2,00,000

/** A top-up request as GET /requests and POST /topup return it (app/db/capital.py, EOD). */
const request = (extra = {}) => ({
  id: "demo-topup", algo_id: ALGO, type: "topup", amount: AMOUNT, cash: null, pledgeable: null, non_pledgeable: null, status: "accepted",
  takes_effect: null, placed_at: at(DAY, "11:30"), confirmed_at: null, effective_date: NEXT, cancelled_by: null, changeable_until: null,
  check_date: DAY, check_value: null, cash_to_add: null, evening_check: null, recheck: null, checked_at: null, last_recheck_at: null,
  approved_at: null, rejected_at: null, reject_reason: null, needs_rms_at: null, agreed_at: at(DAY, "11:30"), changed_at: null,
  cancellable_until: at(DAY, "14:00"), ...extra,
});
const ec410 = eveningCheck(SNAP_SHORT);
const disapproved = request({ status: "disapproved", check_value: CHECK_VALUE, cash_to_add: ec410.cash_to_add, evening_check: ec410, checked_at: at(DAY, "16:10"), last_recheck_at: at(DAY, "16:10"), cancellable_until: null });

/** One state on My Algos. `open`: an open top-up shows on the algo row (pending_request). */
function state({ title, now, steps, lists = {}, api = {}, after = null, afterOpen = undefined, manage = {}, pfData = {}, open = null, check = BAL.ok, checkOpts = {}, route = "/my-algos" }, appBase, myAlgosBase) {
  const sub = (myAlgosBase["GET /algos/subscriptions"] ?? [])[0] ?? { id: ALGO, name: "Qode Yield Enhancer+", status: "active" };
  const profile = myAlgosBase["GET /profile/me"] ?? appBase["GET /profile/me"];
  const pending = open ? { id: open.id, type: open.type, status: open.status } : null;
  const mv = { ...(myAlgosBase[`GET /algos/${ALGO}/manage`] ?? appBase[`GET /algos/${ALGO}/manage`]) };
  const pf = JSON.parse(JSON.stringify(myAlgosBase["GET /portfolio/me"] ?? {}));
  for (const v of Object.values(pf)) if (v?.data) Object.assign(v.data, { amountDeposited: String(RMS), currentExposure: String(CURRENT), totalProfit: String(PNL_AM), return: "0.80", ...pfData });
  return {
    title, description: "", route, search: null, now, signedIn: true, holdTimers: false, localStorage: {},
    api: {
      ...appBase, ...myAlgosBase,
      "GET /portfolio/me": pf,
      "GET /profile/me": { ...profile, subscribed_algos: [{ id: ALGO, name: sub.name, status: "active", pending_request: pending }] },
      "GET /algos/subscriptions": [{ ...sub, pending_request: pending }],
      "GET /algos/deployment/start": { startDate: NEXT, startRule: "next_trading_day", cutoff: "11:00", topupEod: true, topupCutoff: "14:00", topupCheckAt: "16:10", topupDeadline: "17:30" },
      [`GET /algos/${ALGO}/manage`]: { ...mv, open_request: open, actions: ["topup", "reduce", "unsubscribe"], account_value: RMS, current_value: CURRENT, day_pnl: PNL_AM, ...manage },
      "GET /requests": [],
      "GET /requests?status=pending": [], "GET /requests?status=approved": [], "GET /requests?status=rejected": [],
      "GET /requests?status=applied": [], "GET /requests?status=cancelled": [],
      [`POST /algos/${ALGO}/topup/check`]: topupCheck({ ...check, now, ...checkOpts }),
      [`POST /algos/${ALGO}/topup`]: request({ placed_at: now, agreed_at: now, check_date: checkOpts.checkDate ?? DAY, effective_date: checkOpts.live ?? NEXT, cancellable_until: at(checkOpts.checkDate ?? DAY, "14:00") }),
      "POST /requests/demo-topup/cancel": request({ status: "cancelled", cancelled_by: "investor", cancellable_until: null }),
      ...lists, ...api,
    },
    // After a write that changes the open request (e.g. Refresh approves it), the algo row's badge follows it, as the backend's
    // open_request does (an approved EOD top-up stays open until it goes live).
    apiAfterWrite: after && afterOpen !== undefined ? (() => {
      const b = afterOpen ? { id: afterOpen.id, type: afterOpen.type, status: afterOpen.status } : null;
      return { ...after, "GET /profile/me": { ...profile, subscribed_algos: [{ id: ALGO, name: sub.name, status: "active", pending_request: b }] },
        "GET /algos/subscriptions": [{ ...sub, pending_request: b }],
        [`GET /algos/${ALGO}/manage`]: { ...mv, open_request: afterOpen, actions: ["topup", "reduce", "unsubscribe"], account_value: RMS, current_value: CURRENT, day_pnl: PNL_AM, ...manage } };
    })() : after, steps, expectText: [],
  };
}

const W = (ms) => ({ do: "wait", ms });
const OPEN = [{ do: "click", text: "Manage" }, W(400), { do: "click", text: "Top up account value", within: "dialog" }, W(300)];
const TYPED = [...OPEN, { do: "type", label: "Amount to add", value: String(AMOUNT) }, W(200)];
const MARGIN = [...TYPED, { do: "click", text: "Continue", within: "dialog" }, W(600)];
const CONFIRM = [...MARGIN, { do: "click", text: "Continue", within: "dialog" }, W(400)];
const TICKED = [...CONFIRM, { do: "click", text: "I understand my balances will be checked again", within: "dialog" }, W(200)];
const SUBMIT = [...TICKED, { do: "click", text: "Confirm top-up", within: "dialog" }, W(600)];
const PENDING_TAB = [W(600), { do: "click", text: "Pending requests" }, W(400)];
const CLOSED_TAB = [W(600), { do: "click", text: "Closed Capital Requests" }, W(400)];
const AM = at(DAY, "11:30");
const NONE = { "GET /requests?status=pending": [], "GET /requests?status=approved": [], "GET /requests?status=rejected": [] };

const KEYS = {
  // 1 Open Manage -> Top up. `after` pins the request lists in Sandbox (where every step's answers are merged, earlier first).
  "amount": { title: "Top up: amount step", now: AM, steps: OPEN, after: NONE },
  "open-request": (() => {
    const o = request({ amount: 500000, placed_at: at(DAY, "10:05"), agreed_at: at(DAY, "10:05") });
    return { title: "Top up: another request is open", now: AM, steps: [{ do: "click", text: "Manage" }, W(500)], open: o, lists: { "GET /requests?status=pending": [o] } };
  })(),
  // 2 Enter the amount
  "typed": { title: "Top up: amount typed", now: AM, steps: TYPED },
  "below-min": { title: "Top up: no amount above zero", now: AM, steps: [...OPEN, { do: "type", label: "Amount to add", value: "0" }, W(200)] },
  // 3 Margin check
  "margin-ok": { title: "Top up: margin enough", now: AM, steps: MARGIN },
  "margin-covered": { title: "Top up: extra cash covers a gap", now: AM, steps: MARGIN, check: BAL.covered },
  "margin-buffer": { title: "Top up: within the 0.5% buffer", now: AM, steps: MARGIN, check: BAL.buffer },
  "margin-short": { title: "Top up: margin short", now: AM, steps: MARGIN, check: BAL.short },
  // 4 Confirm and tick
  "confirm-ticked": { title: "Top up: confirm, box ticked", now: AM, steps: TICKED },
  "confirm-unticked": { title: "Top up: confirm, box not ticked", now: AM, steps: CONFIRM },
  // 5 Submitted
  "submitted": { title: "Top up: request submitted (before 2:00 PM)", now: AM, steps: SUBMIT },
  "submitted-after": { title: "Top up: request submitted (after 2:00 PM)", now: at(DAY, "15:00"), steps: SUBMIT, checkOpts: { checkDate: NEXT, live: AFTER } },
  // 6 Cancel until 2:00 PM on the check day
  "pending": { title: "Pending: awaiting confirmation, can cancel", now: at(DAY, "11:45"), steps: PENDING_TAB, open: request(), lists: { "GET /requests?status=pending": [request()] } },
  "cancelled": { title: "Pending: cancelled", now: at(DAY, "11:45"), open: request(), lists: { "GET /requests?status=pending": [request()] },
    steps: [...PENDING_TAB, { do: "click", text: "Cancel request" }, W(300), { do: "click", text: "Yes, cancel", within: "dialog" }, W(500)],
    after: { "GET /requests?status=pending": [], "GET /algos/subscriptions": null } },
  "locked": { title: "Pending: locked after 2:00 PM", now: at(DAY, "14:30"), steps: PENDING_TAB, open: request(), lists: { "GET /requests?status=pending": [request()] } },
  "late": { title: "Pending: cancel pressed as it locked", now: at(DAY, "13:59"), open: request(), lists: { "GET /requests?status=pending": [request()] },
    steps: [...PENDING_TAB, { do: "click", text: "Cancel request" }, W(300), { do: "click", text: "Yes, cancel", within: "dialog" }, W(500)],
    api: { "POST /requests/demo-topup/cancel": { $status: 409, $body: { detail: { code: "topup_locked", message: "This top-up can no longer be cancelled: it locked at 2:00 PM on its check day." } } } } },
  // 7 The 4:10 PM check
  "approved": (() => {
    const ec = eveningCheck(SNAP_OK);
    const r = request({ status: "approved", check_value: CHECK_VALUE, cash_to_add: 0, evening_check: ec, checked_at: at(DAY, "16:10"), last_recheck_at: at(DAY, "16:10"), approved_at: at(DAY, "16:10"), cancellable_until: null });
    return { title: "4:10 PM: approved", now: at(DAY, "16:20"), steps: CLOSED_TAB, open: r, lists: { "GET /requests?status=approved": [r] } };
  })(),
  "disapproved": { title: "4:10 PM: not approved", now: at(DAY, "16:20"), steps: [W(600)], open: disapproved, lists: { "GET /requests?status=pending": [disapproved] } },
  "rms": (() => {
    const r = request({ needs_rms_at: at(DAY, "16:00"), cancellable_until: at(DAY, "14:00") });
    return { title: "4:10 PM: balances not read, Qode team decides", now: at(DAY, "16:20"), steps: PENDING_TAB, open: r, lists: { "GET /requests?status=pending": [r] } };
  })(),
  // 8 Fix the shortfall, then Refresh (the system also rechecks every 15 minutes)
  "met": (() => {
    const rc = recheck(SNAP_MET, at(DAY, "17:05"));
    const done = { ...disapproved, status: "approved", cash_to_add: 0, recheck: rc, last_recheck_at: at(DAY, "17:05"), approved_at: at(DAY, "17:05") };
    return { title: "Refresh: shortfall met", now: at(DAY, "17:05"), steps: [W(600), { do: "click", text: "Refresh", within: "alert" }, W(700)], open: disapproved,
      lists: { "GET /requests?status=pending": [disapproved] }, api: { "POST /requests/demo-topup/recheck": { request: done, recheck: rc } },
      after: { "GET /requests?status=pending": [], "GET /requests?status=approved": [done] }, afterOpen: done };
  })(),
  "still-short": (() => {
    const rc = recheck(SNAP_PART, at(DAY, "17:05"));
    const still = { ...disapproved, cash_to_add: rc.cash_to_add, recheck: rc, last_recheck_at: at(DAY, "17:05") };
    return { title: "Refresh: still short", now: at(DAY, "17:05"), steps: [W(600), { do: "click", text: "Refresh", within: "alert" }, W(700)], open: disapproved,
      lists: { "GET /requests?status=pending": [disapproved] }, api: { "POST /requests/demo-topup/recheck": { request: still, recheck: rc } },
      after: { "GET /requests?status=pending": [still] } };
  })(),
  // 9 Outcome
  "live": { title: "Next trading day: the new account value is live", now: at(NEXT, "10:00"), steps: [W(800)],
    manage: { account_value: CHECK_VALUE, current_value: CHECK_VALUE, day_pnl: 0 },
    // The app announces nothing on go-live day: the new account value simply shows in the table and the portfolio.
    pfData: { amountDeposited: String(CHECK_VALUE), currentExposure: String(CHECK_VALUE), totalProfit: "0", return: "0.00" } },
  "rejected-530": (() => {
    const rc = recheck(SNAP_PART, at(DAY, "17:20"));
    const r = { ...disapproved, status: "rejected", cash_to_add: rc.cash_to_add, recheck: rc, last_recheck_at: at(DAY, "17:20"), rejected_at: at(DAY, "17:30"), reject_reason: "not back at ideal by 5:30 PM" };
    return { title: "5:30 PM: cancelled, shortfall not met", now: at(DAY, "17:35"), steps: [W(600)], lists: { "GET /requests?status=rejected": [r] } };
  })(),
  "not-processed": (() => {
    const r = request({ status: "rejected", needs_rms_at: at(DAY, "16:00"), rejected_at: at(DAY, "17:30"), reject_reason: "no RMS decision by 5:30 PM (the 4:10 PM data could not be read)", cancellable_until: null });
    return { title: "5:30 PM: could not be processed", now: at(DAY, "17:35"), steps: [W(600)], lists: { "GET /requests?status=rejected": [r] } };
  })(),
};

function build(key, appBase, myAlgosBase = {}) {
  const k = KEYS[key];
  if (!k) return null;
  const s = state(k, appBase, myAlgosBase);
  // After a cancel the algo row no longer carries the open request.
  if (s.apiAfterWrite && s.apiAfterWrite["GET /algos/subscriptions"] === null) {
    s.apiAfterWrite["GET /algos/subscriptions"] = s.api["GET /algos/subscriptions"].map((x) => ({ ...x, pending_request: null }));
  }
  return s;
}
module.exports = { build, KEYS, _test: { deployCheck, eveningCheck, recheck, topupCheck, BAL, SNAP_SHORT, SNAP_MET, SNAP_PART } };
