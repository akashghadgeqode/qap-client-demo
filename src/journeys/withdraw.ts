import { v } from "./helpers";
import type { Journey } from "./types";

// Built from qap-frontend's engine-v5 samples (the backend engine's answers on Rahul's fixtures): see tools/withdraw-gen.cjs.
export const withdraw: Journey = {
  id: "withdraw",
  title: "Withdraw",
  summary: "Take cash or holdings out of an algo account, or lower its account value. You see the effect, agree, and place a request that is checked with your latest balances.",
  levers: [],
  steps: [
    { id: "balances", title: "Review your balances", why: "The page starts with your account: what the algo needs, what you have, and what you can take out without changing the account value.", ask: "When the page asks your broker for balances, it…",
      doneWhen: { text: ["Withdrawal options", "Set a new account value"], route: "/my-algos/qye_plus/reduce" },
      variants: [
        v("ok", "Gets them", "The table and the spare cash you can take out.", "wd/balances"),
        v("loading", "Is still fetching", "Balances are being fetched from your broker.", "wd/balances-loading", true),
        v("error", "Can't get them", "Try again to fetch them.", "wd/balances-error", true),
      ] },
    { id: "how", title: "Choose how", why: "Withdraw something specific, or set a new, lower account value and see what that frees up.", ask: "You choose to…",
      doneWhen: { text: ["What do you want to withdraw?"], route: "/my-algos/qye_plus/reduce" },
      variants: [
        v("specific", "Withdraw cash or holdings", "Then pick cash, holdings, or both.", "wd/how-specific"),
        v("target", "Set a new account value", "Type the new value.", "wd/how-target"),
      ] },
    { id: "enter", title: "Enter what to take out", why: "As you type, Qode works out the effect with your balances.", ask: "What you enter…",
      doneWhen: { text: ["Account value now", "Account value after"], route: "/my-algos/qye_plus/reduce" },
      variants: [
        v("cashBeyond", "Cash beyond the spare cash", "The account value goes down to match.", "wd/cash-beyond"),
        v("cashWithin", "Cash within the spare cash", "Nothing to place: withdraw it at your broker directly.", "wd/cash-within"),
        v("holdingsWithin", "Holdings within the spare amount", "The account value stays the same.", "wd/holdings-within"),
        v("pledged", "Pledged holdings", "Taking out pledged holdings also lowers your collateral margin.", "wd/holdings-pledged"),
        v("target", "A new account value", "What you can withdraw at that value.", "wd/target-ok"),
        v("targetBlocked", "A value too low for the ideal mix", "Some rows would fall below what the algo needs.", "wd/target-blocked", true),
        v("targetMin", "A value below the minimum", "The algo has a minimum account value.", "wd/target-below-min", true),
        v("specificMin", "So much the value falls below the minimum", "The withdrawal would take the account under the minimum.", "wd/specific-below-min", true),
      ] },
    { id: "check", title: "Check and agree", why: "Qode checks what you entered with your latest balances. Tick the agreement to go on.", ask: "The check with your latest balances…",
      doneWhen: { text: ["I agree that", "Your balances will be checked again at"], route: "/my-algos/qye_plus/reduce" },
      variants: [
        v("ok", "Passes", "Tick the agreement and place the request.", "wd/check-ok"),
        v("waiting", "Is running", "Working it out with your latest balances.", "wd/check-waiting", true),
        v("changed", "Finds your holdings changed", "Reload your balances to continue.", "wd/check-holdings-changed", true),
        v("expired", "Finds today's prices expired", "Reload your balances to continue.", "wd/check-expired", true),
        v("failed", "Can't run", "Try again.", "wd/check-failed", true),
      ] },
    { id: "place", title: "Place the request", why: "The request is placed and checked again at the day's check time before it takes effect.", ask: "When you place it, the backend…",
      doneWhen: { text: ["Withdrawal request placed"], route: "/my-algos/qye_plus/reduce" },
      variants: [
        v("placed", "Accepts it", "You see what happens next and by when you can change it.", "wd/place-ok"),
        v("placedHoldings", "Accepts it (holdings)", "Holdings within the spare amount.", "wd/place-holdings"),
        v("placedTarget", "Accepts it (new account value)", "The account value is lowered.", "wd/place-target"),
        v("busy", "Is still working", "Placing…", "wd/place-busy", true),
        v("open", "Finds another request open", "Only one top-up or withdrawal can be open at a time.", "wd/place-open", true),
        v("failed", "Fails", "Something went wrong; try again.", "wd/place-failed", true),
      ] },
  ],
};
