// Margin monitor screens ("mm/<key>"), built from the current app and backend code (qap-backend origin/staging, read only):
// - the banner is GET /algos/{id}/checksegments as app/margin_monitor/banner.py builds it (rows, reduce_to, deadline, facts),
// - the maths are app/margin_monitor/engine.py (classify, amount_to_ideal, optimal_value) and app/deploy_check engine+service
//   (the restart check = the deployment margin check at the chosen value, buffer 0.5%),
// - the copy of the notices is app/notifications/messages.py.
// Served through the real calls (checksegments, POST /margin/refresh, GET /restart, POST /restart/check, POST /restart), not the app's
// ?mockMonitor samples, so the page runs as live and shows no sample note.
//
// The story (QYE+, account value Rs 20 Cr, all times IST): Thu 17 Dec 2026 margin falls (Warning 11:20 AM, Stop 1:05 PM); restart by
// 5:30 PM -> live Fri 18 Dec; else the 5:30 PM job reduces (balances support >= Rs 4.5 Cr) or shuts until the fee date, 31 Dec 2026
// (restart by 2:00 PM on 31 Dec, else unsubscribed at the 6:15 PM close job that day).

const CR = 1e7, L = 1e5;
const ALGO = "qye_plus", NAME = "Qode Yield Enhancer+";
// QYE+ levels (design spec section 3, seeded) and the investor's ideal mix (withdrawal samples' split: 20 / 50 / 80).
const TH = { idealCash: 0.2, idealNc: 0.5, idealH: 0.8, alertCash: 0.15, alertNc: 0.3, warnCash: 0.12, warnNc: 0.25, stopCash: 0.1, stopNc: 0.15, min: 4.5 * CR };
const VALUE = 20 * CR, NC = 8.6 * CR, H = 16 * CR, BUFFER = 0.005;
const ist = (d, hm) => `2026-12-${d}T${hm}:00+05:30`;

// ---- backend maths (engine.py) ----
const shares = (cash, nc, t = VALUE) => ({ cash: cash / t, nc: (nc + Math.max(0, cash - TH.idealCash * t)) / t });
const rowLevel = (s, a, w, st) => (s < st ? "STOP" : s < w ? "WARNING" : s < a ? "ALERT" : "OK");
const LEVELS = ["OK", "ALERT", "WARNING", "STOP"];
const classify = (cash, nc = NC) => {
  const s = shares(cash, nc);
  const a = rowLevel(s.cash, TH.alertCash, TH.warnCash, TH.stopCash), b = rowLevel(s.nc, TH.alertNc, TH.warnNc, TH.stopNc);
  return LEVELS.indexOf(a) > LEVELS.indexOf(b) ? a : b;
};
const amountToIdeal = (cash, nc = NC, t = VALUE) => Math.ceil(Math.max(0, TH.idealCash * t - cash, (TH.idealCash + TH.idealNc) * t - cash - nc));
const optimalValue = (cash, nc = NC, h = H, cap = VALUE) => Math.floor(Math.max(0, Math.min(cash / TH.idealCash, (cash + nc) / (TH.idealCash + TH.idealNc), (cash + h) / (TH.idealCash + TH.idealH), cap)));
const pct = (x) => Math.round(x * 10000) / 100;
const figures = (cash, nc = NC) => {
  const s = shares(cash, nc);
  return { account_value: VALUE, cash_pct: pct(s.cash), non_cash_pct: pct(s.nc), ideal_cash_pct: 20, ideal_non_cash_pct: 50,
    warning_cash_pct: 12, warning_non_cash_pct: 25, stop_cash_pct: 10, stop_non_cash_pct: 15 };
};
// banner.py _rows: each row short of its ideal level.
const rows = (cash, nc = NC, t = VALUE) => {
  const extra = Math.max(0, cash - TH.idealCash * t), out = [];
  for (const [segment, available, ideal, stop] of [["cash", cash, TH.idealCash, TH.stopCash], ["noncash", nc + extra, TH.idealNc, TH.stopNc]]) {
    const required = ideal * t, short = required - available;
    if (short > 0) out.push({ segment, rupees: Math.ceil(short), available: Math.round(available), required: Math.round(required), stops_below: Math.round(stop * t) });
  }
  return out;
};

