import { StrictMode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

/** The app is shown at a 1920 x 1080 desktop screen, scaled to fit. */
const SCREEN_W = 1920, SCREEN_H = 1080;
import { createRoot } from "react-dom/client";
import "./host.css";
import { EVERY, GUIDED, JOURNEYS, journeyById } from "../journeys";
import { happyChoice, variantOf, type Choice, type Journey, type Lever, type Step } from "../journeys/types";

type Mode = "story" | "sandbox";
/** Sandbox is hidden for now (Akash, 17 Dec): the tab and the hints are off; the code stays. */
const SHOW_SANDBOX = false;
type View = { j: string; s: string; m: Mode; c: Choice };

// The guide's own state lives in its address (#j=…&s=…&m=…&c=…), so any screen can be shared as a link.
const readView = (): View => {
  const p = new URLSearchParams(location.hash.replace(/^#/, ""));
  const j = journeyById(p.get("j") ?? "") ?? JOURNEYS[0];
  let c: Choice = {};
  try { c = JSON.parse(p.get("c") ?? "{}"); } catch { /* ignore */ }
  return { j: j.id, s: j.steps.find((x) => x.id === p.get("s"))?.id ?? j.steps[0].id, m: p.get("m") === "sandbox" ? "sandbox" : "story", c: { ...happyChoice(j), ...c } };
};
const writeView = (v: View) => history.replaceState(null, "", "#" + new URLSearchParams({ j: v.j, s: v.s, m: v.m, c: JSON.stringify(v.c) }).toString());

const optionOf = (l: Lever, c: Choice) => l.options.find((o) => o.id === c[l.id]) ?? l.options.find((o) => o.id === l.happy)!;
/** Lever-built journeys (signup) compose answers from levers; the others pick a checked state per step. */
const leverBuilt = (j: Journey) => j.levers.length > 0;
const hasTasks = (j: Journey) => j.steps.some((s) => s.doneWhen);

function App() {
  const [v, setV] = useState<View>(readView);
  useEffect(() => writeView(v), [v]);
  const journey = journeyById(v.j)!;
  // "Every screen" is hidden unless switched on (kept in this browser); it opens by itself when a link points into it.
  const [showEvery, setShowEvery] = useState(() => !!journey.catalog);
  useEffect(() => { if (!showEvery && journey.catalog) setV((x) => ({ ...x, j: GUIDED[0].id, s: GUIDED[0].steps[0].id, c: happyChoice(GUIDED[0]) })); }, [showEvery]); // eslint-disable-line
  const byLevers = leverBuilt(journey);
  // Sandbox always starts at the journey's first screen; the steps (and jumping into the middle) are story-only.
  const stepIdx = v.m === "sandbox" ? Math.max(0, journey.steps.findIndex((s) => s.id === journey.sandboxFrom)) : Math.max(0, journey.steps.findIndex((s) => s.id === v.s));
  const step = journey.steps[stepIdx];
  // Sandbox is the usual (happy) path only: no "What if" choices, every answer is the usual one.
  const choice: Choice = v.m === "sandbox" ? happyChoice(journey) : v.c;
  const variant = variantOf(step, choice);
  const showSteps = v.m === "story";

  // Levers in view: story shows the step's own; a lever-built sandbox shows all of the journey's.
  const shown: Lever[] = !byLevers || v.m === "sandbox" ? [] : v.m === "story" ? (step.levers ?? []).map((id) => journey.levers.find((l) => l.id === id)!) : journey.levers;
  // Story: an outcome that ends the path on this or an earlier step means there is no "next" screen.
  const before = journey.steps.slice(0, stepIdx + 1);
  const seen = new Set(before.flatMap((s) => s.levers ?? []));
  const stopLever = journey.levers.find((l) => seen.has(l.id) && optionOf(l, choice).stops);
  const stopStep = journey.catalog ? undefined : before.find((s) => variantOf(s, choice)?.stops);
  const stopLabel = stopLever ? optionOf(stopLever, choice).label : stopStep ? variantOf(stopStep, choice)!.label : null;

  // The frame reloads whenever what it should show changes.
  const frameHash = useMemo(() => {
    const p = new URLSearchParams({ j: journey.id, c: JSON.stringify(choice) });
    // State-built journeys need the step to know which checked state to open (in sandbox: the first one).
    if (showSteps || !byLevers) p.set("s", step.id);
    if (v.m === "sandbox") p.set("free", "1");
    return p.toString();
  }, [journey.id, step.id, v.m, choice, showSteps, byLevers]); // eslint-disable-line
  const [reloads, setReloads] = useState(0);
  // Fit a 1920 x 1080 screen into the stage: scale = the smaller of width and height (less the address bar) ratios.
  const stageRef = useRef<HTMLElement>(null), barRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useLayoutEffect(() => {
    const st = stageRef.current, bar = barRef.current;
    if (!st || !bar) return;
    const fit = () => {
      const cs = getComputedStyle(st);
      const w = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2; // 2 = browser border
      const h = st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - bar.offsetHeight - 2;
      setScale(Math.max(0.1, Math.min(w / SCREEN_W, h / SCREEN_H)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(st);
    return () => ro.disconnect();
  }, []);
  const [phase, setPhase] = useState<"playing" | "ready">("playing");
  const [route, setRoute] = useState("");
  // What the visitor has done in this load of the app (backend calls and pages seen), for the sandbox checklist.
  const [calls, setCalls] = useState<{ key: string; status: number }[]>([]);
  const [visited, setVisited] = useState<string[]>([]);
  const [reached, setReached] = useState<string[]>([]);
  useEffect(() => { setPhase("playing"); setRoute(""); setCalls([]); setVisited([]); setReached([]); }, [frameHash, reloads]);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      const d = e.data;
      if (!d || d.type !== "qap-demo") return;
      if (d.route) { setRoute(d.route); setVisited((x) => (x.includes(d.route) ? x : [...x, d.route])); }
      if (d.reached) setReached((x) => (x.includes(d.reached) ? x : [...x, d.reached]));
      if (d.call) setCalls((x) => [...x, { key: d.call, status: d.status }]);
      if (d.phase) { setPhase(d.phase); if (d.phase === "ready" && document.activeElement?.tagName === "IFRAME") (document.activeElement as HTMLElement).blur(); } // the screen grabs focus on load: give it back so the shortcut keys work
      if (d.key) keysRef.current({ key: d.key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, target: document.body, preventDefault() {} } as unknown as KeyboardEvent); // keys pressed inside the screen
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);

  const go = (patch: Partial<View>) => setV((x) => ({ ...x, ...patch }));
  // Sandbox lists only journeys with something to do (a checklist); e.g. Getting started has none.
  useEffect(() => { if (v.m === "sandbox" && !journey.catalog && !hasTasks(journey)) { const j = GUIDED.find(hasTasks)!; go({ j: j.id, s: j.steps[0].id, c: happyChoice(j) }); } }, [v.m, journey.id]); // eslint-disable-line
  const openJourney = (j: Journey) => { go({ j: j.id, s: j.steps[0].id, c: happyChoice(j) }); };
  const pick = (key: string, id: string) => go({ c: { ...v.c, [key]: id } });
  const resetAll = () => go({ c: happyChoice(journey) });
  const stepLocked = (i: number) => v.m === "story" && !!stopLabel && i > stepIdx;

  // Keyboard (Guided story): left / right = previous / next step; up / down = previous / next outcome of this step.
  const varRef = useRef<HTMLDivElement>(null), listRef = useRef<HTMLDivElement>(null), lastJ = useRef("");
  // Keep what is selected in view, smoothly, in both halves of the left bar.
  useEffect(() => {
    const t = setTimeout(() => {
      // A newly opened journey scrolls up to the top of the list (it stays in its place); a step change only brings the step into view.
      const opened = lastJ.current !== journey.id; lastJ.current = journey.id;
      listRef.current?.querySelector(opened ? ".jrn.on" : ".steps button.on")?.scrollIntoView({ block: opened ? "start" : "nearest", behavior: "smooth" });
      varRef.current?.querySelector("input:checked")?.closest("label")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 60);
    return () => clearTimeout(t);
  }, [journey.id, v.s, v.c, showEvery]);
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keysRef.current = (e) => {
    if (v.m !== "story" || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const el = e.target as HTMLElement | null;
    const typing = !!el && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "radio"));
    if (typing) return;
    if (e.key === "Backspace") { e.preventDefault(); resetAll(); return; } // back to the usual outcome everywhere
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const i = stepIdx + (e.key === "ArrowRight" ? 1 : -1);
      if (i < 0 || i >= journey.steps.length || (i > stepIdx && stopLabel)) return;
      e.preventDefault(); go({ s: journey.steps[i].id });
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const opts = step.variants && step.variants.length > 1 ? { key: step.id, list: step.variants, cur: variant?.id } : shown[0] ? { key: shown[0].id, list: shown[0].options, cur: optionOf(shown[0], v.c).id } : null;
      if (!opts) return;
      const i = opts.list.findIndex((o) => o.id === opts.cur) + (e.key === "ArrowDown" ? 1 : -1);
      if (i < 0 || i >= opts.list.length) return;
      e.preventDefault(); pick(opts.key, opts.list[i].id);
    }
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keysRef.current(e); window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);

  // Sandbox checklist: a step is done once its rule is met; a failed call on the way shows it as an error.
  const taskStatus = (s: Step): "done" | "error" | "todo" => {
    const d = s.doneWhen;
    if (!d) return "todo";
    if ("text" in d) return reached.includes(s.id) ? "done" : "todo";
    if ("route" in d) return visited.some((r) => d.route.some((x) => r === x || r.startsWith(x + "?") || r.startsWith(x + "/"))) ? "done" : "todo";
    const mine = calls.filter((c) => c.key === d.call), need = d.times ?? 1;
    const ok = mine.filter((c) => c.status < 400).length;
    if (ok >= need) return "done";
    const last = mine[mine.length - 1];
    return last && last.status >= 400 && ok === need - 1 ? "error" : "todo";
  };
  const tasks = v.m === "sandbox" ? journey.steps.filter((s) => s.doneWhen) : [];
  const laterSteps: Step[] = []; // happy-path sandbox: steps the visitor can't do are left out
  const doneCount = tasks.filter((s) => taskStatus(s) === "done").length;
  const nextTask = tasks.find((s) => taskStatus(s) !== "done");

  const radio = (key: string, chosen: string, options: { id: string; label: string }[], usual: string) => options.map((o) => (
    <label key={o.id} className={"opt" + (chosen === o.id ? " on" : "")}>
      <input type="radio" name={key} checked={chosen === o.id} onChange={() => pick(key, o.id)} />
      <span>{o.label}</span>
      {o.id === usual && <span className="tag">usual</span>}
    </label>
  ));

  return (
    <div className="shell">
      <aside className="side">
        <header className="brand">
          <div className="brand-mark">Qode</div>
          <div className="brand-sub">Platform guide</div>
        </header>

        {SHOW_SANDBOX && <div className="modes" role="tablist" aria-label="Mode">
          <button role="tab" aria-selected={v.m === "story"} className={v.m === "story" ? "on" : ""} onClick={() => go({ m: "story" })}>Guided story</button>
          <button role="tab" aria-selected={v.m === "sandbox"} className={v.m === "sandbox" ? "on" : ""} onClick={() => go({ m: "sandbox" })}>Sandbox</button>
        </div>}

        <div className="panes">
          <div className="pane" ref={listRef}>
        {/* "Every screen" shows in Guided story (Sandbox lists only journeys with tasks; a direct link still opens it). */}
        {(v.m === "story" && showEvery ? ([["Every screen", EVERY]] as const) : ([["Journeys", GUIDED]] as const)).map(([head, list]) => (
        <section className="block" key={head}>
          <h3>{head}</h3>
          {head === "Every screen" && <p className="muted" style={{ margin: "-4px 0 8px" }}>Every state of each part of the app, grouped as in the app. Notes are the team's technical notes.</p>}
          {<ul className="journeys">
            {list.map((j, n) => [j, n] as const).filter(([j]) => v.m === "story" || j.catalog || hasTasks(j)).map(([j, n]) => (
              <li key={j.id}>
                <button className={"jrn" + (j.id === journey.id ? " on" : "")} onClick={() => openJourney(j)}><span className="jnum">{n + 1}</span>{j.title}</button>
                {j.id === journey.id && tasks.length > 0 && (
                  <div className="tasks">
                    <p className="tasks-head">Your tasks <span>{doneCount} of {tasks.length} done</span></p>
                    <ol className="steps">
                      {tasks.map((s, i) => {
                        const st = taskStatus(s);
                        return (
                          <li key={s.id} className={"task " + st + (s === nextTask ? " next" : "")}>
                            <span className="num">{st === "done" ? "\u2713" : st === "error" ? "!" : i + 1}</span>
                            <span>{s.title}{st === "error" && <em> — that didn't go through; try again</em>}</span>
                          </li>
                        );
                      })}
                    </ol>
                    {laterSteps.length > 0 && (
                      <ul className="later">
                        {laterSteps.map((s) => <li key={s.id}><b>{s.title}</b> — {s.later} <button className="link" onClick={() => go({ m: "story", s: s.id })}>See it in Guided story</button></li>)}
                      </ul>
                    )}
                    {doneCount === tasks.length && <p className="tasks-done">All done. Press Restart to do it again.</p>}
                  </div>
                )}
                {j.id === journey.id && showSteps && (
                  <ol className="steps">
                    {j.steps.map((s: Step, i) => (
                      <li key={s.id}>
                        <button className={(s.id === step.id ? "on " : "") + (v.m === "story" && i < stepIdx ? "done" : "")} disabled={stepLocked(i)} onClick={() => go({ s: s.id })}>
                          <span className="num">{i + 1}</span>{s.title}
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            ))}
          </ul>}
        </section>
        ))}

          </div>
          <div className="pane" ref={varRef}>
        {/* The backend choices sit at the top so they are always in reach (no scrolling down to change an outcome). */}
        {v.m === "story" && (shown.length > 0 || (step.variants && step.variants.length > 1)) && (
          <section className="block">
            <h3 className="whatif-head"><span>What if the backend…</span><button className="reset" onClick={resetAll}>Reset to usual</button></h3>
            {step.variants && step.variants.length > 1 && (
              <fieldset className="lever">
                <legend>{step.ask ?? "The backend answers…"}</legend>
                {radio(step.id, variant!.id, step.variants, step.variants[0].id)}
              </fieldset>
            )}
            {shown.map((l) => (
              <fieldset key={l.id} className="lever">
                <legend>{l.label}</legend>
                {radio(l.id, optionOf(l, v.c).id, l.options, l.happy)}
              </fieldset>
            ))}
          </section>
        )}

        <section className="block why">
          <h3>Why you see this <span className="draft">Draft</span></h3>
          <p>{showSteps ? step.why : journey.summary}</p>
          {v.m === "story" && variant && <p className="why-opt"><b>{variant.label}:</b> {variant.why}</p>}
          {shown.filter((l) => v.m === "story" || optionOf(l, v.c).id !== l.happy).map((l) => (
            <p key={l.id} className="why-opt"><b>{optionOf(l, v.c).label}:</b> {optionOf(l, v.c).why}</p>
          ))}
          {v.m === "sandbox" && (
            <p className="muted">
              Click through the usual path yourself{byLevers ? " (any 6-digit code works)" : ""}; your tasks tick as you go. To see what happens when the backend says no, use Guided story.
            </p>
          )}
        </section>

        {v.m === "story" && stopLabel && <p className="stop">This path ends here: “{stopLabel}”. Switch it back to the usual answer to carry on.</p>}
          </div>
        </div>
        {v.m === "story" && <p className="muted keys">Keys: ← → steps · ↑ ↓ outcomes · Backspace usual</p>}

        {v.m === "story" && (
          <div className="dock">
            <div className="seg" role="tablist" aria-label="What to browse">
            <button role="tab" aria-selected={!showEvery} className={!showEvery ? "on" : ""} onClick={() => { if (showEvery) setShowEvery(false); }}>Journeys</button>
            <button role="tab" aria-selected={showEvery} className={showEvery ? "on" : ""} onClick={() => { if (!showEvery) { setShowEvery(true); if (!journey.catalog) openJourney(EVERY[0]); } }}>Every screen</button>
          </div>
          <footer className="nav">
            <button disabled={stepIdx === 0} onClick={() => go({ s: journey.steps[stepIdx - 1].id })}>Back</button>
            <span className="muted">{stepIdx + 1} / {journey.steps.length}</span>
            <button className="primary" disabled={stepIdx === journey.steps.length - 1 || !!stopLabel} onClick={() => go({ s: journey.steps[stepIdx + 1].id })}>Next</button>
          </footer>
          </div>
        )}
      </aside>

      <main className="stage" ref={stageRef}>
        <div className="browser" style={{ width: SCREEN_W * scale }}>
          <div className="bar" ref={barRef}>
            <span className="dots"><i /><i /><i /></span>
            <span className="addr">qodealgo.qodeinvest.com{route}</span>
            {SHOW_SANDBOX && v.m === "story" && <span className="viewonly" title="Use Next and Back on the left; switch to Sandbox to click around yourself">View only · use Sandbox to click around</span>}
            <button className="link" onClick={() => setReloads((n) => n + 1)} title="Start this screen again">Restart</button>
          </div>
          <div className="viewport" style={{ height: SCREEN_H * scale }}>
            {/* The app always lays out at 1920 x 1080 (a desktop screen), scaled down to fit the space here. */}
            <iframe key={frameHash + ":" + reloads} title="Qode app" src={"./frame.html#" + frameHash}
              style={{ width: SCREEN_W, height: SCREEN_H, transform: `scale(${scale})`, transformOrigin: "0 0" }} />
            {phase === "playing" && v.m === "story" && <div className="cover"><span>Getting to this screen…</span></div>}
          </div>
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
