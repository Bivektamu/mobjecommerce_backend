# Ecommerce Backend

## Stack

- **Language / Runtime**: TypeScript 5.4, Node.js 26 (pinned in `package.json` engines and `.nvmrc`, and used by CI and Vercel)
- **Framework**: Express 4 + Apollo Server 4 (GraphQL over HTTP)
- **Database**: MongoDB via Mongoose 8
- **Key dependencies**: Stripe (payments), AWS S3 (image storage), jsonwebtoken (auth), google-auth-library (Google sign in), bcrypt (password hashing)
- **Package manager**: npm

## Build approach

Tracer Bullet. Each refactor slice lands end to end, verified green against the smoke suite before the next slice begins.

## Commands

```bash
# Install
npm install

# Dev server (nodemon + ts-node on api/index.ts)
npm run dev

# Build to dist/, then run the compiled server
npm run build
npm start

# Checks (also run by the pre commit hook and CI)
npm run typecheck
npm run lint
npm run format:check

# Jest smoke suite (boots the real server against an in memory MongoDB)
npm test

# One-off address book migration script
npm run update:addressBook
```

## ADRs

Stored in `docs/adr/`. Two ADRs: `0001-test-harness.md` (smoke suite) and `0002-service-repository-layer.md` (service layer, accepted).

## Rules

- Everything is TypeScript with strict mode on. Shared types, enums, and interfaces live in `types.ts` at the repo root.
- The backend is a single GraphQL API. Express serves it at `/graphql` via Apollo Server 4 middleware.
- Data access goes through `services/`, one file per domain. A resolver keeps the auth gate and then calls a service; a service owns validation, business rules, and the Mongoose models in `dataLayer/schema/`. There is no separate repository layer.
- Services take plain domain parameters, not GraphQL argument objects, and return Mongoose documents. Wide inputs use the `*Data` types in `types.ts`, mapped in the resolver. Services throw `gqlError` with an existing `ErrorCode` and never receive `MyContext` or write cookies.
- Errors are surfaced as `GraphQLError` with `extensions.code` set to an `ErrorCode` enum member (see `types.ts`).
- Authentication uses JWTs. The access token (15 minutes) is returned to the client; the refresh token (7 days) is stored in an httpOnly cookie at path `/graphql`. Resolvers read the user from `context.auth`. Token creation lives in `utilities/jwt.ts`; the cookie set and clear helpers stay in `middleware/auth.middleware.ts` because they need the HTTP response.
- Environment variables are read from `process.env` at use time (with `!`). Required runtime variables are checked once at server startup by `assertEnv` in `utilities/env.ts`, called from `api/index.ts`, so a missing variable fails fast with one error naming every gap. Secrets live in `.env` (gitignored).
- Product images are uploaded to AWS S3 in `utilities/uploadImage.ts` and deleted via `utilities/deleteImages.ts`.
- Tests live in `tests/` and run with Jest. The smoke suites boot the real Express and Apollo server over HTTP against an in memory MongoDB; direct service tests under `tests/services` call a service against that database without HTTP; helper unit tests under `tests/utilities` import modules directly. See `tests/AGENTS.md`.
- Vercel deploys `api/index.ts` as a serverless function, so it must default-export the request handler. A tracked `public/` folder must exist or the build fails with `STATIC_BUILD_NO_OUT_DIR`, and `main` plus `start` point at `dist/api/index.js`.

## Context files

- [gqlSchema/AGENTS.md](gqlSchema/AGENTS.md) — GraphQL type definitions and resolvers
- [dataLayer/AGENTS.md](dataLayer/AGENTS.md) — Mongoose schemas and the DB connection
- [services/AGENTS.md](services/AGENTS.md) — one service per domain: resolver gate, service contract, model access
- [tests/AGENTS.md](tests/AGENTS.md) — Jest smoke suite, direct service tests, test client, seeds, and isolation rules
