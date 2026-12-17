// Reduce allocation (withdraw) screens, built from the current app and backend code (no qap-states recordings: those are stale).
// - The page (GET, check, place) uses qap-frontend's own engine-v5 samples (apps/web/src/features/withdrawal/samples.ts: the backend
//   engine's answers on Rahul's fixtures, Mon 7 Dec 2026 11:00 AM IST), served through the real calls, not ?withdrawMock.
//   Two things in the samples are older than the backend and are rewritten here: the check time (4:30 PM -> 4:10 PM,
//   app/capital/withdrawal_engine.py CHECK_AT) and the row name ("Non-cash collateral" -> "Collateral margin", ROW_TEXT).
// - Requests after placing follow qap-backend origin/staging: status -> stage (app/db/capital.py STAGES, stage_of), the open list
//   (OPEN_SQL: a confirmed withdrawal is still "pending"), cancellable_until, the stored `withdrawal` (withdrawal_requests.stored),
//   the decline reasons (REASONS) and the error bodies (app/routers/capital.py).
const path = require("path");
const esbuild = require(path.join("C:/Users/admin/Desktop/qap-frontend/node_modules/esbuild"));
const SAMPLES_TS = path.join(__dirname, "../app-src/apps/web/src/features/withdrawal/samples.ts"); // the snapshot (tools/snapshot.cjs)

const loadSamples = () => {
  const out = esbuild.buildSync({ entryPoints: [SAMPLES_TS], bundle: true, format: "cjs", platform: "node", write: false, external: ["@qode/core"] });
  const m = { exports: {} }; new Function("module", "exports", "require", out.outputFiles[0].text)(m, m.exports, () => ({}));
  const text = JSON.stringify(m.exports.SAMPLES)
    .split("T16:30:00+05:30").join("T16:10:00+05:30")
    .split("Non-cash collateral").join("Collateral margin")
    .split("non-cash collateral").join("collateral margin");
  return JSON.parse(text);
};
const S = () => (loadSamples.cache ??= loadSamples());
const clone = (x) => JSON.parse(JSON.stringify(x));

const ALGO = "qye_plus", REQ_ID = "demo-withdrawal";
const IST = (d, t) => `${d}T${t}:00+05:30`;
const DAY = "2026-12-07"; // Monday, the samples' day
/** The backend's schedule (eng.schedule): before 2:00 PM on a full trading day -> checked that day, else the next one. */
const schedule = (day, eff, out) => ({ check_day: day, changeable_until: IST(day, "14:00"), check_at: IST(day, "16:10"), replace_by: IST(day, "17:30"), effective: eff, withdraw_from: out });
const NEXT_DAY_SCHEDULE = schedule("2026-12-08", "2026-12-09", "2026-12-11"); // a check made after 2:00 PM on Mon 7 Dec

// Backend error bodies (app/routers/capital.py).
const ERR = {
  data: { $status: 503, $body: { detail: { code: "data_unavailable", message: "Unable to fetch your account or broker values. Please try again later." } } },
  holdings: { $status: 409, $body: { detail: { code: "holdings_changed", message: "Your holdings have changed. Reopen the withdrawal page." } } },
  expired: { $status: 409, $body: { detail: { code: "snapshot_expired", message: "Reopen the withdrawal page." } } },
  open: { $status: 409, $body: { detail: { code: "open_request", message: "You already have an open request for this algo. Change or cancel it instead." } } },
  server: { $status: 500, $body: {} },
};
const BELOW_ALERT_CASH = "below the Alert level after the withdrawal: cash"; // REASONS["below_alert"] + the failing row

/* ---------------- The page: /my-algos/qye_plus/reduce ---------------- */

