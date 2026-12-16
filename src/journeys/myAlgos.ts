import { v } from "./helpers";
import type { Journey } from "./types";

export const myAlgos: Journey = {
  id: "my-algos",
  title: "My algos & portfolio",
  summary: "Follow your running algo, its returns, any open requests, and your positions and orders.",
  levers: [],
  sandboxFrom: "running",
  steps: [
    { id: "empty", title: "Before your first algo", why: "My Algos stays empty until you deploy one.", later: "Needs an account with no algo yet", variants: [v("empty", "No algo yet", "A link takes you to the marketplace.", "inv-my-algos/mya-empty-no-algo")] },
    { id: "running", title: "Your running algo", why: "Your algo and its portfolio value.", doneWhen: { text: ["Amount Invested", "Current Value"], route: "/my-algos" }, ask: "Your portfolio is…",
      variants: [
        v("live", "Up and loaded", "Value, returns and the strategy picker.", "inv-my-algos/mya-subscribed-live"),
        v("negative", "In a loss", "Losses show in red.", "inv-my-algos/mya-subscribed-negative"),
        v("noMoney", "Still loading figures", "Dashes until the figures arrive.", "inv-my-algos/mya-subscribed-no-money-yet"),
        v("setup", "Being set up", "A new portfolio takes a little time to appear.", "inv-my-algos/mya-portfolio-being-set-up"),
        v("error", "Failed to load", "The portfolio service did not answer.", "inv-my-algos/mya-portfolio-error"),
      ] },
    { id: "pnl", title: "Profit and loss", why: "Returns by month, quarter or year, as percentages or rupees.", doneWhen: { text: ["Q1", "Q2"], route: "/my-algos" }, ask: "You view it…",
      variants: [
        v("quarterly", "Quarterly", "Returns by quarter.", "inv-my-algos/mya-pnl-quarterly"),
        v("rupees", "In rupees", "The same figures in rupees.", "inv-my-algos/mya-pnl-rupees"),
        v("chart", "As a chart", "A chart instead of a table.", "inv-my-algos/mya-pnl-chart"),
      ] },
    { id: "margin", title: "Margin health", why: "If your broker margin falls, Qode warns you before the algo has to stop.", later: "Needs an account whose margin has fallen", ask: "Your margin is…",
      variants: [
        v("ok", "Fine", "No banner.", "inv-my-algos/mya-subscribed-live"),
        v("alert", "Getting low", "An amber alert asks you to add margin.", "inv-my-algos/mya-margin-alert"),
        v("warning", "Low", "A red warning: add margin soon.", "inv-my-algos/mya-margin-warning"),
        v("stopped", "Too low: algo stopped", "The algo was stopped for low margin.", "inv-my-algos/mya-margin-stopped"),
      ] },
    { id: "pending", title: "Open requests", why: "Top-ups and exits you asked for wait here until they apply.", doneWhen: { text: ["No pending requests"], route: "/my-algos" }, ask: "You have…",
      variants: [
        v("none", "Nothing pending", "The Pending tab is empty.", "inv-my-algos/mya-pending-tab-empty"),
        v("topup", "A top-up being processed", "It can't be changed any more.", "inv-my-algos/mya-pending-topup-locked"),
        v("unsub", "An exit waiting", "Your exit takes effect today.", "inv-my-algos/mya-pending-unsubscribe"),
      ] },
    { id: "positions", title: "Positions", why: "Today's positions in your broker account.", doneWhen: { route: ["/positions"] }, ask: "Today's positions…",
      variants: [
        v("book", "Are open", "Every position with its P&L.", "inv-portfolio/pos-xts-all"),
        v("empty", "Are none", "Nothing was traded today.", "inv-portfolio/pos-empty"),
        v("stale", "Are from the last close", "The snapshot is older than the last close.", "inv-portfolio/pos-stale"),
        v("noBroker", "Have no broker", "No broker account is linked.", "inv-portfolio/pos-no-broker"),
        v("error", "Can't be loaded", "The snapshot is not available.", "inv-portfolio/pos-error"),
      ] },
    { id: "orders", title: "Orders", why: "Every order placed today and its status.", doneWhen: { route: ["/orders"] }, ask: "Today's orders…",
      variants: [
        v("day", "A normal day", "Orders with time, price and status.", "inv-portfolio/ord-xts"),
        v("rejected", "Include a rejected order", "Rejected orders show the broker's reason.", "inv-portfolio/ord-irage"),
        v("empty", "None today", "Nothing was ordered today.", "inv-portfolio/ord-empty"),
        v("error", "Can't be loaded", "The snapshot is not available.", "inv-portfolio/ord-error"),
      ] },
  ],
};
