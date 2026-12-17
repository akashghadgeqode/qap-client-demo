# qap-client-demo

Guided public demo of the Qode Algo Platform: the real app screens against a fake backend. Live on GitHub Pages.

**Resuming? Read `docs/HANDOVER.md` first.** Before doing anything, read `docs/README.md`, then `docs/01-rules.md` (hard rules) and `docs/06-status-and-open-work.md`
(current state and next steps).** Everything else (architecture, modes, commands, journeys, decisions, product flows) is in `docs/`.

Key rules (full list in docs/01-rules.md):
- Commit and push only when Akash asks. No Claude/AI attribution in commits or PRs. Never force-push.
- qap-backend is read-only; don't edit qap-frontend; never write to a database or call a real backend.
- Ask before every real-browser action. Report honestly what was and wasn't verified.
- Keep docs/06-status-and-open-work.md up to date, and add a checkpoint to docs/checkpoints/log.md whenever you finish
  something or before you stop.
