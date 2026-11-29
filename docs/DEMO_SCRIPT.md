# StudyStreak demo script (under 3 minutes)

**Toggle Wars: Flagsmith Experimentation Hackathon, Track 01: Test Something Real.** Team Havoc.

Ground rule: **only say what the screen shows.** Do not state or imply a winning variant unless Flagsmith's results page
shows a conclusive result at the time of recording. If the results show "Collecting data" or "Inconclusive", say so;
that is an honest and valid outcome.

## Before recording

- [ ] The deployed app (or `npm run build && npm start` locally) loads the plain or social-proof button.
- [ ] Two windows are open on the site, one showing **control** and one showing **social proof**.
  - **Private windows of the same browser share one set of cookies**, so they get the same visitor ID and the same
    variant. Use two separate browsers or browser profiles instead.
  - To get a different variant in a window, delete the `studystreak_visitor_id` cookie (DevTools → Application →
    Cookies) and reload. Repeat until you have both.
  - Flagsmith decides the variant, so you cannot pick it.
- [ ] Every visitor ID, click and signup you make against Production is counted there. Keep test visits to a minimum.
- [ ] DevTools → Network is open in one window, filtered to `events.api.flagsmith.com`.
- [ ] The Flagsmith dashboard is open on the flag, **Metrics**, and the **Simulation** experiment's results page.
- [ ] `/supplementary-analysis` is open.
- [ ] Note down the exact numbers shown in Flagsmith at recording time. Do not prepare numbers in advance.

## Script (under 3 minutes)

### 0:00–0:20 · The problem and hypothesis (screen: landing page)

> "Students know daily study works, but starting is hard. StudyStreak's landing page has one job: get a hesitant student
> to press Sign Up. Our hypothesis: showing social proof next to the button increases completed signups by at least 10%
> relative to a plain button."

### 0:20–0:50 · The two variants (screen: the two browser windows side by side)

> "One multivariate Flagsmith flag, `study_streak_social_proof`, assigns each anonymous visitor to a variant. Control
> gets the plain button; social proof adds '1,240 students joined this week'. That number is demonstration copy, and the
> footer says so. It is the only difference: the button never moves, and if Flagsmith is unavailable the plain button
> appears without being counted."

### 0:50–1:20 · Events (screen: one window with DevTools → Network)

Point at `$flag_exposure`, click **Sign Up** and point at `signup_clicked`, then submit a test name and email.

> "When the variant is actually shown, the SDK records an exposure. The first click sends `signup_clicked`. The demo
> signup stores nothing; our server sends `signed_up` to Flagsmith with the same anonymous ID, and only shows success
> once Flagsmith accepts it."

### 1:20–2:15 · Flagsmith (screen: Flagsmith dashboard)

1. **Metrics:** "Signup completion, from `signed_up`, is the primary metric. Click-through is secondary. Time to click
   is Informational, because Flagsmith's Mean counts non-clickers as zero."
2. **Simulation experiment:** show 100% rollout, the 50/50 split and the results. Read out only what is shown:

   > "The hackathon allows simulated traffic, so we ran 1,000 scripted visitors through a separate Simulation
   > environment, with Flagsmith assigning every variant. Here is what Flagsmith shows."

   Read out the lift, interval and win probability exactly as shown.
   - If the interval crosses zero, or Flagsmith does not call a winner: "That is inconclusive, so we don't call a
     winner."

### 2:15–2:40 · Supplementary check (screen: `/supplementary-analysis`)

> "This page, clearly labelled simulated, re-runs the analysis on the same synthetic dataset as a pipeline check. We set
> the true rates at 10% and 12%; it recovers 10.2% and 12.8%, a 90.4% probability that social proof is better: below our
> 95% bar, so inconclusive. The traffic split checks out."

### 2:40–2:55 · Conclusion (screen: landing page)

> "Simulated visitors say nothing about real students, and the Production experiment hasn't run yet. What we built is a
> correct experiment, ready for real traffic: one flag, real events, deterministic assignment and honest statistics."

## Likely judge questions

| Question                                                            | Answer                                                                                                                                                                                                      |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How do you know both variants are identical apart from the message? | A test asserts the button markup is byte-identical across variants and that the message space is the same height in every state. The browser check showed the button in the same position and size in both. |
| What if a visitor sees the variant before flags load?               | Nothing variant-specific is shown until Flagsmith answers, and after 3 seconds the plain button is shown with no exposure recorded.                                                                         |
| Could a signup be counted twice?                                    | Signup completion is an Occurrence metric, so each visitor counts at most once, even if an event is retried.                                                                                                |
| Why is time-to-click Informational?                                 | Flagsmith's Mean counts non-clickers as 0 s, so a variant with more clickers looks slower. The supplementary page shows the clicker-only figures.                                                           |
| Why Bayesian?                                                       | Flagsmith's engine is Bayesian. Our supplementary analysis uses a Beta-Binomial model so the two use the same concepts: credible intervals and win probability, no p-values.                                |
| Is the 1,240 real?                                                  | No. It is static demonstration copy, disclosed in the footer, the README and this demo.                                                                                                                     |
