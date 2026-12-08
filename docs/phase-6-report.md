# Phase 6 report: core flow, responsive sweep, launch checklist

**Result:** all nine steps of the core flow (project.md §2) pass on the e2e-main preview. In step 3, the product owner did the form sign-up by hand, because the bot check stops scripts (see the step 3 note). The responsive sweep found one layout problem, fixed in this PR (the project tab bar at 375 px). Two small items are left for the product owner (see Open).

Run on 2026-12-08 with headless Chromium on **e2e-main at `ac25479`**. That is main `436c093` (P6H-T01, T02 and T03 merged), and it has the same tree as main. Preview: `https://ai-saas-git-e2e-main-nuellitys-projects.vercel.app` (dev database).

Screenshots are on the side branch `pr-assets/p6h-t04` (not for merge), in the folder [`p6h-t04/`](https://github.com/cannabhu/ai-saas/tree/pr-assets/p6h-t04/p6h-t04); the sweep's 84 views are in `p6h-t04/sweep/`.

## 1. Core flow (project.md §2)

| # | Step | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Open the landing page. The app's own chat widget is in the corner. | **Passed** | `LANDING_WIDGET_KEY` is set on the preview to the dev project "Askwell (landing)", which holds `docs/landing-knowledge.md`. The landing loads `/widget.js` and the "Chat with us" button shows bottom right. [step1-landing.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step1-landing.png) |
| 2 | Ask it a product question. It answers from its knowledge. | **Passed** | "How much is Pro?" → "Pro costs $25 a month." [step2-landing-answer.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step2-landing-answer.png) |
| 3 | Sign up. Create a project. Upload a product PDF in Knowledge. | **Passed** (form sign-up by hand, see note) | Created "Lumen Shop" in the UI (Create project dialog). Uploaded `lumen-desk-lamp.pdf` (a one-page product guide) with Upload file. It reached **Ready** in about 10 s. [step3-knowledge-ready.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step3-knowledge-ready.png) |
| 4 | Copy the script tag from Install. Paste it into a plain HTML page. The widget appears. | **Passed** | Copy → "Copied". The clipboard held `<script src="https://ai-saas-git-e2e-main-…/widget.js" data-key="pk_…" defer></script>`. I pasted it into a plain page served from another origin (`https://lumen-shop.example`); the chat button appeared. [step4a-install-copied.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step4a-install-copied.png), [step4b-plain-page.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step4b-plain-page.png) |
| 5 | Ask a question on that page. The answer comes from the PDF. | **Passed** | "How long does the lamp's battery last?" → "The lamp's battery lasts 14 hours on one charge." (14 hours is only in the PDF.) [step5-answer.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step5-answer.png) |
| 6 | Open Conversations. The chat is there. | **Passed** | After Refresh, the list shows the chat with its first message. [step6-conversations.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step6-conversations.png) |
| 7 | Open Customize. Paywall. | **Passed** | "Customize your widget with Pro", form locked, "Upgrade to Pro" → Billing. [step7-paywall.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step7-paywall.png) |
| 8 | Upgrade to Pro with a Clerk Billing test card. Customize unlocks. | **Passed** | Clerk's pricing table → Subscribe → card `4242 4242 4242 4242`, 12/34, 123 → "Payment was successful". The webhook set `accounts.plan = pro` within seconds, and Customize unlocked. [step8a-checkout.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step8a-checkout.png), [step8b-paid.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step8b-paid.png), [step8c-customize-unlocked.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step8c-customize-unlocked.png) |
| 9 | Change the button color. Reload the HTML page. The new color shows. | **Passed** | Saved `#e11d48` (200). On the plain page the button went from `rgb(0, 0, 0)` to `rgb(225, 29, 72)` on the 4th reload, 32 s after the save (the config cache is 60 s). [step9-new-color.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step9-new-color.png) |

There were no page errors on the owner's pages during the run.

**Step 3 note: the sign-up form.** The sign-up form sits behind Clerk's bot protection. In an automated browser it shows Cloudflare's "Verify you are human" challenge, which is built to stop scripts, and I didn't try to get past it. The test account was therefore created through Clerk's API and signed in with a one-time ticket; the rest of step 3 used the UI. UPD-T06 checked the form up to the challenge (it submits, and the challenge shows in the dark theme). To cover the form itself, **the product owner signed up by hand on the e2e-main preview on 2026-12-08**, with email, password and the email code. It passed. Clerk shows the user created and signed in with a verified email. The webhook created the dev `accounts` row (Free) 4 s later, and the sign-up landed on the dashboard. That test account was then deleted from Clerk and the dev database. The launch checklist repeats this check on production (step 9).

Earlier runs failed on the test script, not the app:
- The script typed into the widget before the panel was ready, so Send stayed disabled. It now types key by key and waits for Send.
- The script asked Vercel to set its preview-bypass cookie on every request. On the widget's cookie-less config fetch, that made Vercel redirect in a loop, so the landing widget didn't render. The same request without that header returns 200. The script now asks for the cookie only on page loads.

The run recorded above is the final one, with all nine steps in one go.

## 2. Responsive and state sweep

Every page, at **1280 px and 375 px**, in **dark and light** (the landing, sign-in and sign-up are always dark, so their light-cookie run checks that they stay dark). Each view was checked for page overflow and for any visible element sticking out past the right edge outside a scroller. It was then screenshotted and looked over.

| Page / state | Overflow (4 views) | States |
| --- | --- | --- |
| Landing | none | static preview (no key) |
| Sign in, sign up | none | stay dark with the light cookie |
| Projects | none | empty ("Create your first project"), list |
| Billing | none | Free with Clerk's pricing table, loading |
| Project not found | none | "Project not found" + Back to projects |
| Overview | none | new project, with data |
| Knowledge | none | empty, with a source (Ready chip), loading |
| Conversations | none | empty, with a chat, loading |
| Conversation thread | none | visitor and bot bubbles |
| Conversation not found | none | "Conversation not found" + Back to conversations |
| Customize (Free) | none | paywall + locked form + preview, loading |
| Install | none | steps + snippet, loading |
| Usage | none | meter + reset date, loading |
| Widget panel (`/embed`) | — | answers |

**72 of 72 page views have no overflow.**
- **Loading states:** the page data was delayed during in-app navigation, and every project tab's loading state showed at both widths.
- **Error state:** the dashboard error boundary (`app/dashboard/error.tsx`) can't be triggered on a deployed preview without breaking data. Its tests in `test/dashboard/page.test.tsx` cover it: "Something went wrong" with no error details, and "Try again" retries. The per-page "We couldn't load…" states are covered by each page's tests.
- **Console:** no console or page errors. The only output was PostHog's warning that it drops headless-browser events, and the missing favicon (404, see below).

### Fixed in this PR

- **The project tab bar hid the active tab at 375 px.** The bar scrolls sideways at narrow widths, but it always started at Overview. On Customize, Install and Usage the active tab was off the right edge, and on Conversations it was cut in half, so the page gave no sign of where you were.
  - **Fix:** the bar now scrolls itself so the active tab is in view (with a little room beside it), on load and on every tab change. Only the bar scrolls, not the page, and it jumps instantly (no animation).
  - **Checked on this PR's preview at 375 px:** opening each of the six tabs directly, and tapping Usage → Knowledge → Install, leaves the active tab fully in view with the page at the top. [tabs-fixed-*.png](https://github.com/cannabhu/ai-saas/tree/pr-assets/p6h-t04/p6h-t04)
  - **Tests:** `scrollLeftToReveal` (already visible, right edge, left edge, never past the end), and the bar sets its own `scrollLeft`, not the window's.

### Open (small, not fixed here)

| Issue | Where | Why not here |
| --- | --- | --- |
| `/favicon.ico` returns 404 on every page | app | A product-owner asset (the brand icon). Drop a `favicon.ico` (or `app/icon.png`) into `apps/web/app` and it is served automatically. |
| The landing's chat button is black on the black landing, so it's hard to spot | Landing ([step1-landing.png](https://github.com/cannabhu/ai-saas/blob/pr-assets/p6h-t04/p6h-t04/step1-landing.png)) | It's the Free default color of the landing's Askwell project, not code. On production, upgrade that project's account to Pro and set the button color to the accent `#6A7EFC` in Customize (checklist step 6). |
| Disabled "Save changes" (Free) and Clerk's "Resend (30)" countdown are faint | Customize, the sign-in code step | Disabled controls, which WCAG exempts from contrast. Fine as is. |

## 3. Launch checklist (product owner)

Do these in order. Each item names where the value comes from; none of the values belong in a commit.

1. **Supabase production project.** Create it (free tier).
   - In Authentication → Third-party Auth, add **Clerk** with the production Clerk instance's domain, so Supabase accepts Clerk session tokens (RLS reads `auth.jwt()->>'sub'`).
2. **Apply every migration, in order,** to the prod project with the Supabase CLI, so each version is recorded in the migration history: `supabase link --project-ref <prod ref>`, then `supabase db push`. It applies, in this order:
   1. `20261205180249_core_schema.sql` (creates the `vector` extension, tables and RLS)
   2. `20261205181353_functions.sql`
   3. `20261205194915_knowledge_bucket.sql` (the private `knowledge` bucket)
   4. `20261207212453_storage_cleanup.sql`

   Don't paste the files into the SQL Editor: that doesn't record the versions, and a later `db push` would try to apply them again. (If you already did, record them with `supabase migration repair --status applied 20261205180249 20261205181353 20261205194915 20261207212453`.)
   Then check that `supabase migration list` shows all four on the remote, and that Storage has the `knowledge` bucket.
3. **Clerk production instance.** Set it up:
   - its domain
   - Google sign-in with your own Google OAuth credentials (Clerk requires them in production)
   - **Billing** with a **Pro** plan at **$25/month**, matching §5
   - a **webhook** endpoint `https://<prod domain>/api/clerk/webhook` with the `subscriptionItem.*` events; copy its signing secret
4. **Vercel → Settings → Environment Variables → Production** (project.md §11):
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`: from the **prod** Supabase project
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET`: from the **prod** Clerk instance
   - `OPENAI_API_KEY`, `OPENAI_CHAT_MODEL`
   - `ARCJET_KEY`
   - `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`
   - `NEXT_PUBLIC_APP_URL`: the production URL, so the Install snippet points at it
   - `LANDING_WIDGET_KEY`: set in step 6, once the prod Askwell project exists
5. **Build and promote.** A deployment keeps the variables it was built with, so a `main` build from before step 4 doesn't have them. In Vercel → Deployments, open the latest `main` production deployment, choose **Redeploy** (a new build with the step 4 variables), wait for it to be Ready, then **Promote** it. Automatic promotion is off (project.md §3), so nothing goes live until you promote.
6. **The landing widget.**
   - On the production URL, sign up, create a project named "Askwell", open Knowledge → Paste text, and paste everything below the line in `docs/landing-knowledge.md`.
   - Copy the project's `pk_…` key from its Install page and set it as `LANDING_WIDGET_KEY` for Production.
   - Redeploy the promoted production deployment, wait for it to be Ready, then **Promote** the new one. Until you promote it, the production URL keeps serving the step 5 build, which has no key.
   - Upgrade this account to Pro, so the landing widget gets 2,000 messages a month instead of 100. Then, in Customize, set the button color to the accent `#6A7EFC`, so it stands out on the dark landing (the Free default is black).
7. **Favicon** (optional): add the brand icon to `apps/web/app` (see Open issues).
8. **Check the landing first:** the production URL shows the chat button. If not, the step 6 build isn't promoted yet.
9. **Rerun the nine steps on the production URL.** Launch is done only when all nine pass.
   1. Open the landing: the chat button is in the corner. Ask "How much is Pro?" → $25/month.
   2. Sign up **through the form** (by hand: the bot check stops scripts). Create a project and upload a product PDF.
   3. Copy the Install snippet into a plain HTML page on another origin (for example `npx serve` locally): the button appears. Ask a question the PDF answers.
   4. Conversations shows the chat. Customize shows the paywall.
   5. Billing → Subscribe to Pro. Clerk production charges a real card, so use a real card and cancel (and refund) afterwards. Don't skip it: without the upgrade, the next step can't show that Customize unlocks, and the launch check stays open.
   6. Customize unlocks. Change the button color, save, and reload the HTML page: the new color shows within about a minute.

## Cleanup

- Every test account, project and Clerk user from the sweep, the flow runs and the manual sign-up was deleted (Clerk user first, then the `accounts` row, which cascades). No test rows were left.
- **Kept on purpose:** the dev project "Askwell (landing)" and its Clerk user `askwell-landing-e2e+clerk_test@example.com`, which back `LANDING_WIDGET_KEY` on the e2e-main preview. Delete them if the preview key is removed.
