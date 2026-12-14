// Headless check of every journey step and every outcome (tools/plan.json): opens the built frame, waits for the replay, and
// reports where it landed, any replay step that could not run, any API call with no answer, expected words that never showed
// (from qap-states), and page errors.
// Usage: node tools/check.cjs [journeyId] [--shots <dir>]   (build, then serve dist first: node tools/serve.cjs dist 4795)
// CONCURRENCY=n runs n pages at once (default 4).
const path = require("path"), fs = require("fs");
const pw = process.env.PW || path.join(process.env.LOCALAPPDATA, "npm-cache/_npx/9833c18b2d85bc59/node_modules/playwright-core");
const { chromium } = require(pw);
const base = path.join(process.env.USERPROFILE, "AppData/Local/ms-playwright/chromium_headless_shell-1228");
const exe = path.join(base, fs.readdirSync(base).find((d) => fs.existsSync(path.join(base, d, "chrome-headless-shell.exe"))), "chrome-headless-shell.exe");
const args = process.argv.slice(2);
const shots = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : null;
const only = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--shots");
const URL0 = process.env.DEMO_URL || "http://127.0.0.1:4795";

(async () => {
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, "plan.json"), "utf8")).filter((p) => !only || p.j === only);
  const browser = await chromium.launch({ executablePath: exe });
  const lines = new Array(plan.length);
  let bad = 0, next = 0;
  const one = async (idx) => {
    const p = plan[idx];
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
    await page.addInitScript(() => { window.__msgs = []; window.addEventListener("message", (e) => { if (e.data?.type === "qap-demo") window.__msgs.push(e.data); }); });
    const hash = new URLSearchParams({ j: p.j, s: p.s, c: JSON.stringify(p.c) }).toString();
    await page.goto(`${URL0}/frame.html#${hash}`);
    let res = null;
    for (let t = 0; t < 160 && !res; t++) { await page.waitForTimeout(250); res = await page.evaluate(() => window.__msgs.find((m) => m.phase === "ready") ?? null); }
    await page.waitForTimeout(500);
    const route = await page.evaluate(() => [...window.__msgs].reverse().find((m) => m.route)?.route ?? "?");
    const text = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 160);
    const miss = res?.missingText ?? [];
    // Words missing is a warning (the app renames things after qap-states was made); look at the screenshot.
    const ok = res && !res.failed.length && !res.missing.length && !errors.length;
    if (!ok) bad++;
    const head = `${!ok ? "FAIL" : miss.length ? "warn" : "ok  "} ${p.j}/${p.s} [${p.label}${p.src ? " " + p.src : ""}] -> ${route}` +
      (res ? "" : " (no ready)") +
      (res?.failed.length ? " failed:" + res.failed.join("|") : "") +
      (res?.missing.length ? " missing:" + res.missing.join("|") : "") +
      (miss.length ? " text:" + miss.join("|") : "") +
      (errors.length ? " errors:" + errors.join(" || ") : "");
    lines[idx] = head + "\n       " + text;
    console.error(head);
    if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `${p.j}-${p.s}-${p.label.replace(/[^a-z0-9]+/gi, "_")}.png`) }); }
    await page.close();
  };
  const N = +(process.env.CONCURRENCY || 4);
  await Promise.all(Array.from({ length: N }, async () => { while (next < plan.length) await one(next++); }));
  console.log(lines.join("\n"));
  await browser.close();
  console.log(bad ? `${bad} problem(s)` : "all ok");
  process.exit(bad ? 1 : 0);
})();
