import { v } from "./helpers";
import type { Journey } from "./types";

export const login: Journey = {
  id: "login",
  title: "Log in",
  summary: "Sign in with a one-time code sent to your email or phone. No passwords.",
  levers: [],
  steps: [
    { id: "open", title: "Open the login page", why: "You can sign in with Microsoft, Google, or a code sent to your email or phone.",
      variants: [v("default", "Login page", "The email tab is open by default.", "inv-auth/login-default")],
      doneWhen: { route: ["/login"] } },
    { id: "email", title: "Ask for a code by email", why: "Before sending a code, Qode checks that the email belongs to a finished account.", ask: "When you press Send code, the backend…",
      variants: [
        v("sent", "Sends the code", "A 6-digit code goes to your inbox and a code box appears.", "inv-auth/login-email-code-sent"),
        v("checkFails", "Can't check, sends anyway", "If the account check itself fails, the code is still sent so you are not stuck.", "inv-auth/login-email-check-failed-sends"),
        v("checking", "Is still checking", "While the backend answers, the button waits.", "inv-auth/login-checking-email", true),
        v("noAccount", "Finds no account", "There is no account for this email yet, so you are offered sign up instead.", "inv-auth/login-no-account-email", true),
        v("sendError", "Can't send the code", "The email provider could not send the code. Its message shows under the button.", "inv-auth/login-send-error", true),
      ],
      doneWhen: { text: ["EMAIL ADDRESS", "Didn't get the code?", "Verify and continue"], route: "/login" } },
    { id: "code", title: "Enter the code", why: "The code proves the email is yours.", ask: "When the code is checked, it is…",
      variants: [
        v("typed", "Ready to verify", "With the code typed, Verify and continue signs you in.", "inv-auth/login-code-typed"),
        v("verifying", "Being checked", "The button waits while the code is checked.", "inv-auth/login-verifying", true),
        v("wrong", "Wrong or expired", "The code did not match or is too old. Type it again or ask for a new one.", "inv-auth/login-verify-error", true),
      ],
      doneWhen: { call: "POST /dummy/auth/v1/verify" } },
    { id: "in", title: "You're in", why: "Signed-in clients land on the marketplace. Accounts still waiting for access are held back.", ask: "Your account is…",
      variants: [
        v("ready", "Ready to use", "You land on the marketplace.", "inv-market/mkt-default"),
        v("waiting", "Still waiting for access", "Until Qode's team gives access, you see the thank-you page instead.", "inv-market/shell-not-whitelisted", true),
        v("incomplete", "From a signup that never finished", "A half-finished signup is signed out and sent back to finish signing up.", "inv-market/shell-incomplete-signup", true),
      ],
      doneWhen: { route: ["/marketplace", "/thank-you"] } },
    { id: "phone", title: "Or log in by phone", why: "The phone tab works the same way with an SMS code.", ask: "When you press Send code, the SMS…",
      variants: [
        v("sent", "Is sent", "A 6-digit code is texted to your number.", "inv-auth/login-phone-code-sent"),
        v("noAccount", "Finds no account", "No account uses this number, so you are offered sign up.", "inv-auth/login-phone-no-account", true),
        v("sendError", "Can't be sent", "The SMS provider could not send the code.", "inv-auth/login-phone-send-error", true),
        v("wrong", "Code is wrong", "The SMS code did not match or is too old.", "inv-auth/login-phone-verify-error", true),
      ],
      doneWhen: { text: ["+91", "Didn't get the code?", "Verify and continue"], route: "/login" } },
  ],
};
