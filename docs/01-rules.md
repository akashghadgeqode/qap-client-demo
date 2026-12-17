# Rules (from Akash — follow exactly)

## Git
- **Commit and push only when Akash asks.** "Push it" / "push to deploy" means: commit on `main`, push `main`, then publish the
  built site to `deploy` (see 04). Ask before any other push, merge, rebase, PR or branch change. **Never force-push.**
- **No Claude / AI attribution** in commits or PRs: no `Co-Authored-By: Claude`, no "Generated with" lines. Author is
  `akashghadgeqode <akash.ghadge@qodeinvest.com>` (already the repo's git config).
- Sensible, descriptive commit messages (see `git log` for the style: what changed and why, in plain words).
- Don't commit `src/data/states.json` (generated, ~114 MB, git-ignored), `app-src/`, `dist/`, secrets.

## Other repos
- **qap-backend is READ-ONLY**: never edit, commit, switch branches or stash there. Read with
  `git -C ../qap-backend show origin/staging:<path>` / `git grep … origin/staging`.
- **qap-frontend**: don't edit it for the demo. Its folder may be on another branch with uncommitted work — never touch that.
  The demo reads a clean copy of `origin/dev` via `npm run snapshot` (git archive, read-only).
- Shared git stash: never use bare `git stash` / `stash pop` in qap-frontend (other sessions share it).

## Data and services
- **Never write to any database. Never POST/PUT/PATCH/DELETE to any real backend.** The demo itself makes no network calls
  (only Google Fonts); keep it that way. Local admin runs on PROD data.
- Never trigger emails or notifications. Never touch other people's accounts (Mangesh, Sarla, Deepali); test only as akash.ghadge.
- SSH only to restart the DB tunnel: `ssh -N -L 5432:localhost:5432 portfolio-new`.

## Browser
- Ask Akash before every real-browser action (each navigation and click). Never enter passwords, tokens or keys.
  Headless Chromium against the local demo build (tools/check.cjs etc.) is fine.

## Working style
- No assumptions: ask when unclear. Trust backend figures. Desktop first.
- Don't touch files you didn't change. If unsure, stop and ask.
- Report honestly: say what was verified and what wasn't (e.g. "built, not clicked through").
- The site is public: the person shown is Akash (name + email agreed); the phone is a stand-in (9876543210). No other real people.
