# Roadmap

Build approach: Tracer Bullet. Each refactor slice lands end to end, verified green against the smoke suite before the next slice begins.

## At a glance

| # | Feature | Phase | Weight | Needs ADR | Status |
|---|---|---|---|---|---|
| 1 | Tooling and CI baseline | Foundation | medium | no | done |
| 2 | Test harness and smoke suite | Foundation | full | yes | done |
| 3 | Type system overhaul | Slice 1 | medium | no | done |
| 4 | Dead code removal | Slice 1 | lean | no | done |
| 5 | Resolver argument typing | Slice 2 | medium | no | done |
| 6 | Shared auth and error helpers | Slice 2 | lean | no | done |
| 7 | Service and repository layer | Slice 3 | full | yes | done |
| 8 | Build, deploy, and env validation | Slice 3 | medium | yes | planned |
| 9 | Security hardening | Slice 4 | full | yes | planned |

## Foundation

### 1. Tooling and CI baseline · medium · done

Intent: give the project guardrails so every later change is checked.

Done when: ESLint and Prettier run, a typecheck script passes clean, a real build script exists, and pre commit hooks plus CI run them all.

- [x] /develop tooling

Code in eslint.config.mjs, .prettierrc.json, .husky/pre-commit, .github/workflows/ci.yml, and the scripts in package.json.

### 2. Test harness and smoke suite · full · done

Intent: build the safety net that makes the deep restructure safe.

Done when: a test runner boots the server and hits the core GraphQL queries and mutations, all green and runnable in CI.

- [x] Design it (ADR): [0001](../adr/0001-test-harness.md)
- [x] Build it: /develop test harness
  - [x] Refactor server entry into an app and server builder (AC-4)
  - [x] Harness bootstrap: deps, Jest config, in memory DB, test client and seeds, first auth smoke test (AC-1, AC-5)
  - [x] Auth suite: register, login, status, logout, refresh, admin (AC-2)
  - [x] User, product read, review, and wishlist suites (AC-2)
  - [x] Order and analytics suites plus the CI test job (AC-2, AC-3, AC-6)

Code in api/app.ts, jest.config.json, tests/, and the test job in .github/workflows/ci.yml.
- [x] Verify it: /verify test harness
- [x] Test it: /test test harness

## Slice 1

### 3. Type system overhaul · medium · done

Intent: make the shared types honest before touching resolvers.

Done when: types.ts uses primitives and consistent names, typos are fixed, arrays are arrays, and the whole codebase still compiles.

- [x] /develop types

Code in types.ts, utilities/verifyUser.ts, utilities/uploadImage.ts, gqlSchema/resolvers/analytics.resolver.ts, gqlSchema/resolvers/product.resolver.ts, gqlSchema/resolvers/payment.resolver.ts, and dataLayer/schema/Order.ts.

### 4. Dead code removal · lean · done

Intent: delete what is not used.

Done when: the three copy files, the unused apollo-server-express dependency, unused imports, and commented out code are gone.

- [x] /develop cleanup

Code in package.json, eslint.config.mjs, and the resolvers and utilities that lost unused imports, variables, and commented out blocks.

## Slice 2

### 5. Resolver argument typing · medium · done

Intent: remove the 62 any usages so errors surface at compile time.

Done when: every resolver has typed parent and args and no any remains.

- [x] /develop resolver typing

Code in gqlSchema/resolvers/, types.ts, and utilities/validateForm.ts. Tests in tests/utilities/validateForm.test.ts, tests/order/order.smoke.test.ts, and tests/utilities/authGuards.test.ts.

### 6. Shared auth and error helpers · lean · done

Intent: stop repeating auth checks and error wrapping.

Done when: requireAuth and requireAdmin helpers replace the inline checks, and GraphQLError is thrown consistently.

- [x] /develop auth helpers

Code in utilities/authGuards.ts, utilities/graphQLError.ts, utilities/validateForm.ts, and gqlSchema/resolvers/. Tests in tests/utilities/authGuards.test.ts, tests/utilities/graphQLError.test.ts, and tests/utilities/validateForm.test.ts.

## Slice 3

### 7. Service and repository layer · full · done

Intent: move data access out of resolvers into a dedicated layer.

Done when: resolvers call services, services call models, and the smoke suite stays green.

- [x] Design it (ADR): [0002](../adr/0002-service-repository-layer.md)
- [x] Build it: /develop service layer
  - [x] Order slice: `services/order.service.ts`, resolver rewired, pricing and status direct tests (AC-1, AC-2, AC-3, AC-4, AC-7, AC-8)
  - [x] Review and wishlist slices (AC-1, AC-2, AC-3, AC-4)
  - [x] User and product slices, including the default address swap test and S3 backed product writes (AC-1, AC-2, AC-3, AC-4, AC-5, AC-7, AC-8)
  - [x] Analytics slice with month over month direct tests (AC-1, AC-2, AC-3, AC-4, AC-7)
  - [x] Payment and auth slices last, with the `createJwtTokens` move and the credential and token direct tests, then the close out checks (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9)
- [x] Verify it: /verify service layer
- [x] Test it: /test service layer

Code in `services/` (all eight domains), `gqlSchema/resolvers/` (all eight domains rewired), `utilities/jwt.ts`, `types.ts`, and tests under `tests/services/` (order, user, analytics, auth, review, wishlist, product, payment), `tests/utilities/jwt.test.ts`, and `tests/middleware/auth.middleware.test.ts`.

### 8. Build, deploy, and env validation · medium · needs a decision

Intent: make the build and deploy setup consistent and fail fast on missing config.

Done when: the start, build, and main scripts agree, vercel.json is correct, and env vars are validated at startup.

- [ ] /blueprint build deploy

## Slice 4

### 9. Security hardening · full · needs a decision

Intent: fix the plaintext admin login, cookie flags, and rate limiting gaps.

Done when: admin auth no longer uses a plaintext env comparison, cookies are set correctly per environment, and abuse paths are rate limited.

- [ ] /blueprint security hardening

## Legend

- Phase: Foundation, then Slice 1 through Slice 4. Foundation comes first; each slice builds on the one before it.
- Weight: lean, medium, or full. Full features require design review and hardening.
- Needs ADR: yes means the next step is /blueprint; no means /develop directly.
- Status: planned, in progress, done, existing, or dropped.