/** Which sample, how far to go, and any answer to change. Stages: balances < how < entered < agreed < placed. */
const KEYS = {
  "balances": { n: 4, stage: "balances" },
  "balances-loading": { n: 4, stage: "balances", get: { $pending: true } },
  "balances-error": { n: 4, stage: "balances", get: ERR.data },
  "how-specific": { n: 4, stage: "how" },
  "how-target": { n: 6, stage: "how" },
  "cash-within": { n: 2, stage: "entered" },
  "cash-beyond": { n: 4, stage: "entered" },
  "holdings-within": { n: 3, stage: "entered" },
  "holdings-pledged": { n: 5, stage: "entered" },
  "target-ok": { n: 6, stage: "entered" },
  "target-blocked": { n: 7, stage: "entered" },
  "target-below-min": { n: 8, stage: "entered" },
  "specific-below-min": { n: 10, stage: "entered" },
  "check-ok": { n: 4, stage: "agreed" },
  "check-waiting": { n: 4, stage: "entered", check: { $pending: true } },
  "check-holdings-changed": { n: 4, stage: "entered", check: ERR.holdings },
  "check-expired": { n: 4, stage: "entered", check: ERR.expired },
  "check-failed": { n: 4, stage: "entered", check: ERR.server },
  "place-ok": { n: 4, stage: "placed" },
  "place-holdings": { n: 3, stage: "placed" },
  "place-target": { n: 6, stage: "placed" },
  "place-busy": { n: 4, stage: "placed", place: { $pending: true } },
  "place-open": { n: 4, stage: "placed", place: ERR.open },
  "place-failed": { n: 4, stage: "placed", place: ERR.server },
};
const ORDER = ["balances", "how", "entered", "agreed", "placed"];

/** The clicks and typing that fill the page in for a sample's draft, up to `stage`. */
function pageSteps(sm, stage) {
  const page = sm.page, d = sm.draft;
  const at = (st) => ORDER.indexOf(stage) >= ORDER.indexOf(st);
  const steps = [{ do: "wait", ms: 800 }];
  if (at("how")) steps.push({ do: "click", text: d.path === "target" ? "Set a new account value" : "Withdraw cash or holdings" });
  if (at("entered")) {
    if (d.path === "target") steps.push({ do: "type", label: "New account value", value: String(d.T) });
    else {
      steps.push({ do: "click", text: d.what === "funds" ? "Cash only" : d.what === "shares" ? "Holdings only" : "Cash and holdings" });
      for (const [isin, q] of Object.entries(d.sel ?? {})) {
        const h = page.holdings.find((x) => x.isin === isin);
        steps.push({ do: "type", label: `Quantity of ${(h && h.name) || isin} to withdraw`, value: String(q) });
      }
      if (d.X) steps.push({ do: "type", label: "Cash to withdraw", value: String(d.X) });
    }
    steps.push({ do: "wait", ms: 1800 });
  }
  if (at("agreed")) steps.push({ do: "clickSel", sel: "[role=checkbox].ack" });
  if (at("placed")) steps.push({ do: "click", text: "Place request" }, { do: "wait", ms: 900 });
  return steps;
}

/* ---------------- Requests (after placing) ---------------- */

/** The request as the backend returns it (app/db/capital.py _req), for sample `n`, with its stored `withdrawal`. */
function request(n, status, extra = {}, opt = {}) {
  const sm = S()[n], ck = clone(opt.check ?? sm.check), sch = opt.dates ?? ck.schedule ?? S()[4].check.schedule;
  const specific = ck.option === "specific";
  const kind = specific ? ck.kind : "reduction";
  const newValue = specific ? ck.new_value : ck.target;
  const placedAt = opt.placedAt ?? IST(DAY, "11:02");
  const w = {
    option: ck.option, snapshot_id: sm.page.snapshot_id,
    cash: specific ? String(ck.cash_out) : null,
    quantities: specific ? Object.fromEntries((ck.picked ?? []).map((p) => [p.isin, p.qty])) : {},
    target: specific ? null : String(ck.target),
    kind, new_value: String(newValue), cash_out: String(ck.cash_out), holdings_out: String(ck.holdings_out),
    account_value: String(ck.current), shown: ck,
  };
  const stage = status === "applied" && kind === "within_excess_holdings" ? "released"
    : { accepted: "placed", approved: "confirmed", rejected: "declined", cancelled: "cancelled", applied: "done" }[status];
  return {
    id: opt.id ?? REQ_ID, algo_id: sm.algo, type: "withdrawal",
    amount: kind === "reduction" ? ck.current - newValue : null, // withdrawal_requests._amount: the withdrawn capital estimate
    cash: null, pledgeable: null, non_pledgeable: null, status, takes_effect: null, placed_at: placedAt, confirmed_at: null,
    effective_date: sch.effective, cancelled_by: null, changeable_until: sch.changeable_until,
    cancellable_until: status === "accepted" ? sch.changeable_until : null, // capital.cancellable_until
    check_date: sch.check_day, withdraw_from: sch.withdraw_from, stage, agreed_at: placedAt,
    needs_rms_at: null, reject_reason: null, withdrawn_capital: null, replaces: null, withdrawal: w, ...extra,
  };
}
/** Sample 4's check for ₹50,00,000 cash instead of ₹1,00,00,000 (the request before it is changed). Cash limits the value:
 *  cash left / 20% cash share = (4 Cr − 50 L) / 0.2 = ₹17.5 Cr. */