// ---- GET /algos/{id}/checksegments (banner.build) ----
const NULLS = { warning: null, deadline: null, go_live: null, restart_value: null, reduced_value: null, reduce_to: null, fee_date: null, min_value: null };
function banner(state, o = {}) {
  const cash = o.cash ?? 4.1 * CR, level = o.level ?? (o.cash != null ? classify(cash) : "OK");
  const base = { monitor: true, heartbeat: level, state, ...NULLS, figures: figures(cash), checked_at: o.at ?? null };
  if (state === "running") return { ...base, stage: { type: level === "ALERT" ? "alert" : "success", stage_items: [], actions: [] } };
  if (state === "warning") return { ...base, warning: { amount: amountToIdeal(cash), as_of: o.amountAt ?? o.at }, reduce_to: optimalValue(cash), stage: { type: "warning", stage_items: rows(cash), actions: ["ADD_FUNDS"] } };
  if (state === "stopped") return { ...base, deadline: ist(17, "17:30"), reduce_to: optimalValue(cash), fee_date: "2026-12-31", min_value: TH.min, stage: { type: "stopped", stage_items: rows(cash), actions: ["RESTART"] } };
  if (state === "shut") return { ...base, deadline: ist(31, "14:00"), fee_date: "2026-12-31", min_value: TH.min, stage: { type: "stopped", stage_items: [], actions: ["RESTART"] } };
  if (state === "restarting") return { ...base, go_live: o.goLive, restart_value: o.value, stage: { type: "stopped", stage_items: [], actions: [] } };
  if (state === "reduced") return { ...base, go_live: o.goLive, reduced_value: o.value, stage: { type: "stopped", stage_items: [], actions: [] } };
  throw new Error("state " + state);
}
const NO_DATA = { monitor: true, heartbeat: "NO_DATA", state: "running", ...NULLS, figures: figures(4.1 * CR), checked_at: ist(17, "10:38"), stage: { type: "success", stage_items: [], actions: [] } };

// ---- POST /restart/check (deploy_check compute + evaluate at the value, plus restart{value, go_live}) ----
function restartCheck(value, cash, goLive, nc = NC, h = H, at) {
  const reqC = TH.idealCash * value, reqNc = TH.idealNc * value, reqH = TH.idealH * value, keep = 1 - BUFFER;
  const extra = Math.max(0, cash - reqC);
  const cashOk = cash >= reqC * keep;
  const ncGap = Math.max(0, reqNc - nc), hGap = Math.max(0, reqH - h);
  const ncLeft = Math.max(0, ncGap - extra), hLeft = Math.max(0, hGap - extra);
  const ncOk = nc + extra >= reqNc * keep, hOk = h + extra >= reqH * keep;
  const r = (x) => Math.ceil(x);
  const rowsOut = {
    cash: { required: reqC, available: cash, shortfall: cashOk ? 0 : r(reqC - cash) },
    nonCash: { required: reqNc, available: nc, shortfall: ncOk ? 0 : r(ncLeft), coveredByCash: ncGap - ncLeft },
    holdings: { required: reqH, available: h, shortfall: hOk ? 0 : r(hLeft), coveredByCash: hGap - hLeft },
  };
  const messages = [];
  if (rowsOut.cash.shortfall) messages.push({ code: "CASH_SHORTFALL", amount: rowsOut.cash.shortfall });
  if (rowsOut.nonCash.shortfall) messages.push({ code: "NONCASH_SHORTFALL", amount: rowsOut.nonCash.shortfall });
  if (rowsOut.holdings.shortfall) messages.push({ code: "HOLDINGS_SHORTFALL", amount: rowsOut.holdings.shortfall });
  const ok = !messages.length;
  const actions = new Set();
  if (rowsOut.cash.shortfall) actions.add("ADD_FUNDS");
  if (rowsOut.nonCash.shortfall || rowsOut.holdings.shortfall) { actions.add("ADD_FUNDS"); actions.add("PLEDGE_HOLDINGS"); }
  const notes = ok && (rowsOut.nonCash.coveredByCash + rowsOut.holdings.coveredByCash > 0) ? ["CASH_COVERING_SHORTFALL"] : [];
  return { status: ok ? "ALLOWED" : "BLOCKED", deployEnabled: ok, strategy: NAME, deployment: value, fetchedAt: at, rows: rowsOut, messages, notes,
    actions: [...actions].sort(), rules: { cashPct: 20, nonCashPct: 50, holdingsPct: 80, bufferPct: 0.5, custom: false }, restart: { value, go_live: goLive } };
}

