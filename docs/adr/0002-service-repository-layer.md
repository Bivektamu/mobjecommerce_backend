# 0002. Service layer over the models for data access and business rules

**Status**: Accepted
**Date**: 2026-12-05

## Summary

Today every GraphQL resolver talks to Mongoose directly, so the domain rules (cart pricing, token issuance, the default address swap, month over month sales math) only exist inside HTTP handlers. This record adds one service file per domain under a top level `services/` folder. Resolvers keep the auth gate, then call a service. Services run validation, apply the rules, and touch the models. Mongoose models and the Stripe, S3 and JWT helpers stay where they are. Nothing changes on the wire: the GraphQL schema, every response shape, and every error code stay exactly as they are today, which is why the existing smoke suite must pass untouched.

## Context

The backend is one GraphQL API on Express 4 and Apollo Server 4, with Mongoose 8 on MongoDB. Eight domains each have one type definition file and one resolver file. The roadmap (feature 7, Slice 3) calls for a service and repository layer, and its done condition reads: resolvers call services, services call models, the smoke suite stays green.

The current shape of the problem is visible in the resolver files:

- Every resolver imports models and queries them inline. The same "User not found" check, built with `gqlError` and `USER_NOT_FOUND`, is repeated in order, user, payment and auth.
- The auth resolver mixes credential rules, `validateOrThrow` schemas, bcrypt comparison, token creation, cookie writes, Google token verification, and document saves in one file of roughly 250 lines.
- The payment resolver mixes the cart rule, the tax rule, the order write, address string building for Stripe metadata, and a live Stripe call. It is the only place an order is created, so these rules have no test other than through Stripe, which the suite excludes.
- The product resolver mixes the product rules with S3 upload and delete calls.
- The analytics resolver is roughly 250 lines of queries and number math with no seam to test it.

ADR 0001 built the Jest smoke suite that boots the real server against `mongodb-memory-server` and promised the suite stays green through later slices with no change to its public assertions. That promise is the constraint this refactor is measured against: this change must be provably behaviour preserving, not a rewrite. The suite also cannot cover Stripe, S3 or Google, so the rule heavy paths in those domains only get coverage if the rules move somewhere callable without HTTP and without a live client.

Two more constraints come from the project. The build approach is Tracer Bullet, so each domain lands end to end and is verified green before the next begins. And the runtime is TypeScript 5.4 in strict mode with no `any`, so the new layer has to be honestly typed against real Mongoose document types.
## Requirements

User stories:

- As a developer, I want data access and business rules separated from the GraphQL layer, so that rules can be tested directly and storage changes do not touch the API surface.
- As a developer, I want one service per domain, so that there is one obvious home for each domain's logic.
- As the team, I want the existing smoke suite to stay green, so that the refactor is proven not to change behavior.

Acceptance criteria:

- AC-1: A top level `services/` folder exists with one service file per domain: `auth.service.ts`, `user.service.ts`, `product.service.ts`, `order.service.ts`, `review.service.ts`, `wishlist.service.ts`, `analytics.service.ts`, `payment.service.ts`, each exporting named functions.
- AC-2: Every resolver in `gqlSchema/resolvers/` calls a service for both reads and writes. No resolver performs a Mongoose query or imports a model to query it. Type only imports are allowed where needed.
- AC-3: Services take plain domain parameters, not GraphQL argument objects, and return real Mongoose documents. Wide inputs use new domain input types in `types.ts` that the resolver maps to.
- AC-4: Resolvers keep the auth gate and pass the user id into the service. Services run `validateOrThrow` and throw `gqlError` with an `ErrorCode`. Services do not receive `MyContext` for auth and do not set cookies.
- AC-5: External clients stay in `lib/` and `utilities/`. Services call `stripe`, `uploadImage`, and `deleteImages`. `createJwtTokens` is moved out of `middleware/auth.middleware.ts` into a pure `utilities/jwt.ts` so a service can call it without importing Express middleware, while `setCookies` and `resetCookies` stay in the resolver because they need the HTTP response.
- AC-6: The existing Jest smoke suite passes with no changes to its test files or public assertions.
- AC-7: Direct service tests exist for the rule heavy paths: analytics month over month math, order total and tax, the default address swap, and the credential and token path. They call the service directly against the in memory database without HTTP.
- AC-8: Multi write behavior is unchanged by outcome: when a new address is marked as default and other addresses exist, the other default flags are cleared first and the incoming address is then written, leaving exactly one default. When the incoming address is not marked default, it is a single write. Payment still creates the order, then calls Stripe, then saves the intent id, with no transaction introduced.
- AC-9: `npm run typecheck`, `npm run lint`, and `npm run format:check` pass.
- AC-10: Each migration step lands one domain end to end and the full suite is green before the next domain starts.

## Options considered

### How many layers to add

