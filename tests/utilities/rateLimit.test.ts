import {
  AUTH_OPERATIONS,
  DEFAULT_RATE_LIMIT,
  isAuthOperation,
  resolveRateLimitConfig,
} from "../../middleware/rateLimit.middleware";

describe("isAuthOperation", () => {
  it.each(AUTH_OPERATIONS)("detects a plain %s mutation", (operation) => {
    const query = `mutation { ${operation}(input: {}) { id } }`;

    expect(isAuthOperation(query)).toBe(true);
  });

  it("detects an aliased auth mutation", () => {
    const query = "mutation { attempt: logInUser(input: {}) { accessToken } }";

    expect(isAuthOperation(query)).toBe(true);
  });

  it("detects an auth mutation reached through an inline fragment", () => {
    const query = "mutation { ... on Mutation { logInAdmin(input: {}) { accessToken } } }";

    expect(isAuthOperation(query)).toBe(true);
  });

  it("detects an auth mutation reached through a named fragment", () => {
    const query = `
      mutation {
        ...AuthFields
      }

      fragment AuthFields on Mutation {
        refreshToken {
          accessToken
        }
      }
    `;

    expect(isAuthOperation(query)).toBe(true);
  });

  it("ignores a regular query", () => {
    expect(isAuthOperation("query { getAuthStatus { isLoggedIn } }")).toBe(false);
  });

  it("ignores a regular mutation", () => {
    expect(isAuthOperation("mutation { logOutUser { isLoggedIn } }")).toBe(false);
  });

  it("returns false for an empty or missing query", () => {
    expect(isAuthOperation("")).toBe(false);
    expect(isAuthOperation(undefined)).toBe(false);
  });

  it("returns false for a malformed query", () => {
    expect(isAuthOperation("mutation { logInAdmin(")).toBe(false);
  });
});

describe("resolveRateLimitConfig", () => {
  const ENV_KEYS = [
    "NODE_ENV",
    "RATE_LIMIT_WINDOW_MS",
    "RATE_LIMIT_GENERAL_MAX",
    "RATE_LIMIT_AUTH_MAX",
  ] as const;
  let originalEnv: Record<string, string | undefined>;

  beforeEach(() => {
    originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
    for (const key of ENV_KEYS) delete process.env[key];
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
  });

  it("falls back to the production defaults when nothing is configured", () => {
    process.env.NODE_ENV = "development";

    expect(resolveRateLimitConfig()).toEqual(DEFAULT_RATE_LIMIT);
  });

  it("reads non-production overrides from env", () => {
    process.env.NODE_ENV = "development";
    process.env.RATE_LIMIT_WINDOW_MS = "60000";
    process.env.RATE_LIMIT_GENERAL_MAX = "10000";
    process.env.RATE_LIMIT_AUTH_MAX = "1000";

    expect(resolveRateLimitConfig()).toEqual({
      windowMs: 60_000,
      generalMax: 10_000,
      authMax: 1_000,
    });
  });

  it("prefers explicit overrides over env values", () => {
    process.env.NODE_ENV = "development";
    process.env.RATE_LIMIT_GENERAL_MAX = "10000";

    expect(resolveRateLimitConfig({ generalMax: 2 })).toEqual({
      ...DEFAULT_RATE_LIMIT,
      generalMax: 2,
    });
  });

  it("ignores env overrides in production", () => {
    process.env.NODE_ENV = "production";
    process.env.RATE_LIMIT_WINDOW_MS = "60000";
    process.env.RATE_LIMIT_GENERAL_MAX = "10000";
    process.env.RATE_LIMIT_AUTH_MAX = "1000";

    expect(resolveRateLimitConfig()).toEqual(DEFAULT_RATE_LIMIT);
  });

  it("ignores empty or invalid env values", () => {
    process.env.NODE_ENV = "development";
    process.env.RATE_LIMIT_WINDOW_MS = "abc";
    process.env.RATE_LIMIT_GENERAL_MAX = "0";
    process.env.RATE_LIMIT_AUTH_MAX = "-5";

    expect(resolveRateLimitConfig()).toEqual(DEFAULT_RATE_LIMIT);
  });
});
