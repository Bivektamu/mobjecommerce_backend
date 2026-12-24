import User from "../../dataLayer/schema/User";
import { TEST_ADMIN_PASSWORD } from "../helpers/adminCredentials";
import { seedAdmin } from "../helpers/seed";
import { createUser } from "../../services/user.service";
import {
  changePassword,
  logInAdmin,
  logInUser,
  logOut,
  refreshAccessToken,
} from "../../services/auth.service";
import { ErrorCode } from "../../types";

function getErrorCode(error: unknown): string | undefined {
  return (error as { extensions?: { code?: string } }).extensions?.code;
}

async function expectErrorCode(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
  } catch (error) {
    expect(getErrorCode(error)).toBe(code);
    return;
  }

  throw new Error(`Expected ${code}, but the call resolved.`);
}

describe("auth service", () => {
  it("logs in an admin with the env credentials and stores a refresh token", async () => {
    const admin = await seedAdmin();

    const result = await logInAdmin(process.env.ADMIN_EMAIL as string, TEST_ADMIN_PASSWORD);

    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    expect(result.user.role).toBe("admin");

    const stored = await User.findById(admin.id);
    expect(stored?.refreshToken).toBe(result.refreshToken);
  });

  it("rejects a wrong admin password with BAD_CREDENTIALS", async () => {
    await seedAdmin();

    await expectErrorCode(
      logInAdmin(process.env.ADMIN_EMAIL as string, "wrong-password"),
      ErrorCode.BAD_CREDENTIALS,
    );
  });

  it("rejects a wrong admin email with the correct password with BAD_CREDENTIALS", async () => {
    await seedAdmin();

    await expectErrorCode(
      logInAdmin("not-admin@example.com", TEST_ADMIN_PASSWORD),
      ErrorCode.BAD_CREDENTIALS,
    );
  });

  it("rejects a customer who uses the admin credentials", async () => {
    await createUser({
      firstName: "Not",
      lastName: "Admin",
      email: process.env.ADMIN_EMAIL as string,
      password: TEST_ADMIN_PASSWORD,
    });

    await expectErrorCode(
      logInAdmin(process.env.ADMIN_EMAIL as string, TEST_ADMIN_PASSWORD),
      ErrorCode.WRONG_USER_TYPE,
    );
  });

  it("rejects an admin through the customer login", async () => {
    await seedAdmin();

    await expectErrorCode(
      logInUser(process.env.ADMIN_EMAIL as string, TEST_ADMIN_PASSWORD),
      ErrorCode.WRONG_USER_TYPE,
    );
  });

  it("logs in a customer and rotates the refresh token", async () => {
    const user = await createUser({
      firstName: "Jane",
      lastName: "Doe",
      email: "customer.login@example.com",
      password: "Password123!",
    });

    const first = await logInUser("customer.login@example.com", "Password123!");
    expect(first.user.email).toBe("customer.login@example.com");

    const stored = await User.findById(user.id);
    expect(stored?.refreshToken).toBe(first.refreshToken);

    // JWT iat has one second resolution, so wait for a new iat before asserting rotation.
    await new Promise((resolve) => setTimeout(resolve, 1100));

    const second = await refreshAccessToken(first.refreshToken);
    expect(second.refreshToken).not.toBe(first.refreshToken);

    const rotated = await User.findById(user.id);
    expect(rotated?.refreshToken).toBe(second.refreshToken);
  });

  it("rejects a wrong customer password", async () => {
    await createUser({
      firstName: "Wrong",
      lastName: "Password",
      email: "customer.wrong@example.com",
      password: "Password123!",
    });

    await expectErrorCode(
      logInUser("customer.wrong@example.com", "WrongPass123!"),
      ErrorCode.BAD_CREDENTIALS,
    );
  });

  it("rejects a refresh token that no longer matches the stored one", async () => {
    const user = await createUser({
      firstName: "Rotated",
      lastName: "Token",
      email: "customer.rotated@example.com",
      password: "Password123!",
    });
    const session = await logInUser("customer.rotated@example.com", "Password123!");

    await User.findByIdAndUpdate(user.id, { refreshToken: "a-different-token" });

    await expectErrorCode(refreshAccessToken(session.refreshToken), ErrorCode.TOKEN_REVOKED);
  });

  it("rejects a missing refresh token", async () => {
    await expectErrorCode(refreshAccessToken(), ErrorCode.JWT_TOKEN_MISSING);
  });

  it("changes the password and logs in with the new one", async () => {
    const user = await createUser({
      firstName: "Change",
      lastName: "Password",
      email: "customer.password@example.com",
      password: "Password123!",
    });

    await changePassword(user.id, "Password123!", "NewPassword123!");

    const session = await logInUser("customer.password@example.com", "NewPassword123!");
    expect(session.accessToken).toBeTruthy();

    await expectErrorCode(
      logInUser("customer.password@example.com", "Password123!"),
      ErrorCode.BAD_CREDENTIALS,
    );
  });

  it("clears the stored refresh token on logout", async () => {
    const user = await createUser({
      firstName: "Log",
      lastName: "Out",
      email: "customer.logout@example.com",
      password: "Password123!",
    });
    await logInUser("customer.logout@example.com", "Password123!");

    await logOut(user.id);

    const stored = await User.findById(user.id);
    expect(stored?.refreshToken).toBe("");
  });
});
