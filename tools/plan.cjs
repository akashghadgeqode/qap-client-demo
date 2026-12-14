// Writes tools/plan.json: every journey step on the usual path, plus each step with each of its levers' other answers.
const path = require("path"), fs = require("fs");
const esbuild = require(path.join("C:/Users/admin/Desktop/qap-frontend/node_modules/esbuild"));
const out = esbuild.buildSync({ entryPoints: [path.join(__dirname, "../src/journeys/index.ts")], bundle: true, format: "cjs", platform: "node", write: false });
const m = { exports: {} }; new Function("module", "exports", "require", out.outputFiles[0].text)(m, m.exports, require);
const plan = [];
for (const j of m.exports.JOURNEYS) {
  const happy = Object.fromEntries(j.levers.map((l) => [l.id, l.happy]));
  for (const s of j.steps) {
    if (s.variants) { for (const v of s.variants) plan.push({ j: j.id, s: s.id, label: v.id, src: v.src, c: { ...happy, [s.id]: v.id } }); continue; }
    plan.push({ j: j.id, s: s.id, label: "usual", c: happy });
    for (const lid of s.levers ?? []) {
      const l = j.levers.find((x) => x.id === lid);
      for (const o of l.options) if (o.id !== l.happy) plan.push({ j: j.id, s: s.id, label: `${lid}=${o.id}`, c: { ...happy, [lid]: o.id } });
    }
  }
}
fs.writeFileSync(path.join(__dirname, "plan.json"), JSON.stringify(plan, null, 1));
console.log(plan.length + " screens planned");