// ---- notices (messages.py), newest first ----
const inr = (n) => "₹" + Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const N = {
  warning: (amount) => ({ event_type: "margin_warning", title: "Margin shortfall: action required", at: ist(17, "11:20"),
    body: `The margin for ${NAME} is below the required level. Please fund a shortfall of at least ${inr(amount)} to restore it and avoid a halt in trading.` }),
  stopped: () => ({ event_type: "margin_stopped", title: "Trading halted: insufficient margin", at: ist(17, "13:05"),
    body: `Trading on ${NAME} has been halted due to insufficient margin, and all derivative positions have been squared off. Fund the shortfall and restart by 5:30 PM today to resume at the same account value.` }),
  restarted: (at, day) => ({ event_type: "margin_restarted", title: "Restart confirmed", at, body: `Your restart request for ${NAME} has been confirmed. Trading will resume on ${day}.` }),
  reduced: (v) => ({ event_type: "margin_reduced", title: "Allocation reduced", at: ist(17, "17:30"),
    body: `As margin was not restored by 5:30 PM, the allocation for ${NAME} has been reduced to ${inr(v)}, the maximum value supported by your current balances. Trading resumes from the next trading session.` }),
  shut: () => ({ event_type: "margin_shut", title: "Trading halted until the next fee billing date, 31 Dec 2026", at: ist(17, "17:30"),
    body: `Your current balances for ${NAME} support less than the minimum investment of ₹4.5 Cr. Fund the shortfall and restart by 2:00 PM on 31 Dec 2026, or you will be unsubscribed from the strategy on that date.` }),
  resumed: (v, at) => ({ event_type: "margin_resumed", title: "Trading resumed", at, body: `Trading on ${NAME} has resumed at an account value of ${inr(v)}.` }),
  closed: () => ({ event_type: "margin_closed", title: "Unsubscribed from strategy", at: ist(31, "18:15"),
    body: `As trading was not restarted by the fee billing date, you have been unsubscribed from ${NAME}. You may subscribe again at any time.` }),
};
const inbox = (list) => list.map((n, i) => ({ id: "mm-" + i + "-" + n.event_type, event_type: n.event_type, title: n.title, body: n.body,
  data: { algo_id: ALGO, ...(n.event_type === "margin_stopped" || n.event_type === "margin_shut" ? { action_label: "Restart" } : {}) }, created_at: n.at, read_at: null }));

// ---- the figures of each moment (cash in rupees; non-cash 8.6 Cr and holdings 16 Cr throughout) ----
const C = {
  ok: 4.1 * CR,          // 20.5%: OK
  alert: 2.9 * CR,       // 14.5%: below the 15% Alert level
  warn: 2.3 * CR,        // 11.5%: below the 12% Warning level
  warnPart: 2.35 * CR,   // + Rs 5 L: 11.75%, still Warning
  warnCashOnly: 2.3 * CR,// with collateral at ideal (10.2 Cr)
  cleared: 4.0 * CR,     // + Rs 1.7 Cr: 20%, OK
  stop: 1.9 * CR,        // 9.5%: below the 10% Stop level
  stopLow: 0.8 * CR,     // 4%: balances support Rs 4 Cr, under the Rs 4.5 Cr minimum
  restartOk: 5.5 * CR,   // + Rs 3.6 Cr after the Stop: enough to restart at Rs 20 Cr (cash covers the collateral gap)
  restartShort: 2.9 * CR,// + Rs 1 Cr: not enough
  shutFunded: 1.05 * CR, // + Rs 25 L after the shut: enough for Rs 5 Cr
};

