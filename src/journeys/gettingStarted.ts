import { v } from "./helpers";
import type { Journey } from "./types";

export const gettingStarted: Journey = {
  id: "getting-started",
  title: "Getting started checklist",
  summary: "New clients see a checklist on My Algos that tracks each step until the first algo goes live.",
  levers: [],
  steps: [
    { id: "s2", title: "Waiting on Qode", why: "After signing up, Qode's team sets up your account.", variants: [v("s2", "Step 2", "The checklist shows what Qode is doing for you.", "inv-my-algos/mya-gs-step2")] },
    { id: "s3", title: "Connect your broker", why: "Next, connect your broker.", variants: [v("s3", "Step 3", "The checklist points you to connect your broker.", "inv-my-algos/mya-gs-step3")] },
    { id: "s4", title: "Choose and deploy", why: "Then pick an algo and deploy it.", variants: [v("s4", "Step 4", "The checklist points you to the marketplace.", "inv-my-algos/mya-gs-step4")] },
    { id: "s5", title: "Algo goes live", why: "Your algo is about to start trading.", variants: [v("s5", "Step 5", "The checklist shows when your algo goes live.", "inv-my-algos/mya-gs-step5")] },
  ],
};
