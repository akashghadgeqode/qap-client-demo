// "Every screen": one journey per qap-states investor area, one step per group, one option per state, so every desktop state
// can be opened from the guide. Writes src/journeys/catalog.json; then run tools/pull-states.cjs to copy the states themselves.
// Left out, and listed in the output: states marked unreachable in qap-states (they never render) and phone-only states (the
// demo is desktop only).
// Usage: node tools/gen-catalog.cjs
const fs = require("fs"), path = require("path");
const STATES = "C:/Users/admin/Desktop/qap-states/states";
const AREAS = [
  ["inv-auth", "Log in & sign up"],
  ["inv-market", "Marketplace, algo & deploy"],
  ["inv-my-algos", "My Algos"],
  ["inv-topup-eod", "Top up (4:30 PM check)"],
  ["withdrawal", "Withdraw (Reduce Allocation)"],
  ["inv-margin", "Margin monitor"],
  ["inv-portfolio", "Portfolio, positions & orders"],
  ["inv-reports", "Reports & notifications"],
  ["inv-account", "Profile & billing"],
  ["inv-help", "Help, FAQ & blogs"],
];
// Internal tools, not client screens.
const SKIP_GROUPS = new Set(["Margin playground"]);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const APP_BASE = JSON.parse(fs.readFileSync(path.join(__dirname, "../src/data/app-base.json"), "utf8"));
const MYALGOS = JSON.parse(fs.readFileSync(path.join(STATES, "inv-my-algos.json"), "utf8")).defaults?.api ?? {};
// Screens left out because no client can get there (Akash): terms without a session.
const HIDE = new Set([...["inv-auth/callback-loading", "inv-auth/callback-failed", "inv-auth/callback-no-account"],...["inv-my-algos/mya-cancel-topup-dialog", "inv-my-algos/mya-topup-amount", "inv-my-algos/mya-topup-amount-typed", "inv-my-algos/mya-topup-confirm", "inv-my-algos/mya-topup-done-placed", "inv-my-algos/mya-topup-edit-amount", "inv-my-algos/mya-topup-edit-cancel-confirm", "inv-my-algos/mya-topup-edit-cancel-error", "inv-my-algos/mya-topup-edit-cancelled", "inv-my-algos/mya-topup-edit-confirm", "inv-my-algos/mya-topup-edit-from-pending", "inv-my-algos/mya-topup-edit-saved", "inv-my-algos/mya-topup-error-margin-changed", "inv-my-algos/mya-topup-error-open-request", "inv-my-algos/mya-topup-error-server", "inv-my-algos/mya-topup-margin-blocked", "inv-my-algos/mya-topup-margin-buffer", "inv-my-algos/mya-topup-margin-checking", "inv-my-algos/mya-topup-margin-cover", "inv-my-algos/mya-topup-margin-nodeployed", "inv-my-algos/mya-topup-margin-ok", "inv-my-algos/mya-topup-margin-unavailable", "inv-my-algos/mya-topup-pending-after", "inv-my-algos/mya-topup-submitting"],...["inv-account/acct-broker-xts", "inv-market/shell-broker-expiring-no-date", "inv-my-algos/mya-margin-alert", "inv-my-algos/mya-margin-alert-no-levels", "inv-my-algos/mya-margin-reduce-opens-manage", "inv-my-algos/mya-margin-stopped", "inv-my-algos/mya-margin-warning", "inv-my-algos/mya-mock-margin-alert", "inv-my-algos/mya-mock-margin-all", "inv-my-algos/mya-mock-margin-reduce-noop", "inv-my-algos/mya-mock-margin-stopped", "inv-my-algos/mya-mock-margin-warning", "inv-portfolio/ord-unsupported", "inv-portfolio/ord-xts", "inv-portfolio/ord-xts-plain"],...["inv-portfolio/pos-unsupported", "inv-portfolio/pos-xts-all", "inv-portfolio/pos-xts-no-ltp", "inv-portfolio/pos-xts-plain"],...["inv-market/mkt-mock-margin-alert", "inv-market/mkt-mock-margin-warning", "inv-market/mkt-mock-margin-stopped", "inv-market/mkt-mock-margin-all", "inv-market/mkt-mock-margin-reduce-noop"],...["inv-market/shell-phone-prompt", "inv-market/shell-phone-prompt-invalid", "inv-market/shell-phone-prompt-email", "inv-market/shell-phone-prompt-later"],"inv-auth/terms-visitor", ...["subscribed", "locked", "no-broker"].map((k) => "inv-market/det-deploy-link-" + k), ...["alert", "warning", "stopped", "alert-one-segment", "alert-no-levels", "reduce"].map((k) => "inv-market/gs-margin-" + k)]); // old margin banners (30 Nov), replaced by the Margin monitor area
const out = [], skipped = { unreachable: 0, phone: 0 };
for (const [area, title] of AREAS) {
  if (area === "withdrawal") { out.push(withdrawCatalog(title)); continue; }
  if (area === "inv-topup-eod") { out.push(generatedCatalog(area, title, "topup", "tu", "topup-gen.cjs", "Every top-up screen on the current page: amount, margin check, confirm, pending, the 4:10 PM and 5:30 PM outcomes.")); continue; }
  if (area === "inv-margin") { out.push(generatedCatalog(area, title, "margin", "mm", "margin-gen.cjs", "Every margin monitor screen: all clear, warning, refresh, reduce, stopped, restart and the 5:30 PM outcomes.")); continue; }
  const file = JSON.parse(fs.readFileSync(path.join(STATES, area + ".json"), "utf8"));
  const groups = new Map();
  for (const s of file.states) {
    if (s.reachable === false) { skipped.unreachable++; continue; }
    if (s.viewport === "phone") { skipped.phone++; continue; }
    if (HIDE.has(`${area}/${s.id}`)) continue; // screens a client cannot reach
    const g = s.group || "Screens";
    if (SKIP_GROUPS.has(g)) { skipped.internal = (skipped.internal ?? 0) + 1; continue; }
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push({ id: s.id, label: s.title, why: s.description || "", src: `${area}/${s.id}` });
  }
  out.push({
    id: "all-" + area, title, catalog: true,
    summary: `Every ${title.toLowerCase()} screen, grouped as in the app.`,
    levers: [],
    steps: [...groups].map(([g, vs]) => ({ id: slug(g), title: g, why: `${vs.length} screen${vs.length > 1 ? "s" : ""} in this group. Pick one below.`, ask: "Show the screen where…", variants: vs })),
  });
}

