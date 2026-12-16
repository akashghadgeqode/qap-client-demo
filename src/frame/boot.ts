// MUST be the first import of the frame entry: it runs before any app code loads.
// 1. what to show (journey, step, choices) from the URL hash  2. network kill-switch + fake backend  3. private storage + session
// 4. query-string samples the app reads itself  5. frozen clock
import { makeFetch, localPath } from "./fixtures";
import { journeyById } from "../journeys";
import { fixturesFor, variantOf, type Action, type Choice } from "../journeys/types";
import { PERSON } from "../data/person";

/** A qap-states step (wider than the lever-built journeys' Action). */
export type Play = Action | { do: "check"; label: string } | { do: "select"; label: string; value: string } | { do: "key"; key: string } | { do: "freeze" } | { do: "click"; text: string; within?: string };
type State = {
  title: string; route: string; search: string | null; now: string | null; signedIn: boolean; holdTimers: boolean;
  localStorage: Record<string, unknown>; confirm?: boolean; promptAnswer?: string | null;
  api: Record<string, unknown>; apiAfterWrite: Record<string, unknown> | null; steps: Play[]; expectText: string[];
};

const w = window as any;
/** Only the states this screen needs, fetched by entry.ts before boot runs. */
const STATES: Record<string, State> = w.__demoStates ?? {};
const log = (u: unknown) => { try { console.warn("[qap-demo] blocked: " + String(u)); } catch { /* ignore */ } };

// ---- what to show: #j=<journey>&s=<step>&c=<choices JSON>&free=1 (free = sandbox: no replay) ----
const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
export const JOURNEY = journeyById(params.get("j") ?? "") ?? null;
const step = JOURNEY?.steps.find((s) => s.id === params.get("s")) ?? null;
let choice: Choice = {};
try { choice = JSON.parse(params.get("c") ?? "{}"); } catch { /* ignore */ }
const free = params.get("free") === "1";
const variant = step ? variantOf(step, choice) : undefined;
const state: State | null = variant ? ((STATES as Record<string, State>)[variant.src] ?? null) : null;

/** Everything the frame needs, the same shape for both kinds of journey. */
// Guided story is view-only: the visitor's own clicks and typing are stopped (scrolling still works). The replay's
// clicks are made by code (not "trusted" events), so they still go through. Sandbox (free) is fully clickable.
if (!free && JOURNEY) {
  const stop = (e: Event) => { if (e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } };
  for (const t of ["click", "dblclick", "mousedown", "mouseup", "pointerdown", "pointerup", "touchstart", "keydown", "keypress", "keyup", "contextmenu", "dragstart"])
    window.addEventListener(t, stop, true);
  const css = document.createElement("style");
  css.textContent = "*{cursor:default !important}";
  document.head.appendChild(css);
}

export const SHOW = {
  route: state?.route ?? JOURNEY?.route ?? "/marketplace",
  signedIn: state ? state.signedIn : JOURNEY?.signedIn ?? false,
  now: state?.now ?? JOURNEY?.now ?? null,
  play: (free ? [] : state ? state.steps : step?.play ?? []) as Play[],
  expectText: (!free && state?.expectText) || [],
  holdTimers: state?.holdTimers ?? false,
};

// ---- fake backend: nothing ever leaves the page ----
// Sandbox in a state-built journey starts at step 1 but may click on to later screens: add the answers of every
// step's usual outcome (an earlier step's answer wins where two say different things).
const usualStates = (): State[] => (JOURNEY?.steps ?? []).map((s) => s.variants?.[0]).filter(Boolean)
  .map((v) => (STATES as Record<string, State>)[v!.src]).filter(Boolean);