/** Each screen: when, the banner, notices, any other answer, and the clicks. */
const KEYS = {
  "ok": { now: ist(17, "10:42"), cs: banner("running", { cash: C.ok, at: ist(17, "10:42") }) },
  "alert": { now: ist(17, "11:02"), cs: banner("running", { cash: C.alert, at: ist(17, "11:02") }), expect: ["Margin getting low"] },
  "nodata": { now: ist(17, "10:42"), cs: NO_DATA, expect: ["Margin data not available"] },
  "warning": { now: ist(17, "11:22"), cs: banner("warning", { cash: C.warn, at: ist(17, "11:20") }), notes: [N.warning(amountToIdeal(C.warn))],
    refresh: { banner: banner("warning", { cash: C.warnPart, at: ist(17, "11:22") }) },
    expect: ["Warning! Margin running low", "Or reduce the allocation to", inr(optimalValue(C.warn)), inr(rows(C.warn)[0].rupees), "Reduce Allocation", "Go to Arrow"] },
  "warning-cash": { now: ist(17, "11:22"), cs: (() => { const b = banner("warning", { cash: C.warnCashOnly, at: ist(17, "11:20") }); return b; })(), ncOverride: 10.2 * CR,
    expect: ["Warning! Margin running low", "Cash is low"] },
  "warning-bell": { now: ist(17, "11:22"), cs: banner("warning", { cash: C.warn, at: ist(17, "11:20") }), notes: [N.warning(amountToIdeal(C.warn))], bell: true,
    expect: ["Margin shortfall: action required"] },
  "recovered": { now: ist(17, "11:31"), cs: banner("running", { cash: C.alert, at: ist(17, "11:31") }), expect: ["Margin getting low"] },
  "cleared": { now: ist(17, "11:41"), cs: banner("running", { cash: C.cleared, at: ist(17, "11:41") }), notes: [N.warning(amountToIdeal(C.warn))] },
  "refresh-short": { now: ist(17, "11:40"), cs: banner("warning", { cash: C.warn, at: ist(17, "11:20") }), notes: [N.warning(amountToIdeal(C.warn))],
    refresh: { banner: banner("warning", { cash: C.warnPart, at: ist(17, "11:40") }) }, steps: [{ do: "click", text: "Refresh", within: "alert" }, { do: "wait", ms: 600 }],
    expect: ["Warning! Margin running low", "11:40 AM", inr(rows(C.warnPart)[0].rupees), inr(optimalValue(C.warnPart))] },
  "refresh-failed": { now: ist(17, "11:40"), cs: banner("warning", { cash: C.warn, at: ist(17, "11:20") }), notes: [N.warning(amountToIdeal(C.warn))],
    refresh: { $status: 503, $body: { detail: { code: "data_unavailable", message: "We could not read your margin just now. Please try again." } } },
    steps: [{ do: "click", text: "Refresh", within: "alert" }, { do: "wait", ms: 600 }], expect: ["Couldn't read your margin, try again"] },
  "reduce": { now: ist(17, "11:25"), cs: banner("warning", { cash: C.warn, at: ist(17, "11:20") }), notes: [N.warning(amountToIdeal(C.warn))], reducePage: C.warn,
    steps: [{ do: "click", text: "Reduce Allocation", within: "alert" }, { do: "wait", ms: 1200 }], expect: ["Withdrawal options"] },
  "stopped": { now: ist(17, "13:10"), cs: banner("stopped", { cash: C.stop, at: ist(17, "13:05") }), notes: [N.stopped(), N.warning(amountToIdeal(C.warn))],
    expect: ["Algo stopped: Margin too low", "All derivative positions have been squared off", "Before 5:30 PM today", "Automatic reduction of allocation", inr(optimalValue(C.stop)), "₹20,00,00,000"] },
  "stopped-belowmin": { now: ist(17, "13:10"), cs: banner("stopped", { cash: C.stopLow, at: ist(17, "13:05") }), notes: [N.stopped(), N.warning(amountToIdeal(C.warn))],
    expect: ["Algo stopped: Margin too low", "Restart before the next billing date", "₹4.5 Cr"] },
  "stopped-manage": { now: ist(17, "13:10"), cs: banner("stopped", { cash: C.stop, at: ist(17, "13:05") }), notes: [N.stopped(), N.warning(amountToIdeal(C.warn))],
    steps: [{ do: "click", text: "Manage" }, { do: "wait", ms: 800 }], expect: ["Not available while your algo is stopped. Restart it first."] },
  "restart-ok": { now: ist(17, "15:10"), cs: banner("stopped", { cash: C.stop, at: ist(17, "13:05") }), notes: [N.stopped(), N.warning(amountToIdeal(C.warn))],
    restart: { state: "stopped", deadline: ist(17, "17:30"), check: restartCheck(VALUE, C.restartOk, "2026-12-18", NC, H, ist(17, "15:10")), goLive: "2026-12-18" },
    steps: [{ do: "click", text: "Restart", within: "alert" }, { do: "wait", ms: 800 }, { do: "click", text: "Review margin requirement", within: "dialog" }, { do: "wait", ms: 1000 }],
    expect: ["Restart Qode Yield Enhancer+", "Requests must be submitted by 5:30 PM today", "Trading resumes on 18 Dec 2026", "Restart at ₹20,00,00,000"] },
  "restart-short": { now: ist(17, "15:10"), cs: banner("stopped", { cash: C.stop, at: ist(17, "13:05") }), notes: [N.stopped(), N.warning(amountToIdeal(C.warn))],
    restart: { state: "stopped", deadline: ist(17, "17:30"), check: restartCheck(VALUE, C.restartShort, "2026-12-18", NC, H, ist(17, "15:10")), goLive: "2026-12-18" },
    steps: [{ do: "click", text: "Restart", within: "alert" }, { do: "wait", ms: 800 }, { do: "click", text: "Review margin requirement", within: "dialog" }, { do: "wait", ms: 1000 }],
    expect: ["Restart Qode Yield Enhancer+", "Refresh margin"] },
  "restart-closed": { now: ist(17, "17:32"), cs: banner("stopped", { cash: C.stop, at: ist(17, "15:29") }), notes: [N.stopped(), N.warning(amountToIdeal(C.warn))],
    restart: { state: "stopped", deadline: ist(17, "17:30"), windowOpen: false },
    steps: [{ do: "click", text: "Restart", within: "alert" }, { do: "wait", ms: 800 }], expect: ["The restart window has closed."] },
  "restarting": { now: ist(17, "15:12"), cs: banner("restarting", { cash: C.restartOk, level: "STOP", at: ist(17, "15:11"), goLive: "2026-12-18", value: VALUE }),
    notes: [N.restarted(ist(17, "15:11"), "18 Dec 2026"), N.stopped(), N.warning(amountToIdeal(C.warn))],
    expect: ["Restart request confirmed", "18 Dec 2026", "Account value on resumption: ₹20,00,00,000"] },
  "resumed": { now: ist(18, "10:05"), cs: banner("running", { cash: C.restartOk, at: ist(18, "10:05") }), bell: true,
    notes: [N.resumed(VALUE, ist(18, "09:16")), N.restarted(ist(17, "15:11"), "18 Dec 2026"), N.stopped()] },
  "reduced": { now: ist(17, "17:40"), cs: banner("reduced", { cash: C.stop, level: "STOP", at: ist(17, "15:29"), goLive: "2026-12-18", value: optimalValue(C.stop) }),
    notes: [N.reduced(optimalValue(C.stop)), N.stopped(), N.warning(amountToIdeal(C.warn))],
    expect: ["Allocation reduced", "Revised account value: " + inr(optimalValue(C.stop))] },
  "shut": { now: ist(17, "17:40"), cs: banner("shut", { cash: C.stopLow, level: "STOP", at: ist(17, "15:29") }), notes: [N.shut(), N.stopped(), N.warning(amountToIdeal(C.warn))],
    expect: ["Trading halted until the next fee billing date, 31 Dec 2026", "2:00 PM on 31 Dec 2026"] },
  // 5:30 PM job could not read the broker balances: the account stays stopped, banner unchanged (the tick ran last at 3:29 PM, RMS still says STOP,
  // so the dot is red). With no readable balances there is no "reduce to" figure, so the banner gives the generic wording. The team decides by hand
  // from 6:00 PM. The Restart window has closed (5:30 PM).
  "team-decides": { now: ist(17, "18:10"), cs: { ...banner("stopped", { cash: C.stop, at: ist(17, "15:29") }), reduce_to: null }, notes: [N.stopped(), N.warning(amountToIdeal(C.warn))],
    expect: ["Algo stopped: Margin too low", "the allocation will be automatically reduced to the maximum value supported by your current balances"] },
  "shut-restart": { now: ist(22, "11:00"), cs: banner("shut", { cash: C.stopLow, level: "STOP", at: ist(17, "15:29") }), notes: [N.shut(), N.stopped()],
    restart: { state: "shut", deadline: ist(31, "14:00"), check: restartCheck(5 * CR, C.shutFunded, "2026-12-23", NC, H, ist(22, "11:00")), goLive: "2026-12-23" },
    steps: [{ do: "click", text: "Restart", within: "alert" }, { do: "wait", ms: 800 }, { do: "type", label: "Account value", value: "50000000" }, { do: "click", text: "Review margin requirement", within: "dialog" }, { do: "wait", ms: 1000 }],
    expect: ["Requests must be submitted by 2:00 PM on 31 Dec 2026", "Trading resumes on 23 Dec 2026", "Restart at ₹5,00,00,000"] },
  "shut-restart-late": { now: ist(22, "14:30"), cs: banner("shut", { cash: C.stopLow, level: "STOP", at: ist(17, "15:29") }), notes: [N.shut(), N.stopped()],
    restart: { state: "shut", deadline: ist(31, "14:00"), check: restartCheck(5 * CR, C.shutFunded, "2026-12-24", NC, H, ist(22, "14:30")), goLive: "2026-12-24" },
    steps: [{ do: "click", text: "Restart", within: "alert" }, { do: "wait", ms: 800 }, { do: "type", label: "Account value", value: "50000000" }, { do: "click", text: "Review margin requirement", within: "dialog" }, { do: "wait", ms: 1000 }],
    expect: ["Trading resumes on 24 Dec 2026"] },
  "closed": { now: ist(31, "18:30"), closed: true, notes: [N.closed(), N.shut(), N.stopped()], bell: true, expect: ["Unsubscribed from strategy"] },
};

