// A journey is a short, ordered walk through the main screens of one task (e.g. signing up).
// Each step replays the real app up to that screen. Levers say how the backend answers; the screen follows.

/** API answers, keyed "METHOD /path" (see src/frame/fixtures.ts for $status / $body / $pending / $seq). */
export type Api = Record<string, unknown>;

/** What the demo does inside the real app to reach a screen (matched by visible text / input label). */
export type Action =
  | { do: "type"; label: string; value: string }
  | { do: "click"; text: string }
  | { do: "wait"; ms: number };

export type LeverOption = {
  id: string;
  /** Short name, e.g. "Code accepted". */
  label: string;
  /** What the client sees and why. DRAFT text for now. */
  why: string;
  /** Backend answers this option sets. */
  api: Api;
  /** True when this option ends the journey (an error or a dead end); Next is then off in story mode. */
  stops?: boolean;
};

export type Lever = {
  id: string;
  /** The question, e.g. "When the email code is checked, the backend…" */
  label: string;
  options: LeverOption[];
  /** The happy-path option id. */
  happy: string;
};

/**
 * One outcome of a step, taken from a checked qap-states state ("area/stateId", copied into src/data/states.json by
 * tools/pull-states.cjs). The state brings its own route, backend answers, clock and the clicks that reach the screen.
 */
export type Variant = {
  id: string;
  label: string;
  /** What the client sees and why. DRAFT text for now. */
  why: string;
  src: string;
  /** True when this outcome ends the journey (an error or a dead end); Next is then off in story mode. */
  stops?: boolean;
};

/** Sandbox checklist: when a step counts as done by the visitor. "call": the app made this backend call and it succeeded
 *  (`times` successful calls, default 1; a failed one shows the step as an error). "route": the app showed one of these pages. */
export type DoneWhen = { call: string; times?: number } | { route: string[] } | {
  /** Every one of these words is on screen at once (optionally only on pages whose address starts with `route`). */
  text: string[]; route?: string;
};

export type Step = {
  id: string;
  title: string;
  /** Why this screen exists. DRAFT text for now. */
  why: string;
  /** Actions from the journey start up to this screen (cumulative). Lever-built journeys only. */
  play?: Action[];
  /** Levers that matter on this step (shown in the sidebar in story mode). Lever-built journeys only. */
  levers?: string[];
  /** State-built steps: the outcomes to pick from; the first is the usual one. */
  variants?: Variant[];
  /** Label of the variant picker, e.g. "When the margin is checked, the backend says…". */
  ask?: string;
  /** Sandbox checklist rule; steps without one are not listed as tasks. */
  doneWhen?: DoneWhen;
  /** Sandbox checklist: this step is not something the visitor can do (it happens later, e.g. the 4:30 PM check,
   *  or is another account's situation); it is listed greyed with a pointer to Guided story. */
  later?: string;
};

export type Journey = {
  id: string;
  title: string;
  summary: string;
  /** Lever-built journeys: route the app opens on. State-built steps take it from their state. */
  route?: string;
  /** Lever-built journeys: signed in when the journey starts. */
  signedIn?: boolean;
  /** Lever-built journeys: frozen clock (ISO). */
  now?: string;
  /** Lever-built journeys: backend answers shared by every step. Lever options override these. */
  base?: Api;
  levers: Lever[];
  steps: Step[];
  /** Sandbox starts at this step (default: the first), e.g. when step 1 is a different account than the rest. */
  sandboxFrom?: string;
  /** Sandbox: after the visitor's first action, the app reads these checked states' answers (GETs; earlier listed wins),
   *  e.g. once the broker is connected, the top bar and profile show it connected. */
  sandboxAfter?: string[];
  /** Sandbox: answers taken from another checked state from the start (call key -> state), e.g. the profile with its broker. */
  sandboxStart?: Record<string, string>;
  /** Sandbox: once this call succeeds, these answers come from a checked state (call key -> state); with `bodyAmount`,
   *  the first item of a list answer takes the amount the visitor sent (e.g. the new top-up in the Pending tab). */
  sandboxOnCall?: { call: string; answers: Record<string, string>; bodyAmount?: boolean }[];
  /** Part of "Every screen" (one option per state), not a guided journey. */
  catalog?: boolean;
  /** Last say over the answers, for levers that share one endpoint (e.g. one verify call answers both codes, in order). */
  finalize?: (api: Api, choice: Choice) => Api;
};

/** Lever id -> chosen option id; for state-built steps, step id -> chosen variant id. */
export type Choice = Record<string, string>;

export const variantOf = (s: Step, c: Choice): Variant | undefined =>
  s.variants ? s.variants.find((v) => v.id === c[s.id]) ?? s.variants[0] : undefined;

export const fixturesFor = (j: Journey, choice: Choice): Api => {
  const api: Api = { ...(j.base ?? {}) };
  for (const l of j.levers) {
    const o = l.options.find((x) => x.id === (choice[l.id] ?? l.happy)) ?? l.options[0];
    Object.assign(api, o.api);
  }
  const full = { ...happyChoice(j), ...choice };
  return j.finalize ? j.finalize(api, full) : api;
};

export const happyChoice = (j: Journey): Choice => Object.fromEntries(j.levers.map((l) => [l.id, l.happy]));
