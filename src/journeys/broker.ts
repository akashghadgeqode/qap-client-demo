import { v } from "./helpers";
import type { Journey } from "./types";

export const broker: Journey = {
  id: "broker",
  title: "Connect your broker",
  summary: "Link your broker account so Qode can place trades, and keep its daily login fresh.",
  levers: [],
  // Sandbox: once you connect, the top bar and Profile show the broker connected (answers of the checked states).
  sandboxAfter: ["inv-account/acct-profile-default", "inv-market/shell-broker-connected"],
  // Qode's team picks the broker before you connect, so the profile already names it.
  sandboxStart: { "GET /profile/me": "inv-account/acct-profile-default" },
  steps: [
    { id: "first", title: "Connect your broker", why: "Algos trade through your own broker account, so it has to be connected first.", ask: "When you first sign in, your account…",
      variants: [
        v("ready", "Is ready to connect", "A popup walks you through logging in to your broker.", "inv-market/shell-broker-first-time"),
        v("setup", "Is still being set up", "Qode's team is still setting up your broker link; the popup says so.", "inv-market/shell-broker-keys-missing", true),
      ],
      doneWhen: { call: "POST /broker/first-time-login" } },
    { id: "connected", title: "Broker connected", why: "A green pill at the top shows the broker is connected.", ask: "The broker status…",
      variants: [
        v("ok", "Is connected", "All set: algos can trade.", "inv-market/shell-broker-connected"),
        v("loading", "Is still loading", "The status is being fetched.", "inv-market/shell-broker-status-loading"),
        v("error", "Could not be read", "The status call failed; the app shows it cannot tell for now.", "inv-market/shell-broker-status-error"),
      ],
      doneWhen: { text: ["Broker connected", "Your broker account is connected."] } },
    { id: "expiring", title: "Login running out", why: "Broker logins expire. Qode warns you ahead of time so trading isn't interrupted.", ask: "Your broker login…",
      variants: [
        v("soon", "Expires soon", "A banner counts down the days left.", "inv-market/shell-broker-expiring"),
        v("tomorrow", "Expires tomorrow", "The banner says it ends tomorrow.", "inv-market/shell-broker-expiring-1day"),
        v("expired", "Has expired", "A red banner asks you to log in again.", "inv-market/shell-broker-expired"),
      ],
      later: "Happens about a month after you connect" },
    { id: "renew", title: "Renew the login", why: "Renewing takes you through your broker's login again.", ask: "When you renew, the login…",
      variants: [
        v("expiring", "Is still running", "You can renew early, before it ends.", "inv-market/shell-broker-reconnect-expiring"),
        v("expired", "Has expired", "Renew to start trading again.", "inv-market/shell-broker-reconnect-expired"),
        v("paused", "Expired and paused an algo", "An algo is paused until you log in again; the popup names it.", "inv-market/shell-broker-reconnect-paused"),
      ],
      later: "Only once your login is running out" },
    { id: "profile", title: "See it in your profile", why: "Your profile shows the broker, its login status and your funds.", ask: "Your profile shows…",
      variants: [
        v("ok", "Everything connected", "Verified details, connected broker and funds.", "inv-account/acct-profile-default"),
        v("expired", "Login expired", "The broker card shows the login has expired.", "inv-account/acct-broker-expired"),
        v("none", "No broker yet", "No broker is connected yet.", "inv-account/acct-broker-not-connected"),
        v("noFunds", "Funds not available", "The broker account isn't linked for funds yet.", "inv-account/acct-funds-unavailable"),
      ],
      doneWhen: { route: ["/profile"] } },
  ],
};