function check50() {
  const ck = clone(S()[4].check);
  ck.cash_out = 5000000; ck.new_value = 175000000; ck.left.cash = 35000000;
  return ck;
}

/** Which list each status is in (GET /requests?status=…; "pending" = OPEN_SQL: accepted and approved included). */
function lists(reqs) {
  const out = { "GET /requests": [] };
  for (const s of ["pending", "approved", "rejected", "applied", "cancelled"]) out[`GET /requests?status=${s}`] = [];
  for (const r of reqs) {
    if (r.status === "accepted" || r.status === "approved") out["GET /requests?status=pending"].push(r);
    if (r.status !== "accepted") out[`GET /requests?status=${r.status}`].push(r);
  }
  return out;
}

/* ---------------- My Algos around it ---------------- */

const CR = 1e7;
/** The margin monitor's answer for qye_plus (MARGIN_MONITOR_ENABLED on), on the page's ₹20 Cr account: cash 20%, collateral 50%. */
const MONITOR_BASE = (now) => ({
  checked_at: new Date(Date.parse(now) - 4 * 60e3).toISOString(), stage: { type: "success", stage_items: [], actions: [] }, monitor: true,
  heartbeat: "OK", state: "running", warning: null, deadline: null, go_live: null, restart_value: null, reduced_value: null, reduce_to: null,
  fee_date: null, min_value: null,
  figures: { account_value: 20 * CR, cash_pct: 20, non_cash_pct: 50, ideal_cash_pct: 20, ideal_non_cash_pct: 50, warning_cash_pct: 16, warning_non_cash_pct: 40, stop_cash_pct: 12, stop_non_cash_pct: 30 },
});
const MONITOR = {
  running: (now) => MONITOR_BASE(now),
  // Cash at 15% (₹3 Cr of the ₹4 Cr ideal): warning. The balances support ₹3 Cr / 20% = ₹15 Cr (reduce_to).
  warning: (now) => ({ ...MONITOR_BASE(now), heartbeat: "WARNING", state: "warning",
    stage: { type: "warning", stage_items: [{ segment: "cash", rupees: 1 * CR, available: 3 * CR, required: 4 * CR, stops_below: 2.4 * CR }], actions: ["ADD_FUNDS"] },
    warning: { amount: 1 * CR, as_of: new Date(Date.parse(now) - 4 * 60e3).toISOString() },
    figures: { ...MONITOR_BASE(now).figures, cash_pct: 15 }, reduce_to: 15 * CR }),
  // Cash at 11% (₹2.2 Cr): below the 12% stop level. Supports ₹2.2 Cr / 20% = ₹11 Cr; the 5:30 PM reduction would go there.
  stopped: (now) => ({ ...MONITOR_BASE(now), heartbeat: "STOP", state: "stopped",
    stage: { type: "stopped", stage_items: [{ segment: "cash", rupees: 1.8 * CR, available: 2.2 * CR, required: 4 * CR, stops_below: 2.4 * CR }], actions: ["RESTART"] },
    deadline: IST(DAY, "17:30"), figures: { ...MONITOR_BASE(now).figures, cash_pct: 11 }, reduce_to: 11 * CR, fee_date: "2026-12-31", min_value: 4.5 * CR }),
};

