// Shared admin credential fixture: tests submit the plaintext password and the
// server verifies it against the bcrypt hash in ADMIN_PASSWORD_HASH.
export const TEST_ADMIN_PASSWORD = "TestAdminPass123!";
export const TEST_ADMIN_PASSWORD_HASH =
  "$2b$08$6Io0kAvxSqnZieWSWO7ToOfwIFollD3/AizWnP6vZszT6Ap.NijfO";
