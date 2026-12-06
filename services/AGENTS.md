# Services

## Overview

One service file per domain. A service owns the validation, the business rules, and the Mongoose access for its domain. A resolver keeps the auth gate, then calls a service and returns its result. There is no separate repository layer; services call the models in `dataLayer/schema/` directly.

## Key files

| File | Owns |
|---|---|
| `auth.service.ts` | Admin and customer login, Google sign in, password change, logout, and refresh token rotation |
| `user.service.ts` | User reads, account updates, and addresses including the default swap |
| `product.service.ts` | Product reads and writes, with S3 image upload and delete |
| `order.service.ts` | Order reads, status updates, cart pricing, and pending order creation |
| `review.service.ts` | Review reads, create, edit, and delete |
| `wishlist.service.ts` | Wishlist read and upsert |
| `analytics.service.ts` | Sales, order, and user analytics, sales over time, low stock, and orders by category |
| `payment.service.ts` | Stripe payment intent and order lookup by payment intent |

## Conventions

- A resolver keeps the gate (`requireAuth`, `requireAdmin`, `requireCustomer`), passes the user id, and calls a service. A service never receives `MyContext`, never reads the request, and never writes a cookie.
- Services take plain domain parameters, not GraphQL argument objects, and return real Mongoose documents. Wide inputs use the `*Data` types in `types.ts`, for example `CreateOrderData` and `UpdateAddressData`, mapped in the resolver.
- Services throw `gqlError` with the existing `ErrorCode` values. Messages and codes match the pre-refactor resolver behavior.
- External clients stay outside the layer: `lib/stripe.ts`, `utilities/uploadImage.ts`, `utilities/deleteImages.ts`, and `utilities/jwt.ts`. Cookie set and clear stay in `middleware/auth.middleware.ts` because they need the HTTP response.
- Preserve behavior. This layer is a move, not a rewrite. The default address swap, the payment order then Stripe then save sequence, and the analytics windows and rounding are unchanged. The direct tests under `tests/services` pin the rule heavy paths.

## Gotchas

- `getUserAddresses` and `getUserAddress` return the Mongoose address subdocument type, not the plain `Address` type, because the schema marks `building` as nullable.
- `getUserOrders` does its own `User.findById` existence check. Do not route it through `user.service.ts`, or the error timing changes.
- `payment.service.ts` calls `priceCart` and `createPendingOrder` from `order.service.ts`. This is the only cross service call.

_Drafted by /sync from the introducing change, worth a quick human pass._
