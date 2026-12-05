# Askwell

An AI support chat widget for any website. pnpm monorepo:

| Folder                | What                                                   |
| --------------------- | ------------------------------------------------------ |
| `apps/web`            | Next.js app: landing, dashboard, `/embed`, `/api`      |
| `apps/widget`         | Vanilla TypeScript loader, bundled to `dist/widget.js` |
| `packages/shared`     | Shared contract (types, API shapes, plan limits)       |
| `packages/db`         | Generated Supabase types + pglite test helper          |
| `supabase/migrations` | SQL migrations                                         |

See `docs/project.md` for the product and `docs/plan.md` for the build order.

## Setup

Needs Node 24.15+ (`.nvmrc`) and pnpm (version pinned in `package.json`; `corepack enable` picks it up).

```bash
pnpm install
cp .env.example .env.local   # fill in values when a phase needs them
pnpm dev                     # http://localhost:3000
```

## Checks

All must pass before a PR:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```
