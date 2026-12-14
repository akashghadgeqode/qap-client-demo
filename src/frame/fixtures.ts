// Pure fixture router: no window / DOM access, so it can be tested with plain node.
export type Fixtures = Record<string, unknown>;
export type Resolved = { status: number; body: unknown; pending: boolean; delayMs: number; matched: boolean };

const splitKey = (key: string) => {
  const m = /^\s*([A-Za-z]+)\s+(\S+)\s*$/.exec(key);
  if (!m) return null;
  const q = m[2].indexOf("?");
  return { method: m[1].toUpperCase(), path: q < 0 ? m[2] : m[2].slice(0, q), query: q < 0 ? null : m[2].slice(q + 1) };
};
const normQuery = (q: string) => [...new URLSearchParams(q)].map(([k, v]) => `${k}=${v}`).sort().join("&");
const dec = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
const segs = (p: string) => p.replace(/\/+$/, "").split("/").map(dec);
const patternMatch = (pattern: string, path: string) => {
  const a = segs(pattern), b = segs(path);
  return a.length === b.length && a.every((s, i) => (s.startsWith(":") && s.length > 1) || s === b[i]);
};

/** Returns the fixture value for the request, or undefined when none matches. Order: exact method+path+query, method+path (query ignored), ":param" patterns (with query, then without). */
export function matchFixture(fx: Fixtures, method: string, path: string, query: string): { found: boolean; value?: unknown } {
  const m = method.toUpperCase(), nq = normQuery(query), np = segs(path).join("/");
  const entries = Object.entries(fx).map(([k, v]) => ({ k, v, p: splitKey(k) })).filter((e) => e.p && e.p.method === m) as { k: string; v: unknown; p: { method: string; path: string; query: string | null } }[];
  const lit = entries.filter((e) => !e.p.path.split("/").some((s) => s.startsWith(":") && s.length > 1));
  const pat = entries.filter((e) => !lit.includes(e));
  const same = (e: { p: { path: string } }) => segs(e.p.path).join("/") === np;
  const tiers = [
    lit.find((e) => same(e) && e.p.query != null && normQuery(e.p.query) === nq),
    lit.find((e) => same(e) && e.p.query == null),
    pat.find((e) => patternMatch(e.p.path, path) && e.p.query != null && normQuery(e.p.query) === nq),
    pat.find((e) => patternMatch(e.p.path, path) && e.p.query == null),
  ];
  const hit = tiers.find(Boolean);
  return hit ? { found: true, value: hit.v } : { found: false };
}

const CTRL = ["$status", "$body", "$pending", "$delayMs"];
/** Full resolution incl. the defaults for a missing fixture (non-GET: 200 {}, GET: 404). */
export function resolveFixture(fx: Fixtures, method: string, path: string, query: string): Resolved {
  const r = matchFixture(fx, method, path, query);
  if (!r.found) {
    return method.toUpperCase() === "GET"
      ? { status: 404, body: { detail: "no fixture" }, pending: false, delayMs: 0, matched: false }
      : { status: 200, body: {}, pending: false, delayMs: 0, matched: true };
  }
  let v: any = r.value;
  // {"$seq": [a, b, ...]}: successive calls get a, then b, ...; the last answer repeats (e.g. email code then SMS code on one endpoint).
  if (v && typeof v === "object" && !Array.isArray(v) && Array.isArray(v.$seq)) {
    const n = (v.__used = (v.__used ?? 0) + 1);
    v = v.$seq[Math.min(n, v.$seq.length) - 1];
  }
  if (v && typeof v === "object" && !Array.isArray(v) && CTRL.some((c) => c in v)) {
    return { status: typeof v.$status === "number" ? v.$status : 200, body: "$body" in v ? v.$body : {}, pending: v.$pending === true, delayMs: typeof v.$delayMs === "number" ? v.$delayMs : 0, matched: true };
  }
  return { status: 200, body: v, pending: false, delayMs: 0, matched: true };
}

const BENCHMARK_ORIGIN = "https://qode360-backend.qodeinvest.com";

/** Splits a request URL into the local path+query, or null when it is another origin. Relative "/x" paths count as local. */
export function localPath(url: string, apiOrigin: string): { path: string; query: string } | null {
  let rest = url;
  // The Nifty 50 benchmark lives on another host (qode360). It is answered from the state's fixtures like the API; nothing is sent.
  if (rest.startsWith(BENCHMARK_ORIGIN)) rest = rest.slice(BENCHMARK_ORIGIN.length);
  else if (rest.startsWith(apiOrigin)) rest = rest.slice(apiOrigin.length);
  else if (/^([a-z][a-z0-9+.-]*:)?\/\//i.test(rest)) return null;
  if (!rest.startsWith("/")) return null;
  const h = rest.indexOf("#"); if (h >= 0) rest = rest.slice(0, h);
  const q = rest.indexOf("?");
  return { path: q < 0 ? rest : rest.slice(0, q), query: q < 0 ? "" : rest.slice(q + 1) };
}

/** Builds the fetch replacement. `fx` is read lazily so tests can change it; `onMissing` gets "GET /path?query". */
export function makeFetch(opts: { fx: () => Fixtures; apiOrigin: string; onBlocked: (u: string) => void; onMissing: (k: string) => void; sleep?: (ms: number) => Promise<void> }) {
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  return async function fakeFetch(input: any, init?: any): Promise<Response> {
    const url: string = typeof input === "string" ? input : input?.url ?? String(input);
    const method: string = String(init?.method ?? (input && typeof input === "object" ? input.method : undefined) ?? "GET").toUpperCase();
    const lp = localPath(url, opts.apiOrigin);
    if (!lp) { opts.onBlocked(url); throw new TypeError("[qap-demo] network blocked"); }
    const r = resolveFixture(opts.fx(), method, lp.path, lp.query);
    if (!r.matched) opts.onMissing(`${method} ${lp.path}${lp.query ? "?" + lp.query : ""}`);
    if (r.pending) return new Promise<Response>(() => {});
    if (r.delayMs > 0) await sleep(r.delayMs);
    const nobody = r.status === 204 || r.status === 205 || r.status === 304;
    return new Response(nobody ? null : JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
  };
}
