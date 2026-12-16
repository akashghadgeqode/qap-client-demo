import type { Action, Api, Journey } from "./types";
import { PERSON } from "../data/person";
import APP_BASE from "../data/app-base.json";

// Sign up: name, email (verified by code), phone (verified by SMS code), create the account, then wait for access.
// Supabase sends and checks both codes; our backend checks the email first and creates the account at the end.

const NOW = "2026-12-11T05:00:00Z";

const supaUser = {
  id: PERSON.id, aud: "authenticated", role: "authenticated", email: PERSON.email, email_confirmed_at: NOW, phone: "",
  app_metadata: { provider: "email", providers: ["email"] }, user_metadata: { full_name: PERSON.name }, created_at: NOW, updated_at: NOW,
};
const session = { access_token: "demo-access-token", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "demo-refresh-token", user: supaUser };
const wrongCode = { $status: 403, $body: { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" } };
const pending = { $pending: true };

const profile = (whitelisted: boolean) => ({
  id: PERSON.id, email: PERSON.email, name: PERSON.name, phone: "+91" + PERSON.phone, qcode: null,
  signup_completed: true, phone_verified: true, whitelisted, is_admin: false, enforce_signup_gate: true,
  onboarding_status: "done", kyc_status: "done", subscribed_algos: [],
});

// Cumulative actions in the real signup form.
const A = {
  name: { do: "type", label: "Enter your full name", value: PERSON.name },
  email: { do: "type", label: "Enter your email address", value: PERSON.email },
  verify: { do: "click", text: "Verify" },
  emailCode: { do: "type", label: "Enter the 6-digit code sent to your email", value: "123456" },
  confirm: { do: "click", text: "Confirm" },
  phone: { do: "type", label: "Enter your 10-digit mobile number", value: PERSON.phone },
  smsCode: { do: "type", label: "Enter the 6-digit code sent by SMS", value: "654321" },
  create: { do: "click", text: "Create account" },
} satisfies Record<string, Action>;
const toEmailSent: Action[] = [A.name, A.email, A.verify];
const toEmailOk: Action[] = [...toEmailSent, A.emailCode, A.confirm];
const toPhoneSent: Action[] = [...toEmailOk, A.phone, A.verify];
const toBothOk: Action[] = [...toPhoneSent, A.smsCode, A.confirm];
const toCreated: Action[] = [...toBothOk, A.create, { do: "wait", ms: 600 }];

const base: Api = {
  // What the signed-in app asks for (notifications, broker status, marketplace…), so the pages after signup have answers.
  ...(APP_BASE as Api),
  "POST /profile/email-exists": { exists: false },
  "POST /dummy/auth/v1/otp": {},
  "PUT /dummy/auth/v1/user": supaUser,
  "GET /dummy/auth/v1/user": supaUser,
  "POST /dummy/auth/v1/logout": {},
  "POST /profile/complete-signup": profile(false),
  "GET /profile/me": profile(false),
};

export const signup: Journey = {
  id: "signup",
  title: "Sign up",
  summary: "Create an account with a verified email and phone number, then wait for Qode to give you access.",
  route: "/signup",
  signedIn: false,
  now: NOW,
  base,
  levers: [
    {
      id: "emailCheck", label: "When you press Verify on the email, the backend…", happy: "new",
      options: [
        { id: "new", label: "Finds no account yet", why: "The email is new, so a 6-digit code is sent to it. The field locks and a code box appears.", api: { "POST /profile/email-exists": { exists: false } } },
        { id: "exists", label: "Finds an account already", why: "This email already has a Qode account, so signing up again is blocked and you are asked to log in instead.", api: { "POST /profile/email-exists": { exists: true } }, stops: true },
        { id: "checkFails", label: "Can't check right now", why: "The account check failed, but the code is still sent so you are not stuck. Any duplicate is caught later.", api: { "POST /profile/email-exists": { $status: 500, $body: { detail: "Email check failed" } } } },
        { id: "slow", label: "Is still checking", why: "While the backend answers, the button waits. Nothing is sent twice.", api: { "POST /profile/email-exists": pending }, stops: true },
        { id: "sendFails", label: "Can't send the code", why: "Too many codes were asked for in a short time. The message comes from the email provider; try again in a bit.", api: { "POST /dummy/auth/v1/otp": { $status: 429, $body: { code: 429, error_code: "over_email_send_rate_limit", msg: "email rate limit exceeded" } } }, stops: true },
      ],
    },
    {
      id: "emailCode", label: "When the email code is checked, it is…", happy: "ok",
      options: [
        { id: "ok", label: "Accepted", why: "The email shows Verified, and the phone number can now be verified.", api: {} },
        { id: "wrong", label: "Wrong or expired", why: "The code did not match or is too old. You can type it again or ask for a new one.", api: {}, stops: true },
      ],
    },
    {
      id: "smsSend", label: "When you press Verify on the phone, the SMS…", happy: "ok",
      options: [
        { id: "ok", label: "Is sent", why: "A 6-digit code is texted to the number. The field locks and a code box appears.", api: {} },
        { id: "fails", label: "Can't be sent", why: "The SMS provider could not send the code. Its message shows under the phone field.", api: { "PUT /dummy/auth/v1/user": { $status: 422, $body: { code: 422, error_code: "sms_send_failed", msg: "Error sending confirmation OTP to provider" } } }, stops: true },
      ],
    },
    {
      id: "smsCode", label: "When the SMS code is checked, it is…", happy: "ok",
      options: [
        { id: "ok", label: "Accepted", why: "Both email and phone are verified, so Create account turns on.", api: {} },
        { id: "wrong", label: "Wrong or expired", why: "The SMS code did not match or is too old. You can type it again or ask for a new one.", api: {}, stops: true },
      ],
    },
    {
      id: "create", label: "When you press Create account, the backend…", happy: "ok",
      options: [
        { id: "ok", label: "Creates the account", why: "Your account is created and you are signed in. New accounts wait for Qode to give access.", api: {} },
        { id: "slow", label: "Is still working", why: "The button stays disabled until the backend answers.", api: { "POST /profile/complete-signup": pending }, stops: true },
        { id: "exists", label: "Says the account exists", why: "An account was already made with these details, so you are asked to log in.", api: { "POST /profile/complete-signup": { $status: 409, $body: { detail: "Account already exists" } } }, stops: true },
        { id: "error", label: "Fails", why: "Something went wrong on our side. The backend's message shows under the button.", api: { "POST /profile/complete-signup": { $status: 500, $body: { detail: "Could not complete signup" } } }, stops: true },
      ],
    },
    {
      id: "access", label: "Qode's team has…", happy: "waiting",
      options: [
        { id: "waiting", label: "Not given access yet", why: "New accounts wait here until the team gives access. The page checks again every minute.", api: { "GET /profile/me": profile(false) } },
        { id: "granted", label: "Given access", why: "Once access is given, you go straight to the marketplace.", api: { "GET /profile/me": profile(true) } },
      ],
    },
  ],
  steps: [
    { id: "open", title: "Open the sign-up page", why: "Signing up needs your name, an email and an Indian mobile number. Both are checked with a one-time code.", play: [], levers: [], doneWhen: { route: ["/signup"] } },
    { id: "email", title: "Verify your email", why: "Before sending a code, the backend checks the email isn't already used.", play: toEmailSent, levers: ["emailCheck"], doneWhen: { call: "POST /dummy/auth/v1/otp" } },
    { id: "emailCode", title: "Enter the email code", why: "The code proves the email is yours.", play: toEmailOk, levers: ["emailCode"], doneWhen: { call: "POST /dummy/auth/v1/verify" } },
    { id: "phone", title: "Verify your phone", why: "The phone can only be verified after the email.", play: toPhoneSent, levers: ["smsSend"], doneWhen: { call: "PUT /dummy/auth/v1/user" } },
    { id: "phoneCode", title: "Enter the SMS code", why: "With both verified, the account can be created.", play: toBothOk, levers: ["smsCode"], doneWhen: { call: "POST /dummy/auth/v1/verify", times: 2 } },
    { id: "create", title: "Create the account", why: "The account is made on Qode's side only now, after both checks.", play: toCreated, levers: ["create"], doneWhen: { call: "POST /profile/complete-signup" } },
    { id: "access", title: "Wait for access", why: "Every new account is reviewed by the team before it can use the platform.", play: toCreated, levers: ["access"], doneWhen: { route: ["/thank-you", "/marketplace"] } },
  ],
  // Supabase checks both codes on one call: the first answer is the email code, the second the SMS code.
  finalize: (api, c) => ({
    ...api,
    "POST /dummy/auth/v1/verify": { $seq: [c.emailCode === "wrong" ? wrongCode : session, c.smsCode === "wrong" ? wrongCode : session] },
  }),
};
