import { v } from "./helpers";
import type { Journey } from "./types";

// Reduce allocation (withdraw), built from the current app (app-src) and qap-backend origin/staging: see tools/withdraw-gen.cjs.
// Times are the backend's: change or cancel until 2:00 PM, check at 4:10 PM, place again until 5:30 PM, takes effect next trading day,
// withdraw 2 trading days after that.
export const withdraw: Journey = {
  id: "withdraw",
  title: "Reduce allocation (withdraw)",
  summary: "Take cash or holdings out of an algo account, or lower its account value. You see the effect, agree, and place a request. It is checked again with your balances at 4:10 PM and takes effect the next trading day.",
  levers: [],
  // Sandbox: once you place it, your request waits in the Pending requests tab, where you can change or cancel it until 2:00 PM.
  sandboxOnCall: [{ call: "POST /algos/qye_plus/withdrawal", answers: { "GET /requests?status=pending": "wd/req-placed" } }],
  steps: [
    { id: "start", title: "Start", why: "You can lower the money your algo runs on from where you manage it, or straight from a margin warning.", ask: "You start from…",
      doneWhen: { route: ["/my-algos/qye_plus/reduce"] },
      variants: [
        v("manage", "Manage → Withdraw", "My Algos, Manage on the algo, then Withdraw.", "wd/start-manage"),
        v("banner", "The margin banner's Reduce Allocation", "When margin runs low, the banner offers Reduce Allocation and the value your balances support.", "wd/start-banner"),
        v("locked", "Manage, while the margin monitor has stopped the algo", "Withdraw is locked until the algo is restarted.", "wd/start-locked", true),
      ] },
    { id: "balances", title: "Review your balances", why: "The page starts with your account: what the algo needs, what you have, and the spare cash you can take out without changing the account value.", ask: "When the page asks your broker for balances, it…",
      doneWhen: { text: ["Withdrawal options", "Set a new account value"], route: "/my-algos/qye_plus/reduce" },
      variants: [
        v("ok", "Gets them", "The table and the spare cash you can take out.", "wd/balances"),
        v("loading", "Is still fetching", "Balances are being fetched from your broker.", "wd/balances-loading", true),
        v("error", "Can't get them", "Try again to fetch them.", "wd/balances-error", true),
      ] },
    { id: "how", title: "Choose how", why: "Two ways to say the same thing: what you take out, or what the algo should keep running on.", ask: "You choose to…",
      doneWhen: { text: ["What do you want to withdraw?"], route: "/my-algos/qye_plus/reduce" },
      variants: [
        v("specific", "Withdraw cash or holdings", "Then pick cash, holdings, or both.", "wd/how-specific"),
        v("target", "Set a new account value", "Type the new value.", "wd/how-target"),
      ] },
    { id: "enter", title: "Enter the amount", why: "As you type, Qode works out the effect with your latest balances.", ask: "What you enter…",
      doneWhen: { text: ["Account value now", "Account value after"], route: "/my-algos/qye_plus/reduce" },
      variants: [
        v("cashBeyond", "Cash beyond the spare cash", "The account value goes down to match.", "wd/cash-beyond"),
        v("cashWithin", "Cash within the spare cash", "No request is needed: withdraw it at your broker directly.", "wd/cash-within", true),
        v("holdingsWithin", "Holdings within the spare amount", "The account value stays the same; the holdings are released after the check.", "wd/holdings-within"),
        v("pledged", "Pledged holdings", "Taking out pledged holdings also lowers your collateral margin.", "wd/holdings-pledged"),
        v("target", "A new account value", "What you can withdraw at that value.", "wd/target-ok"),
        v("specificMin", "So much the value falls below ₹4.5 Cr", "Blocked: the account value can't go below the ₹4.5 Cr minimum.", "wd/specific-below-min", true),
        v("targetMin", "A new value below ₹4.5 Cr", "Blocked: the minimum account value is ₹4.5 Cr.", "wd/target-below-min", true),
        v("targetBlocked", "A value too low for the ideal mix", "Some parts of the account would fall below what the algo needs.", "wd/target-blocked", true),
      ] },
    { id: "check", title: "Check and tick the agreement", why: "You see when it is checked (4:10 PM), when it takes effect and from when you can withdraw. Tick the agreement to go on.", ask: "The check with your latest balances…",
      doneWhen: { text: ["I agree that", "Your balances will be checked again at"], route: "/my-algos/qye_plus/reduce" },
      variants: [
        v("ok", "Passes", "Tick the agreement and place the request.", "wd/check-ok"),
        v("waiting", "Is running", "Working it out with your latest balances.", "wd/check-waiting", true),
        v("changed", "Finds your holdings changed", "Reload your balances to continue.", "wd/check-holdings-changed", true),
        v("expired", "Finds today's prices expired", "Reload your balances to continue.", "wd/check-expired", true),
        v("failed", "Can't run", "Try again.", "wd/check-failed", true),
      ] },
    { id: "place", title: "Place the request", why: "The request is placed. You can still change or cancel it until 2:00 PM on its check day.", ask: "When you place it, the backend…",
      doneWhen: { text: ["Withdrawal request placed"], route: "/my-algos/qye_plus/reduce" },
      variants: [
        v("placed", "Accepts it", "You see what happens next and by when you can change it.", "wd/place-ok"),
        v("placedHoldings", "Accepts it (holdings)", "Holdings within the spare amount: released after the check.", "wd/place-holdings"),
        v("placedTarget", "Accepts it (new account value)", "The account value is lowered.", "wd/place-target"),
        v("busy", "Is still working", "Placing…", "wd/place-busy", true),
        v("open", "Finds another request open", "Only one top-up or withdrawal can be open on an algo at a time.", "wd/place-open", true),
        v("failed", "Fails", "Something went wrong; try again.", "wd/place-failed", true),
      ] },
    { id: "change", title: "Change or cancel until 2:00 PM", why: "Until 2:00 PM on its check day you are in control: change the amount or cancel it from Pending requests.", ask: "On Pending requests, you…",
      doneWhen: { text: ["Change until 2:00 PM", "Cancel request"], route: "/my-algos" },
      variants: [
        v("placed", "Leave it as placed", "It shows Placed, the check time and Change / Cancel request.", "wd/req-placed"),
        v("changed", "Change it", "The page opens with your request; saving works it out again, dates unchanged.", "wd/req-changed"),
        v("cancelled", "Cancel it", "Confirm, and the request is cancelled.", "wd/req-cancelled", true),
        v("locked", "Come back after 2:00 PM", "It is locked: no Change or Cancel, it waits for the 4:10 PM check.", "wd/req-placed-locked"),
      ] },
    { id: "result", title: "The 4:10 PM check", why: "At 4:10 PM your balances are read again. If they still support the withdrawal, it is confirmed.", ask: "At 4:10 PM, the check…",
      later: "Happens at the 4:10 PM check",
      variants: [
        v("confirmed", "Confirms it", "Confirmed: takes effect next trading day, withdraw 2 days later.", "wd/req-confirmed"),
        v("released", "Releases the holdings", "Holdings within the spare amount are released; account value unchanged.", "wd/req-released"),
        v("declined", "Declines it, with the reason", "A banner gives the reason and lets you place it again until 5:30 PM.", "wd/req-declined"),
        v("team", "Hands it to the Qode team", "Your balances couldn't be read: the Qode team decides by 5:30 PM.", "wd/req-being-checked"),
      ] },
    { id: "replace", title: "Declined? Place again by 5:30 PM", why: "If the market moved against you, the banner on My Algos lets you place the same request again until 5:30 PM, on today's balances.", ask: "At 4:50 PM you…",
      later: "Only after a decline at 4:10 PM",
      variants: [
        v("banner", "See the banner and press Place again", "The banner gives the reason and a Place again button.", "wd/req-declined"),
        v("late", "Come back after 5:30 PM", "The banner is gone; the request stays declined.", "wd/replace-too-late", true),
      ] },
    { id: "recheck", title: "Check again and tick the agreement", why: "Place again opens the same page with the same request. Your balances are read again straight away and the dates stay the same. Tick the agreement to go on.", ask: "On the page you…",
      later: "Only after pressing Place again",
      variants: [
        v("open", "Look at the new check", "The balances are read again and the request is shown with its effect.", "wd/replace-open"),
        v("ticked", "Tick the agreement", "Place request is now on.", "wd/replace-ticked"),
      ] },
    { id: "again", title: "Placed again", why: "The request is placed and checked straight away with today's balances.", ask: "Placed again, the check…",
      later: "Only after placing it again",
      variants: [
        v("passes", "Passes", "Withdrawal confirmed.", "wd/replace-confirmed"),
        v("declined", "Declines it again", "Withdrawal declined, with the reason.", "wd/replace-declined", true),
      ] },
    { id: "done", title: "Takes effect, then withdraw", why: "The next trading day the algo runs on the new account value. Two trading days later you can move the cash and holdings out of your broker account.", ask: "Afterwards…",
      later: "Takes effect the next trading day",
      variants: [
        v("done", "It took effect", "Closed requests shows it Done.", "wd/req-done"),
      ] },
  ],
};
