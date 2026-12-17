import { v } from "./helpers";
import type { Journey } from "./types";

// End-of-day top-up (TOPUP_EOD_ENABLED on), built from today's app and backend code: see tools/topup-gen.cjs ("tu/<key>").
// Times are the backend's: cut-off 2:00 PM, check 4:10 PM, deadline 5:30 PM. Clock: Thu 17 Dec 2026.
export const topup: Journey = {
  id: "topup",
  title: "Top up",
  summary: "Add money to a running algo. Your margin is checked when you ask, the Qode team checks your balances again at 4:10 PM, and the new account value applies from the next trading day.",
  levers: [],
  // Sandbox: once you confirm, your new top-up waits in the Pending requests tab, with the amount you typed.
  sandboxOnCall: [{ call: "POST /algos/qye_plus/topup", answers: { "GET /requests?status=pending": "tu/pending" }, bodyAmount: true }],
  steps: [
    { id: "open", title: "Open Top up", why: "On My Algos, Manage on your algo opens a menu. Top up account value is where you add money.", ask: "When you open Manage…",
      doneWhen: { text: ["How much do you want to add?", "When it applies"] },
      variants: [
        v("amount", "Top up opens", "You see your current account value and when a top-up applies.", "tu/amount"),
        v("open", "Another request is already open", "Only one top-up or withdrawal can be open per algo. A note says so, and Top up is off until that request is closed.", "tu/open-request", true),
      ] },
    { id: "amount", title: "Enter the amount", why: "As you type, you see the current account value, the top-up and the new account value.", ask: "The amount you enter is…",
      doneWhen: { call: "POST /algos/qye_plus/topup/check" },
      variants: [
        v("typed", "₹10,00,000", "The new account value is ₹60,40,000. Press Continue to check your margin.", "tu/typed"),
        v("belowMin", "Below the minimum (₹0)", "A top-up must be more than ₹0. There is no other minimum. Continue stays off until you enter an amount.", "tu/below-min", true),
      ] },
    { id: "margin", title: "Margin check", why: "Your broker account must already hold the margin for the larger account value: cash, collateral and holdings.", ask: "When your broker balances are checked, they…",
      doneWhen: { text: ["Fetched from your broker", "Refresh margin"] },
      variants: [
        v("ok", "Are enough", "Every row is covered. Continue is on.", "tu/margin-ok"),
        v("covered", "Are enough with spare cash covering a gap", "Collateral is a little short, but your spare cash covers it. You can go on.", "tu/margin-covered"),
        v("buffer", "Are within the 0.5% buffer", "Cash is a touch under what's required, but within the 0.5% allowed. You can go on.", "tu/margin-buffer"),
        v("short", "Are short", "The screen shows what to add at your broker, with Go to broker. Continue stays off until you add it and refresh.", "tu/margin-short", true),
      ] },
    { id: "confirm", title: "Confirm and agree", why: "Your balances are checked again at 4:10 PM, with the day's market moves. Tick the box to accept that.", ask: "The agreement box is…",
      doneWhen: { text: ["Please review the details below before confirming", "I understand my balances will be checked again"] },
      variants: [
        v("ticked", "Ticked", "Confirm top-up is on.", "tu/confirm-ticked"),
        v("unticked", "Not ticked", "Confirm top-up stays off until you tick the box.", "tu/confirm-unticked", true),
      ] },
    { id: "submit", title: "Request submitted", why: "Your request is received. It is not final yet: the Qode team confirms it by 4:10 PM on its check day.", ask: "You placed it…",
      doneWhen: { text: ["Top-up request submitted", "Your top-up request has been received"] },
      variants: [
        v("before", "Before 2:00 PM", "It is confirmed by 4:10 PM today. The new account value applies from tomorrow, Fri 18 Dec.", "tu/submitted"),
        v("after", "After 2:00 PM", "It is checked on the next trading day, by 4:10 PM on Fri 18 Dec, and applies from Mon 21 Dec. The next steps show the same-day case.", "tu/submitted-after"),
      ] },
    { id: "cancel", title: "Cancel until 2:00 PM", why: "Your request waits in Pending requests: \"Awaiting confirmation · Confirmed by 4:10 PM on 17 Dec\". You can cancel it until 2:00 PM on its check day.", ask: "You…",
      doneWhen: { text: ["Awaiting confirmation", "Cancel request"], route: "/my-algos" },
      variants: [
        v("waiting", "Leave it", "It waits for the 4:10 PM check. Cancel request is there until 2:00 PM.", "tu/pending"),
        v("cancelled", "Cancel it", "After you say yes, it is cancelled. Nothing changes in your account.", "tu/cancelled", true),
        v("locked", "Look after 2:00 PM", "The request has locked for the 4:10 PM check, so the Cancel button is gone.", "tu/locked"),
        v("late", "Press Cancel just as it locks", "The backend refuses: it locked at 2:00 PM on its check day.", "tu/late"),
      ] },
    { id: "check", title: "The 4:10 PM check", why: "At 4:10 PM, Qode reads your balances again, after the day's moves, and checks each row against its Alert level.", ask: "At 4:10 PM the check finds…",
      later: "Happens at the 4:10 PM check",
      variants: [
        v("approved", "Enough margin", "The top-up is approved. It moves to Closed requests: \"Approved · goes live Fri 18 Dec\".", "tu/approved"),
        v("short", "Not enough", "A red banner says it has not been approved: add ₹3,88,000 of cash by 5:30 PM today, then Refresh.", "tu/disapproved"),
        v("noData", "It can't read your balances", "The Qode team decides it by hand by 5:30 PM. You still see \"Awaiting confirmation\".", "tu/rms"),
      ] },
    { id: "refresh", title: "Fix the shortfall", why: "Add cash at your broker, then press Refresh for a fresh check. Qode also rechecks by itself every 15 minutes until 5:30 PM.", ask: "The new check finds…",
      later: "Only after a shortfall at the 4:10 PM check",
      variants: [
        v("met", "The shortfall met", "Approved. A green banner says no more action is needed, and it applies from Fri 18 Dec.", "tu/met"),
        v("short", "Still short", "You added ₹2,00,000. It still needs ₹1,88,000 more by 5:30 PM.", "tu/still-short"),
      ] },
    { id: "outcome", title: "Outcome", why: "The day ends one of two ways: the new account value goes live, or the algo carries on with the old one.", ask: "In the end…",
      later: "Happens after 5:30 PM or on the next trading day",
      variants: [
        v("live", "It goes live next trading day", "On Fri 18 Dec the algo runs on the new account value. The app shows no message: the value simply changes to ₹59,40,000 in My Algos and the portfolio (yesterday's value with the ₹10,00,000 added). You can place a new top-up.", "tu/live"),
        v("cancelled", "Cancelled at 5:30 PM", "The shortfall was not met by 5:30 PM. A grey banner says the algo carries on at ₹49,40,000. You can place a new top-up.", "tu/rejected-530"),
        v("notProcessed", "It could not be processed", "There was no decision on it by 5:30 PM. A grey banner says so. You can place a new top-up.", "tu/not-processed"),
      ] },
  ],
};
