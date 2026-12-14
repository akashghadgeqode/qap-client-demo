// Withdraw screens, built from qap-frontend's own engine-v5 samples (apps/web/src/features/withdrawal/samples.ts: the backend
// engine's answers on Rahul's fixtures). They are served through the real calls (GET the page, POST the check, POST to place),
// not ?withdrawMock, so the page runs exactly as live and shows no "Sample data" note.
const path = require("path");
const esbuild = require(path.join("C:/Users/admin/Desktop/qap-frontend/node_modules/esbuild"));
const SAMPLES_TS = path.join(__dirname, "../app-src/apps/web/src/features/withdrawal/samples.ts"); // the snapshot (tools/snapshot.cjs)

const loadSamples = () => {
  const out = esbuild.buildSync({ entryPoints: [SAMPLES_TS], bundle: true, format: "cjs", platform: "node", write: false, external: ["@qode/core"] });
  const m = { exports: {} }; new Function("module", "exports", "require", out.outputFiles[0].text)(m, m.exports, () => ({}));
  return m.exports.SAMPLES;
};

/** Which sample, how far to go, and any answer to change. Stages: balances < how < entered < agreed < placed. */
const KEYS = {
  "balances": { n: 4, stage: "balances" },
  "balances-loading": { n: 4, stage: "balances", get: { $pending: true } },
  "balances-error": { n: 4, stage: "balances", get: { $status: 500, $body: { detail: "Broker unavailable" } } },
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
  "check-holdings-changed": { n: 4, stage: "entered", check: { $status: 409, $body: { detail: { code: "holdings_changed" } } } },
  "check-expired": { n: 4, stage: "entered", check: { $status: 404, $body: { detail: { code: "snapshot_expired" } } } },
  "check-failed": { n: 4, stage: "entered", check: { $status: 500, $body: { detail: "Internal error" } } },
  "place-ok": { n: 4, stage: "placed" },
  "place-holdings": { n: 3, stage: "placed" },
  "place-target": { n: 6, stage: "placed" },
  "place-busy": { n: 4, stage: "placed", place: { $pending: true } },
  "place-open": { n: 4, stage: "placed", place: { $status: 409, $body: { detail: { code: "open_request" } } } },
  "place-failed": { n: 4, stage: "placed", place: { $status: 500, $body: { detail: "Internal error" } } },
};
const ORDER = ["balances", "how", "entered", "agreed", "placed"];

// Withdrawal requests on My Algos after placing (Phase 2): one request per backend stage. Status and stage pairs and the decline
// reasons are the backend's own (qap-backend app/db/capital.py STAGES, app/capital/withdrawal_requests.py REASONS).
const REQS = {
  "req-placed": { status: "accepted", stage: "placed", tab: "Pending requests", now: "2026-12-07T11:30:00+05:30" },
  "req-placed-locked": { status: "accepted", stage: "placed", tab: "Pending requests", now: "2026-12-07T15:00:00+05:30" },
  "req-being-checked": { status: "accepted", stage: "placed", tab: "Pending requests", now: "2026-12-07T16:45:00+05:30", extra: { needs_rms_at: "2026-12-07T16:40:00+05:30" } },
  "req-confirmed": { status: "approved", stage: "confirmed", tab: "Pending requests", now: "2026-12-07T16:45:00+05:30", extra: { confirmed_at: "2026-12-07T16:30:00+05:30", checked_at: "2026-12-07T16:30:00+05:30" } },
  "req-declined": { status: "rejected", stage: "declined", tab: null, now: "2026-12-07T16:45:00+05:30", extra: { rejected_at: "2026-12-07T16:30:00+05:30", reject_reason: "below the Alert level after the withdrawal: cash" } },
  "req-declined-value": { status: "rejected", stage: "declined", tab: null, now: "2026-12-07T16:45:00+05:30", extra: { rejected_at: "2026-12-07T16:30:00+05:30", reject_reason: "your account value has fallen below the new value" } },
  "req-declined-closed": { status: "rejected", stage: "declined", tab: "Closed Capital Requests", now: "2026-12-07T18:00:00+05:30", extra: { rejected_at: "2026-12-07T16:30:00+05:30", reject_reason: "below the Alert level after the withdrawal: cash" } },
  "req-done": { status: "applied", stage: "done", tab: "Closed Capital Requests", now: "2026-12-09T11:00:00+05:30", extra: { confirmed_at: "2026-12-07T16:30:00+05:30" } },
  "req-released": { status: "applied", stage: "released", tab: "Closed Capital Requests", now: "2026-12-09T11:00:00+05:30", n: 3, extra: { confirmed_at: "2026-12-07T16:30:00+05:30" } },
  "req-cancelled": { status: "cancelled", stage: "cancelled", tab: "Closed Capital Requests", now: "2026-12-07T12:00:00+05:30", extra: { cancelled_by: "investor" } },
};
const LIST = { accepted: "pending", approved: "approved", rejected: "rejected", applied: "applied", cancelled: "cancelled" };

