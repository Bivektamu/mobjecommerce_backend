import { GraphQLError } from "graphql";
import { Request, Response } from "express";
import { requireAdmin, requireAuth, requireCustomer } from "../../utilities/authGuards";
import { ErrorCode, MyContext, UserRole, VerifiedUser } from "../../types";

function getErrorCode(fn: () => void): string | undefined {
  try {
    fn();
  } catch (error) {
    return (error as GraphQLError).extensions?.code as string | undefined;
  }
  throw new Error("Expected the call to throw, but it returned normally.");
}

const makeContext = (auth: VerifiedUser | null): MyContext => ({
  req: {} as Request,
  res: {} as Response,
  auth,
});

const admin: VerifiedUser = { id: "admin-1", role: UserRole.ADMIN };
const customer: VerifiedUser = { id: "customer-1", role: UserRole.CUSTOMER };

describe("requireAuth", () => {
  it("returns the signed in user", () => {
    expect(requireAuth(makeContext(customer))).toEqual(customer);
  });

  it("throws NOT_AUTHENTICATED when nobody is signed in", () => {
    expect(getErrorCode(() => requireAuth(makeContext(null)))).toBe(ErrorCode.NOT_AUTHENTICATED);
  });
});

describe("requireAdmin", () => {
  it("returns the signed in admin", () => {
    expect(requireAdmin(makeContext(admin))).toEqual(admin);
  });

  it("throws WRONG_USER_TYPE for a customer", () => {
    expect(getErrorCode(() => requireAdmin(makeContext(customer)))).toBe(ErrorCode.WRONG_USER_TYPE);
  });

  it("throws NOT_AUTHENTICATED when nobody is signed in", () => {
    expect(getErrorCode(() => requireAdmin(makeContext(null)))).toBe(ErrorCode.NOT_AUTHENTICATED);
  });
});

describe("requireCustomer", () => {
  it("returns the signed in customer", () => {
    expect(requireCustomer(makeContext(customer))).toEqual(customer);
  });

  it("throws WRONG_USER_TYPE for an admin", () => {
    expect(getErrorCode(() => requireCustomer(makeContext(admin)))).toBe(ErrorCode.WRONG_USER_TYPE);
  });

  it("throws NOT_AUTHENTICATED when nobody is signed in", () => {
    expect(getErrorCode(() => requireCustomer(makeContext(null)))).toBe(
      ErrorCode.NOT_AUTHENTICATED,
    );
  });
});
