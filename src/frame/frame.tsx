import { SHOW, JOURNEY, nativeSetTimeout } from "./boot"; // must stay first: blocks the network before the app loads
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { PERSON } from "../data/person";
import { QodeCoreProvider } from "@qode/core";
import { ToastProvider } from "@qode/ui";
import "@app/index.css";
import { AppLayout } from "@app/layout/AppLayout";
import { SiteLayout } from "@app/layout/SiteLayout";
import { WhitelistGate, WhitelistedOnly } from "@app/layout/WhitelistGate";
import { NotificationToaster } from "@app/layout/NotificationToaster";
import { BrokerLoginPopup } from "@app/components/BrokerLoginPopup";
import { PhonePrompt } from "@app/layout/PhonePrompt";
import { PendingAccessPage } from "@app/pages/PendingAccessPage";
import { LoginPage } from "@app/pages/LoginPage";
import { SignUpPage } from "@app/pages/SignUpPage";
import { AuthCallbackPage } from "@app/pages/AuthCallbackPage";
import { TermsPage } from "@app/pages/TermsPage";
import { MarketplacePage } from "@app/pages/MarketplacePage";
import { AlgoDetailPage } from "@app/pages/AlgoDetailPage";
import { MyAlgosPage } from "@app/pages/MyAlgosPage";
import { ReduceAllocationPage } from "@app/features/withdrawal/ReduceAllocationPage";
import { PortfolioPage } from "@app/pages/PortfolioPage";
import { PositionsPage } from "@app/pages/PositionsPage";
import { OrdersPage } from "@app/pages/OrdersPage";
import { ReportsPage } from "@app/pages/ReportsPage";
import { NotificationsPage } from "@app/pages/NotificationsPage";
import { ProfilePage } from "@app/pages/ProfilePage";
import { BillingPage } from "@app/pages/BillingPage";
import { FeeSchedulePage } from "@app/pages/FeeSchedulePage";
import { HelpPage } from "@app/pages/HelpPage";
import { FaqPage } from "@app/pages/FaqPage";
import { BlogsPage } from "@app/pages/BlogsPage";

const post = (msg: Record<string, unknown>) => parent.postMessage({ type: "qap-demo", ...msg }, "*");

/** Tells the host which page the app is on, so it can show the address. */
function RouteReporter() {
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => { post({ route: loc.pathname + loc.search }); }, [loc.pathname, loc.search]);
  // Sandbox checklist: tell the guide when a step's screen shows (all of its words on screen, on its page).
  const here = loc.pathname + loc.search;
  useEffect(() => {
    if (SHOW.play.length) return; // story mode replays; only the sandbox (no replay) keeps a checklist
    const rules = (JOURNEY?.steps ?? []).flatMap((s) => (s.doneWhen && "text" in s.doneWhen ? [{ id: s.id, ...s.doneWhen }] : []));
    if (!rules.length) return;
    const sent = new Set<string>();
    const check = () => {
      const txt = document.body.innerText;
      for (const r of rules) if (!sent.has(r.id) && (!r.route || here.startsWith(r.route)) && r.text.every((t) => txt.includes(t))) { sent.add(r.id); post({ reached: r.id }); }
    };
    check();
    const t = window.setInterval(check, 400);
    return () => window.clearInterval(t);
  }, [here]);
  // "Continue with Google / Microsoft": skip the provider's page, store the session it would hand back
  // (where supabase-js keeps it) and go to the app's real /auth/callback, which signs in from there.
  useEffect(() => {
    (window as any).__qapDemoOAuth = async (provider: string) => {
      const now = Math.floor(Date.now() / 1000);
      const user = {
        id: PERSON.id, aud: "authenticated", role: "authenticated", email: PERSON.email, phone: "",
        app_metadata: { provider, providers: [provider] }, user_metadata: { full_name: PERSON.name, email: PERSON.email },
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      };
      const session = { access_token: "demo-access-token", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: "demo-refresh-token", provider_token: null, user };
      localStorage.setItem("sb-localhost-auth-token", JSON.stringify(session));
      await new Promise((r) => setTimeout(r, 400)); // a moment, like the provider's page bouncing back
      nav("/auth/callback");
    };
    return () => { delete (window as any).__qapDemoOAuth; };
  }, [nav]);
  return null;
}

