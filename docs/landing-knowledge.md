# Askwell: knowledge for the landing page widget

For the product owner: this is the knowledge for the Askwell project that runs the widget on our own landing page (docs/project.md §6.1). In that project, open Knowledge → Paste text, give it the title "About Askwell", and paste everything below the line. Every fact comes from docs/project.md. If a plan, limit or price changes there, update this file and paste it again.

---

About Askwell

Askwell is an AI support chat widget for any website. A business adds its product info (pasted text or a PDF, Markdown or TXT file), copies one script tag into its site, and gets a chat bot that answers visitor questions from that info.

The chat button on this page is Askwell itself, answering from this text.

How it works

1. Sign up for free.
2. Create a project. Each project is one chat widget for one website.
3. Add knowledge: paste text with a title, or upload a PDF, Markdown or TXT file (up to 10 MB each).
4. Copy the script tag from the Install page and paste it into your website's HTML, just before the closing body tag.
5. Reload your site. A chat button appears in the corner. Visitors click it, ask a question and get an answer from your content.
6. Read every chat in Conversations in the dashboard.

The bot answers only from the knowledge you add. If the answer isn't there, it says it doesn't know.

Pricing

Askwell has two plans: Free and Pro.

Free costs $0. Pro costs $25 a month.

Free includes:
- 1 project
- 100 messages per month per project
- 3 knowledge sources per project (files and pasted texts count together)
- The default widget look: default button color, label and header text, bottom-right position, fade animation
- The "Powered by Askwell" badge is shown

Pro costs $25/month and includes:
- 5 projects
- 2,000 messages per month per project
- 25 knowledge sources per project
- A fully customizable widget: any button color, any corner, a custom button label, a custom header text, and a fade, slide or scale open animation
- The "Powered by Askwell" badge can be hidden

You can start on Free and upgrade to Pro at any time from the Billing page in the dashboard. Payments are handled by Clerk. If you cancel Pro, you keep Pro until the end of the period you paid for.

Installing the widget

The install is one line of code:

<script src="https://your-app-url/widget.js" data-key="pk_your_project_key" defer></script>

The Install page in your dashboard shows your project's own script tag with its key, and a copy button. It works on any website where you can edit the HTML.

Limits and usage

- Message counts reset every month. Each project's Usage tab shows messages used this month and the limit.
- When a project reaches its monthly message limit, the widget tells visitors it can't answer right now until the count resets.
- A visitor can send up to 20 messages a minute. Messages can be up to 1,000 characters.
- Files: PDF, Markdown or TXT, up to 10 MB each.

Customizing the widget (Pro)

On Pro, the Customize page lets you change the button color, the corner it sits in, the button label, the open animation, the header text, and whether the "Powered by Askwell" badge shows. A live preview shows the changes as you type. After you save, reload your site to see the new look.

Not available

Askwell doesn't support Word or spreadsheet uploads, website scraping, live human takeover of chats, or teams with several members on one account.
