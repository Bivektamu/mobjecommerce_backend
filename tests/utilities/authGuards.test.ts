import { GraphQLError } from "graphql";
import { Request, Response } from "express";
import {
  isAccountRole,
  isFullAdmin,
  isReadAll,
  requireAccountActor,
  requireAdmin,
  requireAuth,
  requireCustomer,
  requireOwnerOrFullAdmin,
  requireOwnerOrReadAll,
  resolveAccountUserId,
  resolveCustomerId,
  resolveReadUserId,
} from "../../utilities/authGuards";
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

describe("role capabilities", () => {
  it("marks only admin as a full admin", () => {
    expect(isFullAdmin(admin)).toBe(true);
    expect(isFullAdmin(customer)).toBe(false);
  });

  it("marks only admin as read-all", () => {
    expect(isReadAll(admin)).toBe(true);
    expect(isReadAll(customer)).toBe(false);
  });

  it("marks only admin and customer as account roles", () => {
    expect(isAccountRole(admin)).toBe(true);
    expect(isAccountRole(customer)).toBe(true);
  });
});

describe("resolveReadUserId", () => {
  it("returns the requested id for an admin or the admin's own when omitted", () => {
    expect(resolveReadUserId(makeContext(admin), "customer-1")).toBe("customer-1");
    expect(resolveReadUserId(makeContext(admin))).toBe("admin-1");
  });

  it("returns the caller id for a customer and rejects another id", () => {
    expect(resolveReadUserId(makeContext(customer))).toBe("customer-1");
    expect(resolveReadUserId(makeContext(customer), "customer-1")).toBe("customer-1");
    expect(getErrorCode(() => resolveReadUserId(makeContext(customer), "customer-2"))).toBe(
      ErrorCode.FORBIDDEN,
    );
  });

  it("throws NOT_AUTHENTICATED for a guest", () => {
    expect(getErrorCode(() => resolveReadUserId(makeContext(null)))).toBe(
      ErrorCode.NOT_AUTHENTICATED,
    );
  });
});

describe("resolveAccountUserId", () => {
  it("allows an admin to target any id", () => {
    expect(resolveAccountUserId(makeContext(admin), "customer-1")).toBe("customer-1");
    expect(resolveAccountUserId(makeContext(admin))).toBe("admin-1");
  });

  it("allows a customer only to target self", () => {
    expect(resolveAccountUserId(makeContext(customer))).toBe("customer-1");
    expect(resolveAccountUserId(makeContext(customer), "customer-1")).toBe("customer-1");
    expect(getErrorCode(() => resolveAccountUserId(makeContext(customer), "customer-2"))).toBe(
      ErrorCode.FORBIDDEN,
    );
  });

  it("throws NOT_AUTHENTICATED for a guest", () => {
    expect(getErrorCode(() => resolveAccountUserId(makeContext(null)))).toBe(
      ErrorCode.NOT_AUTHENTICATED,
    );
  });
});

describe("resolveCustomerId", () => {
  it("returns the caller id for a customer and rejects another id", () => {
    expect(resolveCustomerId(makeContext(customer))).toBe("customer-1");
    expect(resolveCustomerId(makeContext(customer), "customer-1")).toBe("customer-1");
    expect(getErrorCode(() => resolveCustomerId(makeContext(customer), "customer-2"))).toBe(
      ErrorCode.FORBIDDEN,
    );
  });

  it("rejects an admin role with WRONG_USER_TYPE", () => {
    expect(getErrorCode(() => resolveCustomerId(makeContext(admin)))).toBe(
      ErrorCode.WRONG_USER_TYPE,
    );
  });

  it("throws NOT_AUTHENTICATED for a guest", () => {
    expect(getErrorCode(() => resolveCustomerId(makeContext(null)))).toBe(
      ErrorCode.NOT_AUTHENTICATED,
    );
  });
});

describe("requireAccountActor", () => {
  it("returns admin and customer callers", () => {
    expect(requireAccountActor(makeContext(admin))).toEqual(admin);
    expect(requireAccountActor(makeContext(customer))).toEqual(customer);
  });

  it("throws NOT_AUTHENTICATED for a guest", () => {
    expect(getErrorCode(() => requireAccountActor(makeContext(null)))).toBe(
      ErrorCode.NOT_AUTHENTICATED,
    );
  });
});

describe("requireOwnerOrReadAll", () => {
  it("allows an admin regardless of owner", () => {
    expect(requireOwnerOrReadAll(makeContext(admin), "customer-1")).toEqual(admin);
    expect(requireOwnerOrReadAll(makeContext(admin))).toEqual(admin);
  });

  it("allows the matching owner and rejects another customer or missing owner", () => {
    expect(requireOwnerOrReadAll(makeContext(customer), "customer-1")).toEqual(customer);
    expect(getErrorCode(() => requireOwnerOrReadAll(makeContext(customer), "customer-2"))).toBe(
      ErrorCode.FORBIDDEN,
    );
    expect(getErrorCode(() => requireOwnerOrReadAll(makeContext(customer)))).toBe(
      ErrorCode.FORBIDDEN,
    );
  });
});

describe("requireOwnerOrFullAdmin", () => {
  it("allows an admin regardless of owner", () => {
    expect(requireOwnerOrFullAdmin(makeContext(admin), "customer-1")).toEqual(admin);
    expect(requireOwnerOrFullAdmin(makeContext(admin))).toEqual(admin);
  });

  it("allows the matching owner and rejects another customer or missing owner", () => {
    expect(requireOwnerOrFullAdmin(makeContext(customer), "customer-1")).toEqual(customer);
    expect(getErrorCode(() => requireOwnerOrFullAdmin(makeContext(customer), "customer-2"))).toBe(
      ErrorCode.FORBIDDEN,
    );
    expect(getErrorCode(() => requireOwnerOrFullAdmin(makeContext(customer)))).toBe(
      ErrorCode.FORBIDDEN,
    );
  });
});
