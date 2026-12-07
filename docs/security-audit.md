# §9 security audit (P6H-T01) — DRAFT, in progress

Audited against main at 28f9def. Rows marked TODO are not yet audited.

| Rule | Verdict | Evidence |
| --- | --- | --- |
| Plan bypass | Pass (draft) | The plan is read on the server via `ensureAccount` (lib/accounts/ensure-account.ts:48) in projects POST, knowledge POST, upload-url and config PATCH; chat reads the plan from `accounts` by key (lib/chat/data.ts:22). Tests: api/projects/routes "creates the project with the plan's limit, read on the server"; config/route "refuses a Free owner's change with 402"; widget chat "counts with the limit of the owner's plan, read on the server". |
| Tenant leak | Pass (draft) | Owner reads use `createOwnerClient`; service writes follow `getOwnedProject` (config/route.ts:33, knowledge routes, finalize:282). `match_chunks` filters by `project_id` (functions.sql). Tests: db rls "owner A sees only their own rows", functions "never returns another project's chunks", route 404 tests. |
| Database API | Pass (draft); gap in tests | RLS on with grants in the migration (core_schema.sql:127-191); anon gets nothing; TRUNCATE is never granted. Functions: invoker with `search_path=''`; definer only for `owned_*_ids`. Aggregates are off on dev (no `pgrst.db_aggregates_enabled` on authenticator). **Test gap:** functions.test.ts checks a hard-coded function list, so a new public function isn't checked automatically. Planned: a catch-all pglite test under test/security/audit. |
| Public key abuse | Pass (draft) | Public routes look up by `public_key` only and return config fields only (lib/widget/get-widget-config.ts:31). Test: widget config "looks the project up by public key only". |
| Cost abuse | Pass (draft) | Arcjet 20/min (chat) and 120/min (config) per key + IP (lib/arcjet/client.ts); `consume_message` runs before OpenAI; message length is in the shared schema. Arcjet fails open, but the quota still caps cost. |
| Prompt injection (visitor) | Pass (draft) | `detectPromptInjection` in LIVE mode; system prompt rules (lib/chat/prompt.ts). Test: chat "prompt injection → message_blocked, not counted". |
| Prompt injection (documents) | Pass (draft) | `DATA_NOT_INSTRUCTIONS_RULE`; `neutralize()` strips `</documents>`. |
| File upload | Pass (draft) | upload-url checks the extension and declared size; finalize checks the real size and PDF magic bytes; the bucket is private with size and MIME limits. Note: the bucket migration comment says keys are `<project>/<source>/<name>`, but the code uses `<project>/<uuid>.<ext>` (doc drift only). |
| XSS | Pass (draft) | No `dangerouslySetInnerHTML`, `innerHTML` or `insertAdjacentHTML` in app/, components/, lib/ or apps/widget/src. Tests: chat-panel "renders messages as text, never HTML". |
| CORS | Pass (draft); gap in tests | Widget routes send `ACAO: *` (tested). **Gap:** no test asserts that owner routes send no `Access-Control-Allow-Origin`. |
| postMessage | Pass (draft) | The loader checks `event.origin` and `event.source` (apps/widget/src/panel.ts:164) and posts to `appOrigin`, never `*`. The embed bridge is tested ("never *"). |
| Clickjacking | TODO | next.config.ts headers; test/embed/headers.test.ts still to review. |
| Webhook | Pass (draft) | `verifyWebhook` runs before the body is read (app/api/clerk/webhook/route.ts:25). Tests: bad, missing, tampered and stale signatures → 400. |
| Secrets | TODO | boundaries tests exist; the widget bundle build + grep is still to run. |

## §8 routes — TODO: a 401/404 table per route (most are covered by existing route tests).
## Fails so far: none found.