const MONEY = new Set(["amountDeposited", "currentExposure", "totalProfit", "cash", "yearCash", "capitalInOut", "amount", "dividend"]);
const scaleMoney = (x, k, inMoney = false) => {
  if (Array.isArray(x)) return x.map((y) => scaleMoney(y, k, inMoney));
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([key, v]) => [key, scaleMoney(v, k, inMoney || MONEY.has(key))]));
  if (!inMoney) return x;
  if (typeof x === "number") return x * k;
  if (typeof x === "string" && x !== "" && !Number.isNaN(Number(x))) return (Number(x) * k).toFixed(2);
  return x;
};
/** My Algos with qye_plus at the page's ₹20 Cr account value (Manage header, portfolio), the margin monitor and these requests. */
function myAlgosApi(appBase, myAlgosBase, { now, monitor = "running", reqs = [] }) {
  // The old My Algos defaults are a Rs 25 L account: money fields x 80 puts the table and portfolio at Rs 20 Cr, as in the margin journey.
  const pf = scaleMoney(myAlgosBase["GET /portfolio/me"] ?? {}, 80);
  return {
    ...appBase, ...myAlgosBase, ...lists(reqs),
    "GET /portfolio/me": pf,
    "GET /algos/qye_plus/checksegments": MONITOR[monitor](now),
    "GET /algos/qye_plus/manage": {
      algo_id: ALGO, algo_name: "Qode Yield Enhancer+", allocation_available: true,
      current: { cash: 4 * CR, pledgeable: 10 * CR, non_pledgeable: 6 * CR, total: 20 * CR, pct: { cash: 20, pledgeable: 50, non_pledgeable: 30 } },
      targets: { cash: 20, pledgeable: 50, non_pledgeable: 30 },
      rules: { min_ticket: 4.5 * CR, cash_min_pct: 20, pledgeable_min_pct: 50, non_pledgeable_max_pct: 30 },
      open_request: reqs.find((r) => r.status === "accepted" || r.status === "approved") ?? null,
      actions: ["topup", "reduce", "unsubscribe"], account_value: 20 * CR, current_value: 20 * CR, day_pnl: 0,
    },
  };
}
/** The withdrawal page's three calls for sample `n` (the page taken at `takenAt`). */
function pageApi(n, { takenAt, get, check, place } = {}) {
  const sm = S()[n], page = clone(sm.page);
  if (takenAt) page.taken_at = takenAt;
  return {
    [`GET /algos/${sm.algo}/withdrawal`]: get ?? page,
    [`POST /algos/${sm.algo}/withdrawal/check`]: check ?? sm.check,
    [`POST /algos/${sm.algo}/withdrawal`]: place ?? request(n, "accepted"),
  };
}
const state = (title, o) => ({ title, description: "", search: null, signedIn: true, holdTimers: false, localStorage: {}, apiAfterWrite: null, expectText: [], ...o });
const tab = (t) => [{ do: "wait", ms: 800 }, { do: "click", text: t }, { do: "wait", ms: 500 }];

/* ---------------- Every other screen of the journey ---------------- */

const T0 = IST(DAY, "11:00");
const declined = () => request(4, "rejected", { rejected_at: IST(DAY, "16:10"), checked_at: IST(DAY, "16:10"), reject_reason: BELOW_ALERT_CASH });
/** Place again from the declined banner at 4:50 PM. The page is opened afresh (new snapshot); the check, made after 2:00 PM, carries the
 *  next trading day's schedule (eng.schedule(now)), while the request placed keeps the declined one's dates (place: `old` dates). */
function replace(b, m, status, extra, expectText, upto = "placed") {
  const now = IST(DAY, "16:50"), ck = { ...clone(S()[4].check), schedule: NEXT_DAY_SCHEDULE };
  const placed = request(4, status, { ...extra, replaces: REQ_ID }, { id: "demo-withdrawal-2", check: ck, dates: S()[4].check.schedule, placedAt: now });
  return state("Place again after a decline: " + status, { route: "/my-algos", now,
    api: { ...myAlgosApi(b, m, { now, reqs: [declined()] }), ...pageApi(4, { takenAt: now, check: ck, place: placed }) },
    steps: [{ do: "wait", ms: 1000 }, { do: "click", text: "Place again" }, { do: "wait", ms: 2400 },
      ...(upto === "open" ? [] : [{ do: "clickSel", sel: "[role=checkbox].ack" }]),
      ...(upto === "placed" ? [{ do: "click", text: "Place request" }, { do: "wait", ms: 900 }] : [])], expectText });
}