Option A: one service layer, services call models. Chosen. It matches the roadmap wording exactly, and the seam is a plain function call, so a repository layer can be inserted under a service later without a resolver knowing.

- Pros: lowest indirection for a codebase of eight small domains; one place to look for a rule; one place to look for a query.
- Cons: services import Mongoose, so a swap of storage means rewriting service bodies, not just a thin data layer; the word repository in the roadmap title is not honoured literally.

Option B: services plus repositories, one repository per model.

- Pros: data access becomes swappable and each query has a name; services become free of Mongoose.
- Cons: two hops for every call, roughly a dozen repository files that mostly forward to a model method, and argument plumbing that produces nothing the team needs at this size. The real cost is that the tracer bullet would spend most of its budget on file churn instead of rule coverage.

Option C: keep queries in resolvers, extract only the shared rules into helper functions.

- Pros: the smallest possible diff, and the smoke suite is trivially safe.
- Cons: does not meet AC-2 or the roadmap done condition; resolvers stay the place where each domain is assembled, so rules still cannot be tested without HTTP.

### Where the boundary between resolver and service sits

Option A: the resolver keeps the auth gate, the service does everything else. Chosen. The permission check stays visible beside the field it protects, and the service receives a user id, never a context object.

- Pros: reading a resolver still tells you who may call the field; the service has no HTTP knowledge and is callable from a script or a test; a permission bug is localised to the resolver.
- Cons: a caller must remember to gate, so a future resolver that forgets is a real risk. Mitigated by keeping the gate on the first line of every resolver and by the existing smoke assertions on `NOT_AUTHENTICATED` and `WRONG_USER_TYPE`.

Option B: the service takes `MyContext` and gates itself.

- Pros: impossible to call the service without the check.
- Cons: every service function needs an HTTP request object, so AC-4 and AC-7 cannot be met, the check disappears from the resolver surface, and direct tests would have to fabricate a request and a response.

Option C: gate at the Apollo middleware or in GraphQL type directives, keyed on the operation name.

- Pros: one central policy table, hard to bypass.
- Cons: the rule moves away from the field, the current role rules differ per field (admin here, customer there, none elsewhere) so they do not map cleanly to one table, and the code becomes harder to follow while every existing smoke assertion would still pass.

### The service contract

Option A: plain domain parameters in, Mongoose documents out. Chosen. For example `getOrders(limit?)` and `updateOrderStatus(id, status)`. Wide inputs use new domain input types that the resolver maps to, for example `CreateProductData` and `UpdateAddressData`.

- Pros: callable from a test with no GraphQL knowledge; a change in the schema never moves down a layer; documents carry defaults, virtuals and `save()` as they do today.
- Cons: a small amount of mapping code sits in each resolver, and a caller can mutate a returned document and save it, which is loose.

Option B: pass the GraphQL argument objects straight through.

- Pros: almost no code, minimal diff.
- Cons: services become coupled to the GraphQL schema, so renaming a field in a type definition becomes a service change, and the argument names such as `args.input` and `args.id` leak into domain code. It also breaks AC-3.

Option C: plain parameters in, plain mapped result objects out.

- Pros: the graph is decoupled from the database shape and nothing leaks a document.
- Cons: every response would need a mapper, which doubles the surface for eight domains and risks small shape drift against GraphQL fields the smoke suite already asserts on. It also loses document behaviour on the write paths.

### Rollout order

Option A: one domain per step in the order Order, then Review and Wishlist, then User, then Product, then Analytics, then Payment, then Auth last. Chosen. Order is the thinnest honest proof of the pattern, and the two domains that carry live clients (Stripe, Google, JWT cookies) go last, when the pattern is already settled.

- Pros: each step is small, individually revertable, and gated by the full suite; the riskiest code moves against a proven template.
- Cons: the thinnest domain lands first, so the pattern is only proven against wide inputs at step 3 and against external clients at step 6.

Option B: all eight domains in one change.

- Pros: the layer appears at once, with no half migrated state.
- Cons: one large unreviewable diff, and a single failure anywhere forces a full rollback.

Option C: riskiest first, auth and payment.

- Pros: the hard cases set the pattern, so no retrofit is needed later.
- Cons: a failure at that point leaves the pattern unsettled across the whole codebase, and the smoke suite excludes Stripe, so a payment mistake shows up only in production.
## Decision

Introduce one service layer at top level `services/`, one file per domain with named function exports. Resolvers keep the auth gate and pass a user id, then call a service and return its result. Services own validation, business rules and model access, throw `gqlError` with the existing `ErrorCode` values, and return real Mongoose documents. External clients stay in `lib/` and `utilities/`, and cookie writes stay in the resolver. The eight domains migrate one at a time in the order Order, Review plus Wishlist, User, Product, Analytics, Payment, Auth, with the full suite green between steps.

Calls on the open points:

- Function set per service: the set in the tables below, named verb first and derived from today's resolver field operations, plus two order functions that payment needs, `priceCart` and `createPendingOrder`. Runner up: exactly one function per resolver field, which would push the cart and tax rule into the payment service where it cannot be tested without Stripe.
- Barrel files: direct imports, with no per service `index.ts`. Runner up: a barrel per service for shorter paths, which hides the file list that AC-1 makes explicit.
- Type only model imports in resolvers: allowed, queries are not. Runner up: banning all `dataLayer/schema` imports in resolvers and exposing document types again from services, which adds a type indirection for no gain.
- Error parity: services build the same message and code inline that the resolver builds today, with no new `ErrorCode` member and no central error map. Runner up: a domain error class translated to codes at the edge, which moves the code away from the throw site and risks message drift against the smoke assertions.
- Quirks preserved: `updateOrderStatus` still returns `status | undefined` from the `acknowledged` and `modifiedCount` check; `logInAdmin` keeps the plaintext `process.env` comparison; tax stays `Math.round(subTotal * 0.1)`. Runner up: fixing them now, which would mix a behaviour change into a refactor and break AC-6 and AC-8.
- Analytics contract: same plain parameter rule, and it returns computed result objects because there is no document to return. Runner up: leaving analytics inside the resolver, which would break AC-2.
- Direct test location: `tests/services/`, reusing the in memory database through the existing connection hook in `tests/jest.setupAfterEnv.ts` and the existing seeds in `tests/helpers/seed.ts`. Runner up: `tests/utilities`, which is documented as pure unit tests with no database and no server, so a database touching test there would break that rule.
- GraphQL input mapping: the resolver builds the domain object explicitly at the call site, spreading the input where the shapes already agree. Runner up: a generic mapper helper, which is more abstraction than eight call sites justify and hides the mapping a reviewer needs to see.

## Rationale

The size of this codebase argues against a second layer. Eight domains, one deployable, one database, and no plan to swap storage. A repository layer would add a file and a hop per model for the benefit of a future that has not been scheduled, so the seam is placed where it earns its keep: services, called by resolvers, calling models. That seam is also the seam a repository layer would later slot into, since a resolver only knows a function name and a parameter list.

The boundary choice follows one rule: things that need HTTP stay at the edge, and things that need a database stay behind the service. Auth gating needs the request context, so it stays in the resolver, where a reviewer reading a field sees its permission immediately. Cookie writes and cookie clears need the response object, so they stay there too. Everything else, validation included, is domain logic, so it moves. The result is a service that can be called from a test with two strings and no Express objects, which is exactly what AC-7 asks for.

Plain parameters with documents out keeps the change honest. Passing GraphQL argument objects would leave the domain coupled to the schema and would not satisfy AC-3, while mapping everything to plain result objects would double the surface for eight domains and risk shape drift on fields the smoke suite already asserts on. Returning documents keeps defaults, virtuals and `save()` behaving as they do today, which is what makes the multi write paths safe to preserve without touching them.

Ordering by thinnest domain first is a deliberate bet on the tracer bullet. Order has four small operations and no external client, so it proves the resolver shape, the error parity and the test wiring cheaply. Auth and payment carry live clients and are the riskiest to move, so they go last, once the template has survived six rounds of the full suite. The `priceCart` extraction is the one deliberate exception to moving only what a resolver needs: the cart and tax rule is the rule AC-7 names, it belongs to the order domain, and the only alternative would be testing it through Stripe.

## Feature design

### Data model sketch

There is no schema change. No file in `dataLayer/schema/` is edited, no index is added, no field is renamed, and no migration script runs. Services wrap the existing models exactly as the resolvers do today:

| Model | Wrapped by | Notes |
|---|---|---|
| `User` | `user.service.ts`, `auth.service.ts`, and an existence check in `order.service.ts` | The shared `AddressSchema` stays embedded in the user document |
| `Order` | `order.service.ts`, `payment.service.ts`, `analytics.service.ts` | Currency still defaults to AUD in the schema |
| `Product` | `product.service.ts`, `analytics.service.ts`, and a price lookup in `payment.service.ts` | `imgs` stays an embedded array of id and url pairs |
| `Review` | `review.service.ts` | `userId` and `productId` still populate as today |
| `WishList` | `wishlist.service.ts` | Upsert on `userId` stays the write |
| `Counter` | `order.service.ts` through `utilities/getOrderNumber.ts` | The order number sequence is untouched |

Documents continue to be returned as documents, not lean objects, on every path that returns a document today. The one place that already used `lean()` is analytics, and it now returns plain computed objects from the service instead of lean Mongoose shapes, which the GraphQL fields cannot tell apart.

New types in `types.ts`, independent of the GraphQL input types:

- `CreateOrderData`, the wide cart and checkout input: optional `userId`, optional `email`, `items`, `shippingAddress`, and a `billingAddress` without label and default flag.
- `PricedCart`, the priced result: `subTotal`, `tax`, `total`, `orderItems`.
- `CreateProductData` and `UpdateProductData`, the wide product inputs. They reuse the existing `InputProductImg` carrier for images because `utilities/uploadImage.ts` already speaks that shape.
- `CreateUserData` and `UpdateAccountData`, the wide user inputs.
- `UpdateAddressData`, one address plus an optional `id` that decides update versus push.
- `CreateReviewData`, the wide review input.
- `AuthTokens` and the auth result shapes that carry the access token, the refresh token, and the user document or JWT payload.
- Analytics result shapes: sales, orders, users, a sales point with a date and an amount, and a low stock product with a hero image.

### State transitions

Order statuses are unchanged. `OrderStatus` keeps its eight values, `updateOrderStatus` still writes whatever status it is given with no transition rules, no side effects and no guard on the current value, and it still returns the status string only when exactly one document was modified. Two other stateful behaviours are unchanged on purpose: the address `setAsDefault` flag is still a two write swap, and the payment flow still writes the order first, then calls Stripe, then saves the intent id onto the same document. No new state, no new field, no new event.
### API surface

The GraphQL schema is unchanged. No `*.typeDef.ts` file is edited, no field is added, renamed or deprecated, and every input type stays as the client sees it today.

`services/order.service.ts`

| Function | Inputs | Returns | Notes |
|---|---|---|---|
| `getOrders` | `limit?: number` | `OrderDocument[]` | Sorted newest first, limit applied only when given |
| `getUserOrders` | `userId: string` | `OrderDocument[]` | Throws `USER_NOT_FOUND` before querying, using the same `User.findById` lookup as today |
| `getOrderByNumber` | `orderNumber?: string` | `OrderDocument` | `INPUT_ERROR` when the number is missing or matches nothing |
| `updateOrderStatus` | `id: string`, `status: OrderStatus` | `OrderStatus \| undefined` | Undefined unless the write was acknowledged with one document modified |
| `priceCart` | `data: CreateOrderData` | `PricedCart` | Loads products, `INPUT_ERROR` on an empty cart, a missing address or an unknown product; tax is `Math.round(subTotal * 0.1)` |
| `createPendingOrder` | `data: CreateOrderData`, `priced: PricedCart` | `OrderDocument` | Status `PENDING`, customer branch when `userId` is set and guest branch otherwise |

`services/review.service.ts`

| Function | Inputs | Returns | Notes |
|---|---|---|---|
| `getProductReviews` | `productId?: string` | `ReviewDocument[]` | `INPUT_ERROR` when the id is missing, populates the user |
| `getReviews` | none | `ReviewDocument[]` | Populates user and product |
| `createReview` | `data: CreateReviewData` | `ReviewDocument` | Runs the same four field validation schema |
| `updateReview` | `id: string`, `rating: number`, `review: string` | `ReviewDocument \| null` | Validation message stays "Edit Review fields error" |
| `deleteReview` | `id: string` | `{ success: true }` | `NOT_FOUND` when nothing was deleted |

`services/wishlist.service.ts`

| Function | Inputs | Returns | Notes |
|---|---|---|---|
| `getWishListByUserId` | `userId?: string` | `WishListDocument` | `INPUT_ERROR` when missing, `NOT_FOUND` when absent |
| `upsertWishList` | `userId: string`, `products?: WishListProductData[]` | `WishListDocument \| null` | Same upsert with validators on. `WishListProductData` is a new domain type of `{ id: string }` in `types.ts`, not the GraphQL input type |

`services/user.service.ts`

| Function | Inputs | Returns | Notes |
|---|---|---|---|
| `getUsers` | none | `UserDocument[]` | No filter, no sort, as today |
| `getUserById` | `id?: string` | `UserDocument` | `USER_NOT_FOUND` on a missing or unknown id |
| `getUserAddresses` | `userId: string` | `Address[]` | `USER_NOT_FOUND` when the user is gone |
| `getUserAddress` | `userId: string`, `addressId?: string` | `Address` | `NOT_FOUND` when the address id does not match |
| `getUserEmail` | `id?: string` | `string` | `USER_NOT_FOUND` when absent, no auth gate today |
| `createUser` | `data: CreateUserData` | `UserDocument` | Validation, duplicate check with `ALREADY_EXISTS`, bcrypt hash with salt rounds 8 |
| `deleteUser` | `id?: string` | `{ success: true }` | `USER_NOT_FOUND` when nothing was deleted |
| `updateAddress` | `userId: string`, `data: UpdateAddressData` | `true` | Clears the other default flags when a new default is set, then updates or pushes the incoming address, preserving today's order |
| `deleteAddress` | `userId: string`, `addressId?: string` | `true` | `INPUT_ERROR` when the address id is missing |
| `updateAccount` | `userId: string`, `data: UpdateAccountData` | `UserDocument \| null` | Validation, then `USER_NOT_FOUND` when the user is gone, then update with `new: true` |