// The investor side of the app's route table (App.tsx). Admin routes are left out on purpose.
const InvestorApp = () => (
  <MemoryRouter initialEntries={[SHOW.route]}>
    <RouteReporter />
    <WhitelistedOnly><NotificationToaster /></WhitelistedOnly>
    <WhitelistedOnly><BrokerLoginPopup /></WhitelistedOnly>
    <WhitelistedOnly><PhonePrompt /></WhitelistedOnly>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignUpPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/thank-you" element={<PendingAccessPage />} />
      <Route path="/legal/terms-and-conditions" element={<TermsPage />} />
      <Route element={<WhitelistGate />}>
        <Route element={<AppLayout />}>
          <Route path="/my-algos" element={<MyAlgosPage />} />
          <Route path="/my-algos/:algoId/reduce" element={<ReduceAllocationPage />} />
          <Route path="/portfolio" element={<PortfolioPage />} />
          <Route path="/positions" element={<PositionsPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>
        <Route element={<SiteLayout />}>
          <Route path="/marketplace" element={<MarketplacePage />} />
          <Route path="/algos/:slug" element={<AlgoDetailPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/billing" element={<BillingPage />} />
          <Route path="/billing/fee-schedule" element={<FeeSchedulePage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/blogs" element={<BlogsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/marketplace" replace />} />
    </Routes>
  </MemoryRouter>
);

const root = document.getElementById("root")!;
createRoot(root).render(<StrictMode><QodeCoreProvider><ToastProvider><InvestorApp /></ToastProvider></QodeCoreProvider></StrictMode>);

// ---------- replay: drive the real page to the step's screen (the qap-states step language) ----------
const sleep = (ms: number) => new Promise((r) => nativeSetTimeout(r, ms));
const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const visible = (e: Element) => { const r = (e as HTMLElement).getBoundingClientRect(); return r.width > 0 || r.height > 0; };
async function waitFor<T>(fn: () => T | null | undefined, ms = 10000): Promise<T> {
  const end = performance.now() + ms;
  for (;;) { const v = fn(); if (v) return v; if (performance.now() > end) throw new Error("not found"); await sleep(50); }
}
/** Resolves once the page has stopped changing for `quiet` ms (or after `max`). */
function settle(quiet = 120, max = 2000): Promise<void> {
  return new Promise((res) => {
    let t = nativeSetTimeout(done, quiet); const hard = nativeSetTimeout(done, max);
    const mo = new MutationObserver(() => { clearTimeout(t); t = nativeSetTimeout(done, quiet); });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    function done() { mo.disconnect(); clearTimeout(t); clearTimeout(hard); res(); }
  });
}
const CLICKABLE = "button,a,[role=button],[role=checkbox],[role=tab],label,summary";
// The whole body (pop-ups and toasts live outside #root). within "dialog": only the topmost open dialog.
function scopeFor(within?: string): ParentNode {
  if (within === "alert") { const d = [...document.querySelectorAll<HTMLElement>("[role=alert]")].filter(visible); if (d.length) return d[0]; }
  if (within === "dialog") { const d = [...document.querySelectorAll<HTMLElement>("[role=dialog],[role=alertdialog],dialog[open]")].filter(visible); if (d.length) return d[d.length - 1]; }
  return document.body;
}
function byText(sel: string, text: string, within?: string, allowDisabled = false): HTMLElement | null {
  // Disabled buttons are skipped, so a click waits until the app turns the button on.
  const all = [...scopeFor(within).querySelectorAll<HTMLElement>(sel)].filter(visible).filter((e) => allowDisabled || !(e as HTMLButtonElement).disabled);
  const t = norm(text);
  const name = (e: Element) => norm(e.textContent) || norm(e.getAttribute("aria-label"));
  return all.find((e) => name(e) === t) ?? all.find((e) => norm(e.getAttribute("aria-label")) === t) ?? all.find((e) => name(e).includes(t)) ?? null;
}
function controlFor(label: string, kind: "input" | "check"): HTMLElement | null {
  const t = norm(label);
  for (const l of document.body.querySelectorAll("label")) {
    if (!norm(l.textContent).includes(t)) continue;
    const c = (l.htmlFor && document.getElementById(l.htmlFor)) || l.querySelector("input,textarea,select");
    if (c) return c as HTMLElement;
  }
  const sel = kind === "check" ? "input[type=checkbox],[role=checkbox]" : "input,textarea,select";
  const all = [...document.body.querySelectorAll<HTMLElement>(sel)].filter(visible);
  return all.find((e) => norm(e.getAttribute("aria-label")).includes(t) || norm(e.getAttribute("placeholder")).includes(t) || (kind === "check" && norm(e.textContent).includes(t))) ?? null;
}
function setValue(el: HTMLInputElement | HTMLTextAreaElement, v: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

async function play() {
  post({ phase: "playing" });
  const failed: string[] = [];
  let last: HTMLElement | null = null; // where the last action happened: shown on screen at the end
  await sleep(SHOW.holdTimers ? 300 : 150); await settle();
  for (const s of SHOW.play as any[]) {
    try {
      // A click waits for the button to turn on; a state that clicks a switched-off control (to show why it is off) gets it after 4 s.
      if (s.do === "click") { last = await waitFor(() => byText(CLICKABLE, s.text, s.within), 4000).catch(() => waitFor(() => byText(CLICKABLE, s.text, s.within, true), 2000)); last.click(); }
      else if (s.do === "clickSel") { last = await waitFor(() => [...document.querySelectorAll<HTMLElement>(s.sel)].find(visible)); last.click(); }
      else if (s.do === "type") { last = (await waitFor(() => controlFor(s.label, "input"))) as HTMLElement; setValue(last as HTMLInputElement, String(s.value)); }
      else if (s.do === "check") {
        const c = (await waitFor(() => controlFor(s.label, "check"))) as HTMLInputElement;
        if (!(c.getAttribute("aria-checked") === "true" || c.checked)) c.click();
      } else if (s.do === "select") {
        const el = (await waitFor(() => controlFor(s.label, "input"))) as HTMLSelectElement;
        const opt = [...el.options].find((o) => o.value === String(s.value)) ?? [...el.options].find((o) => norm(o.textContent) === norm(String(s.value)));
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, opt?.value ?? String(s.value));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (s.do === "key") {
        const t = (document.activeElement && document.activeElement !== document.documentElement ? document.activeElement : document.body) as HTMLElement;
        const init = { key: s.key, code: s.key, bubbles: true, cancelable: true };
        t.dispatchEvent(new KeyboardEvent("keydown", init)); t.dispatchEvent(new KeyboardEvent("keyup", init));
      } else if (s.do === "wait") {
        // A wait ends as soon as the page has been quiet for a moment (never later than before, and at most 1.5 s):
        // the clicks already wait for their buttons, and the expected-words wait below catches slow answers.
        const ms = s.ms ?? 300;
        await settle(Math.min(ms, 250), Math.min(ms, 1500));
      }
      else if (s.do === "freeze") {
        // Hold a brief state ("Confirming…"): from here on the app's timers of 300 ms or more never fire.
        (window as any).setTimeout = (fn: any, ms?: number, ...rest: any[]) => ((ms ?? 0) >= 300 ? 0 : nativeSetTimeout(fn, ms, ...rest));
      }
    } catch {
      // The screen took another path: stop replaying here.
      failed.push(`${s.do}:${s.text ?? s.label ?? ""}`);
      break;
    }
    await settle();
  }
  // Words the screen must show (from qap-states): wait a little for slow pages, then report any that never came.
  const gone = () => {
    const extra = [...document.body.querySelectorAll<HTMLElement>("[placeholder],[aria-label]")].map((e) => (e.getAttribute("placeholder") ?? "") + " " + (e.getAttribute("aria-label") ?? "")).join(" | ");
    const typed = [...document.body.querySelectorAll<HTMLInputElement>("input:not([type=checkbox]):not([type=radio]):not([type=hidden]),textarea")].map((e) => e.value).join(" | ");
    const body = (norm(document.body.innerText) + " | " + norm(extra) + " | " + norm(typed)).toLowerCase();
    return SHOW.expectText.filter((t) => !body.includes(norm(t).toLowerCase()));
  };
  // Long pages (Withdraw): bring the part the step is about into view, unless it left the page or sits in a pop-up.
  if (last?.isConnected && !last.closest("[role=dialog],[role=alertdialog],dialog")) last.scrollIntoView({ block: "center" });
  const until = performance.now() + 8000;
  while (gone().length && performance.now() < until) await sleep(50);
  post({ phase: "ready", failed, missingText: gone(), missing: (window as any).__demoMissing ?? [] });
}
// The screen takes keyboard focus when it loads, so hand the host's shortcut keys (arrows, Backspace) up to it, unless the visitor is typing.
window.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !/^(Arrow(Up|Down|Left|Right)|Backspace)$/.test(e.key)) return;
  const el = e.target as HTMLElement | null;
  if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
  post({ key: e.key });
}, true);
void play();