const OTHER = {
  // 1. Where it starts.
  "start-manage": (b, m) => state("My Algos: Manage, Withdraw", { route: "/my-algos", now: T0, api: myAlgosApi(b, m, { now: T0 }),
    steps: [{ do: "wait", ms: 800 }, { do: "click", text: "Manage" }, { do: "wait", ms: 600 }], expectText: ["Withdraw", "Take cash or holdings out of this algo."] }),
  "start-banner": (b, m) => state("My Algos: margin warning, Reduce Allocation", { route: "/my-algos", now: T0, api: myAlgosApi(b, m, { now: T0, monitor: "warning" }),
    steps: [{ do: "wait", ms: 1200 }], expectText: ["Reduce Allocation"] }),
  "start-locked": (b, m) => state("My Algos: stopped by the margin monitor, Withdraw locked", { route: "/my-algos", now: T0, api: myAlgosApi(b, m, { now: T0, monitor: "stopped" }),
    steps: [{ do: "wait", ms: 800 }, { do: "click", text: "Manage" }, { do: "wait", ms: 600 }], expectText: ["Not available while your algo is stopped. Restart it first."] }),

  // 7. Change or cancel until 2:00 PM.
  "req-placed": (b, m) => { const now = IST(DAY, "11:30"); return state("Pending requests: placed", { route: "/my-algos", now,
    api: myAlgosApi(b, m, { now, reqs: [request(4, "accepted")] }), steps: tab("Pending requests"), expectText: ["Change until 2:00 PM", "Cancel request"] }); },
  "req-changed": (b, m) => {
    const now = IST(DAY, "12:15"), before = request(4, "accepted", {}, { check: check50() });
    return state("Change: ₹50 L → ₹1 Cr, saved", { route: "/my-algos", now,
      api: { ...myAlgosApi(b, m, { now, reqs: [before] }), ...pageApi(4, { takenAt: now, check: { $seq: [check50(), S()[4].check] } }),
        "PUT /requests/demo-withdrawal": { ...request(4, "accepted"), changed_at: now, agreed_at: now } },
      steps: [...tab("Pending requests"), { do: "click", text: "Change" }, { do: "wait", ms: 2200 },
        { do: "type", label: "Cash to withdraw", value: "1,00,00,000" }, { do: "wait", ms: 2000 },
        { do: "clickSel", sel: "[role=checkbox].ack" }, { do: "click", text: "Save changes" }, { do: "wait", ms: 900 }],
      expectText: ["Withdrawal request changed", "4:10 PM"] });
  },
  "req-cancelled": (b, m) => {
    const now = IST(DAY, "12:30"), r = request(4, "accepted");
    return state("Cancel: confirmed", { route: "/my-algos", now, api: myAlgosApi(b, m, { now, reqs: [r] }),
      apiAfterWrite: lists([request(4, "cancelled", { cancelled_by: "investor" })]),
      steps: [...tab("Pending requests"), { do: "click", text: "Cancel request" }, { do: "wait", ms: 400 },
        { do: "click", text: "Yes, cancel", within: "dialog" }, { do: "wait", ms: 700 }], expectText: ["Request cancelled"] });
  },
  "req-placed-locked": (b, m) => { const now = IST(DAY, "15:00"); return state("Pending requests: past 2:00 PM, locked", { route: "/my-algos", now,
    api: myAlgosApi(b, m, { now, reqs: [request(4, "accepted")] }), steps: tab("Pending requests"), expectText: ["Checked at 4:10 PM on 7 Dec"] }); },

  // 8. The 4:10 PM check (later).
  "req-confirmed": (b, m) => { const now = IST(DAY, "16:45"); return state("Pending requests: confirmed", { route: "/my-algos", now,
    api: myAlgosApi(b, m, { now, reqs: [request(4, "approved", { approved_at: IST(DAY, "16:10"), checked_at: IST(DAY, "16:10"), check_value: 20 * CR, withdrawn_capital: 5 * CR })] }),
    steps: tab("Pending requests"), expectText: ["Confirmed", "Takes effect 8 Dec", "withdraw from 10 Dec"] }); },
  "req-released": (b, m) => { const now = IST(DAY, "16:45"); return state("Closed requests: holdings released", { route: "/my-algos", now,
    api: myAlgosApi(b, m, { now, reqs: [request(3, "applied", { approved_at: IST(DAY, "16:10"), checked_at: IST(DAY, "16:10"), check_value: 20 * CR })] }),
    steps: tab("Closed Capital Requests"), expectText: ["Released", "Holdings released, account value unchanged"] }); },
  "req-declined": (b, m) => { const now = IST(DAY, "16:45"); return state("My Algos: declined at 4:10 PM", { route: "/my-algos", now,
    api: myAlgosApi(b, m, { now, reqs: [declined()] }),
    steps: [{ do: "wait", ms: 1000 }], expectText: ["your withdrawal was declined", "Below the Alert level after the withdrawal: cash", "until 5:30 PM today"] }); },
  "req-being-checked": (b, m) => { const now = IST(DAY, "16:20"); return state("Pending requests: handed to the Qode team", { route: "/my-algos", now,
    api: myAlgosApi(b, m, { now, reqs: [request(4, "accepted", { needs_rms_at: IST(DAY, "16:00") })] }),
    steps: tab("Pending requests"), expectText: ["Being checked", "Being checked by our team"] }); },

  // 9. Declined -> place again by 5:30 PM. Checked at once when placed (withdrawal_requests.place).
  // The screens on the way: the page opened from the banner (balances checked again), then the agreement ticked.
  "replace-open": (b, m) => replace(b, m, "approved", {}, ["Reduce Allocation"], "open"),
  "replace-ticked": (b, m) => replace(b, m, "approved", {}, ["Reduce Allocation"], "ticked"),
  "replace-confirmed": (b, m) => replace(b, m, "approved", { approved_at: IST(DAY, "16:50"), checked_at: IST(DAY, "16:50"), check_value: 20 * CR, withdrawn_capital: 5 * CR }, ["Withdrawal confirmed"]),
  "replace-declined": (b, m) => replace(b, m, "rejected", { rejected_at: IST(DAY, "16:50"), checked_at: IST(DAY, "16:50"), reject_reason: BELOW_ALERT_CASH }, ["Withdrawal declined", "Below the Alert level after the withdrawal: cash"]),
  "replace-too-late": (b, m) => { const now = IST(DAY, "18:00"); return state("Closed requests: declined, too late to place again", { route: "/my-algos", now,
    api: myAlgosApi(b, m, { now, reqs: [declined()] }), steps: tab("Closed Capital Requests"), expectText: ["Declined"] }); },

  // 10. Takes effect next trading day; withdraw 2 trading days later.
  "req-done": (b, m) => { const now = IST("2026-12-10", "11:00"); return state("Closed requests: done", { route: "/my-algos", now,
    api: myAlgosApi(b, m, { now, reqs: [request(4, "applied", { approved_at: IST(DAY, "16:10"), applied_at: IST("2026-12-08", "00:15"), withdrawn_capital: 5 * CR })] }),
    steps: tab("Closed Capital Requests"), expectText: ["Done", "Took effect 8 Dec"] }); },
};

function build(key, appBase, myAlgosBase = {}) {
  if (OTHER[key]) return OTHER[key](appBase, myAlgosBase);
  const dyn = /^s([0-9]+)-(balances|how|entered|agreed|placed)$/.exec(key); // any sample at any stage, e.g. s7-entered
  const k = KEYS[key] ?? (dyn ? { n: +dyn[1], stage: dyn[2] } : null);
  if (!k || !S()[k.n]) return null;
  const sm = S()[k.n];
  return state(`Withdraw: ${sm.label}`, {
    route: `/my-algos/${sm.algo}/reduce`, now: sm.page.taken_at,
    api: { ...appBase, ...lists([]), ...pageApi(k.n, { get: k.get, check: k.check, place: k.place }) },
    steps: pageSteps(sm, k.stage),
  });
}
module.exports = { build, KEYS, OTHER, samples: S };