`services/product.service.ts`

| Function | Inputs | Returns | Notes |
|---|---|---|---|
| `getProducts` | none | `ProductDocument[]` | Unfiltered list |
| `getProductById` | `id?: string` | `ProductDocument \| null` | Null when unknown, which is today's behaviour |
| `createProduct` | `data: CreateProductData` | `ProductDocument` | Duplicate slug check, then `uploadImage` into the environment and category folder |
| `updateProduct` | `id: string`, `data: UpdateProductData` | `ProductDocument \| null` | Deletes dropped images through `deleteImages`, uploads new ones, keeps the mixed image accumulator |
| `deleteProduct` | `id?: string` | `{ success: true } \| undefined` | Undefined when the product is absent, which is today's behaviour |

`services/analytics.service.ts`

| Function | Inputs | Returns | Notes |
|---|---|---|---|
| `getSalesAnalytics` | none | `{ sales: number; changeInSales: number }` | Last 30 days against the 30 before, same rounding and same 100 fallback |
| `getOrderAnalytics` | none | `{ orders: number; changeInOrders: number }` | Counting rule unchanged, including the fallback on an empty previous window |
| `getUserAnalytics` | none | `{ users: number; changeInUsers: number }` | Registration window rule unchanged |
| `getSalesOverTime` | none | `{ date: Date; sales: number }[]` | Groups completed order totals by day |
| `getLowStockProducts` | none | `{ _id: string; title: string; sku: string; quantity: number; heroImg: string }[]` | Threshold of 50 and the first image as hero |
| `getOrdersByCategory` | none | `OrderItemsCategoryCounter[]` | Populates product category and counts items |

`services/payment.service.ts`

| Function | Inputs | Returns | Notes |
|---|---|---|---|
| `createPaymentIntent` | `data: CreateOrderData` | `{ clientSecret: string \| null; orderId: string }` | Calls `priceCart` then `createPendingOrder`, builds the Stripe parameters including the metadata address strings, calls `stripe`, then saves the intent id. The resolver keeps today's first guard (`!email && !userId` gives `INPUT_ERROR` "User Id or email not provided") because it depends on `context.auth`; `priceCart` keeps the later order: empty cart, then missing shipping address, then unknown product |
| `getOrderByPaymentIntent` | `paymentIntentId: string` | `OrderDocument` | `NOT_FOUND` when nothing matches, no auth gate today |

`services/auth.service.ts`

| Function | Inputs | Returns | Notes |
|---|---|---|---|
| `logInAdmin` | `email: string`, `password: string` | `{ accessToken, refreshToken, user: CustomJwtPayload }` | Plaintext env comparison first with `BAD_CREDENTIALS`, then `USER_NOT_FOUND`, then `WRONG_USER_TYPE` |
| `logInUser` | `email: string`, `password: string` | `{ accessToken, refreshToken, user: UserDocument }` | Validation, lowercased lookup, customer role check, bcrypt compare, token rotation saved on the document |
| `logInWithGoogle` | `credential: string` | `{ accessToken, refreshToken, user: CustomJwtPayload }` | Token audience check, create on first sign in, same `GOOGLE_ERROR` paths |
| `changePassword` | `id: string`, `currentPassword: string`, `newPassword: string` | `true` | Validation, bcrypt compare, hash with salt rounds 8 |
| `logOut` | `userId?: string` | `void` | Clears the stored refresh token when a user exists |
| `refreshAccessToken` | `refreshToken?: string` | `{ accessToken, refreshToken, user: CustomJwtPayload }` | `JWT_TOKEN_MISSING` when absent, `TOKEN_REVOKED` when the stored token differs, rotates on success |

`getAuthStatus` stays in the resolver as a gate plus echo, because it reads and writes nothing, so AC-2 has nothing to move.

### Key invariants

- A resolver never queries a model. Model imports in `gqlSchema/resolvers/` are type only, and a grep for a model method call in that folder comes back empty.
- Every service function is callable without an HTTP request. No service parameter is `MyContext`, `Request` or `Response`, and no service writes a cookie.
- Error parity is total: the same `gqlError` message, the same `ErrorCode` member, and the same field error payload on every path the smoke suite asserts, including `USER_NOT_FOUND`, `INPUT_ERROR`, `NOT_FOUND`, `ALREADY_EXISTS`, `BAD_CREDENTIALS`, `WRONG_USER_TYPE`, `VALIDATION_ERROR`, `NOT_AUTHENTICATED`, `JWT_TOKEN_MISSING` and `TOKEN_REVOKED`.
- Services return documents on document paths, so defaults, virtuals and `save()` behave as today. Analytics returns computed objects because it computes numbers.
- Write order is unchanged. The default address swap is still reset then update or push when a new default is set. Payment is still order create, then Stripe, then save. No transaction is introduced.
- The GraphQL schema files are untouched. Any need to edit a type definition means the refactor has drifted.
- Validation stays in the service, so a rule failure produces `VALIDATION_ERROR` with the same field errors under `extensions.extra` as it does today.

