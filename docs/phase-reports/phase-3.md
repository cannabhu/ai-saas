# Phase 3 sign-off

**Result: passed.** Every Phase 3 done-when check passed on a Vercel preview built from `main` at `6be512e` (T04, T05 and T07 merged). Nothing needed fixing.

Checked on 2026-12-06 with headless Chromium. Preview: `https://ai-saas-git-p3k-t08-phase3-signoff-nuellitys-projects.vercel.app`.

## What was tested

| Done-when | Result |
| --- | --- |
| A question about uploaded info gets a correct answer | Passed: 2 of 2 questions answered correctly from the PDF |
| An unrelated question gets "I don't know" | Passed: the exact `I_DONT_KNOW` reply |
| The 21st message in a minute is refused | Passed: messages 1–20 got 200, the 21st got 429 and the friendly message |

## Steps

1. Signed up a throwaway Clerk test user and created a project on the Projects page.
2. On the **Knowledge** page, uploaded `northwind-faq.pdf`: a 1-page, text-based PDF with four made-up facts about a lantern shop. It showed **Ready** 6 seconds after upload.
3. On the **Install** page, copied the snippet with the Copy button and pasted it into a plain HTML page served from another origin (`http://127.0.0.1:8091`).
4. Opened the widget on that page and asked the questions below.
5. Waited 65 seconds for a fresh rate-limit window, then sent 21 messages one after another.

## Questions and answers

| Question | Reply | Expected from the PDF |
| --- | --- | --- |
| How long is the warranty on a lantern? | Every Northwind lantern carries a 7-year warranty. | 7 years ✅ |
| How long does delivery to Iceland take, and what does it cost? | Delivery to Iceland is free and takes 9 business days. | Free, 9 business days ✅ |
| What is the capital of Australia? | I don't know. I can only answer from this site's information, and it doesn't cover that. | The `I_DONT_KNOW` reply ✅ |

Each reply took 2.6–3.4 seconds.

## Rate limit

Messages "Burst test message 1" to "Burst test message 20" were sent over 50 seconds. Each got HTTP 200 and the `I_DONT_KNOW` reply, because the PDF doesn't cover them.

Message 21, at 51 seconds, got **HTTP 429**. The panel showed "You're sending messages too fast. Try again in a minute." It removed the refused message from the list and put its text back in the input, as designed.

## Screenshots

Screenshots are on the side branch `pr-assets/p3k-t08`, which isn't for merge. They are linked in the PR.

## Notes

- **Protected previews.** The widget's public requests (`/api/widget/config`, `/api/widget/chat`) don't send cookies, so Vercel's bypass cookie doesn't reach them. The test browser added the bypass header to those two requests only. Production isn't protected, so this affects testing only. The secret isn't in any code, snippet or report.
- **Test script timing.** On the first try, the script typed into the panel before the page had finished loading, and the Send button stayed disabled. Waiting for the page to load fixed it. A person can't type that fast, so I don't count this as a product bug.

## Cleanup

Deleted the PDF from Storage, both test users' `accounts` rows (their project, source, chunks and conversations are removed with them by cascade), and both Clerk test users. The first, failed script run created one of them. A query afterwards found no rows or files left.

## Repeat it yourself (product owner)

1. Open the preview once with `?x-vercel-protection-bypass=<secret>&x-vercel-set-bypass-cookie=samesitenone`. Or turn off Vercel Authentication for previews while you test. The widget's own requests need that, as explained in Notes.
2. Sign up, create a project, open **Knowledge**, click **Upload file** and pick a small PDF with real text. Wait for **Ready**.
3. Open **Install**, click **Copy**, paste the snippet into an `index.html`, and serve that folder from another origin (for example `npx serve`).
4. Open the page, click **Chat with us**, ask about something in the PDF, then something unrelated.
5. Wait a minute, then send 21 short messages quickly. The 21st shows "You're sending messages too fast. Try again in a minute."