function buildRequest(key, appBase, myAlgosBase) {
  const r = REQS[key];
  const s = loadSamples.cache ??= loadSamples();
  const sm = s[r.n ?? 4], ck = sm.check, sch = ck.schedule;
  const req = {
    id: "demo-withdrawal", algo_id: sm.algo, type: "withdrawal", amount: null, cash: null, pledgeable: null, non_pledgeable: null, status: r.status,
    takes_effect: null, placed_at: sm.page.taken_at, confirmed_at: null, effective_date: sch.effective, cancelled_by: null,
    changeable_until: sch.changeable_until, check_date: sch.check_day, withdraw_from: sch.withdraw_from, stage: r.stage, agreed_at: sm.page.taken_at,
    withdrawal: { kind: ck.kind, shown: ck }, ...(r.extra ?? {}),
  };
  const list = LIST[r.status];
  return {
    title: "Withdrawal request: " + key, description: "", route: "/my-algos", search: null, now: r.now, signedIn: true, holdTimers: false, localStorage: {},
    api: { ...appBase, ...myAlgosBase, "GET /requests": [], [`GET /requests?status=${list}`]: [req] },
    apiAfterWrite: null, steps: [{ do: "wait", ms: 800 }, ...(r.tab ? [{ do: "click", text: r.tab }, { do: "wait", ms: 500 }] : [])], expectText: [],
  };
}

function build(key, appBase, myAlgosBase = {}) {
  if (REQS[key]) return buildRequest(key, appBase, myAlgosBase);
  const dyn = /^s([0-9]+)-(balances|how|entered|agreed|placed)$/.exec(key); // any sample at any stage, e.g. s7-entered
  const k = KEYS[key] ?? (dyn ? { n: +dyn[1], stage: dyn[2] } : null);
  if (!k) return null;
  const s = loadSamples.cache ??= loadSamples();
  if (!s[k.n]) return null;
  const sm = s[k.n];
  const algo = sm.algo, page = sm.page, d = sm.draft, ck = sm.check;
  const at = (st) => ORDER.indexOf(k.stage) >= ORDER.indexOf(st);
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
  const sch = ck.schedule ?? {};
  const placed = {
    id: "demo-withdrawal", algo_id: algo, type: "withdrawal", amount: null, cash: null, pledgeable: null, non_pledgeable: null, status: "accepted",
    takes_effect: null, placed_at: page.taken_at, confirmed_at: null, effective_date: sch.effective ?? null, cancelled_by: null,
    changeable_until: sch.changeable_until ?? null, check_date: sch.check_day ?? null, withdraw_from: sch.withdraw_from ?? null, stage: "placed", agreed_at: page.taken_at,
  };
  return {
    title: `Withdraw: ${sm.label}`, description: "", route: `/my-algos/${algo}/reduce`, search: null, now: page.taken_at, signedIn: true, holdTimers: false,
    localStorage: {}, api: {
      ...appBase, "GET /requests": [],
      [`GET /algos/${algo}/withdrawal`]: k.get ?? page,
      [`POST /algos/${algo}/withdrawal/check`]: k.check ?? ck,
      [`POST /algos/${algo}/withdrawal`]: k.place ?? placed,
    },
    apiAfterWrite: null, steps, expectText: [],
  };
}
module.exports = { build, KEYS, REQS, samples: () => (loadSamples.cache ??= loadSamples()) };
