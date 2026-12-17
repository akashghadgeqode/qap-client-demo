import { v } from "./helpers";
import type { Journey } from "./types";

// Margin monitor (MARGIN_MONITOR_ENABLED on), built from today's app and backend code: see tools/margin-gen.cjs ("mm/<key>").
// The story: QYE+ on a ₹20 Cr account value. Thu 17 Dec 2026: margin falls (Warning 11:20 AM, Stop 1:05 PM). Restart by 5:30 PM and
// trading resumes Fri 18 Dec; otherwise the 5:30 PM job reduces the allocation (balances support at least ₹4.5 Cr) or halts it until
// the fee date, 31 Dec 2026.
export const margin: Journey = {
  id: "margin",
  title: "Margin monitor",
  summary: "What happens when the margin in your broker account falls, what you are told, and what you can do about it: add money, reduce the allocation, or restart.",
  levers: [],
  // Sandbox starts at the Warning: Refresh and Reduce Allocation are the things a client can do from there.
  sandboxFrom: "warning",
  steps: [
    { id: "clear", title: "All clear", why: "Qode reads your broker balances through the day. A green dot beside your algo means margin is fine. There is nothing to do.", ask: "Your margin is…",
      later: "This is the quiet state before a warning",
      variants: [
        v("ok", "Healthy", "A green dot, \"Checked 10:42 AM\" on hover. No banner.", "mm/ok"),
        v("alert", "Getting low (amber dot)", "An amber dot and the note \"Margin getting low\". No banner and no message yet: it is an early heads-up.", "mm/alert"),
        v("nodata", "Not read yet", "A grey dot and \"Margin data not available\".", "mm/nodata"),
      ] },
    { id: "warning", title: "Warning", why: "When cash or collateral falls below the Warning level, a red banner shows what is short, how much to add, and the lower allocation your balances still support.", ask: "The margin check finds…",
      doneWhen: { text: ["Warning! Margin running low", "Reduce Allocation"] },
      variants: [
        v("both", "Cash and collateral both short", "Cash is ₹1.7 Cr short and collateral margin ₹1.4 Cr. Add at least ₹3.1 Cr, or reduce the allocation to ₹11.5 Cr or lower.", "mm/warning"),
        v("cash", "Only cash short", "Collateral is fine. The banner says \"Cash is low\" and how much cash to add.", "mm/warning-cash"),
        v("bell", "The notice and email", "You are also told in the bell and by email: \"Margin shortfall: action required\".", "mm/warning-bell"),
      ] },
    { id: "refresh", title: "Add money, then Refresh", why: "Add cash or collateral in your broker account, then press Refresh. Qode reads your balances again.", ask: "After you add money and press Refresh…",
      doneWhen: { call: "POST /algos/qye_plus/margin/refresh" },
      variants: [
        v("cleared", "The banner clears", "Back to a green dot, no banner. (The state moves on the next check.)", "mm/cleared"),
        v("recovered", "Better, still low", "Out of Warning, but \"Margin getting low\" stays until balances are fully back.", "mm/recovered"),
        v("short", "Still short", "The banner stays, with the new time and a smaller shortfall.", "mm/refresh-short"),
        v("failed", "Balances can't be read", "\"Couldn't read your margin, try again\".", "mm/refresh-failed"),
      ] },
    { id: "reduce", title: "Or reduce the allocation", why: "Reduce Allocation takes you to the Reduce page with the same balances, to run the algo on a smaller account value.", ask: "You press Reduce Allocation…",
      doneWhen: { route: ["/my-algos/qye_plus/reduce"] },
      variants: [
        v("page", "The Reduce page opens", "It is the same flow as Reduce allocation (see that journey): choose the amount, agree and place the request.", "mm/reduce"),
      ] },
    { id: "stop", title: "Stopped", why: "If margin falls below the Stop level, the algo is stopped and its derivative positions are squared off. Your holdings are not touched.", ask: "The margin check finds…",
      later: "This happens when margin keeps falling",
      variants: [
        v("stopped", "Stopped, can be restarted", "\"Algo stopped: Margin too low\". Next steps: restart before 5:30 PM, or the allocation is reduced automatically to ₹9.5 Cr.", "mm/stopped", true),
        v("belowMin", "Stopped, balances below the minimum", "Your balances support less than ₹4.5 Cr, so restart before the next billing date or you will be unsubscribed.", "mm/stopped-belowmin", true),
        v("locked", "Manage while stopped", "Top up and Withdraw are locked: \"Not available while your algo is stopped. Restart it first.\"", "mm/stopped-manage", true),
      ] },
    { id: "restart", title: "Restart before 5:30 PM", why: "Restart opens a sheet: choose the account value, review the margin needed, and place the restart.", ask: "Your margin for the restart is…",
      later: "Only after a Stop",
      variants: [
        v("ok", "Enough margin", "\"Trading resumes on 18 Dec 2026\" and the button \"Restart at ₹20,00,00,000\".", "mm/restart-ok"),
        v("short", "Not enough", "Fund the shortfall, then Refresh margin.", "mm/restart-short"),
        v("closed", "After 5:30 PM", "\"The restart window has closed.\" Your relationship manager will contact you.", "mm/restart-closed", true),
      ] },
    { id: "restarting", title: "Restart confirmed", why: "Your restart is placed. Trading resumes on the next trading session at the account value you chose.", ask: "Afterwards…",
      later: "Happens after a restart is placed",
      variants: [
        v("confirmed", "Restart confirmed", "A green banner: \"Restart request confirmed\", trading resumes Fri 18 Dec 2026 at ₹20,00,00,000.", "mm/restarting"),
        v("resumed", "Trading resumed", "Fri 18 Dec: the green dot is back and you are told \"Trading resumed\".", "mm/resumed"),
      ] },
    { id: "evening", title: "5:30 PM, no restart", why: "If you have not restarted by 5:30 PM, Qode acts on its own, based on what your balances support.", ask: "At 5:30 PM…",
      later: "Happens at 5:30 PM when no restart was placed",
      variants: [
        v("reduced", "Balances support ₹4.5 Cr or more", "\"Allocation reduced\" to ₹9.5 Cr. Trading resumes from the next trading session.", "mm/reduced"),
        v("shut", "Balances below ₹4.5 Cr", "Trading is halted until the fee date, 31 Dec 2026. Restart by 2:00 PM that day.", "mm/shut", true),
        v("team", "Balances can't be read", "The 5:30 PM job can't read your broker balances, so it does nothing and the Qode team decides by hand from 6:00 PM. The banner stays as it was, with a red dot. It shows no ₹ figure for the automatic reduction, because none could be worked out, and the Restart window has closed.", "mm/team-decides", true),
      ] },
    { id: "shut", title: "Halted: restart or be unsubscribed", why: "While halted, you can restart until 2:00 PM on the last restart day. After the quarter's close, you are unsubscribed.", ask: "While halted…",
      later: "Only when trading has been halted",
      variants: [
        v("restart", "Restart before 2:00 PM", "Choose a value your balances support. It resumes the next trading day (the day after if placed after 2:00 PM).", "mm/shut-restart"),
        v("late", "Restart after 2:00 PM", "Trading resumes one day later: 24 Dec 2026.", "mm/shut-restart-late"),
        v("closed", "Not restarted", "On 31 Dec you are unsubscribed. You can subscribe again at any time.", "mm/closed", true),
      ] },
  ],
};
