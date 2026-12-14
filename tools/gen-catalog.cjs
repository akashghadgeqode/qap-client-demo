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
const out = [], skipped = { unreachable: 0, phone: 0 };
for (const [area, title] of AREAS) {
  if (area === "withdrawal") { out.push(withdrawCatalog(title)); continue; }
  const file = JSON.parse(fs.readFileSync(path.join(STATES, area + ".json"), "utf8"));
  const groups = new Map();
  for (const s of file.states) {
    if (s.reachable === false) { skipped.unreachable++; continue; }
    if (s.viewport === "phone") { skipped.phone++; continue; }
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
      step("requests", "Requests on My Algos", Object.keys(W.REQS).map((k) => v(k, k.replace(/^req-/, "").replace(/-/g, " ")))),
    ],
  };
}
fs.writeFileSync(path.join(__dirname, "../src/journeys/catalog.json"), JSON.stringify(out, null, 1));
const n = out.reduce((a, j) => a + j.steps.reduce((b, s) => b + s.variants.length, 0), 0);
console.log(`${out.length} areas, ${n} screens; left out: ${skipped.unreachable} unreachable, ${skipped.phone} phone-only, ${skipped.internal ?? 0} internal tool`);