### Security model

The auth gate stays in the resolver on the first line of the field, so a reviewer sees the permission next to the thing it protects: `requireAdmin` on the order list, the status update, the user list, the full review list, product writes and every analytics field; `requireCustomer` on address writes, review writes and wishlist; `requireAuth` on user reads, order reads by number, user orders, address reads and deletes, review delete and password change.

Services receive a user id, never a role, and never the context. A service therefore cannot decide who may call it; privilege is decided once, at the edge, and passed in. Admin and customer role rules do not change, and no new role or claim is added.

Paths that have no gate today keep no gate: `userEmail`, product reads, `orderByPaymentIntent`, the two login mutations and the Google sign in. Those gaps are not this change's business and are recorded in the follow up for the security hardening feature.

There is no compliance scope change. No new data store, no new secret, no new personal data field, no change to cookie flags, no change to token lifetimes (15 minute access token, 7 day refresh token at path `/graphql`). The set of records a request can read is identical before and after, because the queries are moved, not rewritten.

### Configuration required

None. No new environment variable, no new package, no new script. Environment variables are still read from `process.env` at use time, Stripe is still constructed in `lib/stripe.ts`, and the test setup file keeps supplying the same dummy values, so the suite needs no change.
### Critical test scenarios

| Scenario | Proves |
|---|---|
| `priceCart` on seeded products returns the summed subtotal, `Math.round(subTotal * 0.1)` as tax, and their sum as total | AC-7, AC-3 |
| `priceCart` throws `INPUT_ERROR` for an empty cart, a missing shipping address, and an unknown product id | AC-7, AC-4 |
| `updateOrderStatus` returns the new status for one modified document and `undefined` when nothing matched | AC-8, AC-3 |
| `getUserOrders` throws `USER_NOT_FOUND` for an id with no user | AC-4 |
| Marking a second address as default clears the earlier flag and leaves exactly one default, with the first address still present. A write where the incoming address is not marked default is a single write | AC-7, AC-8 |
| Analytics month over month math: current and previous windows give the computed percentage, and an empty previous window gives the 100 fallback | AC-7 |
| Auth credential path: a wrong password gives `BAD_CREDENTIALS`, the admin env comparison keeps its plaintext rule, and a user who is not a customer gives `WRONG_USER_TYPE` | AC-7, AC-5 |
| Auth token path: login stores a refresh token on the document, refresh rotates it and returns a new pair, a mismatched stored token gives `TOKEN_REVOKED`, a missing cookie gives `JWT_TOKEN_MISSING` | AC-7, AC-5 |
| Every direct service test imports only the service and the seeds, with no app boot and no HTTP | AC-7, AC-4 |
| The untouched smoke suites for auth, user, product, review, wishlist, order and analytics pass unchanged | AC-6, AC-2 |

## Build plan

Tracer Bullet, one domain per step, in the confirmed order. Each step ends with typecheck, lint, format check, and the full smoke suite green before the next step starts.

1. Order domain. Satisfies AC-1, AC-2, AC-3, AC-4, AC-6, AC-7, AC-8, AC-9, AC-10.
   1. Add `CreateOrderData` and `PricedCart` to `types.ts`. (AC-3)
   2. Create `services/order.service.ts` with `getOrders`, `getUserOrders`, `getOrderByNumber`, `updateOrderStatus`, `priceCart` and `createPendingOrder`. (AC-1, AC-3)
   3. Rewrite `gqlSchema/resolvers/order.resolver.ts` to gate, call and return, and drop the query bearing `Order` and `User` imports. (AC-2, AC-4)
   4. Add `tests/services/order.service.test.ts` covering the pricing and status cases in the scenario table. `priceCart` and `createPendingOrder` have no caller until step 6, so these tests are what keep them honest in the meantime. (AC-7, AC-8)
   5. Run `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm test`. (AC-6, AC-9, AC-10)
2. Review and wishlist domains. Satisfies AC-1, AC-2, AC-3, AC-4, AC-6, AC-9, AC-10.
   1. Add `CreateReviewData` to `types.ts` and create `services/review.service.ts` with `getProductReviews`, `getReviews`, `createReview`, `updateReview` and `deleteReview`. (AC-1, AC-3)
   2. Rewrite `gqlSchema/resolvers/review.resolver.ts` to gate, call and return. (AC-2, AC-4)
   3. Create `services/wishlist.service.ts` with `getWishListByUserId` and `upsertWishList`, and rewrite `gqlSchema/resolvers/wishList.resolver.ts`. Note the spelling: the service file is `wishlist.service.ts` per AC-1 while the resolver keeps its existing name. (AC-1, AC-2, AC-3, AC-4)
   4. Run the four checks. (AC-6, AC-9, AC-10)
