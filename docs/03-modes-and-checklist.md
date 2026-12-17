# Guided story, Sandbox and the task checklist

## Guided story (`m=story`)
- For presenting. Each step loads the step's state and **replays the clicks** to reach it behind a cover ("Getting to this screen…").
- Sidebar: numbered steps, Back/Next, "Why you see this", **What if the backend…** (the step's variants / levers).
  A variant with `stops: true` ends the path: Next turns off with "This path ends here".
- **View-only**: the visitor's own clicks/keys inside the app are blocked (boot.ts stops trusted pointer/key events; the replay's
  scripted clicks still work; scrolling works). The address bar shows "View only · use Sandbox to click around".

## Sandbox (`m=sandbox`, frame gets `free=1`)
- For trying it yourself. **Happy path only**: no What-if panel, all answers are the usual ones, no step list, no replay.
- Opens the journey's first step (or `sandboxFrom`). Answers of every step's first variant are merged so later screens work.
- Lists only journeys that have tasks (Getting started has none and is hidden); switching to Sandbox on such a journey moves
  to the first journey with tasks.
- **Your tasks** checklist under the journey: ticks as the visitor does each step; shows "N of M done", highlights the next task,
  a red "!" if a call failed, "All done" at the end. Restart / journey change resets it.

## Step and journey fields (src/journeys/types.ts)
Step:
- `variants: v(id, label, why, src, stops?)` — outcomes; first = usual. `ask` = picker label ("When …, the backend…").
- `doneWhen` (sandbox task rule), one of:
  - `{ text: ["…","…"], route?: "/path" }` — all words visible at once (evaluated in the frame every 400 ms; `route` = prefix of
    pathname+search). Prefer this. Beware CSS uppercase: innerText shows labels as rendered (e.g. "EMAIL ADDRESS").
  - `{ call: "METHOD /path", times?: n }` — that call succeeded n times.
  - `{ route: ["/a","/b"] }` — that page was shown.
- `later: "short reason"` — not doable by clicking (scheduled check, Qode team, different account). Left out of the checklist.
Journey:
- `sandboxFrom: stepId` — sandbox starts here (My algos starts at the running account).
- `sandboxStart: { "GET /x": "<state>" }` — answers taken from another state from the start (Broker: profile with the broker named).
- `sandboxAfter: ["<state>", …]` — after the first action, GETs come from these states (Broker: connected top bar + profile).
- `sandboxOnCall: [{ call, answers: { "GET /x": "<state>" }, bodyAmount? }]` — after that call succeeds, those answers switch;
  `bodyAmount` copies the sent amount into the first list item (Top up: the new request shows in Pending with the typed amount).
- Lever-built journeys (Sign up only): `levers` with options carrying `api`, `base`, `finalize` (one verify endpoint answers
  both codes in order via `$seq`).

## Known sandbox limits
- Deploy: only ₹10,00,00,000 passes the margin check (the recorded answer is for that amount).
- Withdraw: figures always show ₹1 crore whatever is typed (the check answer is fixed).
- "Tick the box" steps can't be detected (ticking adds no words); they tick with the next screen.
- Data shown in pages a journey doesn't cover may be empty (404s).
