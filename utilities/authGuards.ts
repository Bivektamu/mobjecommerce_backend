import { ErrorCode, MyContext, UserRole, VerifiedUser } from "../types";
import gqlError from "./graphQLError";

// Full-admin roles can override ownership on writes.
const FULL_ADMIN_ROLES = new Set<UserRole>([UserRole.ADMIN]);
// Read-all roles can read cross-user data. Item 11 adds DEMO_ADMIN here only.
const READ_ALL_ROLES = new Set<UserRole>([UserRole.ADMIN]);
// Account roles can use self-service account mutations.
const ACCOUNT_ROLES = new Set<UserRole>([UserRole.ADMIN, UserRole.CUSTOMER]);

function forbidden(): never {
  throw gqlError("User not authorized", ErrorCode.FORBIDDEN);
}

export const isFullAdmin = (user: VerifiedUser): boolean => FULL_ADMIN_ROLES.has(user.role);

export const isReadAll = (user: VerifiedUser): boolean => READ_ALL_ROLES.has(user.role);

export const isAccountRole = (user: VerifiedUser): boolean => ACCOUNT_ROLES.has(user.role);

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

/**
 * Resolves a read target id: read-all roles may request any id, others only self.
 */
export const resolveReadUserId = (context: MyContext, requestedId?: string): string => {
  const auth = requireAuth(context);
  if (isReadAll(auth)) return requestedId ?? auth.id;
  if (requestedId && requestedId !== auth.id) forbidden();
  return auth.id;
};

/**
 * Resolves an account target id: full admins may request any id, other
 * account roles only self, and non-account roles are denied entirely.
 */
export const resolveAccountUserId = (context: MyContext, requestedId?: string): string => {
  const auth = requireAuth(context);
  if (!isAccountRole(auth)) forbidden();
  if (isFullAdmin(auth)) return requestedId ?? auth.id;
  if (requestedId && requestedId !== auth.id) forbidden();
  return auth.id;
};

/**
 * Resolves a customer-scoped id, rejecting any mismatch.
 */
export const resolveCustomerId = (context: MyContext, requestedId?: string): string => {
  const auth = requireCustomer(context);
  if (requestedId && requestedId !== auth.id) forbidden();
  return auth.id;
};

/**
 * Requires an account role and returns the signed in user for self-only actions.
 */
export const requireAccountActor = (context: MyContext): VerifiedUser => {
  const auth = requireAuth(context);
  if (!isAccountRole(auth)) forbidden();
  return auth;
};

/**
 * Allows a read-all role or the matching owner on a loaded record.
 */
export const requireOwnerOrReadAll = (context: MyContext, ownerId?: string): VerifiedUser => {
  const auth = requireAuth(context);
  if (isReadAll(auth)) return auth;
  if (!ownerId || auth.id !== ownerId) forbidden();
  return auth;
};

/**
 * Allows a full admin or the matching owner on a loaded record.
 */
export const requireOwnerOrFullAdmin = (context: MyContext, ownerId?: string): VerifiedUser => {
  const auth = requireAuth(context);
  if (isFullAdmin(auth)) return auth;
  if (!ownerId || auth.id !== ownerId) forbidden();
  return auth;
};