// The Reduce page (GET /algos/{id}/withdrawal, the withdrawal engine's page shape) with the same balances as the banner.
function withdrawalPage(cash, at) {
  const t = VALUE, rowsW = [
    { key: "cash", name: "Cash", required: TH.idealCash * t, available: cash, gap: Math.max(0, TH.idealCash * t - cash) },
    { key: "non_cash", name: "Non-cash collateral", required: TH.idealNc * t, available: NC, gap: Math.max(0, TH.idealNc * t - NC) },
    { key: "holdings", name: "Holdings", required: TH.idealH * t, available: H, gap: Math.max(0, TH.idealH * t - H) },
  ];
  const extra = Math.max(0, cash - TH.idealCash * t);
  return { snapshot_id: "mm-reduce", taken_at: at, account_value: t, rms_account_value: t, day_pnl: 0, minimum: TH.min, split: { cash_pct: 20, non_cash_pct: 50, holdings_pct: 80 },
    rows: rowsW, extra_cash: extra, covered_by_extra: 0, excess_funds: 0, uncovered: rowsW[1].gap, max_cash: cash,
    holdings: [
      { isin: "INE002A01018", name: "RELIANCE", qty: 20000, pledged_qty: 4000, free_qty: 16000, price: 1500, value: 30000000, haircut_pct: 20 },
      { isin: "INE040A01034", name: "HDFCBANK", qty: 50000, pledged_qty: 50000, free_qty: 0, price: 1600, value: 80000000, haircut_pct: 15 },
      { isin: "INE154A01025", name: "ITC", qty: 100000, pledged_qty: 0, free_qty: 100000, price: 400, value: 40000000, haircut_pct: 20 },
      { isin: "INE467B01029", name: "TCS", qty: 2500, pledged_qty: 0, free_qty: 2500, price: 4000, value: 10000000, haircut_pct: 20 },
    ] };
}

