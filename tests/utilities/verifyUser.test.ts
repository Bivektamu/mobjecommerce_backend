import { GraphQLError } from "graphql";
import { sign } from "jsonwebtoken";
import verifyUser from "../../utilities/verifyUser";
import { ErrorCode, UserRole } from "../../types";

const SECRET = "unit-test-access-secret";

function getErrorCode(fn: () => void): string | undefined {
  try {
    fn();
  } catch (error) {
    return (error as GraphQLError).extensions?.code as string | undefined;
  }
  throw new Error("Expected the call to throw, but it returned normally.");
}

describe("verifyUser", () => {
  it("returns the role and id from a valid access token", () => {
    const token = sign({ id: "user-123", role: UserRole.CUSTOMER }, SECRET, { expiresIn: "15m" });

    expect(verifyUser(token, SECRET)).toEqual({ id: "user-123", role: UserRole.CUSTOMER });
  });

  it("drops extra claims and keeps only the verified user fields", () => {
    const token = sign({ id: "admin-1", role: UserRole.ADMIN, email: "leak@example.com" }, SECRET, {
      expiresIn: "15m",
    });

    expect(verifyUser(token, SECRET)).toEqual({ id: "admin-1", role: UserRole.ADMIN });
  });

  it("throws JWT_TOKEN_EXPIRED for an expired token", () => {
    const token = sign({ id: "user-123", role: UserRole.CUSTOMER }, SECRET, { expiresIn: "-1s" });

    expect(getErrorCode(() => verifyUser(token, SECRET))).toBe(ErrorCode.JWT_TOKEN_EXPIRED);
  });

  it("throws JWT_TOKEN_INVALID for a malformed token", () => {
    expect(getErrorCode(() => verifyUser("not-a-jwt", SECRET))).toBe(ErrorCode.JWT_TOKEN_INVALID);
  });

  it("throws JWT_TOKEN_INVALID when the token was signed with another secret", () => {
    const token = sign({ id: "user-123", role: UserRole.CUSTOMER }, "other-secret", {
      expiresIn: "15m",
    });

    expect(getErrorCode(() => verifyUser(token, SECRET))).toBe(ErrorCode.JWT_TOKEN_INVALID);
  });

  it("throws JWT_TOKEN_MISSING when no secret is configured", () => {
    const token = sign({ id: "user-123", role: UserRole.CUSTOMER }, SECRET, { expiresIn: "15m" });

    expect(getErrorCode(() => verifyUser(token, null))).toBe(ErrorCode.JWT_TOKEN_MISSING);
  });
});
