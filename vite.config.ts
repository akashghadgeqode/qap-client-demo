import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import { readFileSync } from "node:fs";

// The demo renders the REAL app components from qap-frontend, imported by path (never copied).
// Tools and libraries come from qap-frontend's node_modules; nothing is installed or written there.
// The build output (dist/) is plain static files and runs without qap-frontend.
const HERE = path.dirname(fileURLToPath(import.meta.url));
// A committed snapshot of qap-frontend (tools/snapshot.cjs), not the live folder: the guide never picks up unfinished edits.
const REPO = path.join(HERE, "app-src").split(path.sep).join("/");
const LIVE = "C:/Users/admin/Desktop/qap-frontend"; // node_modules live here (app-src links to them)
const req = createRequire(REPO + "/package.json");
const load = async (name: string) => {
  const m: any = await import(pathToFileURL(req.resolve(name)).href);
  return m.default?.default ?? m.default ?? m;
};
const react = await load("@vitejs/plugin-react");
const tailwind = await load("@tailwindcss/vite");

/** Bare imports from this folder resolve as if they were written inside the app repo (its node_modules). */
const fromRepo = {
  name: "resolve-from-repo",
  enforce: "pre" as const,
  async resolveId(this: any, id: string, importer?: string, o?: any) {
    if (/^react(-dom)?(\/|$)/.test(id)) return req.resolve(id); // pin ONE copy of React
    if (!importer || !importer.split("\\").join("/").startsWith(HERE.split("\\").join("/"))) return null;
    if (id.startsWith(".") || id.startsWith("/") || id.startsWith("@qode/") || id.startsWith("@app/") || id.includes(":")) return null;
    return this.resolve(id, REPO + "/apps/web/src/main.tsx", { ...o, skipSelf: true });
  },
};

/**
 * The app offers Top up and Withdraw to staff only for now (apps/web/src/lib/rollout.ts). The demo is for clients, so its build
 * shows them as an investor will see them once opened up. Only this build is changed; qap-frontend is untouched.
 */
const clientRollout = {
  name: "client-rollout",
  transform(this: any, code: string, id: string) {
    if (!id.split("\\").join("/").endsWith("/apps/web/src/lib/rollout.ts")) return null;
    const out = code.replace(/TOP_UP_WITHDRAW_STAFF_ONLY\s*=\s*true/, "TOP_UP_WITHDRAW_STAFF_ONLY = false");
    if (out === code) this.error("client-rollout: TOP_UP_WITHDRAW_STAFF_ONLY not found in rollout.ts");
    return out;
  },
};

/** Google / Microsoft sign-in would leave for the provider's page. In the demo the frame fakes that round trip
 *  (window.__qapDemoOAuth, see src/frame/frame.tsx): it lands on the app's real /auth/callback as if signed in. */
const fakeOAuth = {
  name: "fake-oauth",
  enforce: "pre" as const,
  transform(this: any, code: string, id: string) {
    if (!id.split("\\").join("/").endsWith("/packages/core/src/auth/authClient.ts")) return null;
    const head = /export async function signInWithOAuth\(provider: OAuthProvider, redirectTo\?: string\) \{/;
    if (!head.test(code)) this.error("fake-oauth: signInWithOAuth not found in authClient.ts");
    return code.replace(head, (m) => m + "\n  if ((window as any).__qapDemoOAuth) return (window as any).__qapDemoOAuth(provider);");
  },
};

/** Recorded states, one small file each (dist/states/<area>__<id>.json): the frame fetches only the ones a screen needs
 *  (src/frame/entry.ts) instead of carrying all of them (~67 MB) in its code. */
const splitStates = {
  name: "split-states",
  generateBundle(this: any) {
    const all = JSON.parse(readFileSync(process.env.STATES_JSON || path.join(HERE, "src/data/states.json"), "utf8")) as Record<string, unknown>;
    for (const [key, st] of Object.entries(all)) this.emitFile({ type: "asset", fileName: "states/" + key.replace(/\//g, "__") + ".json", source: JSON.stringify(st) });
  },
};

/**
 * Hosting under a sub-path (GitHub Pages: <user>.github.io/qap-client-demo/): the app loads the FAQ "Getting started" pictures
 * from the site root (/faq/get-started/). Point them next to frame.html instead, so they load at any path. Also add .nojekyll
 * (GitHub Pages serves the files as they are).
 */
const subPath = {
  name: "sub-path",
  transform(this: any, code: string, id: string) {
    if (!id.split("\\").join("/").endsWith("/apps/web/src/content/GettingStartedArticle.tsx")) return null;
    const out = code.replace(`const BASE = "/faq/get-started/";`, `const BASE = "./faq/get-started/";`);
    if (out === code) this.error("sub-path: the FAQ picture folder line was not found in GettingStartedArticle.tsx");
    return out;
  },
  generateBundle(this: any) { this.emitFile({ type: "asset", fileName: ".nojekyll", source: "" }); },
};

export default {
  root: HERE,
  base: "./",
  plugins: [fromRepo, clientRollout, fakeOAuth, splitStates, subPath, react(), tailwind()],
  resolve: {
    alias: [
      { find: /^@qode\/core$/, replacement: REPO + "/packages/core/src/index.ts" },
      { find: /^@qode\/ui$/, replacement: REPO + "/packages/ui/src/index.ts" },
      { find: /^@qode\/ui\//, replacement: REPO + "/packages/ui/" },
      { find: /^@app\//, replacement: REPO + "/apps/web/src/" },
    ],
  },
  // Dummy env: no real backend, Supabase or key is ever built in. Every call is answered inside the page (src/frame/boot.ts).
  define: {
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify("http://localhost:0/dummy"),
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify("dummy"),
    "import.meta.env.VITE_API_URL": JSON.stringify("http://localhost:0"),
  },
  envDir: path.join(HERE, "no-env"),
  // The app's own public files (FAQ pictures, favicon, legal PDFs), served as in the app.
  publicDir: REPO + "/apps/web/public",
  server: { fs: { allow: [HERE, REPO, LIVE] } },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: { input: { index: path.join(HERE, "index.html"), frame: path.join(HERE, "frame.html") } },
  },
};
