import { Response } from "express";
import { sign } from "jsonwebtoken";
import { getAuth, resetCookies, setCookies } from "../../middleware/auth.middleware";
import { CustomJwtPayload, ErrorCode, UserRole } from "../../types";

const SECRET = process.env.JWT_ACCESS_TOKEN_SECRET as string;

const payload: CustomJwtPayload = { id: "user-42", role: UserRole.CUSTOMER };

function getErrorCode(fn: () => void): string | undefined {
  try {
    fn();
  } catch (error) {
    return (error as { extensions?: { code?: string } }).extensions?.code;
  }
  throw new Error("Expected the call to throw, but it returned normally.");
}

function makeFakeResponse(): Response {
  return { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response;
}

describe("getAuth", () => {
  it("returns null when no access token is given", () => {
    expect(getAuth(null)).toBeNull();
  });

  it("returns the verified user from a Bearer token", () => {
    const token = sign(payload, SECRET, { expiresIn: "15m" });

    const auth = getAuth(`Bearer ${token}`);

    expect(auth).toEqual({ id: "user-42", role: UserRole.CUSTOMER });
  });

  it("accepts a bare token without the Bearer prefix", () => {
    const token = sign({ id: "admin-7", role: UserRole.ADMIN }, SECRET, { expiresIn: "15m" });

    const auth = getAuth(token);

    expect(auth).toEqual({ id: "admin-7", role: UserRole.ADMIN });
  });

  it("throws JWT_TOKEN_INVALID for a token signed with another secret", () => {
    const tampered = sign({ id: "user-42", role: UserRole.ADMIN }, "attacker-secret", {
      expiresIn: "15m",
    });

    expect(getErrorCode(() => getAuth(`Bearer ${tampered}`))).toBe(ErrorCode.JWT_TOKEN_INVALID);
  });

  it("throws JWT_TOKEN_INVALID for a malformed token", () => {
    expect(getErrorCode(() => getAuth("Bearer not-a-jwt"))).toBe(ErrorCode.JWT_TOKEN_INVALID);
  });

  it("throws JWT_TOKEN_EXPIRED for an expired token", () => {
    const expired = sign(payload, SECRET, { expiresIn: "-1s" });

    expect(getErrorCode(() => getAuth(`Bearer ${expired}`))).toBe(ErrorCode.JWT_TOKEN_EXPIRED);
  });
});

describe("setCookies", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it("sets non-production cookies without secure and with sameSite lax", () => {
    process.env.NODE_ENV = "development";
    const res = makeFakeResponse();

    setCookies(res, "refresh-token-value");

    expect(res.cookie).toHaveBeenCalledWith("refresh_token", "refresh-token-value", {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/graphql",
    });
  });

  it("sets production cookies hardened with secure and sameSite none", () => {
    process.env.NODE_ENV = "production";
    const res = makeFakeResponse();

    setCookies(res, "refresh-token-value");

    expect(res.cookie).toHaveBeenCalledWith("refresh_token", "refresh-token-value", {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/graphql",
    });
  });
});

describe("resetCookies", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it("clears with options mirroring the non-production set options and no maxAge", () => {
    process.env.NODE_ENV = "development";
    const res = makeFakeResponse();

    resetCookies(res);

    expect(res.clearCookie).toHaveBeenCalledWith("refresh_token", {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/graphql",
    });
    expect(res.clearCookie).toHaveBeenCalledTimes(1);
  });

  it("clears with options mirroring the production set options and no maxAge", () => {
    process.env.NODE_ENV = "production";
    const res = makeFakeResponse();

    resetCookies(res);

    expect(res.clearCookie).toHaveBeenCalledWith("refresh_token", {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/graphql",
    });
    expect(res.clearCookie).toHaveBeenCalledTimes(1);
  });
});
