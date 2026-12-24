import { AUTH_OPERATIONS, isAuthOperation } from "../../middleware/rateLimit.middleware";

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
