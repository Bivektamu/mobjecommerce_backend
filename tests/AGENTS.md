# Test suite

## Overview

Jest smoke suite that boots the real Express and Apollo server over HTTP and talks to an in memory MongoDB. It is the regression net for the restructure slices described in `docs/roadmap/roadmap.md`. Tests go through supertest into `/graphql`, so cookies, CORS, middleware, resolvers, and Mongoose are all exercised for real. External services stay out of the suite on purpose.

## Key files

| File | Owns |
|---|---|
| `jest.config.json` (repo root) | ts-jest preset, roots at `tests/`, 30 second timeout |
| `global-setup.ts` | Starts `mongodb-memory-server` (binary pinned to 7.0.14) and exports `TEST_MONGO_URI` |
| `global-teardown.ts` | Stops the in memory MongoDB |
| `jest.setup.ts` | Dummy JWT, admin, URI, and Stripe env values so no real secrets are needed |
| `jest.setupAfterEnv.ts` | Connects each worker to its own database and clears it before every test |
| `helpers/testClient.ts` | GraphQL client over supertest plus register, login, admin, and error helpers |
| `helpers/seed.ts` | Direct model seeds for users, products, orders, reviews, and wishlists |
| `<domain>/*.smoke.test.ts` | One suite per domain: auth, user, product, review, wishlist, order, analytics |
| `services/*.service.test.ts` | Direct service tests: call the service against the in memory database, no server boot |
| `middleware/*.test.ts` | Auth middleware unit tests: token reading and the cookie helpers |
| `utilities/*.test.ts` | Pure unit tests for helpers (auth guards, error factory, form validation, JWT creation); no server boot |

## Conventions

- Import `createServer` from `api/app.ts` through the test client. Never import or run `api/index.ts`, which starts a listener.
- Every test file seeds its own data. The database is cleared before each test, so files do not depend on each other or on run order.
- Each Jest worker uses its own database named `ecommerce_test_<workerId>`, which keeps parallel files isolated.
- Authenticate through the real `createUser`, `logInUser`, and `logInAdmin` mutations rather than minting tokens.
- Use `expectNoErrors` and `getErrorCode` for responses so failures show the GraphQL error code.
- Unit tests under `tests/utilities` import the module under test directly. They do not boot the server or touch MongoDB; keep that separation so they stay fast.
- Direct service tests under `tests/services` call the service against the in memory database with no HTTP. Use them for rule heavy logic: pricing, the default address swap, analytics math, and the auth token path. Thin query services stay covered by the smoke suites.

## Commands

```bash
npm test                          # whole suite
npx jest tests/auth               # one domain
npx jest --config jest.config.json --runInBand   # serial run
```

## Gotchas

- Excluded on purpose, because they need live services: `createProduct` and `editProduct` (S3), `createPaymentIntent` and `orderByPaymentIntent` (Stripe), and `logInGoogleUser` (Google). The Google code exchange and ID token verification paths are covered directly in `tests/services/auth.service.test.ts` with a mocked `OAuth2Client`.
- The first run downloads the MongoDB binary. CI caches `~/.cache/mongodb-binaries` to keep it fast.
- `autoIndex` is off in tests to mirror production, where the unique `googleId` index would reject users without a Google id.

_Drafted by /sync from the introducing change, worth a quick human pass._
