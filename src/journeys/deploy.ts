import { v } from "./helpers";
import type { Journey } from "./types";

export const deploy: Journey = {
  id: "deploy",
  title: "Choose and deploy an algo",
  summary: "Pick a strategy in the marketplace, agree to its terms, choose an amount and go live.",
  levers: [],
  steps: [
    { id: "market", title: "Browse the marketplace", why: "The marketplace lists the strategies you can deploy.", ask: "Your account…",
      doneWhen: { route: ["/marketplace"] },
      variants: [
        v("ok", "Can deploy", "Each card shows the strategy and a Deploy button.", "inv-market/mkt-default"),
        v("running", "Already runs an algo", "The card you hold shows Manage instead of Deploy.", "inv-market/mkt-subscribed"),
        v("noBroker", "Has no broker yet", "Deploy waits until a broker is connected.", "inv-market/mkt-no-broker", true),
        v("cooloff", "Just left an algo", "After leaving an algo there is a short cool-off before deploying again.", "inv-market/mkt-cooloff", true),
      ] },
    { id: "algo", title: "Read about the algo", why: "Each algo has its performance, regimes and disclosures.", ask: "On the algo page…",
      doneWhen: { route: "/algos/", text: ["Trailing Returns & Drawdown", "Back to Marketplace"] },
      variants: [
        v("perf", "Performance", "Returns, drawdowns and rolling figures.", "inv-market/det-default"),
        v("about", "About & disclosures", "What the strategy does and its risks.", "inv-market/det-about"),
        v("locked", "Another algo is held", "You can hold one algo at a time.", "inv-market/det-locked", true),
        v("noBroker", "No broker connected", "Connect a broker before deploying.", "inv-market/det-no-broker", true),
      ] },
    { id: "legal", title: "Accept the terms", why: "Before deploying you read and accept the legal terms.", ask: "The terms are…",
      doneWhen: { route: "/algos/", text: ["Accept the Terms & Conditions", "Your acceptance is recorded"] },
      variants: [
        v("open", "Shown", "Tick to accept and continue.", "inv-market/dep-legal"),
        v("accepted", "Accepted", "Continue is now on.", "inv-market/dep-legal-accepted"),
      ] },
    { id: "amount", title: "Choose the amount", why: "Every algo has a minimum amount.", ask: "The amount you type is…",
      doneWhen: { route: "/algos/", text: ["When it starts:", "Deploy after 11:00 AM"] },
      variants: [
        v("ok", "Enough", "You can go on to the margin check.", "inv-market/dep-subscribe"),
        v("low", "Below the minimum", "The page shows the minimum and stops here.", "inv-market/dep-subscribe-low", true),
      ] },
    { id: "margin", title: "Margin check", why: "Qode checks your broker account has the margin the algo needs.", ask: "When the margin is checked, the backend says…",
      doneWhen: { route: "/algos/", text: ["Check your margin", "Refresh margin"] },
      variants: [
        v("enough", "Margin is enough", "You can go on to confirm.", "inv-market/dep-configure-allowed"),
        v("checking", "Still checking", "The check is running.", "inv-market/dep-configure-checking", true),
        v("covered", "Cash covers a gap", "One part is short but spare cash covers it.", "inv-market/dep-configure-covered"),
        v("buffer", "Within the buffer", "Slightly short but within the allowed buffer.", "inv-market/dep-configure-buffer"),
        v("short", "Margin is short", "Add funds or pledge holdings, then check again.", "inv-market/dep-configure-blocked", true),
        v("unavailable", "Margin not available", "The figures aren't available right now.", "inv-market/dep-configure-unavailable", true),
        v("failed", "The check failed", "The check could not run; try again.", "inv-market/dep-configure-call-failed", true),
        v("belowMin", "Below the minimum", "The backend says the amount is under the minimum. You are sent back to the amount step, which shows the minimum (₹10 Cr) and keeps Continue off.", "inv-market/dep-configure-below-min", true),
      ] },
    { id: "confirm", title: "Confirm", why: "A last look at what will happen before going live.", ask: "When you confirm…",
      doneWhen: { route: "/algos/", text: ["Confirm deployment", "Confirm and deploy"] },
      variants: [
        v("review", "Review", "The summary before you confirm.", "inv-market/dep-confirm"),
        v("deploying", "Deploying", "The request is being placed.", "inv-market/dep-confirm-deploying", true),
      ] },
    { id: "live", title: "Go live", why: "The algo starts on a coming trading day.", ask: "The backend answers…",
      doneWhen: { route: "/algos/", text: ["is deployed", "View in My Algos"] },
      variants: [
        v("next", "Active next trading day", "Your algo starts trading on the next trading day.", "inv-market/dep-active-next"),
        v("second", "Active in two trading days", "Late requests start a day later.", "inv-market/dep-active-second"),
        v("refused", "Refused", "The backend refused the request.", "inv-market/dep-fail-403", true),
        v("conflict", "Conflict", "Something changed, e.g. a request is already open.", "inv-market/dep-fail-409-other", true),
        v("noBroker", "No broker", "The broker isn't connected any more.", "inv-market/dep-fail-409-broker", true),
        v("error", "Server error", "Something went wrong on our side.", "inv-market/dep-fail-500", true),
      ] },
  ],
};