3. User domain, including the default address swap. Satisfies AC-1, AC-2, AC-3, AC-4, AC-6, AC-7, AC-8, AC-9, AC-10.
   1. Add `CreateUserData`, `UpdateAccountData` and `UpdateAddressData` to `types.ts`, and create `services/user.service.ts` with the ten functions in the surface table. (AC-1, AC-3)
   2. Rewrite `gqlSchema/resolvers/user.resolver.ts` to gate, map, call and return. The address mutation maps the flat GraphQL input into `UpdateAddressData` with its optional `id`, and the account mutation still gates as admin and still passes the caller's own id. (AC-2, AC-3, AC-4)
   3. Add `tests/services/user.service.test.ts` for the default address swap: one default before, a second address marked default, exactly one default after, and the first address still present. (AC-7, AC-8)
   4. Run the four checks. (AC-6, AC-9, AC-10)
4. Product domain. Satisfies AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-9, AC-10.
   1. Add `CreateProductData` and `UpdateProductData` to `types.ts`, and create `services/product.service.ts` with the five functions, calling `uploadImage` and `deleteImages` from the service. (AC-1, AC-3, AC-5)
   2. Rewrite `gqlSchema/resolvers/product.resolver.ts` to gate, map the wide inputs, call and return, keeping the mixed old and new image accumulator type. (AC-2, AC-3, AC-4)
   3. Run the four checks. No new direct test here: the writes need S3, which the suite excludes on purpose, and the reads are already covered by the product smoke suite. (AC-6, AC-9, AC-10)
5. Analytics domain. Satisfies AC-1, AC-2, AC-3, AC-4, AC-6, AC-7, AC-9, AC-10.
   1. Add the analytics result shapes to `types.ts`, and create `services/analytics.service.ts` with the six read functions, moving the math as it stands. (AC-1, AC-3)
   2. Rewrite `gqlSchema/resolvers/analytics.resolver.ts` as six gate and call fields, and delete the local number math. (AC-2, AC-4)
   3. Add `tests/services/analytics.service.test.ts` for month over month math: seed completed orders dated inside the current window and inside the previous window, assert both percentages and the 100 fallback branch, using dates relative to now because the window comes from `utilities/getDates.ts`. (AC-7)
   4. Run the four checks. (AC-6, AC-9, AC-10)
6. Payment domain. Satisfies AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-8, AC-9, AC-10.
   1. Create `services/payment.service.ts` with `createPaymentIntent` and `getOrderByPaymentIntent`. The create function calls the order service for pricing and for the pending order, builds the Stripe parameters including the metadata address strings with their existing expression, calls `stripe` from `lib/stripe.ts`, then sets the intent id on the returned document and saves it. The order number still comes from `utilities/getOrderNumber.ts` through the order service. (AC-1, AC-3, AC-5)
   2. Rewrite `gqlSchema/resolvers/payment.resolver.ts` to gate nothing where nothing is gated today, call the service and return. (AC-2, AC-4)
   3. Confirm the two call sites now use the pricing and order creation built in step 1, and that the sequence is still create, then Stripe, then save. (AC-8)
   4. Run the four checks. No direct test here: creating an intent needs a live Stripe call, which the suite excludes, and the pricing rule it depends on is already covered in step 1. (AC-6, AC-9, AC-10)
7. Auth domain, last. Satisfies AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-9, AC-10.
   1. Move `createJwtTokens` from `middleware/auth.middleware.ts` into a new pure `utilities/jwt.ts`, leaving `setCookies` and `resetCookies` in the middleware. Add the auth result shapes to `types.ts`, and create `services/auth.service.ts` with the six functions, importing `createJwtTokens` from the utility and using bcrypt in the service. (AC-1, AC-3, AC-5)
   2. Rewrite `gqlSchema/resolvers/auth.resolver.ts` to gate, call, set or reset the cookie, and return. The three login paths call the cookie writer with the returned refresh token, logout calls the clear after the service, and refresh calls the service and sets the new cookie, catching only `TOKEN_REVOKED` to clear the cookie before rethrowing, so the other failure paths do not clear cookies, which matches today. (AC-2, AC-4, AC-5)
   3. Keep `getAuthStatus` as a gate plus echo with no service call, because it reads nothing. (AC-2)
   4. Add `tests/services/auth.service.test.ts` for the credential and token path: seeded admin and customer, the plaintext env comparison kept, `BAD_CREDENTIALS` on a wrong password, `WRONG_USER_TYPE` for the wrong role, a stored refresh token after login, rotation on refresh, `TOKEN_REVOKED` on a mismatch, `JWT_TOKEN_MISSING` with no token, and the password change path. (AC-7, AC-5)
   5. Run the four checks. (AC-6, AC-9, AC-10)