// Withdraw: qap-states' withdrawal states describe the page before engine v5 (holdings actions, old samples). The current page is
// covered instead from qap-frontend's engine-v5 samples (tools/withdraw-gen.cjs): every sample at every stage it can reach, every
// check and placing problem, and every request stage on My Algos afterwards.
// Top up and Margin monitor: the qap-states recordings are stale (30 Nov), so these areas are rebuilt from the generated states
// (prefixes tu/ and mm/): the steps and labels of the guided journeys (src/journeys/topup.ts, margin.ts), plus any generator key
// the journey does not use, under "More screens".
function generatedCatalog(area, title, journeyFile, prefix, genFile, summary) {
  const esbuild = require(path.join("C:/Users/admin/Desktop/qap-frontend/node_modules/esbuild"));
  const o = esbuild.buildSync({ entryPoints: [path.join(__dirname, "../src/journeys", journeyFile + ".ts")], bundle: true, format: "cjs", platform: "node", write: false });
  const m = { exports: {} }; new Function("module", "exports", "require", o.outputFiles[0].text)(m, m.exports, require);
  const j = m.exports[journeyFile], G = require("./" + genFile), seen = new Set();
  const grp = (n) => `${n} screen${n > 1 ? "s" : ""} in this group. Pick one below.`;
  const steps = j.steps.map((s) => ({ id: s.id, title: s.title, why: grp(s.variants.length), ask: "Show the screen where…",
    variants: s.variants.filter((x) => x.src.startsWith(prefix + "/")).map((x) => { seen.add(x.src.slice(prefix.length + 1)); return { id: s.id + "-" + x.id, label: x.label, why: x.why || "", src: x.src }; }) })).filter((s) => s.variants.length);
  const rest = Object.keys(G.KEYS).filter((k) => !seen.has(k));
  if (rest.length) steps.push({ id: "more", title: "More screens", why: grp(rest.length), ask: "Show the screen where…", variants: rest.map((k) => ({ id: k, label: (G.KEYS[k].title || k).replace(/^[^:]*: /, ""), why: "", src: prefix + "/" + k })) });
  return { id: "all-" + area, title, catalog: true, summary, levers: [], steps };
}

function withdrawCatalog(title) {
  const W = require("./withdraw-gen.cjs"), S = W.samples();
  const v = (key, label, why = "") => ({ id: key, label, why, src: "wd/" + key });
  const cases = Object.entries(S);
  const can = cases.filter(([, s]) => s.check.can_place);
  const step = (id, t, vs) => ({ id, title: t, why: `${vs.length} screen${vs.length > 1 ? "s" : ""} in this group. Pick one below.`, ask: "Show the screen where…", variants: vs });
  return {
    id: "all-withdrawal", title, catalog: true, summary: "Every withdraw screen on the current (engine v5) page, and the requests on My Algos afterwards.", levers: [],
    steps: [
      step("page", "Page & balances", [v("balances", "Balances loaded (QYE+)"), v("s1-balances", "Balances loaded (QYE++)"), v("balances-loading", "Fetching balances"), v("balances-error", "Balances could not be fetched")]),
      step("how", "Choose how", [v("how-specific", "Withdraw cash or holdings chosen"), v("how-target", "Set a new account value chosen")]),
      step("entered", "Each case: entered", cases.map(([n, s]) => v(`s${n}-entered`, s.label, s.check.reason || s.check.kind_text || ""))),
      step("agreed", "Each case: agreement ticked", can.map(([n, s]) => v(`s${n}-agreed`, s.label))),
      step("placed", "Each case: request placed", can.map(([n, s]) => v(`s${n}-placed`, s.label))),
      step("check", "Check problems", [v("check-waiting", "Check running"), v("check-holdings-changed", "Holdings changed (409)"), v("check-expired", "Prices expired (404)"), v("check-failed", "Check failed (500)")]),
      step("place", "Placing problems", [v("place-busy", "Placing…"), v("place-open", "Another request open (409)"), v("place-failed", "Placing failed (500)")]),
      step("requests", "Requests on My Algos", Object.keys(W.OTHER).map((k) => v(k, W.build(k, APP_BASE, MYALGOS)?.title ?? k))),
    ],
  };
}
fs.writeFileSync(path.join(__dirname, "../src/journeys/catalog.json"), JSON.stringify(out, null, 1));
const n = out.reduce((a, j) => a + j.steps.reduce((b, s) => b + s.variants.length, 0), 0);
console.log(`${out.length} areas, ${n} screens; left out: ${skipped.unreachable} unreachable, ${skipped.phone} phone-only, ${skipped.internal ?? 0} internal tool`);
