// Run before every build: makes what the build needs but git does not keep.
//   app-src/               the qap-frontend snapshot (tools/snapshot.cjs)
//   src/data/states.json   every screen's backend answers (tools/pull-states.cjs; ~114 MB, so not in git)
// Both are kept once made; run `npm run snapshot` / `node tools/pull-states.cjs` yourself to refresh them.
const fs = require("fs"), path = require("path"), { execSync } = require("child_process");
const root = path.join(__dirname, "..");
const run = (f) => execSync(`node "${path.join(__dirname, f)}"`, { stdio: "inherit", cwd: root });
if (!fs.existsSync(path.join(root, "app-src/SNAPSHOT.json"))) run("snapshot.cjs");
if (!fs.existsSync(path.join(root, "src/data/states.json"))) run("pull-states.cjs");
