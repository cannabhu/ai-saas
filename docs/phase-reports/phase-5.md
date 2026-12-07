# Phase 5 sign-off

**Result: the done-when passed** on the e2e-main preview: Free save → 402 → upgrade with a test card → save works → the widget shows the new color on reload. The cancel check passed too. The `upgraded` event reached PostHog too (check 3b). No product bugs were found.

Checked on 2026-12-07 with headless Chromium, on e2e-main at `b787e74` (main `fa41729` with PBC-T01 to T04 merged in), redeployed by the product owner after setting `CLERK_WEBHOOK_SIGNING_SECRET`. Preview: `https://ai-saas-git-e2e-main-nuellitys-projects.vercel.app`.

## What was tested

| # | Check | Result |
| --- | --- | --- |
| 0 | The webhook is configured on e2e-main | **Passed.** An unsigned `POST /api/clerk/webhook` returns **400** `Invalid webhook signature.` (before the setup it returned 500 `Webhook is not configured.`). |
| 1 | Free: Customize save is refused with 402 and an upgrade prompt | **Passed.** Customize shows "Customize your widget with Pro" and the form is locked. A `PATCH /api/projects/:id/config` with a new color from the owner's session returns **402** `payment_required` ("Upgrade to Pro to customize your widget."). "Upgrade to Pro" links to `/dashboard/billing`. |
| 2 | Billing: upgrade with Clerk's test card | **Passed.** Clerk's pricing table showed Free (Active, $0) and Pro ($25/month). Subscribe opened Clerk's checkout (Development mode). Paid with `4242 4242 4242 4242`, 12/34, 123: "Payment was successful! Total paid $25.00, Visa ⋯ 4242". |
| 3a | The webhook sets `accounts.plan = 'pro'` | **Passed.** The account row read `pro` **1 s** after the payment succeeded (checked in the dev database). The billing page showed **Pro** without a manual reload. |
| 3b | `upgraded` appears in PostHog | **Passed.** One `upgraded` event in PostHog 794505 at **2026-12-07 10:06:22.601 UTC**, `plan = pro`, distinct_id `user_3N8oF3GYKhI9iKsLJG67erMSOcm` (confirmed with HogQL by Jim). It was stored at 10:21:16, about 15 minutes late, because of the project's ingestion lag (see Notes). The same user also has `signed_up` (10:05:58) and `project_created` (10:06:01). |
| 4 | Pro: Customize save works | **Passed.** The form is unlocked. Saving color `#e11d48` with the "Powered by" badge off returned **200** with the new config (`buttonColor: "#e11d48"`, `showBadge: false`). |
| 5 | The widget on a plain page on another origin shows the new color on reload, badge hidden | **Passed.** The page (`https://shop-p5.example`, only the install snippet) loaded the widget **before** the save: black button. After the save I reloaded every 10 s. The button turned `rgb(225, 29, 72)` (= `#e11d48`) on the 7th load, **65 s** after the save, which fits the config's 60 s cache. The open panel had no "Powered by" badge. |
| 6 | Cancel in the account portal keeps Pro until the period ends | **Passed.** Manage subscription → Clerk's drawer → Cancel subscription → confirm ("You can keep using 'Pro' features until January 7, 2027"). Clerk's Backend API then showed the Pro item `active` with `canceled_at` set and `period_end` = 2027-01-07, and the free item `upcoming`. 30 s later `accounts.plan` was still `pro`, and the billing page still showed Pro. |

No page errors on any owner page during the run.

## Steps

1. Created a fresh Clerk test user and signed in (sign-in ticket). The `accounts` row started as `free`. Created the project "Phase 5 sign-off".
2. Opened **Customize**: upgrade prompt, locked form. Sent a save with a new color: 402.
3. Clicked **Upgrade to Pro** → **Billing**. Clicked **Subscribe** on Pro, paid with the test card, then clicked **Continue**.
4. Watched `accounts.plan` in the dev database: `pro` 1 s later. Billing showed Pro.
5. Opened the shop page on another origin with the install snippet: black widget button.
6. On **Customize**, set the color to `#e11d48`, turned the badge off, clicked **Save changes**: 200 and "Saved. Your widget shows the new look within a minute."
7. Reloaded the shop page until the button turned red (65 s), opened the panel: no badge.
8. On **Billing**, clicked **Manage subscription** → **Cancel subscription** → confirmed. Checked Clerk and the database: still Pro until 2027-01-07.

## Screenshots

On the side branch `pr-assets/pbc-t05` (not for merge), folder `phase-5/`:

1. `01-customize-free.png`: Customize on Free (upgrade prompt, locked form)
2. `02-billing-free.png`: Billing on Free with Clerk's pricing table
3. `04-checkout-filled.png`: checkout with the test card
4. `05-checkout-result.png`: "Payment was successful"
5. `06-billing-pro.png`: Billing on Pro after the webhook
6. `07-customize-saved.png`: Customize saved as Pro
7. `08-widget-shop.png`: the widget on the shop page, red, no badge
8. `09-manage-pro.png`, `10-cancel-confirm.png`: the subscription drawer and the cancel confirmation
9. `12-billing-after-cancel.png`: Billing still Pro after the cancel

## Notes

- **The "Updating your plan…" state didn't show** after checkout, because the webhook had already landed (1 s) by the time the page loaded. The page saw Pro and dropped `?upgrade=pending`. That state is covered by PBC-T03's tests.
- **After a cancel, the page doesn't say Pro is ending.** Our plan card and Clerk's pricing table both still show Pro as active; only Clerk's drawer and its confirmation say "until January 7, 2027". That's correct by §6.10 (Pro until the period ends), but an owner might like an "Ends on …" line. **Follow-up**, not a bug.
- **Widget label font.** On a plain page with no styles, the widget button's label renders in a monospace font (screenshot 7). Cosmetic and outside this phase's checks; **follow-up** for Phase 6 polish.
- **PostHog lags 5 to 15 minutes.** This project stores events 5 to 15 minutes after they're sent (per the lead's HogQL check on 2026-12-07; for this run's `upgraded` event the delay was about 15 minutes). Wait about 15 minutes after an action before checking for its event.
- **The earlier "no ingestion" finding was wrong.** An earlier version of this report marked check 3b BLOCKED, because PostHog appeared to have received nothing since 2026-12-06 19:09 UTC. That was the lag, not an outage: this run's events (`signed_up` 10:05:58, `project_created` 10:06:01, `upgraded` 10:06:22) are all stored. The lead closed it as no bug, and PBC-T06 replaced the bug hunt with this report fix.
- **Headless browsers send no PostHog events.** In plain headless Chromium, posthog-js drops every event because the user agent looks like a bot (console: "Events are being dropped because the user agent looks like a bot"). Automated runs like this one therefore record no page views. The server-side `upgraded` event isn't affected. To see the client requests, I hid the headless markers in the test browser only; no app code changed.
- **Not tested here: the period end.** The `subscriptionItem.ended` → `free` path only runs when the paid period ends (2027-01-07). PBC-T01's signed-payload tests cover it.
- **Setup needed first.** The product owner created the Clerk webhook endpoint for e2e-main (with the bypass parameter, `subscriptionItem.*` events), set `CLERK_WEBHOOK_SIGNING_SECRET` for Preview and redeployed e2e-main. My sandbox also needed access to Stripe's domains for the checkout.
- **Before the webhook was set up**, a partial run on 2026-12-06 passed checks 1, 2 (up to the checkout opening), 4 and 5 with the plan set to Pro by hand. This run replaces it.
- **Protected previews.** As in Phases 3 and 4, the test browser sent the Vercel bypass header on the widget's requests. The secret isn't in any code, snippet or report.

## Cleanup

Deleted the Clerk test user (which also ends its test subscription), then its `accounts` row, which cascades to the project and its widget config. 45 s later there was no account row, no project, and no other test account left. Clerk could still send a late `subscriptionItem.ended` for the deleted user, which would create a `free` account row with no projects. I re-checked before opening the PR (see the PR). The users from the 2026-12-06 partial and dry runs were deleted the same way.

## Repeat it yourself (product owner)

1. Turn off Vercel Authentication for previews while you test (Vercel → Settings → Deployment Protection), and back on after. The widget calls the app without cookies, so on a protected preview it can't load.
2. On e2e-main, sign up a new user, create a project, and open **Customize**: it's locked. Optionally try a save from the browser console with `fetch('/api/projects/<id>/config', {method:'PATCH', headers:{'Content-Type':'application/json'}, body:'{"buttonColor":"#e11d48"}'})`: 402.
3. Put the project's install snippet in a plain `index.html` on another origin (for example `npx serve`) and open it: black button.
4. **Billing** → **Subscribe** on Pro → pay with `4242 4242 4242 4242`, any future date, any CVC → **Continue**. The card shows Pro within a few seconds.
5. **Customize** → pick a color, untick the badge → **Save changes**. Reload your page: the new color shows within about a minute, with no badge in the panel.
6. In PostHog, find `upgraded` for your user (allow about 15 minutes for it to show up). Then **Billing** → **Manage subscription** → **Cancel subscription**: you stay on Pro until the period ends.
