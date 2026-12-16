import { v } from "./helpers";
import type { Journey } from "./types";

export const unsubscribe: Journey = {
  id: "unsubscribe",
  title: "Stop an algo",
  summary: "Leave an algo from Manage. You see when it takes effect before you confirm, and can cancel while it is pending.",
  levers: [],
  steps: [
    { id: "manage", title: "Open Manage", why: "Manage holds everything you can do with your algo.", doneWhen: { text: ["Manage algo", "Stop this algo and square off its open positions."] }, ask: "Your algo…",
      variants: [
        v("menu", "Has no open request", "Manage lists your options.", "inv-my-algos/mya-manage-menu-investor"),
        v("open", "Already has an exit open", "Manage shows the open request.", "inv-my-algos/mya-manage-open-unsub", true),
      ] },
    { id: "timing", title: "See when it takes effect", why: "Exits asked for early enough take effect the same day.", doneWhen: { text: ["Unsubscribe from this algo?"] }, ask: "The timing check says…",
      variants: [
        v("today", "Takes effect today", "Your algo stops today.", "inv-my-algos/mya-unsub-same-day"),
        v("next", "Next trading day", "Too late for today; it stops tomorrow.", "inv-my-algos/mya-unsub-next-day"),
        v("checking", "Still checking", "The timing is being checked.", "inv-my-algos/mya-unsub-loading", true),
        v("failed", "Couldn't check", "The timing check failed.", "inv-my-algos/mya-unsub-failed-check", true),
      ] },
    { id: "tick", title: "Confirm you understand", why: "Tick the box to turn on Unsubscribe.", doneWhen: { text: ["Request submitted"] }, variants: [v("ticked", "Ticked", "Unsubscribe is on.", "inv-my-algos/mya-unsub-checked")] },
    { id: "submit", title: "Submit", why: "Your exit is placed.", doneWhen: { call: "POST /algos/qye_plus/requests" }, ask: "When you submit, the backend…",
      variants: [
        v("today", "Accepts it (today)", "It takes effect today.", "inv-my-algos/mya-unsub-done-same-day"),
        v("next", "Accepts it (next trading day)", "It takes effect tomorrow.", "inv-my-algos/mya-unsub-done-next-day"),
        v("sending", "Is still working", "Submitting…", "inv-my-algos/mya-unsub-submitting", true),
        v("rule", "Refuses with a rule", "The backend's rule is shown.", "inv-my-algos/mya-unsub-error-rule", true),
        v("conflict", "Says something changed", "The backend's message is shown.", "inv-my-algos/mya-unsub-error-conflict", true),
        v("error", "Fails", "Something went wrong on our side.", "inv-my-algos/mya-unsub-error-server", true),
      ] },
    { id: "pending", title: "Waiting to take effect", why: "Until it applies, the exit sits in Pending, where you can cancel it.", doneWhen: { text: ["Awaiting confirmation", "Cancel request"] }, ask: "You…",
      variants: [
        v("pending", "Look at Pending", "The exit and when it applies.", "inv-my-algos/mya-unsub-done-pending-tab"),
        v("cancel", "Change your mind", "Cancel the exit before it applies.", "inv-my-algos/mya-cancel-unsub-dialog"),
      ] },
    { id: "after", title: "After you leave", why: "Your past portfolio stays available after you leave.", later: "Needs the Qode team to confirm your exit", ask: "Afterwards you see…",
      variants: [
        v("portfolio", "Your portfolio", "You keep access to your portfolio.", "inv-my-algos/mya-portfolio-only-after-unsubscribe"),
        v("list", "The Unsubscribed tab", "Algos you left, with dates.", "inv-my-algos/mya-unsubscribed-list"),
      ] },
  ],
};
