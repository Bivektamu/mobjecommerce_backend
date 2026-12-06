import { GraphQLError } from "graphql";
import { decode, verify, JwtPayload } from "jsonwebtoken";
import { createJwtTokens } from "../../utilities/jwt";
import { CustomJwtPayload, ErrorCode, UserRole } from "../../types";

const ACCESS_SECRET = "jwt-test-access-secret";
const REFRESH_SECRET = "jwt-test-refresh-secret";

const payload: CustomJwtPayload = { id: "user-42", role: UserRole.CUSTOMER };

let originalAccessSecret: string | undefined;
let originalRefreshSecret: string | undefined;

function getErrorCode(fn: () => void): string | undefined {
  try {
    fn();
  } catch (error) {
    return (error as GraphQLError).extensions?.code as string | undefined;
  }
  throw new Error("Expected the call to throw, but it returned normally.");
}

beforeAll(() => {
  originalAccessSecret = process.env.JWT_ACCESS_TOKEN_SECRET;
  originalRefreshSecret = process.env.JWT_REFRESH_TOKEN_SECRET;
  process.env.JWT_ACCESS_TOKEN_SECRET = ACCESS_SECRET;
  process.env.JWT_REFRESH_TOKEN_SECRET = REFRESH_SECRET;
});

afterEach(() => {
  process.env.JWT_ACCESS_TOKEN_SECRET = ACCESS_SECRET;
  process.env.JWT_REFRESH_TOKEN_SECRET = REFRESH_SECRET;
});

afterAll(() => {
  process.env.JWT_ACCESS_TOKEN_SECRET = originalAccessSecret;
  process.env.JWT_REFRESH_TOKEN_SECRET = originalRefreshSecret;
});

describe("createJwtTokens", () => {
  it("returns an access token that verifies with the access secret and carries the payload", () => {
    const { accessToken } = createJwtTokens(payload);

    const verified = verify(accessToken, ACCESS_SECRET) as JwtPayload;
    expect(verified).toMatchObject({ id: "user-42", role: UserRole.CUSTOMER });
  });

  it("returns a refresh token that verifies with the refresh secret and carries only the id", () => {
    const { refreshToken } = createJwtTokens(payload);

    const verified = verify(refreshToken, REFRESH_SECRET) as JwtPayload;
    expect(verified).toMatchObject({ id: "user-42" });
    expect(verified.role).toBeUndefined();
  });

  it("signs the access token for 15 minutes and the refresh token for 7 days", () => {
    const { accessToken, refreshToken } = createJwtTokens(payload);

    const accessClaims = decode(accessToken) as JwtPayload;
    const refreshClaims = decode(refreshToken) as JwtPayload;

    expect(accessClaims.exp! - accessClaims.iat!).toBe(15 * 60);
    expect(refreshClaims.exp! - refreshClaims.iat!).toBe(7 * 24 * 60 * 60);
  });

  it("throws JWT_TOKEN_MISSING when the access secret is not configured", () => {
    delete process.env.JWT_ACCESS_TOKEN_SECRET;

    expect(getErrorCode(() => createJwtTokens(payload))).toBe(ErrorCode.JWT_TOKEN_MISSING);
  });

  it("throws JWT_TOKEN_MISSING when the refresh secret is not configured", () => {
    delete process.env.JWT_REFRESH_TOKEN_SECRET;

    expect(getErrorCode(() => createJwtTokens(payload))).toBe(ErrorCode.JWT_TOKEN_MISSING);
  });

  it("throws a GraphQLError rather than leaking either secret in the message", () => {
    delete process.env.JWT_ACCESS_TOKEN_SECRET;

    let caught: unknown;
    try {
      createJwtTokens(payload);
    } catch (error) {
      caught = error;
    }

    const gqlError = caught as GraphQLError;
    expect(gqlError.message).toBe("Jwt Secret not defined");
    expect(gqlError.message).not.toContain(ACCESS_SECRET);
    expect(gqlError.message).not.toContain(REFRESH_SECRET);
  });
});
