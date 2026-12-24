import type { Request, RequestHandler, Response } from "express";
import { rateLimit } from "express-rate-limit";
import {
  Kind,
  parse,
  type DocumentNode,
  type FragmentDefinitionNode,
  type SelectionSetNode,
} from "graphql";
import { ErrorCode } from "../types";

export const AUTH_OPERATIONS = [
  "logInAdmin",
  "logInUser",
  "logInGoogleUser",
  "createUser",
  "changePassWord",
  "refreshToken",
] as const;

const AUTH_OPERATION_NAMES = new Set<string>(AUTH_OPERATIONS);

export const DEFAULT_RATE_LIMIT = {
  windowMs: 15 * 60 * 1000,
  generalMax: 300,
  authMax: 10,
} as const;

export interface RateLimitConfig {
  windowMs: number;
  generalMax: number;
  authMax: number;
}

function hasAuthFieldInSelectionSet(
  selectionSet: SelectionSetNode,
  fragments: Map<string, FragmentDefinitionNode>,
  visitedFragments: Set<string>,
): boolean {
  for (const selection of selectionSet.selections) {
    if (selection.kind === Kind.FIELD) {
      if (AUTH_OPERATION_NAMES.has(selection.name.value)) return true;
    } else if (selection.kind === Kind.INLINE_FRAGMENT) {
      if (hasAuthFieldInSelectionSet(selection.selectionSet, fragments, visitedFragments)) {
        return true;
      }
    } else if (selection.kind === Kind.FRAGMENT_SPREAD) {
      const name = selection.name.value;
      if (visitedFragments.has(name)) continue;
      const fragment = fragments.get(name);
      if (!fragment) continue;
      visitedFragments.add(name);
      if (hasAuthFieldInSelectionSet(fragment.selectionSet, fragments, visitedFragments)) {
        return true;
      }
    }
  }
  return false;
}

export function isAuthOperation(query: string | undefined): boolean {
  if (!query) return false;

  let document: DocumentNode;
  try {
    document = parse(query);
  } catch {
    return false;
  }

  const fragments = new Map<string, FragmentDefinitionNode>();
  for (const definition of document.definitions) {
    if (definition.kind === Kind.FRAGMENT_DEFINITION) {
      fragments.set(definition.name.value, definition);
    }
  }

  for (const definition of document.definitions) {
    if (definition.kind !== Kind.OPERATION_DEFINITION) continue;
    if (hasAuthFieldInSelectionSet(definition.selectionSet, fragments, new Set<string>())) {
      return true;
    }
  }
  return false;
}

function rateLimitExceededHandler(_req: Request, res: Response): void {
  res.status(429).json({
    errors: [
      {
        message: "Too many requests, please try again later.",
        extensions: { code: ErrorCode.TOO_MANY_REQUESTS },
      },
    ],
  });
}

export function createRateLimiters(overrides: Partial<RateLimitConfig> = {}): {
  general: RequestHandler;
  auth: RequestHandler;
} {
  const windowMs = overrides.windowMs ?? DEFAULT_RATE_LIMIT.windowMs;
  const generalMax = overrides.generalMax ?? DEFAULT_RATE_LIMIT.generalMax;
  const authMax = overrides.authMax ?? DEFAULT_RATE_LIMIT.authMax;

  const general = rateLimit({
    windowMs,
    limit: generalMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitExceededHandler,
  });

  const auth = rateLimit({
    windowMs,
    limit: authMax,
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitExceededHandler,
    skip: (req) => {
      const body = req.body as { query?: unknown } | undefined;
      const query = body?.query;
      return typeof query !== "string" || !isAuthOperation(query);
    },
  });

  return { general, auth };
}
