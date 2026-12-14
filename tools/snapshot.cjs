// Takes a fixed copy of the app's source to build the demo from, so the guide never shows someone's unfinished edits in the
// qap-frontend folder (whatever branch or uncommitted work it has). Read-only on qap-frontend: `git archive` of a committed ref,
// no checkout, fetch or branch change. The copy goes to app-src/ (git-ignored); its node_modules are links to qap-frontend's.
// Usage: node tools/snapshot.cjs [ref]      (default origin/dev; run `git fetch` in qap-frontend yourself to get newer commits)
const { execSync } = require("child_process");
const fs = require("fs"), path = require("path");
const REPO = "C:/Users/admin/Desktop/qap-frontend";
const OUT = path.join(__dirname, "../app-src");
const ref = process.argv[2] || "origin/dev";

const sha = execSync(`git -C "${REPO}" rev-parse --short ${ref}`).toString().trim();
const when = execSync(`git -C "${REPO}" log -1 --format=%cd --date=format:%Y-%m-%d_%H:%M ${ref}`).toString().trim();
const LINKS = ["node_modules", "apps/web/node_modules", "packages/ui/node_modules"];
// Unlink the node_modules links first, so clearing the old copy can never reach into qap-frontend's own node_modules.
for (const nm of LINKS) { const p = path.join(OUT, nm); try { if (fs.lstatSync(p).isSymbolicLink() || fs.readlinkSync(p)) fs.unlinkSync(p); } catch {} }
for (const nm of LINKS) if (fs.existsSync(path.join(OUT, nm))) throw new Error(`could not unlink ${nm}; remove app-src/ by hand`);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const tar = path.join(OUT, "..", "app-src.tar");
execSync(`git -C "${REPO}" archive --format=tar -o "${tar}" ${ref} -- apps packages package.json tsconfig.base.json`);
execSync("tar -xf ../app-src.tar", { cwd: OUT });
fs.rmSync(tar);
for (const nm of LINKS) {
  if (fs.existsSync(path.join(REPO, nm))) fs.symlinkSync(path.join(REPO, nm), path.join(OUT, nm), "junction");
}
fs.writeFileSync(path.join(OUT, "SNAPSHOT.json"), JSON.stringify({ ref, sha, committed: when }, null, 1));
console.log(`app-src/ = qap-frontend ${ref} @ ${sha} (${when})`);
