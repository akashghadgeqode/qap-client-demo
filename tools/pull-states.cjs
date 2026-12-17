// Copies every qap-states state the journeys point at ("area/stateId") into src/data/states.json, so the demo builds on
// its own. Each state is flattened: its route, clock, storage, the clicks that reach it, and its backend answers
// (shared app answers < the area's defaults < the state's own). The sample people in qap-states become Akash (agreed).
// Usage: node tools/pull-states.cjs   (re-run after a journey changes or qap-states is updated)
const path = require("path"), fs = require("fs");
const esbuild = require(path.join("C:/Users/admin/Desktop/qap-frontend/node_modules/esbuild"));
const STATES = "C:/Users/admin/Desktop/qap-states/states";
const HERE = path.join(__dirname, "..");

const load = (entry) => {
  const out = esbuild.buildSync({ entryPoints: [path.join(HERE, entry)], bundle: true, format: "cjs", platform: "node", write: false, loader: { ".json": "json" } });
  const m = { exports: {} }; new Function("module", "exports", "require", out.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
const { JOURNEYS } = load("src/journeys/index.ts");
const { PERSON } = load("src/data/person.ts");
const APP_BASE = JSON.parse(fs.readFileSync(path.join(HERE, "src/data/app-base.json"), "utf8"));

const areas = {};
const area = (a) => (areas[a] ??= JSON.parse(fs.readFileSync(path.join(STATES, a + ".json"), "utf8")));

/** Buttons and labels renamed in the app after qap-states was made (checked in qap-frontend). */
const fixSteps = (steps) => steps.flatMap((s) => {
  if (s.do === "click" && s.text === "Reduce capital") return [{ ...s, text: "Reduce Allocation" }];
  if (s.do === "click" && s.text === "Check margin") return [{ ...s, text: "Review margin requirement" }];
  if (s.do === "type" && s.label === "Capital to allocate") return [{ ...s, label: "Account value" }];
  if (s.do === "type" && s.label === "Restart value") return [{ ...s, label: "Account value" }];
  return [s];
});
const out = {};
const problems = [];
for (const j of JOURNEYS) for (const s of j.steps) for (const v of s.variants ?? []) {
  const [a, id] = v.src.split("/");
  // Generated areas (built from the current app/backend code, not qap-states): "<prefix>/<key>" -> generator.build(key, ...).
  const GEN = { wd: "./withdraw-gen.cjs", tu: "./topup-gen.cjs", mm: "./margin-gen.cjs" };
  if (GEN[a]) { const st = require(GEN[a]).build(id, APP_BASE, area("inv-my-algos").defaults?.api ?? {}); if (!st) problems.push(`${j.id}/${s.id}: no ${a} key ${id}`); else out[v.src] = st; continue; }
  let file; try { file = area(a); } catch { problems.push(`${j.id}/${s.id}: no area ${a}`); continue; }
  const st = file.states.find((x) => x.id === id);
  if (!st) { problems.push(`${j.id}/${s.id}: no state ${v.src}`); continue; }
  if (st.reachable === false && !j.catalog) problems.push(`${j.id}/${s.id}: ${v.src} is marked unreachable in qap-states`);
  const su = st.setup ?? {};
  let route = su.route ?? (file.route ?? "/marketplace").replace(":algoId", su.algoId ?? "qye_plus");
  let search = su.search ?? null;
  if (su.scenario != null) search = "?withdrawMock=" + su.scenario;
  const q = route.indexOf("?");
  if (q >= 0 && /mock/i.test(route.slice(q))) search ??= route.slice(q);
  out[v.src] = {
    title: st.title, description: st.description ?? "",
    route, search, now: su.now ?? null, signedIn: su.signedIn !== false, holdTimers: su.holdTimers === true,
    localStorage: su.localStorage ?? {}, confirm: su.confirm, promptAnswer: su.promptAnswer,
    api: { ...APP_BASE, "GET /requests": [], ...(file.defaults?.api ?? {}), ...(su.api ?? {}) },
    apiAfterWrite: su.apiAfterWrite ?? null,
    steps: fixSteps(st.steps ?? []), expectText: st.expectText ?? [],
  };
  // Signup screens that type the email must show the full name too (the recordings left the name box empty).
  if (route.startsWith("/signup")) {
    const stp = out[v.src].steps, ei = stp.findIndex((x) => x.do === "type" && x.label === "Enter your email address");
    if (ei >= 0 && !stp.some((x) => x.do === "type" && x.label === "Enter your full name")) stp.splice(ei, 0, { do: "type", label: "Enter your full name", value: "Akash Ghadge" });
  }
  brokerMatchesChecklist(out[v.src]);
}

/**
 * qap-states answers GET /broker/login/status with "connected" on every screen, even where the Getting started checklist says the
 * broker is not connected yet, so the top bar read "Broker connected" at step 2. There, answer as the backend does for someone who
 * never connected (qap-backend app/routers/broker_login.py _daily_flags + app/broker_login/service.py login_state): not_connected,
 * popup "first_time", keys set up only once Qode's "Account set-up" step is done. That popup opens by itself in the app (keys not
 * set up yet, or connect your broker), so the replay presses Later first, as a client would, to show the screen behind it.
 */
function brokerMatchesChecklist(s) {
  const gs = s.api["GET /onboarding/getting-started"], b = s.api["GET /broker/login/status"];
  const step = (k) => gs?.steps?.find((x) => x.key === k);
  if (!gs?.visible || !b || !step("broker") || step("broker").done || b.state === "not_connected") return;
  s.api["GET /broker/login/status"] = {
    keys_configured: !!step("setup")?.done, past_login: false, ack: false, popup: "first_time",
    ack_deadline: b.ack_deadline ?? "09:00", timezone: "Asia/Kolkata", expires_on: null, last_login: null,
    state: "not_connected", days_left: null, label: "Broker not connected", paused_algos: [],
    banner: { show: false, dismissible: false, action: "Renew now" },
  };
  s.steps = [{ do: "click", text: "Later", within: "dialog" }, { do: "wait", ms: 400 }, ...s.steps];
  (brokerMatchesChecklist.fixed ??= []).push(s.title);
}

// The sample people -> Akash. Every profile-like object's name and email is collected, then swapped everywhere in the text.
const swaps = new Map([["Anita Deshmukh", PERSON.name], ["anita.deshmukh@example.com", PERSON.email]]);
const walk = (x) => {
  if (!x || typeof x !== "object") return;
  if (typeof x.email === "string" && /@example\.com$/.test(x.email) && x.email !== "support@example.com") {
    swaps.set(x.email, PERSON.email);
    if (typeof x.name === "string" && x.name) swaps.set(x.name, PERSON.name);
  }
  Object.values(x).forEach(walk);
};
walk(out);
// Deploy, "below the minimum" after the margin check: the app sends the visitor back to the amount step. Show an amount under the
// minimum so the screen says so (the recording stops on the default amount, which looks fine).
const bm = out["inv-market/dep-configure-below-min"];
if (bm) {
  bm.steps = [...bm.steps.filter((s) => !(s.do === "wait" && s.ms === 800)), { do: "wait", ms: 500 }, { do: "type", label: "Account value", value: "50000000" }, { do: "wait", ms: 300 }];
  bm.expectText = ["Account value (min. \u20b910,00,00,000)", "The minimum allocation is \u20b910,00,00,000."];
}
// Portfolio Positions / Orders with no broker linked: the recording still said "connected", so the top bar read "Broker connected".
// A user with no broker is "not_connected" (same answer shape as above, no pop-up so the page behind stays in view).
for (const k of ["inv-portfolio/pos-no-broker", "inv-portfolio/ord-no-broker"]) {
  const s = out[k]; if (!s) continue;
  s.api["GET /broker/login/status"] = {
    keys_configured: false, past_login: false, ack: false, popup: null, ack_deadline: "09:00", timezone: "Asia/Kolkata", expires_on: null,
    last_login: null, state: "not_connected", days_left: null, label: "Broker not connected", paused_algos: [],
    banner: { show: false, dismissible: false, action: "Renew now" },
  };
}
let text = JSON.stringify(out, null, 1);
for (const [from, to] of [...swaps].sort((a, b) => b[0].length - a[0].length)) text = text.split(from).join(to);
// Clients are not staff: every profile says so (the demo build opens Top up and Withdraw to investors, see vite.config.ts).
text = text.replace(/"is_admin": true/g, '"is_admin": false');
// STATES_OUT: write elsewhere (parallel test builds), else the demo's own file.
fs.writeFileSync(process.env.STATES_OUT || path.join(HERE, "src/data/states.json"), text);
console.log(`broker set to not connected (checklist says so): ${(brokerMatchesChecklist.fixed ?? []).length}`);
console.log(`${Object.keys(out).length} states written; people swapped: ${[...swaps.keys()].join(", ")}`);
if (problems.length) { console.log("PROBLEMS:\n  " + problems.join("\n  ")); process.exitCode = 1; }
