import { ErrorCode, MyContext, UserRole, VerifiedUser } from "../types";
import gqlError from "./graphQLError";

/**
 * Returns the signed in user, or throws NOT_AUTHENTICATED.
 */
export const requireAuth = (context: MyContext): VerifiedUser => {
  if (!context.auth) {
    throw gqlError("User not authenticated", ErrorCode.NOT_AUTHENTICATED);
  }
  return context.auth;
};

/**
 * Returns the signed in admin, or throws NOT_AUTHENTICATED or WRONG_USER_TYPE.
 */
export const requireAdmin = (context: MyContext): VerifiedUser => {
  const auth = requireAuth(context);
  if (auth.role !== UserRole.ADMIN) {
    throw gqlError("User not authorized", ErrorCode.WRONG_USER_TYPE);
  }
  return auth;
};

/**
 * Returns the signed in customer, or throws NOT_AUTHENTICATED or WRONG_USER_TYPE.
 */
export const requireCustomer = (context: MyContext): VerifiedUser => {
  const auth = requireAuth(context);
  if (auth.role !== UserRole.CUSTOMER) {
    throw gqlError("User not authorized", ErrorCode.WRONG_USER_TYPE);
  }
  return auth;
};