8. Close out. Satisfies AC-2, AC-6, AC-9.
   1. Grep `gqlSchema/resolvers/` for model imports and for model method calls, and confirm every remaining import is type only and no query remains. (AC-2)
   2. Confirm no file under `tests/` outside `tests/services/` was edited, and that the smoke suites still pass unchanged. (AC-6)
   3. Run `npm run typecheck`, `npm run lint`, `npm run format:check` and the full `npm test`. (AC-9)
## Migration plan

Strategy: strangler. Each domain is lifted out of its resolver into a service in place, behind the unchanged GraphQL surface, and the old inline code is deleted in the same step. There is never a period where two code paths answer the same field, so there is no feature flag and no dual write.

Phases: eight, one per domain, in the confirmed order. A phase is complete when the domain has a service file, its resolver is gate, call and return, the direct service test exists where the rule is heavy, and the full suite is green.

Rollback: each phase is one self contained change on its own branch, touching one resolver, one new service file, one optional block in `types.ts`, and one optional test file. Reverting a phase restores the resolver and leaves the other domains untouched, because services do not call each other except through the two order helpers payment uses, which are introduced in the same phase that first needs them. If a phase is reverted after a later phase has landed, revert the later phase first.

Risks:

- Behaviour drift on error codes or messages. Mitigated by the untouched smoke suite plus the direct tests asserting codes, and by keeping the messages inline at the throw site instead of centralising them.
- Auth and payment carry live clients and land last, so a mistake surfaces late in the sequence. Mitigated by making the cookie writes and the Stripe call the smallest possible edits, and by the narrow `TOKEN_REVOKED` catch that keeps the cookie clearing exactly where it is today.
- `priceCart` and `createPendingOrder` exist from step 1 but are not wired until step 6. Mitigated by their direct tests, which run from step 1 onward, and by the fact that an exported function is not dead code to the linter.
- Analytics tests depend on the current date because the window comes from `utilities/getDates.ts`. Mitigated by seeding dates relative to now rather than fixed timestamps.
- Direct tests need a database. They get one from the existing per worker connection in `tests/jest.setupAfterEnv.ts`, which also clears collections before each test, so no new harness code is required and no worker shares data.
- A reviewer may read the word service as permission to refactor the rules. Mitigated by the invariant that behaviour is preserved and by the follow up list, which is where behaviour changes belong.

## Consequences

Gained:

- Every rule the roadmap names can be tested with a database and no HTTP: pricing and tax, the default address swap, the month over month math, and the credential and token path.
- One obvious home per domain, so a reader looking for how an order is priced, or where the refresh token is rotated, has a single file to open.
- Resolvers become readable at a glance: gate, call, return. Permission review gets faster because the gate is the first line.
- The service signature is a seam. A repository layer can be inserted under a service later without a resolver changing.

Traded:

- Services still know Mongoose. A model rename or a storage swap reaches into service bodies, so the decoupling is at the API surface, not at the database.
- Services throw GraphQL errors, so they are transport aware. `gqlError` and `ErrorCode` reach into the layer that is meant to be the domain. This is a deliberate trade for exact error parity, and it is the main cost of skipping a domain error type.
- More files. Eight new service files plus four direct test files, and each resolver gains a few lines of mapping for the wide inputs.
- The most important files change last. Auth and payment are the riskiest and they move at the end, so most of the confidence built during the sequence is confidence in the pattern, not in those two domains.
- Direct tests are integration tests against a real database, so they are slower than pure unit tests and they inherit the harness conventions.

Neutral:

- No new dependency, no new configuration, no schema change, no API change.
- The `getAuthStatus` field keeps no service, which is consistent with services owning data access rather than an exception to it.

## Follow-up

- Partial address update gap. Setting a new default resets the flag on the other addresses in one write, then updates or pushes the incoming address in a second write. If the second write fails, the user is left with no default address. This is unchanged by design and belongs in a decision about atomicity, which would need a replica set in the test harness.
- Order created without a payment intent id. The payment flow writes the order, then calls Stripe, then saves the intent id. If the request dies between the create and the save, a `PENDING` order exists with no intent id and the webhook cannot match it. Also unchanged by design.
- A `services/` section in `AGENTS.md`, covering the resolver gate, the service contract, and the no query rule in resolvers. Owned by `/sync` when this feature ships, not by this change.
- Repositories under services, as a later option. The seam already exists: a service function is the only thing a resolver knows, so a repository can be introduced per model underneath without touching `gqlSchema/`.
- The admin plaintext login belongs to feature 9, security hardening. So do three related gaps this change preserves: `userEmail` has no auth gate, `deleteUser` accepts any authenticated user, and `updateAccount` gates as admin but writes the caller's own record.
- Consider an ESLint `no-restricted-imports` rule that bans runtime `dataLayer/schema` imports in `gqlSchema/resolvers/`, so AC-2 cannot decay after the one time grep in the close out step.