const mergeAll = (pick: (s: State) => Record<string, unknown> | null) => {
  const out: Record<string, unknown> = {};
  for (const s of usualStates()) for (const [k, val] of Object.entries(pick(s) ?? {})) if (!(k in out)) out[k] = val;
  return out;
};
const sandboxAfter = (): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const src of JOURNEY?.sandboxAfter ?? []) for (const [k, val] of Object.entries((STATES as Record<string, State>)[src]?.api ?? {})) if (k.startsWith("GET ") && !(k in out)) out[k] = val;
  return out;
};
const merged = free && state ? { api: { ...mergeAll((s) => s.api), ...state.api }, after: { ...mergeAll((s) => s.apiAfterWrite), ...(state.apiAfterWrite ?? {}), ...sandboxAfter() } } : null;
// Sandbox follows the usual path, so a typed email / SMS code is accepted and signs in (any 6 digits), as the real
// Supabase would answer. Only added where the journey's own answers have none.
const signedInSession = () => {
  const t = SHOW_NOW_ISO ? Date.parse(SHOW_NOW_ISO) : Date.now();
  const user = { id: PERSON.id, aud: "authenticated", role: "authenticated", email: PERSON.email, phone: "91" + PERSON.phone,
    app_metadata: { provider: "email", providers: ["email", "phone"] }, user_metadata: { full_name: PERSON.name },
    created_at: new Date(t).toISOString(), updated_at: new Date(t).toISOString() };
  return { access_token: "demo-access-token", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "demo-refresh-token", user };
};
const SHOW_NOW_ISO = state?.now ?? JOURNEY?.now ?? null;
if (merged) for (const [k, src] of Object.entries(JOURNEY?.sandboxStart ?? {})) { const val = (STATES as Record<string, State>)[src]?.api?.[k]; if (val !== undefined) merged.api[k] = val; }
if (merged && !("POST /dummy/auth/v1/verify" in merged.api)) merged.api["POST /dummy/auth/v1/verify"] = signedInSession();
if (merged && !("GET /dummy/auth/v1/user" in merged.api)) merged.api["GET /dummy/auth/v1/user"] = signedInSession().user;
w.__demoFixtures = merged ? merged.api : state ? { ...state.api } : JOURNEY ? fixturesFor(JOURNEY, choice) : {};
const afterWrite = merged ? (Object.keys(merged.after).length ? merged.after : null) : state?.apiAfterWrite ?? null;
w.__demoMissing = [] as string[];
const fake = makeFetch({
  fx: () => w.__demoFixtures,
  apiOrigin: "http://localhost:0",
  onBlocked: log,
  onMissing: (k) => { if (!w.__demoMissing.includes(k)) w.__demoMissing.push(k); try { console.warn("[qap-demo] no answer for " + k); } catch { /* ignore */ } },
});
// A short pause, like a real network, so loading states flash as they do in the app.
// Guided story replays many calls in a row, so it waits less; Sandbox keeps a realistic pause.
const LATENCY_MS = free ? 250 : 80;
w.fetch = (input: any, init?: any) => {
  // After the first action (a non-GET), some states answer GETs with the refreshed data.
  const method = String(init?.method ?? (input && typeof input === "object" ? input.method : undefined) ?? "GET").toUpperCase();
  // POSTs that only read (the returns chart, the page-view log) are not actions, or the page could switch to the "after" answers before the click.
  const url = String(typeof input === "string" ? input : input?.url ?? "");
  const readOnly = /\/returns\/indices|\/activity\/page/.test(url);
  if (method !== "GET" && !readOnly && afterWrite) w.__demoFixtures = { ...w.__demoFixtures, ...afterWrite };
  // Tell the guide which backend call was made and how it went (the sandbox checklist ticks from these).
  const report = (status: number) => { const lp = localPath(url, "http://localhost:0"); if (lp) try { parent.postMessage({ type: "qap-demo", call: method + " " + lp.path, status }, "*"); } catch { /* ignore */ } };
  // Sandbox: some actions change what the app reads next (e.g. a placed top-up now shows in the Pending tab).
  const afterCall = (status: number) => {
    const lp = localPath(url, "http://localhost:0");
    if (!free || !lp || status >= 400) return;
    for (const rule of JOURNEY?.sandboxOnCall ?? []) {
      if (rule.call !== method + " " + lp.path) continue;
      let body: any = null;
      try { body = typeof init?.body === "string" ? JSON.parse(init.body) : null; } catch { /* ignore */ }
      for (const [k, src] of Object.entries(rule.answers)) {
        let val: any = (STATES as Record<string, State>)[src]?.api?.[k];
        if (val === undefined) continue;
        val = JSON.parse(JSON.stringify(val));
        if (rule.bodyAmount && Array.isArray(val) && val[0] && typeof body?.amount === "number") val[0].amount = body.amount;
        w.__demoFixtures = { ...w.__demoFixtures, [k]: val };
      }
    }
  };
  return new Promise((r) => setTimeout(r, LATENCY_MS)).then(() => fake(input, init)).then((res) => { afterCall(res.status); report(res.status); return res; });
};
w.XMLHttpRequest = class { open(_m: string, u: string) { log(u); } send() { throw new Error("[qap-demo] network blocked"); } setRequestHeader() {} abort() {} addEventListener() {} removeEventListener() {} };
w.WebSocket = class { constructor(u: string) { log(u); throw new Error("[qap-demo] network blocked"); } };
w.EventSource = class { constructor(u: string) { log(u); throw new Error("[qap-demo] network blocked"); } };
try { Object.defineProperty(navigator, "sendBeacon", { value: (u: string) => { log(u); return false; }, configurable: true }); } catch { /* ignore */ }
try {
  Object.defineProperty(navigator, "serviceWorker", {
    value: { register: (u: string) => { log(u); return Promise.reject(new Error("[qap-demo] blocked")); }, ready: new Promise(() => {}), getRegistrations: () => Promise.resolve([]), addEventListener() {}, removeEventListener() {} },
    configurable: true,
  });
} catch { /* ignore */ }
// Native pop-ups would freeze the demo: answer them quietly (as the state says, else yes / nothing).
w.confirm = () => state?.confirm ?? true;
w.prompt = () => state?.promptAnswer ?? null;
w.alert = () => undefined;
// Links that would open a new tab (PDFs, the portfolio dashboard, WhatsApp…) stay inside the demo: nothing opens.
w.open = (u?: string) => { log(u); return null; };

