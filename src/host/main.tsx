import { StrictMode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

/** The app is shown at a 1920 x 1080 desktop screen, scaled to fit. */
const SCREEN_W = 1920, SCREEN_H = 1080;
import { createRoot } from "react-dom/client";
import "./host.css";
import { EVERY, GUIDED, JOURNEYS, journeyById } from "../journeys";
import { happyChoice, variantOf, type Choice, type Journey, type Lever, type Step } from "../journeys/types";

type Mode = "story" | "sandbox";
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

function App() {
  const [v, setV] = useState<View>(readView);
  useEffect(() => writeView(v), [v]);
  const journey = journeyById(v.j)!;
  // "Every screen" is hidden unless switched on (kept in this browser); it opens by itself when a link points into it.
  const [showEvery, setShowEvery] = useState(() => !!journey.catalog || localStorage.getItem("qap-demo-every") === "1");
  useEffect(() => localStorage.setItem("qap-demo-every", showEvery ? "1" : "0"), [showEvery]);
  useEffect(() => { if (!showEvery && journey.catalog) setV((x) => ({ ...x, j: GUIDED[0].id, s: GUIDED[0].steps[0].id, c: happyChoice(GUIDED[0]) })); }, [showEvery]); // eslint-disable-line
  const byLevers = leverBuilt(journey);
  const stepIdx = journey.steps.findIndex((s) => s.id === v.s);
  const step = journey.steps[stepIdx];
  const variant = variantOf(step, v.c);
  const showSteps = v.m === "story" || !byLevers;

  // Levers in view: story shows the step's own; a lever-built sandbox shows all of the journey's.
  const shown: Lever[] = !byLevers ? [] : v.m === "story" ? (step.levers ?? []).map((id) => journey.levers.find((l) => l.id === id)!) : journey.levers;
  // Story: an outcome that ends the path on this or an earlier step means there is no "next" screen.
  const before = journey.steps.slice(0, stepIdx + 1);
  const seen = new Set(before.flatMap((s) => s.levers ?? []));
  const stopLever = journey.levers.find((l) => seen.has(l.id) && optionOf(l, v.c).stops);
  const stopStep = journey.catalog ? undefined : before.find((s) => variantOf(s, v.c)?.stops);
  const stopLabel = stopLever ? optionOf(stopLever, v.c).label : stopStep ? variantOf(stopStep, v.c)!.label : null;

  // The frame reloads whenever what it should show changes.
  const frameHash = useMemo(() => {
    const p = new URLSearchParams({ j: journey.id, c: JSON.stringify(v.c) });
    if (showSteps) p.set("s", step.id);
    if (v.m === "sandbox") p.set("free", "1");
    return p.toString();
  }, [journey.id, step.id, v.m, v.c, showSteps]);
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
  useEffect(() => { setPhase("playing"); setRoute(""); }, [frameHash, reloads]);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      const d = e.data;
      if (!d || d.type !== "qap-demo") return;
      if (d.route) setRoute(d.route);
      if (d.phase) setPhase(d.phase);
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);

  const go = (patch: Partial<View>) => setV((x) => ({ ...x, ...patch }));
  const openJourney = (j: Journey) => go({ j: j.id, s: j.steps[0].id, c: happyChoice(j) });
  const pick = (key: string, id: string) => go({ c: { ...v.c, [key]: id } });
  const resetAll = () => go({ c: happyChoice(journey) });
  const stepLocked = (i: number) => v.m === "story" && !!stopLabel && i > stepIdx;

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

        <div className="modes" role="tablist" aria-label="Mode">
          <button role="tab" aria-selected={v.m === "story"} className={v.m === "story" ? "on" : ""} onClick={() => go({ m: "story" })}>Guided story</button>
          <button role="tab" aria-selected={v.m === "sandbox"} className={v.m === "sandbox" ? "on" : ""} onClick={() => go({ m: "sandbox" })}>Sandbox</button>
        </div>

        {([["Journeys", GUIDED], ["Every screen", EVERY]] as const).map(([head, list]) => (
        <section className="block" key={head}>
          {head === "Every screen" ? (
            <label className="every-toggle">
              <input type="checkbox" checked={showEvery} onChange={(e) => setShowEvery(e.target.checked)} />
              <span>Show every screen</span>
            </label>
          ) : <h3>{head}</h3>}
          {head === "Every screen" && showEvery && <p className="muted" style={{ margin: "-4px 0 8px" }}>Every state of each part of the app, grouped as in the app. Notes are the team's technical notes.</p>}
          {(head !== "Every screen" || showEvery) && <ul className="journeys">
            {list.map((j) => (
              <li key={j.id}>
                <button className={"jrn" + (j.id === journey.id ? " on" : "")} onClick={() => openJourney(j)}>{j.title}</button>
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

        <section className="block why">
          <h3>Why you see this <span className="draft">Draft</span></h3>
          <p>{showSteps ? step.why : journey.summary}</p>
          {variant && <p className="why-opt"><b>{variant.label}:</b> {variant.why}</p>}
          {shown.filter((l) => v.m === "story" || optionOf(l, v.c).id !== l.happy).map((l) => (
            <p key={l.id} className="why-opt"><b>{optionOf(l, v.c).label}:</b> {optionOf(l, v.c).why}</p>
          ))}
          {v.m === "sandbox" && (
            <p className="muted">
              {byLevers
                ? "Click through the real screens yourself (any 6-digit code works). The levers below decide how the backend answers; changing one starts the page again."
                : "The page opens where this step starts, with the backend set to the answer below. Click through it yourself."}
            </p>
          )}
        </section>

        {(shown.length > 0 || (step.variants && step.variants.length > 1)) && (
          <section className="block">
            <h3>What if the backend…</h3>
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
            <button className="link" onClick={resetAll}>Reset to the usual path</button>
          </section>
        )}

        {v.m === "story" && stopLabel && <p className="stop">This path ends here: “{stopLabel}”. Switch it back to the usual answer to carry on.</p>}
        {v.m === "story" && (
          <footer className="nav">
            <button disabled={stepIdx === 0} onClick={() => go({ s: journey.steps[stepIdx - 1].id })}>Back</button>
            <span className="muted">{stepIdx + 1} / {journey.steps.length}</span>
            <button className="primary" disabled={stepIdx === journey.steps.length - 1 || !!stopLabel} onClick={() => go({ s: journey.steps[stepIdx + 1].id })}>Next</button>
          </footer>
        )}
      </aside>

      <main className="stage" ref={stageRef}>
        <div className="browser" style={{ width: SCREEN_W * scale }}>
          <div className="bar" ref={barRef}>
            <span className="dots"><i /><i /><i /></span>
            <span className="addr">qodealgo.qodeinvest.com{route}</span>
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