// Portfolio and Manage at Rs 20 Cr (the old My Algos defaults are a Rs 25 L account): money fields x 80.
const MONEY = new Set(["amountDeposited", "currentExposure", "totalProfit", "cash", "yearCash", "capitalInOut", "amount", "dividend"]);
const scale = (x, k, inMoney = false) => {
  if (Array.isArray(x)) return x.map((y) => scale(y, k, inMoney));
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([key, v]) => [key, scale(v, k, inMoney || MONEY.has(key))]));
  if (!inMoney) return x;
  if (typeof x === "number") return x * k;
  if (typeof x === "string" && x !== "" && !Number.isNaN(Number(x))) return (Number(x) * k).toFixed(2);
  return x;
};

function build(key, appBase, myAlgosBase = {}) {
  const k = KEYS[key];
  if (!k) return null;
  const subs = (myAlgosBase["GET /algos/subscriptions"] ?? appBase["GET /algos/subscriptions"] ?? []).map((s) => ({ ...s, min_capital: TH.min }));
  const manage = { ...(myAlgosBase[`GET /algos/${ALGO}/manage`] ?? appBase[`GET /algos/${ALGO}/manage`] ?? {}) };
  manage.current = { cash: C.ok, pledgeable: 12 * CR, non_pledgeable: 3.9 * CR, total: VALUE, pct: { cash: 20.5, pledgeable: 60, non_pledgeable: 19.5 } };
  manage.rules = { ...(manage.rules ?? {}), min_ticket: TH.min };
  manage.account_value = VALUE;
  let cs = k.cs;
  if (k.ncOverride) { // only cash short: collateral at its ideal level
    const c = C.warnCashOnly, nc = k.ncOverride;
    cs = { ...cs, heartbeat: classify(c, nc), figures: figures(c, nc), warning: { ...cs.warning, amount: amountToIdeal(c, nc) }, reduce_to: optimalValue(c, nc), stage: { ...cs.stage, stage_items: rows(c, nc) } };
  }
  const notes = inbox(k.notes ?? []);
  const api = {
    ...appBase, ...myAlgosBase, "GET /requests": [],
    "GET /algos/subscriptions": k.closed ? [] : subs,
    "GET /portfolio/me": scale(myAlgosBase["GET /portfolio/me"] ?? {}, 80),
    [`GET /algos/${ALGO}/manage`]: manage,
    [`GET /algos/${ALGO}/checksegments`]: k.closed ? { $status: 404, $body: { detail: "You are not subscribed to this algo" } } : cs,
    "GET /notifications": notes,
    "GET /notifications/unread-count": { unread: notes.length },
  };
  delete api["GET /notifications?unread_only=false&limit=8&offset=0"];
  if (k.refresh) api[`POST /algos/${ALGO}/margin/refresh`] = k.refresh;
  else if (cs && cs.state === "warning") api[`POST /algos/${ALGO}/margin/refresh`] = { banner: { ...cs, checked_at: k.now } };
  if (cs && cs.state === "warning") api[`GET /algos/${ALGO}/withdrawal`] = withdrawalPage(C.warn, k.now);
  if (k.restart) {
    const r = k.restart;
    api[`GET /algos/${ALGO}/restart`] = { state: r.state, window_open: r.windowOpen !== false, deadline: r.deadline, default_value: VALUE, min_value: TH.min, max_value: VALUE };
    if (r.check) {
      api[`POST /algos/${ALGO}/restart/check`] = r.check;
      api[`POST /algos/${ALGO}/restart`] = r.check.status === "ALLOWED" ? { state: "restarting", restart_value: r.check.restart.value, go_live: r.goLive }
        : { $status: 409, $body: { detail: { code: "margin_check_failed", message: "The margin check failed.", result: r.check } } };
    }
  }
  const steps = [{ do: "wait", ms: 800 }, ...(k.bell ? [{ do: "clickSel", sel: "[aria-label^=\"Notifications\"]" }, { do: "wait", ms: 500 }] : []), ...(k.steps ?? [])];
  return {
    title: "Margin monitor: " + key, description: "", route: "/my-algos", search: null, now: k.now, signedIn: true, holdTimers: false, localStorage: {},
    api, apiAfterWrite: null, steps, expectText: k.expect ?? [],
  };
}

module.exports = { build, KEYS, _test: { classify, amountToIdeal, optimalValue, rows, restartCheck, C } };