// ---- private in-memory storage: every load starts clean, nothing is kept ----
class MemStorage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.has(String(k)) ? this.m.get(String(k))! : null; }
  setItem(k: string, v: string) { this.m.set(String(k), String(v)); }
  removeItem(k: string) { this.m.delete(String(k)); }
  clear() { this.m.clear(); }
}
for (const name of ["localStorage", "sessionStorage"]) {
  try { Object.defineProperty(window, name, { value: new MemStorage(), configurable: true }); } catch { /* ignore */ }
}
if (SHOW.signedIn) {
  const user = { id: PERSON.id, name: PERSON.name, email: PERSON.email, phone: "+91" + PERSON.phone, emailVerified: true, phoneVerified: true, broker: null, availableFunds: 0 };
  localStorage.setItem("qode.session", JSON.stringify({ token: "demo-token", user }));
}
for (const [k, val] of Object.entries(state?.localStorage ?? {})) localStorage.setItem(k, typeof val === "string" ? val : JSON.stringify(val));

// ---- samples the app reads from its own query string (e.g. ?mockMargin=…), keeping the hash ----
if (state?.search) history.replaceState(null, "", window.location.pathname + (state.search.startsWith("?") ? state.search : "?" + state.search) + window.location.hash);

// ---- frozen clock: dates on screen never drift ----
if (SHOW.now) {
  const Real = Date, t0 = Real.parse(SHOW.now);
  if (!Number.isNaN(t0)) {
    w.Date = new Proxy(Real, {
      construct: (t, a) => (a.length ? new (t as any)(...a) : new (t as any)(t0)),
      apply: () => new Real(t0).toString(),
      get: (t, k) => (k === "now" ? () => t0 : (t as any)[k]),
    });
  }
}

// The app's own timers, kept so the replay can still wait after "freeze" (which holds brief states like "Confirming…").
export const nativeSetTimeout: typeof setTimeout = window.setTimeout.bind(window) as any;
if (SHOW.holdTimers) {
  w.setTimeout = (fn: any, ms?: number, ...rest: any[]) => (ms === 400 ? 0 : nativeSetTimeout(fn, ms, ...rest));
}
