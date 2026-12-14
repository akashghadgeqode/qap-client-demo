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
