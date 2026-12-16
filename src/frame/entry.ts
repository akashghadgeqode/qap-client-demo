// Frame entry: fetch only the recorded states this screen needs (one file each, see the "split-states" build step),
// then start the demo (boot.ts first, then the app). Keeps the app file small: it no longer carries all 618 states.
import { journeyById } from "../journeys";
import { variantOf, type Choice } from "../journeys/types";

const p = new URLSearchParams(window.location.hash.replace(/^#/, ""));
const journey = journeyById(p.get("j") ?? "");
let choice: Choice = {};
try { choice = JSON.parse(p.get("c") ?? "{}"); } catch { /* ignore */ }
const free = p.get("free") === "1";
const step = journey?.steps.find((s) => s.id === p.get("s")) ?? null;

// Story: the step's chosen outcome. Sandbox: every step's usual outcome, plus the states its sandbox rules borrow from.
const need = new Set<string>();
const v = step ? variantOf(step, choice) : undefined;
if (v) need.add(v.src);
if (free && journey) {
  for (const s of journey.steps) if (s.variants?.[0]) need.add(s.variants[0].src);
  for (const src of journey.sandboxAfter ?? []) need.add(src);
  for (const src of Object.values(journey.sandboxStart ?? {})) need.add(src);
  for (const r of journey.sandboxOnCall ?? []) for (const src of Object.values(r.answers)) need.add(src);
}

const fileOf = (key: string) => "./states/" + key.replace(/\//g, "__") + ".json";

(async () => {
  const states: Record<string, unknown> = {};
  const failed: string[] = [];
  await Promise.all([...need].map(async (key) => {
    try {
      const r = await fetch(fileOf(key));
      if (!r.ok) throw new Error(String(r.status));
      states[key] = await r.json();
    } catch { failed.push(key); }
  }));
  if (failed.length) {
    document.getElementById("root")!.innerHTML =
      '<div style="font:15px Inter,system-ui,sans-serif;padding:48px;color:#4F5C56">This screen could not load. Check your connection and press Restart.</div>';
    parent.postMessage({ type: "qap-demo", phase: "ready", failed: ["could not load " + failed.join(", ")] }, "*");
    return;
  }
  (window as any).__demoStates = states;
  await import("./frame");
})();
