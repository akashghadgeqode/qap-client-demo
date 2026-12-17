# Decisions and why (don't undo these without asking Akash)

- **Real components, fake backend.** Screens must be the real app, not mock-ups. Nothing may reach a real server.
- **Snapshot of origin/dev, not the live qap-frontend folder.** The live folder had unfinished renames on another branch that
  leaked into the build ("Top up account value"). `tools/snapshot.cjs` uses git archive (read-only).
- **Serve the built `dist`, not Vite dev.** Vite dev could not load React from qap-frontend (useSyncExternalStore error).
- **states.json is generated and git-ignored** (114 MB > GitHub's 100 MB limit); prebuild regenerates it.
- **Split state files** (Dec 16): every screen reload parsed a 67 MB bundle; now one small JSON per state. Trade-off accepted:
  a small fetch per new screen, needs the network.
- **No fake latency** (Akash: "keep it 0"), shorter replay pauses ("as fast as possible"). All checks still "all ok".
- **Sandbox = happy path only from the first screen**, with a task checklist (Akash: checking every outcome in sandbox makes no
  sense). Steps a client can't do are left out (not shown greyed). Journeys with no tasks (Getting started) are hidden in Sandbox.
- **Guided story is view-only** (Akash: everything is driven from the sidebar).
- **Continue with Google/Microsoft** fakes the round trip through the app's real `/auth/callback`.
- **Every screen**: hidden on Dec 16, re-enabled in Guided story on Dec 17 (local, unpushed).
- **Top up / Withdraw / Reduce shown to clients** although staff-only in the app (`client-rollout` plugin). Confirmed again Dec 17.
- **Backend flags assumed on**: `TOPUP_EOD_ENABLED`, `MARGIN_MONITOR_ENABLED` (Akash: on by default on staging).
- **Top up, Withdraw, Margin built from current code**, not the 30 Nov qap-states recordings (stale: 4:30 PM check, "capital",
  old data shapes, placeholder margin copy).
- **Hosting: GitHub Pages** (`deploy` branch). Not on `backup-portfolio.qodeinvest.com`: that nginx server block is shared with the
  live QAP (`qodealgo.qodeinvest.com`, default_server). Retiring that name needs a check that the live dist doesn't use it as API URL.
- **Commits without Claude attribution**, author akashghadgeqode.
