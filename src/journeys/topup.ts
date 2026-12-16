import { v } from "./helpers";
import type { Journey } from "./types";

export const topup: Journey = {
  id: "topup",
  title: "Top up",
  summary: "Add money to a running algo. The request is checked against your margin at 4:30 PM and applied if it passes.",
  levers: [],
  // Sandbox: once you confirm, your new top-up waits in the Pending requests tab, with the amount you typed.
  sandboxOnCall: [{ call: "POST /algos/qye_plus/topup", answers: { "GET /requests?status=pending": "inv-topup-eod/eod-pending-accepted" }, bodyAmount: true }],
  steps: [
    { id: "amount", title: "Open Top up", why: "Top up shows your current capital, the top-up and the new capital, and when it applies.", variants: [v("amount", "Amount step", "Type how much to add.", "inv-topup-eod/eod-amount")], doneWhen: { text: ["How much do you want to add?", "When it applies"] } },
    { id: "typed", title: "Type the amount", why: "The new capital updates as you type.", variants: [v("typed", "Amount typed", "The new capital is shown.", "inv-topup-eod/eod-amount-typed")], doneWhen: { text: ["Topping up", "takes your capital to"] } },
    { id: "margin", title: "Margin check", why: "Qode checks you have the margin for the larger amount.", ask: "The margin check…",
      variants: [
        v("ok", "Passes", "You can go on to confirm.", "inv-topup-eod/eod-margin-ok"),
        v("checking", "Is running", "Still checking.", "inv-topup-eod/eod-margin-checking", true),
      ], doneWhen: { text: ["Fetched from your broker", "Refresh margin"] } },
    { id: "confirm", title: "Confirm", why: "Tick the box to agree to how top-ups work.", ask: "The box is…",
      variants: [
        v("ticked", "Ticked", "Confirm is on.", "inv-topup-eod/eod-confirm-ticked"),
        v("unticked", "Not ticked", "Confirm waits for the tick.", "inv-topup-eod/eod-confirm"),
      ], doneWhen: { text: ["Please review the details below before confirming", "I understand my balances will be checked again"] } },
    { id: "submit", title: "Request sent", why: "The request is placed and waits for the 4:30 PM check.", ask: "When you confirm, the backend…",
      variants: [
        v("done", "Accepts it", "The request is submitted.", "inv-topup-eod/eod-done"),
        v("sending", "Is still working", "Confirming…", "inv-topup-eod/eod-submitting", true),
        v("refused", "Refuses: box not agreed", "The backend needs the agreement.", "inv-topup-eod/eod-error-disclaimer", true),
      ], doneWhen: { text: ["Top-up request submitted", "Your top-up request has been received"] } },
    { id: "waiting", title: "Waiting for the 4:30 PM check", why: "Until the check, the request sits in Pending.", variants: [v("accepted", "Awaiting the check", "The Pending tab shows it.", "inv-topup-eod/eod-pending-accepted")], doneWhen: { text: ["Awaiting confirmation"], route: "/my-algos" } },
    { id: "result", title: "Check result", why: "At 4:30 PM your margin is checked with the day's figures.", ask: "At 4:30 PM the check finds…",
      variants: [
        v("approved", "Enough margin", "The top-up is approved and moves to Closed requests.", "inv-topup-eod/eod-closed"),
        v("cashShort", "Cash short", "A banner says cash was short; add funds and refresh.", "inv-topup-eod/eod-banner-disapproved"),
        v("holdingsShort", "Holdings short", "Holdings or pledges were short; you can cancel or add them.", "inv-topup-eod/eod-banner-can-cancel"),
      ], later: "Happens at the 4:30 PM check" },
    { id: "refresh", title: "Check again", why: "After fixing a shortfall you can ask for a fresh check.", ask: "The new check…",
      variants: [
        v("passed", "Passes", "The top-up is approved.", "inv-topup-eod/eod-recheck-passed"),
        v("short", "Is still short", "Still not enough margin.", "inv-topup-eod/eod-recheck-short", true),
        v("closed", "Is too late", "After 5:30 PM it can't be checked again today.", "inv-topup-eod/eod-recheck-closed", true),
        v("failed", "Fails", "The check could not run.", "inv-topup-eod/eod-recheck-failed", true),
      ], later: "Only after a shortfall at 4:30 PM" },
  ],
};
