# GraphQL schema and resolvers

## Overview

Defines the entire GraphQL API. Each domain (auth, user, product, order, review, wishlist, analytics, payment) has one type definitions file and one resolver file. The index files combine them and hand them to Apollo Server.

## Key files

| File | Owns |
|---|---|
| typeDefs/index.typeDef.ts | Combines all domain type definitions into one array |
| resolvers/index.resolver.ts | Combines all domain resolvers and defines the Date scalar |
| typeDefs/global.typeDef.ts | Shared scalars (Date, Upload) and the ReturnType type |
| typeDefs/*.typeDef.ts | One file per domain, exports a gql template string |
| resolvers/*.resolver.ts | One file per domain, exports a Query/Mutation object |

## Conventions

- A resolver file default-exports an object with `Query` and/or `Mutation` keys. Each field is an async function with signature `(_parent: unknown, args, context)`.
- Argument and input shapes live in `types.ts` under the GraphQL resolver section. Type the parent as `unknown` and annotate `args`; do not use `any` in a resolver.
- Context is `MyContext` from `types.ts`: `{ req, res, auth }`. Read the user from `context.auth`, never from headers directly.
- Type definition files default-export a `gql` tagged template string.
- To add a new domain, create a `<name>.typeDef.ts` and `<name>.resolver.ts`, then register both in the matching `index.*.ts` file.
- A resolver keeps the auth gate, then calls a service from `services/` and returns its result. A resolver does not query a Mongoose model. Type only model imports are allowed; queries are not.
- Errors are built with `gqlError(message, ErrorCode.X, fieldErrors?)` from `utilities/graphQLError.ts`, which always sets `extensions.code` and puts field errors under `extensions.extra`.
- Authorization goes through `utilities/authGuards.ts`: `requireAuth` throws `NOT_AUTHENTICATED`, while `requireAdmin` and `requireCustomer` throw `WRONG_USER_TYPE` for the other role. Do not repeat inline checks.
- Form validation runs through `validateOrThrow(validateSchema, message)` from `utilities/validateForm.ts`, which throws `VALIDATION_ERROR` with the field errors under `extra`.
- `Date` and `Upload` are custom scalars. `Date` is defined in `resolvers/index.resolver.ts`; `Upload` comes from `graphql-upload-ts`.

## Gotchas

- GraphQL `ID` arguments are nullable, so `InputId.id` is optional. Guard for a missing id before a lookup, and let TypeScript narrow it.
- In `editProduct`, the image accumulator mixes saved images (`id` and `url`) with freshly uploaded ones (`url` only), so its type is an explicit union rather than a plain image array.
