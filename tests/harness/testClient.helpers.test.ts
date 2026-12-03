import {
  expectNoErrors,
  getApp,
  getErrorCode,
  graphQL,
  logInAsCustomer,
  registerAndLogin,
  registerCustomer,
} from "../helpers/testClient";

const GET_AUTH_STATUS_QUERY = `
  query GetAuthStatus {
    getAuthStatus {
      isLoggedIn
      user {
        role
        id
      }
    }
  }
`;

const REFRESH_TOKEN_MUTATION = `
  mutation RefreshToken {
    refreshToken {
      accessToken
      isLoggedIn
    }
  }
`;

const INTROSPECTION_QUERY = `
  query QueryType {
    __schema {
      queryType {
        name
      }
    }
  }
`;

describe("testClient helpers", () => {
  describe("getApp", () => {
    it("caches the built app so repeated calls share one instance", async () => {
      const first = await getApp();
      const second = await getApp();

      expect(typeof first).toBe("function");
      expect(second).toBe(first);
    });
  });

  describe("graphQL", () => {
    it("round trips a query through the real Apollo server", async () => {
      const response = await graphQL({ query: INTROSPECTION_QUERY });

      expect(response.status).toBe(200);
      expectNoErrors(response);
      expect(response.body.data.__schema.queryType.name).toBe("Query");
    });

    it("forwards an access token so a protected query succeeds", async () => {
      const session = await registerAndLogin({ email: "client.token@example.com" });
      const response = await graphQL({
        query: GET_AUTH_STATUS_QUERY,
        token: session.accessToken,
      });

      expectNoErrors(response);
      expect(response.body.data.getAuthStatus.isLoggedIn).toBe(true);
      expect(response.body.data.getAuthStatus.user.id).toBe(session.userId);
    });

    it("forwards a refresh cookie so a token refresh succeeds", async () => {
      const session = await registerAndLogin({ email: "client.cookie@example.com" });
      const refreshCookie = session.refreshCookie;
      if (!refreshCookie) {
        throw new Error("expected the login helper to return a refresh cookie");
      }

      const response = await graphQL({
        query: REFRESH_TOKEN_MUTATION,
        cookie: refreshCookie,
      });

      expectNoErrors(response);
      expect(response.body.data.refreshToken.accessToken).toBeTruthy();
      expect(response.body.data.refreshToken.isLoggedIn).toBe(true);
    });
  });

  describe("getErrorCode", () => {
    it("returns the GraphQL error code for a failing request", async () => {
      const response = await graphQL({ query: GET_AUTH_STATUS_QUERY });

      expect(getErrorCode(response)).toBe("NOT_AUTHENTICATED");
    });

    it("returns undefined when the response has no errors", async () => {
      const response = await graphQL({ query: INTROSPECTION_QUERY });

      expect(getErrorCode(response)).toBeUndefined();
    });
  });

  describe("expectNoErrors", () => {
    it("throws with the error payload when the response contains errors", async () => {
      const response = await graphQL({ query: GET_AUTH_STATUS_QUERY });

      expect(response.body.errors).toBeDefined();
      expect(() => expectNoErrors(response)).toThrow(/Unexpected GraphQL errors/);
    });

    it("does not throw for a successful response", async () => {
      const response = await graphQL({ query: INTROSPECTION_QUERY });

      expect(() => expectNoErrors(response)).not.toThrow();
    });
  });

  describe("login helpers", () => {
    it("return a session that carries a refresh cookie", async () => {
      const created = await registerCustomer({ email: "client.login@example.com" });
      const session = await logInAsCustomer("client.login@example.com", "Password123!");

      expect(session.userId).toBe(created.id);
      expect(session.email).toBe("client.login@example.com");
      expect(session.accessToken).toBeTruthy();
      expect(session.refreshCookie).toMatch(/^refresh_token=/);
    });
  });
});
