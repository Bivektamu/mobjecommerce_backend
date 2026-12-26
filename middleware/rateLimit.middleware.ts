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

export const RATE_LIMIT_ENV = {
  windowMs: "RATE_LIMIT_WINDOW_MS",
  generalMax: "RATE_LIMIT_GENERAL_MAX",
  authMax: "RATE_LIMIT_AUTH_MAX",
} as const;

function parsePositiveInteger(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return parsed > 0 ? parsed : undefined;
}

export function resolveRateLimitConfig(overrides: Partial<RateLimitConfig> = {}): RateLimitConfig {
  const allowEnvOverrides = process.env.NODE_ENV !== "production";
  const fromEnv = (name: string): number | undefined =>
    allowEnvOverrides ? parsePositiveInteger(process.env[name]) : undefined;

  return {
    windowMs: overrides.windowMs ?? fromEnv(RATE_LIMIT_ENV.windowMs) ?? DEFAULT_RATE_LIMIT.windowMs,
    generalMax:
      overrides.generalMax ?? fromEnv(RATE_LIMIT_ENV.generalMax) ?? DEFAULT_RATE_LIMIT.generalMax,
    authMax: overrides.authMax ?? fromEnv(RATE_LIMIT_ENV.authMax) ?? DEFAULT_RATE_LIMIT.authMax,
  };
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
  const { windowMs, generalMax, authMax } = resolveRateLimitConfig(overrides);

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
